import { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CalendarCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { PENDING_PRODUCT_UPDATED_EVENT, SUBMISSIONS_UPDATED_EVENT } from '@/lib/submissionEvents';
import { getSpinConfig, getUnclaimedAssignedEvents, type SpinConfig } from '@/lib/eventSettingsStore';
import SpinWheelDialog from '@/components/SpinWheelDialog';

interface PendingEvent {
  title: string;
  description: string;
  buttonLabel: string;
}

/**
 * Persistent Events & Rewards popup.
 * Re-appears on dashboard route changes when a positioned reward is ready.
 * Spin & Win assignments are single-use; check-ins also honor their interval.
 */
export default function EventRewardPopup() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState<PendingEvent | null>(null);
  const [autoSpinConfig, setAutoSpinConfig] = useState<SpinConfig | null>(null);
  const [autoSpinOpen, setAutoSpinOpen] = useState(false);

  const evaluate = useCallback(async () => {
    if (!user) { setPending(null); return; }
    // Don't pop while the user is on the claim page itself
    if (location.pathname.startsWith('/dashboard/daily-events')) {
      setPending(null);
      return;
    }

    const assignedEvents = await getUnclaimedAssignedEvents(user.id);
    if (assignedEvents.length === 0) {
      setPending(null);
      return;
    }

    // Fetch the user's current position. If a product has already been moved
    // to pending because of a reward gate, that pending product is the exact
    // position that must keep triggering the popup until the reward is claimed.
    const [{ count: submittedCount }, { data: pendingProduct }] = await Promise.all([
      supabase
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
      supabase
        .from('pending_products')
        .select('product_index')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);
    const nextPosition = (submittedCount ?? 0) + 1;
    const activePosition = pendingProduct?.product_index !== undefined && pendingProduct?.product_index !== null
      ? Number(pendingProduct.product_index) + 1
      : nextPosition;

    for (const { type, position } of assignedEvents) {

      // Position gating: if admin set a specific position, only show the popup
      // when the user has reached (i.e. is about to submit) that exact position.
      // If position is null, behave as before (always show when claimable).
      if (position !== null && activePosition < position) continue;

      if (type === 'checkin') {
        setPending({
          title: 'Daily Check-In Available!',
          description: 'Your daily check-in bonus is ready. Claim it now to add it to your balance.',
          buttonLabel: 'Claim Check-In Bonus',
        });
      } else if (type === 'spin') {
        const config = await getSpinConfig();
        setPending(null);
        setAutoSpinConfig(config);
        setAutoSpinOpen(true);
      }
      return;
    }

    setPending(null);
  }, [user, location.pathname]);

  // Re-evaluate on route change
  useEffect(() => {
    void evaluate();
  }, [evaluate]);

  // Listen for explicit claim events to hide instantly + re-evaluate for next pending
  useEffect(() => {
    const onClaimed = () => { void evaluate(); };
    const onAssignmentsChanged = () => { void evaluate(); };
    const onTaskSubmitted = () => { void evaluate(); };
    const onSubmissionStoreChanged = () => { void evaluate(); };
    const onPendingProductChanged = () => { void evaluate(); };
    const onSpinGateOpen = () => { void evaluate(); };
    window.addEventListener('dm-event-claimed', onClaimed);
    window.addEventListener('dm-event-assignments-changed', onAssignmentsChanged);
    window.addEventListener('dm-task-submitted-for-events', onTaskSubmitted);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, onSubmissionStoreChanged);
    window.addEventListener(PENDING_PRODUCT_UPDATED_EVENT, onPendingProductChanged);
    window.addEventListener('dm-spin-gate-open', onSpinGateOpen);
    return () => {
      window.removeEventListener('dm-event-claimed', onClaimed);
      window.removeEventListener('dm-event-assignments-changed', onAssignmentsChanged);
      window.removeEventListener('dm-task-submitted-for-events', onTaskSubmitted);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, onSubmissionStoreChanged);
      window.removeEventListener(PENDING_PRODUCT_UPDATED_EVENT, onPendingProductChanged);
      window.removeEventListener('dm-spin-gate-open', onSpinGateOpen);
    };
  }, [evaluate]);

  // Realtime: react to assignment, claim, and submission changes for this user
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`event-popup-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_assignments',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'spin_assignments',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_claims',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'submissions',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'pending_products',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user, evaluate]);

  if (!user) return null;

  const goClaim = () => {
    setPending(null);
    navigate('/dashboard/daily-events');
  };

  return (
    <>
      {pending && (
        <Dialog
          open={pending !== null}
          onOpenChange={(open) => {
            if (!open) setPending(null);
          }}
        >
          <DialogContent className="text-center sm:max-w-md">
            <DialogHeader className="items-center">
              <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <CalendarCheck className="h-8 w-8 text-primary" />
              </div>
              <DialogTitle className="text-xl font-bold">{pending.title}</DialogTitle>
              <DialogDescription className="mt-2 text-base">{pending.description}</DialogDescription>
            </DialogHeader>
            <DialogFooter className="sm:justify-center">
              <Button onClick={goClaim} className="gap-2 px-8 font-bold">
                <CalendarCheck className="h-4 w-4" /> {pending.buttonLabel}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {autoSpinConfig && (
        <SpinWheelDialog
          open={autoSpinOpen}
          onOpenChange={setAutoSpinOpen}
          config={autoSpinConfig}
          userId={user.id}
          onClaim={refreshProfile}
        />
      )}
    </>
  );
}
