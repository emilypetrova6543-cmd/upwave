import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { CalendarCheck, RotateCcw, Loader2, Lock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  getCheckInConfig, getSpinConfig, getSpinAssignment,
  canClaimEvent, recordClaim, creditUserBalance,
  type CheckInConfig, type SpinConfig,
} from '@/lib/eventSettingsStore';
import { clearPendingBonus } from '@/components/BonusPopup';
import { notifyEventClaimed } from '@/lib/eventRewardEvents';
import SpinWheelDialog from '@/components/SpinWheelDialog';

export default function EventsSection() {
  const { user, refreshProfile } = useAuth();
  const [checkin, setCheckin] = useState<CheckInConfig | null>(null);
  const [spin, setSpin] = useState<SpinConfig | null>(null);
  const [checkinAssigned, setCheckinAssigned] = useState(false);
  const [spinAssigned, setSpinAssigned] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const loadEvents = async () => {
      const [checkinConfig, spinConfig, checkinRes, spinAssignment] = await Promise.all([
        getCheckInConfig(),
        getSpinConfig(),
        supabase.from('event_assignments').select('user_id').eq('user_id', user.id).eq('event_type', 'checkin').maybeSingle(),
        getSpinAssignment(user.id),
      ]);
      if (checkinRes.error) console.error('Failed to load Check-in assignment:', checkinRes.error);
      if (cancelled) return;
      setCheckin(checkinConfig);
      setSpin(spinConfig);
      setCheckinAssigned(checkinRes.data !== null);
      setSpinAssigned(spinAssignment !== null);
      setLoading(false);
    };

    void loadEvents();
    const channel = supabase
      .channel(`dashboard-events-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_assignments',
        filter: `user_id=eq.${user.id}`,
      }, () => { void loadEvents(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'spin_assignments',
        filter: `user_id=eq.${user.id}`,
      }, () => { void loadEvents(); })
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [user]);

  if (loading || !user || !checkin || !spin) return null;

  const hasAnyEnabled = checkin.enabled || spin.enabled;

  return (
    <Card className="rounded-xl border-2">
      <CardContent className="space-y-3 p-4">
        <h3 className="font-display text-sm font-bold">Daily Events</h3>
        {!hasAnyEnabled ? (
          <p className="py-3 text-center text-xs text-muted-foreground">No events available at the moment.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {checkin.enabled && (
              <CheckInButton config={checkin} userId={user.id} onClaim={refreshProfile} assigned={checkinAssigned} />
            )}
            {spin.enabled && (
              <SpinButton config={spin} userId={user.id} onClaim={refreshProfile} assigned={spinAssigned} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CheckInButton({ config, userId, onClaim, assigned }: {
  config: CheckInConfig; userId: string; onClaim: () => void; assigned: boolean;
}) {
  const [claiming, setClaiming] = useState(false);

  const handleClaim = async () => {
    if (!assigned) {
      toast.error('This event has not been assigned to you yet.');
      return;
    }

    setClaiming(true);
    const claimable = await canClaimEvent(userId, 'checkin', config.intervalHours);
    if (!claimable) {
      toast.error('You already checked in! Come back later.');
      setClaiming(false);
      return;
    }

    await recordClaim(userId, 'checkin', config.reward);
    await creditUserBalance(userId, config.reward);
    clearPendingBonus(userId);
    notifyEventClaimed('checkin');
    toast.success(`Check-in bonus: +$${config.reward.toFixed(2)}!`);
    onClaim();
    setClaiming(false);
  };

  return (
    <button
      onClick={() => { void handleClaim(); }}
      disabled={claiming || !assigned}
      className={`relative flex flex-col items-center gap-1.5 rounded-xl border p-3 transition-colors ${
        assigned ? 'border-green-500/20 bg-green-500/10 hover:bg-green-500/20' : 'border-muted bg-muted/30 opacity-60'
      }`}
    >
      {!assigned && <Lock className="absolute right-1 top-1 h-3 w-3 text-muted-foreground" />}
      {claiming ? <Loader2 className="h-6 w-6 animate-spin text-green-500" /> : <CalendarCheck className="h-6 w-6 text-green-500" />}
      <span className="text-[10px] font-bold text-green-600">Check In</span>
      <span className="text-[9px] text-muted-foreground">{assigned ? `+$${config.reward}` : 'Locked'}</span>
    </button>
  );
}

function SpinButton({ config, userId, onClaim, assigned }: {
  config: SpinConfig; userId: string; onClaim: () => void; assigned: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => {
          if (!assigned) {
            toast.error('This event has not been assigned to you yet.');
            return;
          }
          setOpen(true);
        }}
        disabled={!assigned}
        className={`relative flex flex-col items-center gap-1.5 rounded-xl border p-3 transition-colors ${
          assigned ? 'border-cyan-500/20 bg-cyan-500/10 hover:bg-cyan-500/20' : 'border-muted bg-muted/30 opacity-60'
        }`}
      >
        {!assigned && <Lock className="absolute right-1 top-1 h-3 w-3 text-muted-foreground" />}
        <RotateCcw className="h-6 w-6 text-cyan-500" />
        <span className="text-[10px] font-bold text-cyan-600">Spin & Win</span>
        <span className="text-[9px] text-muted-foreground">{assigned ? 'Spin the wheel' : 'Locked'}</span>
      </button>
      <SpinWheelDialog open={open} onOpenChange={setOpen} config={config} userId={userId} onClaim={onClaim} />
    </>
  );
}
