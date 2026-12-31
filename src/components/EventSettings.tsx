import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Trash2, Plus, Users, Search, Loader2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  getCheckInConfig, saveCheckInConfig, getSpinConfig, saveSpinConfig,
  type CheckInConfig, type SpinConfig, type SpinSegment
} from '@/lib/eventSettingsStore';

interface UserProfile {
  user_id: string;
  name: string | null;
  username: string | null;
  membership: string | null;
}

interface AssignedUser {
  user_id: string;
  name?: string | null;
  username?: string | null;
}

export default function EventSettings() {
  const [checkin, setCheckin] = useState<CheckInConfig | null>(null);
  const [spin, setSpin] = useState<SpinConfig | null>(null);
  const [loading, setLoading] = useState(true);

  // Assigned users per event type
  const [checkinAssigned, setCheckinAssigned] = useState<AssignedUser[]>([]);
  const [spinAssigned, setSpinAssigned] = useState<AssignedUser[]>([]);

  // User assignment dialog
  const [assignDialog, setAssignDialog] = useState<{ open: boolean; eventType: string }>({ open: false, eventType: '' });
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedSpinUserId, setSelectedSpinUserId] = useState<string | null>(null);
  const [submissionPosition, setSubmissionPosition] = useState('');
  const [targetPosition, setTargetPosition] = useState<number | null>(null);
  const [customRewardAmount, setCustomRewardAmount] = useState('');
  // Event position — which product number triggers the popup during task submission
  const [eventPosition, setEventPosition] = useState<number>(1);

  const loadAssignedUsers = async () => {
    const { data: assignments, error: aErr } = await supabase.from('event_assignments').select('user_id, event_type');
    const { data: activeSpinAssignments, error: spinErr } = await supabase
      .from('spin_assignments')
      .select('user_id')
      .eq('consumed', false);
    const { data: profiles, error: pErr } = await supabase.from('profiles').select('user_id, name, username');

    if (aErr) console.error('Error loading assignments:', aErr);
    if (spinErr) console.error('Error loading active Spin & Win assignments:', spinErr);
    if (pErr) console.error('Error loading profiles:', pErr);

    const profileMap = new Map((profiles || []).map(p => [String(p.user_id), p]));

    const buildList = (eventType: string): AssignedUser[] =>
      (assignments || [])
        .filter((a: any) => a.event_type === eventType)
        .map((a: any) => {
          const p = profileMap.get(String(a.user_id));
          return { user_id: a.user_id, name: p?.name, username: p?.username };
        });

    setCheckinAssigned(buildList('checkin'));
    setSpinAssigned((activeSpinAssignments || []).map(a => {
      const p = profileMap.get(String(a.user_id));
      return { user_id: a.user_id, name: p?.name, username: p?.username };
    }));
  };

  useEffect(() => {
    Promise.all([getCheckInConfig(), getSpinConfig()]).then(([c, s]) => {
      setCheckin(c);
      setSpin(s);
      setLoading(false);
    });
    loadAssignedUsers();
  }, []);

  const openAssignDialog = async (eventType: string) => {
    setAssignDialog({ open: true, eventType });
    setUserSearch('');
    setSelectedSpinUserId(null);
    setLoadingUsers(true);

    const [usersRes, assignRes] = await Promise.all([
      supabase.from('profiles').select('user_id, name, username, membership').order('name'),
      eventType === 'spin'
        ? supabase.from('spin_assignments').select('user_id').eq('consumed', false)
        : supabase.from('event_assignments').select('user_id').eq('event_type', eventType),
    ]);

    setUsers((usersRes.data as UserProfile[]) || []);
    if (usersRes.error) console.error('Error loading users for event assignment:', usersRes.error);
    if (assignRes.error) console.error('Error loading existing event assignments:', assignRes.error);
    setAssignedUserIds((assignRes.data || []).map(a => a.user_id));
    setLoadingUsers(false);
  };

  const toggleUser = (userId: string) => {
    setAssignedUserIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const selectAll = () => {
    const filtered = filteredUsers();
    const allIds = filtered.map(u => u.user_id);
    const allSelected = allIds.every(id => assignedUserIds.includes(id));
    if (allSelected) {
      setAssignedUserIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setAssignedUserIds(prev => [...new Set([...prev, ...allIds])]);
    }
  };

  const filteredUsers = () => {
    if (!userSearch.trim()) return users;
    const q = userSearch.toLowerCase();
    return users.filter(u => (u.name ?? '').toLowerCase().includes(q) || (u.username ?? '').toLowerCase().includes(q));
  };

  const saveSpinAssignment = async () => {
    if (!selectedSpinUserId || !spin) return;
    const parsedPosition = submissionPosition.trim() === '' ? null : Number(submissionPosition);
    if (parsedPosition !== null && (!Number.isInteger(parsedPosition) || parsedPosition < 1)) {
      toast.error('Submission position must be a positive whole number.');
      return;
    }

    if (targetPosition === null || targetPosition < 1 || targetPosition > spin.segments.length) {
      toast.error('Choose a valid target wheel position.');
      return;
    }

    const selectedAmount = Number(customRewardAmount);
    if (!customRewardAmount.trim() || !Number.isFinite(selectedAmount) || selectedAmount < 0) {
      toast.error('Custom reward amount must be zero or greater.');
      return;
    }

    setSaving(true);
    const { error } = await supabase.from('spin_assignments').upsert({
      user_id: selectedSpinUserId,
      submission_position: parsedPosition,
      forced_mode: selectedAmount > 0 ? 'force_win' : 'force_lose',
      target_position: targetPosition,
      custom_reward_amount: selectedAmount,
      consumed: false,
      consumed_at: null,
      spun_at: null,
      spun_target_position: null,
      spun_reward_amount: null,
      spun_segment_label: null,
      claimed_balance: null,
      claimed_on_hold_balance: null,
      claimed_shortfall: null,
    }, { onConflict: 'user_id' });

    if (error) {
      console.error('Failed to save Spin & Win assignment:', error);
      toast.error('Failed to save Spin & Win assignment.');
      setSaving(false);
      return;
    }

    toast.success('Spin & Win assigned');
    setSaving(false);
    setAssignDialog({ open: false, eventType: '' });
    setSelectedSpinUserId(null);
    await loadAssignedUsers();
  };

  const saveAssignments = async () => {
    setSaving(true);
    const eventType = assignDialog.eventType;

    const { error: delErr } = await supabase.from('event_assignments').delete().eq('event_type', eventType);
    if (delErr) console.error('Error deleting assignments:', delErr);

    if (assignedUserIds.length > 0) {
      const rows = assignedUserIds.map(uid => {
        const base: any = { user_id: uid, event_type: eventType };
        base.event_position = Math.max(1, eventPosition);
        return base;
      });
      const { error: insErr } = await supabase.from('event_assignments').insert(rows);
      if (insErr) {
        console.error('Error inserting assignments:', insErr);
        toast.error('Failed to save assignments');
        setSaving(false);
        return;
      }
    }

    toast.success(`Event assigned to ${assignedUserIds.length} user(s)`);
    setSaving(false);
    setAssignDialog({ open: false, eventType: '' });
    await loadAssignedUsers();
  };

  const removeUserFromEvent = async (userId: string, eventType: string) => {
    const { error } = eventType === 'spin'
      ? await supabase.from('spin_assignments').delete().eq('user_id', userId).eq('consumed', false)
      : await supabase.from('event_assignments').delete().eq('user_id', userId).eq('event_type', eventType);
    if (error) {
      console.error('Failed to remove event assignment:', error);
      toast.error('Failed to remove assignment.');
      return;
    }
    toast.success('User removed from event');
    await loadAssignedUsers();
  };

  const clearAllFromEvent = async (eventType: string) => {
    const { error } = eventType === 'spin'
      ? await supabase.from('spin_assignments').delete().eq('consumed', false)
      : await supabase.from('event_assignments').delete().eq('event_type', eventType);
    if (error) {
      console.error('Failed to clear event assignments:', error);
      toast.error('Failed to remove assignments.');
      return;
    }
    toast.success('All users removed from event');
    await loadAssignedUsers();
  };

  const selectSpinUser = (userId: string) => {
    setSelectedSpinUserId(userId);
    setSubmissionPosition('');
    setTargetPosition(spin?.segments.length ? 1 : null);
    setCustomRewardAmount(String(spin?.segments[0]?.amount ?? ''));
  };

  const selectTargetPosition = (position: number) => {
    setTargetPosition(position);
    if (spin?.segments[position - 1]) {
      setCustomRewardAmount(String(spin.segments[position - 1].amount));
    }
  };

  if (loading || !checkin || !spin) return <p className="text-sm text-muted-foreground">Loading...</p>;

  const saveCheckin = async (updated: CheckInConfig) => {
    setCheckin(updated);
    await saveCheckInConfig(updated);
    toast.success('Check-in settings saved');
  };

  const saveSpin = async (updated: SpinConfig) => {
    setSpin(updated);
    await saveSpinConfig(updated);
    toast.success('Spin settings saved');
  };

  const addSegment = () => {
    const seg: SpinSegment = { label: '$1', amount: 1, color: '#3b82f6' };
    saveSpin({ ...spin, segments: [...spin.segments, seg] });
  };

  const removeSegment = (i: number) => {
    saveSpin({ ...spin, segments: spin.segments.filter((_, idx) => idx !== i) });
  };

  const updateSegment = (i: number, field: keyof SpinSegment, value: string | number) => {
    const segs = [...spin.segments];
    segs[i] = { ...segs[i], [field]: value };
    saveSpin({ ...spin, segments: segs });
  };

  const filtered = filteredUsers();

  const AssignedUsersList = ({ assigned, eventType }: { assigned: AssignedUser[]; eventType: string }) => {
    if (assigned.length === 0) return <p className="text-[10px] text-muted-foreground italic pl-1">No users assigned</p>;
    return (
      <div className="space-y-1 mt-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-medium text-muted-foreground">{assigned.length} user(s) assigned</p>
          <button
            onClick={() => clearAllFromEvent(eventType)}
            className="text-[10px] text-destructive hover:underline"
          >
            Remove All
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {assigned.map(u => (
            <span
              key={u.user_id}
              className="inline-flex items-center gap-1 bg-muted/60 rounded-full px-2 py-0.5 text-[10px]"
            >
              {u.name || u.username || u.user_id.slice(0, 8)}
              <button
                onClick={() => removeUserFromEvent(u.user_id, eventType)}
                className="hover:text-destructive transition-colors"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Check-in */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-sm">✅ Check-in Bonus</h4>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openAssignDialog('checkin')}>
              <Users className="h-3 w-3" /> Assign
            </Button>
            <Switch checked={checkin.enabled} onCheckedChange={v => saveCheckin({ ...checkin, enabled: v })} />
          </div>
        </div>
        {checkin.enabled && (
          <div className="space-y-2 pl-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Interval (hours)</Label>
                <Input type="number" min={1} value={checkin.intervalHours} onChange={e => saveCheckin({ ...checkin, intervalHours: parseInt(e.target.value) || 24 })} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Reward ($)</Label>
                <Input type="number" min={0} step={0.01} value={checkin.reward} onChange={e => saveCheckin({ ...checkin, reward: parseFloat(e.target.value) || 0 })} className="h-8 text-xs" />
              </div>
            </div>
          </div>
        )}
        <AssignedUsersList assigned={checkinAssigned} eventType="checkin" />
      </div>

      <Separator />

      {/* Spin Wheel */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-sm">🎰 Spin & Win</h4>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openAssignDialog('spin')}>
              <Users className="h-3 w-3" /> Assign
            </Button>
            <Switch checked={spin.enabled} onCheckedChange={v => saveSpin({ ...spin, enabled: v })} />
          </div>
        </div>
        {spin.enabled && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Configure wheel segments (set amount to 0 for "Lose")</p>
            {spin.segments.map((seg, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="color" value={seg.color} onChange={e => updateSegment(i, 'color', e.target.value)} className="h-7 w-7 rounded cursor-pointer border-0" />
                <Input value={seg.label} onChange={e => updateSegment(i, 'label', e.target.value)} placeholder="Label" className="h-7 text-xs flex-1" />
                <Input type="number" min={0} step={0.01} value={seg.amount} onChange={e => updateSegment(i, 'amount', parseFloat(e.target.value) || 0)} placeholder="$" className="h-7 text-xs w-20" />
                <button onClick={() => removeSegment(i)} className="text-destructive hover:bg-destructive/10 rounded p-1"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addSegment} className="w-full text-xs">
              <Plus className="h-3 w-3 mr-1" /> Add Segment
            </Button>
          </div>
        )}
        <AssignedUsersList assigned={spinAssigned} eventType="spin" />
      </div>

      <Separator />

      {/* User Assignment Dialog */}
      <Dialog open={assignDialog.open} onOpenChange={v => {
        setAssignDialog({ ...assignDialog, open: v });
        if (!v) setSelectedSpinUserId(null);
      }}>
        <DialogContent className={`rounded-xl ${assignDialog.eventType === 'spin' ? 'max-w-[640px]' : 'max-w-[380px]'}`}>
          <DialogHeader>
            <DialogTitle className="text-sm">
              {assignDialog.eventType === 'spin' && selectedSpinUserId
                ? `Configure Spin & Win — ${users.find(user => user.user_id === selectedSpinUserId)?.name || 'User'} (@${users.find(user => user.user_id === selectedSpinUserId)?.username || ''})`
                : `Assign users to ${assignDialog.eventType === 'checkin' ? 'Check-in' : 'Spin & Win'}`}
            </DialogTitle>
          </DialogHeader>

          {loadingUsers ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : assignDialog.eventType === 'spin' ? (
            selectedSpinUserId ? (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setSelectedSpinUserId(null)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  ← Back
                </button>

                <section className="space-y-2 rounded-lg border p-3">
                  <Label className="text-xs font-semibold">1. Task Submission Trigger Position</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Automatically open Spin & Win at this task submission. Leave empty for Rewards page only.
                  </p>
                  <Input
                    type="number"
                    min={1}
                    step={1}
                    value={submissionPosition}
                    onChange={event => setSubmissionPosition(event.target.value)}
                    className="h-9 text-sm"
                    placeholder="Submission Position (optional)"
                  />
                </section>

                <section className="space-y-3 rounded-lg border p-3">
                  <div>
                    <Label className="text-xs font-semibold">2. Target Spin Position &amp; Reward</Label>
                    <p className="mt-1 text-[11px] text-muted-foreground">Select the wheel position and set this user's exact payout.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Target Wheel Position</Label>
                      <select
                        value={targetPosition ?? ''}
                        onChange={event => selectTargetPosition(Number(event.target.value))}
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="" disabled>Select a position</option>
                        {spin.segments.map((segment, index) => (
                          <option key={index} value={index + 1}>
                            Position #{index + 1} — {segment.amount > 0 ? `${segment.label} ($${segment.amount.toFixed(2)})` : 'Lose ($0.00)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Custom Reward Amount ($)</Label>
                      <Input
                        type="number"
                        min={0}
                        step={0.01}
                        value={customRewardAmount}
                        onChange={event => setCustomRewardAmount(event.target.value)}
                        className="h-9 text-sm"
                      />
                      <p className="text-[10px] text-muted-foreground">Set amount to 0 for “Lose”.</p>
                    </div>
                  </div>
                </section>

                <div className="flex justify-end gap-2 border-t pt-3">
                  <Button variant="outline" onClick={() => setAssignDialog({ open: false, eventType: '' })}>
                    Cancel
                  </Button>
                  <Button onClick={saveSpinAssignment} disabled={saving}>
                    {saving ? <><Loader2 className="h-3 w-3 animate-spin mr-1" /> Saving...</> : 'Assign Spin & Win'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search users..."
                    value={userSearch}
                    onChange={event => setUserSearch(event.target.value)}
                    className="h-8 text-xs pl-8"
                  />
                </div>
                <ScrollArea className="h-[320px] border rounded-lg">
                  <div className="p-2 space-y-1">
                    {filtered.map(user => (
                      <div key={user.user_id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium truncate">{user.name || 'Unnamed user'}</p>
                          <p className="text-[10px] text-muted-foreground">@{user.username || '—'}{user.membership ? ` · ${user.membership}` : ''}</p>
                        </div>
                        {assignedUserIds.includes(user.user_id) ? (
                          <Button type="button" size="sm" variant="secondary" disabled className="h-7 text-xs">Assigned</Button>
                        ) : (
                          <Button type="button" size="sm" variant="outline" onClick={() => selectSpinUser(user.user_id)} className="h-7 text-xs">
                            Select -&gt;
                          </Button>
                        )}
                      </div>
                    ))}
                    {filtered.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No users found</p>}
                  </div>
                </ScrollArea>
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => setAssignDialog({ open: false, eventType: '' })}>Cancel</Button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search users..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="h-8 text-xs pl-8"
                />
              </div>

              <div className="flex items-center justify-between px-1">
                <button onClick={selectAll} className="text-xs text-primary hover:underline">
                  {filtered.every(u => assignedUserIds.includes(u.user_id)) ? 'Deselect All' : 'Select All'}
                </button>
                <span className="text-xs text-muted-foreground">{assignedUserIds.length} selected</span>
              </div>

              <div className="rounded-lg border bg-primary/5 p-2.5 space-y-1.5">
                <Label className="text-[11px] font-semibold">Trigger at product position</Label>
                <p className="text-[10px] text-muted-foreground leading-tight">
                  The reward popup will appear when the user reaches this product number during task submission. They must claim it before they can submit that product.
                </p>
                <Input
                  type="number"
                  min={1}
                  value={eventPosition}
                  onChange={e => setEventPosition(Math.max(1, parseInt(e.target.value) || 1))}
                  className="h-8 text-xs w-24"
                  placeholder="e.g. 5"
                />
              </div>

              <ScrollArea className="h-[250px] border rounded-lg">
                <div className="p-2 space-y-1">
                  {filtered.map(user => (
                    <label
                      key={user.user_id}
                      className="flex items-center gap-2.5 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                    >
                      <Checkbox
                        checked={assignedUserIds.includes(user.user_id)}
                        onCheckedChange={() => toggleUser(user.user_id)}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{user.name || 'Unnamed user'}</p>
                        <p className="text-[10px] text-muted-foreground">@{user.username || '—'}{user.membership ? ` · ${user.membership}` : ''}</p>
                      </div>
                    </label>
                  ))}
                  {filtered.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No users found</p>}
                </div>
              </ScrollArea>

              <Button onClick={saveAssignments} disabled={saving} className="w-full text-xs">
                {saving ? <><Loader2 className="h-3 w-3 animate-spin mr-1" /> Saving...</> : `Confirm Assignment (${assignedUserIds.length})`}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
