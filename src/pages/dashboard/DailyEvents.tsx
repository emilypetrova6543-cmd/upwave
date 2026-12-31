import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { CalendarCheck, RotateCcw, Loader2, Lock, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  getCheckInConfig, getSpinConfig, getSpinAssignment,
  canClaimEvent, recordClaim, creditUserBalance,
  type CheckInConfig, type SpinConfig,
} from '@/lib/eventSettingsStore';
import { clearPendingBonus } from '@/components/BonusPopup';
import { notifyEventClaimed } from '@/lib/eventRewardEvents';
import SpinWheelDialog from '@/components/SpinWheelDialog';

export default function DailyEvents() {
  const { user, refreshProfile } = useAuth();
  const [checkin, setCheckin] = useState<CheckInConfig | null>(null);
  const [spin, setSpin] = useState<SpinConfig | null>(null);
  const [spinAssigned, setSpinAssigned] = useState(false);
  const [checkinAssigned, setCheckinAssigned] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    if (!user) return;

    const [checkinConfig, spinConfig, checkinRes, spinAssignment] = await Promise.all([
      getCheckInConfig(),
      getSpinConfig(),
      supabase.from('event_assignments').select('user_id').eq('user_id', user.id).eq('event_type', 'checkin').maybeSingle(),
      getSpinAssignment(user.id),
    ]);

    if (checkinRes.error) console.error('Failed to load Check-in assignment:', checkinRes.error);
    setCheckin(checkinConfig);
    setSpin(spinConfig);
    setCheckinAssigned(checkinRes.data !== null);
    setSpinAssigned(spinAssignment !== null);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!user) return;

    const refreshEvents = () => {
      if (document.visibilityState === 'visible') void loadEvents();
    };
    const pollId = window.setInterval(refreshEvents, 15000);
    const channel = supabase
      .channel(`daily-events-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_assignments',
        filter: `user_id=eq.${user.id}`,
      }, refreshEvents)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'spin_assignments',
        filter: `user_id=eq.${user.id}`,
      }, refreshEvents)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'platform_settings',
      }, (payload) => {
        const changedKey = payload?.new?.key ?? payload?.old?.key;
        if (['checkin_config', 'spin_config'].includes(changedKey)) void loadEvents();
      })
      .subscribe();

    window.addEventListener('focus', refreshEvents);
    document.addEventListener('visibilitychange', refreshEvents);
    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('focus', refreshEvents);
      document.removeEventListener('visibilitychange', refreshEvents);
      void supabase.removeChannel(channel);
    };
  }, [user, loadEvents]);

  if (loading || !user || !checkin || !spin) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const hasAnyEnabled = checkin.enabled || spin.enabled;

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-fade-in">
      <div className="flex items-center gap-3">
        <Sparkles className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Daily Events</h1>
          <p className="text-sm text-muted-foreground">Check in and spin the wheel for rewards</p>
        </div>
      </div>

      {!hasAnyEnabled ? (
        <div className="rounded-xl border bg-card py-16 text-center">
          <Sparkles className="mx-auto mb-3 h-12 w-12 text-muted-foreground/40" />
          <p className="text-muted-foreground">No events available at the moment.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {checkin.enabled && (
            <CheckInCard config={checkin} userId={user.id} onClaim={refreshProfile} assigned={checkinAssigned} />
          )}
          {spin.enabled && (
            <SpinCard config={spin} userId={user.id} onClaim={refreshProfile} assigned={spinAssigned} />
          )}
        </div>
      )}
    </div>
  );
}

function CheckInCard({ config, userId, onClaim, assigned }: {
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
      className={`relative flex flex-col items-center gap-3 rounded-xl border-2 p-6 transition-all ${
        assigned ? 'border-green-500/20 bg-green-500/10 hover:scale-[1.02] hover:bg-green-500/20' : 'border-muted bg-muted/30 opacity-60'
      }`}
    >
      {!assigned && <Lock className="absolute right-2 top-2 h-4 w-4 text-muted-foreground" />}
      {claiming ? <Loader2 className="h-10 w-10 animate-spin text-green-500" /> : <CalendarCheck className="h-10 w-10 text-green-500" />}
      <span className="text-sm font-bold text-green-600">Check In</span>
      <span className="text-xs text-muted-foreground">{assigned ? `Reward: +$${config.reward}` : 'Locked'}</span>
    </button>
  );
}

function SpinCard({ config, userId, onClaim, assigned }: {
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
        className={`relative flex flex-col items-center gap-3 rounded-xl border-2 p-6 transition-all ${
          assigned ? 'border-cyan-500/20 bg-cyan-500/10 hover:scale-[1.02] hover:bg-cyan-500/20' : 'border-muted bg-muted/30 opacity-60'
        }`}
      >
        {!assigned && <Lock className="absolute right-2 top-2 h-4 w-4 text-muted-foreground" />}
        <RotateCcw className="h-10 w-10 text-cyan-500" />
        <span className="text-sm font-bold text-cyan-600">Spin & Win</span>
        <span className="text-xs text-muted-foreground">{assigned ? 'Spin the wheel for your reward' : 'Locked'}</span>
      </button>
      <SpinWheelDialog open={open} onOpenChange={setOpen} config={config} userId={userId} onClaim={onClaim} />
    </>
  );
}
