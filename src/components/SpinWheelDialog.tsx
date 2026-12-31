import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useBalance } from '@/context/BalanceContext';
import { invalidateProfileCache } from '@/lib/profileStore';
import { claimSpinAssignment, getActiveSpinAssignment, spinAssignedReward, type SpinConfig, type SpinAssignment } from '@/lib/eventSettingsStore';
import { notifyEventClaimed } from '@/lib/eventRewardEvents';

interface SpinWheelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: SpinConfig;
  userId: string;
  onClaim: () => void | Promise<void>;
}

export default function SpinWheelDialog({ open, onOpenChange, config, userId, onClaim }: SpinWheelDialogProps) {
  const { refreshBalance } = useBalance();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);
  const spinLockRef = useRef(false);
  const [assignment, setAssignment] = useState<SpinAssignment | null>(null);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentLoadError, setAssignmentLoadError] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [claimShortfall, setClaimShortfall] = useState<number | null>(null);
  const [result, setResult] = useState<{ label: string; amount: number } | null>(null);
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  const [revealedLabel, setRevealedLabel] = useState<string | null>(null);
  const segments = config.segments;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const loadAssignment = async () => {
      setAssignmentLoading(true);
      setAssignmentLoadError(false);
      try {
        const activeAssignment = await getActiveSpinAssignment(userId);
        if (cancelled) return;
        setAssignment(activeAssignment);
        if (activeAssignment?.spunAt && activeAssignment.spunTargetPosition !== null && activeAssignment.spunRewardAmount !== null) {
          setRevealedIndex(activeAssignment.spunTargetPosition - 1);
          setRevealedLabel(activeAssignment.spunSegmentLabel);
          setResult({
            label: activeAssignment.spunRewardAmount === 0
              ? 'Lose'
              : activeAssignment.spunRewardAmount === segments[activeAssignment.spunTargetPosition - 1]?.amount
                ? (activeAssignment.spunSegmentLabel || segments[activeAssignment.spunTargetPosition - 1]?.label || '')
                : `$${activeAssignment.spunRewardAmount.toFixed(2)}`,
            amount: activeAssignment.spunRewardAmount,
          });
          setClaimed(false);
        } else if (activeAssignment) {
          setResult(null);
          setRevealedIndex(null);
          setRevealedLabel(null);
          setClaimed(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load active Spin & Win assignment:', error);
          setAssignment(null);
          setAssignmentLoadError(true);
        }
      } finally {
        if (!cancelled) setAssignmentLoading(false);
      }
    };

    setResult(null);
    setRevealedIndex(null);
    setRevealedLabel(null);
    setClaimed(false);
    setClaimShortfall(null);
    void loadAssignment();

    const channel = supabase
      .channel(`spin-assignment-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'spin_assignments',
        filter: `user_id=eq.${userId}`,
      }, () => { void loadAssignment(); })
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [open, userId, segments]);

  const drawWheel = useCallback((rotation: number, revealIndex: number | null, revealLabel: string | null = null) => {
    const canvas = canvasRef.current;
    if (!canvas || segments.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const center = size / 2;
    const radius = center - 34;
    const segmentAngle = (2 * Math.PI) / segments.length;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(center, center);

    ctx.beginPath();
    ctx.arc(0, 0, radius + 20, 0, 2 * Math.PI);
    const rim = ctx.createLinearGradient(-center, -center, center, center);
    rim.addColorStop(0, '#f8fafc');
    rim.addColorStop(0.35, '#94a3b8');
    rim.addColorStop(0.7, '#e2e8f0');
    rim.addColorStop(1, '#64748b');
    ctx.fillStyle = rim;
    ctx.fill();

    ctx.rotate(rotation);
    segments.forEach((segment, index) => {
      const startAngle = index * segmentAngle;
      const middleAngle = startAngle + segmentAngle / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, startAngle, startAngle + segmentAngle);
      ctx.closePath();
      ctx.shadowColor = revealIndex === index ? segment.color : 'transparent';
      ctx.shadowBlur = revealIndex === index ? 20 : 0;
      ctx.fillStyle = segment.color;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.rotate(middleAngle);
      ctx.translate(radius * 0.59, 0);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 5;
      ctx.font = `bold ${Math.max(14, Math.min(24, 180 / segments.length))}px sans-serif`;
      ctx.fillText(revealIndex === index && revealLabel ? revealLabel : segment.label, 0, 0, radius * 0.42);
      ctx.restore();
    });
    ctx.restore();

    for (let light = 0; light < 20; light += 1) {
      const angle = (light / 20) * 2 * Math.PI - Math.PI / 2;
      const x = center + Math.cos(angle) * (radius + 19);
      const y = center + Math.sin(angle) * (radius + 19);
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff7cc';
      ctx.shadowColor = '#fde68a';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.beginPath();
    ctx.arc(center, center, 48, 0, 2 * Math.PI);
    const hub = ctx.createRadialGradient(center - 14, center - 14, 4, center, center, 48);
    hub.addColorStop(0, '#f8fafc');
    hub.addColorStop(0.45, '#94a3b8');
    hub.addColorStop(1, '#1e293b');
    ctx.fillStyle = hub;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(center, center, 16, 0, 2 * Math.PI);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(center, center - radius - 25);
    ctx.lineTo(center - 19, center - radius + 12);
    ctx.lineTo(center + 19, center - radius + 12);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.stroke();
  }, [segments]);

  useEffect(() => {
    if (open) drawWheel(rotationRef.current, revealedIndex, revealedLabel);
  }, [open, drawWheel, revealedIndex, revealedLabel]);

  const handleSpin = async () => {
    if (spinLockRef.current || spinning) return;
    if (!assignment || segments.length === 0) {
      toast.error('No active Spin & Win assignment is available.');
      return;
    }

    spinLockRef.current = true;
    setSpinning(true);
    setResult(null);
    setRevealedIndex(null);
    setRevealedLabel(null);

    const outcome = await spinAssignedReward();
    if (!outcome) {
      spinLockRef.current = false;
      setSpinning(false);
      toast.error('Spin & Win could not be completed. Please try again.');
      return;
    }

    const targetIndex = outcome.targetPosition - 1;
    if (targetIndex < 0 || targetIndex >= segments.length) {
      spinLockRef.current = false;
      setSpinning(false);
      setAssignment(prev => prev ? {
        ...prev,
        spunAt: new Date().toISOString(),
        spunTargetPosition: outcome.targetPosition,
        spunRewardAmount: outcome.rewardAmount,
        spunSegmentLabel: outcome.segmentLabel,
      } : prev);
      const label = outcome.rewardAmount === 0
        ? 'Lose'
        : `$${outcome.rewardAmount.toFixed(2)}`;
      setRevealedIndex(null);
      setRevealedLabel(label);
      setResult({ label, amount: outcome.rewardAmount });
      toast.warning('The wheel changed during your spin. Your saved reward is ready to claim.');
      return;
    }

    setAssignment(prev => prev ? {
      ...prev,
      spunAt: new Date().toISOString(),
      spunTargetPosition: outcome.targetPosition,
      spunRewardAmount: outcome.rewardAmount,
      spunSegmentLabel: outcome.segmentLabel,
    } : prev);
    const segmentAngle = (2 * Math.PI) / segments.length;
    const targetCenter = targetIndex * segmentAngle + segmentAngle / 2;
    const desiredRotation = ((-Math.PI / 2 - targetCenter) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const normalizedStart = ((rotationRef.current % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const alignmentDelta = (desiredRotation - normalizedStart + 2 * Math.PI) % (2 * Math.PI);
    const startRotation = rotationRef.current;
    const finalRotation = startRotation + (Math.PI * 8) + alignmentDelta;
    const startTime = performance.now();
    const duration = 4000;

    const animate = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentRotation = startRotation + (finalRotation - startRotation) * eased;
      const configuredSegment = segments[targetIndex];
      const label = outcome.rewardAmount === 0
        ? 'Lose'
        : outcome.rewardAmount === configuredSegment.amount
          ? (outcome.segmentLabel || configuredSegment.label)
          : `$${outcome.rewardAmount.toFixed(2)}`;
      drawWheel(currentRotation, progress === 1 ? targetIndex : null, progress === 1 ? label : null);

      if (progress < 1) {
        requestAnimationFrame(animate);
        return;
      }

      rotationRef.current = currentRotation;
      setRevealedIndex(targetIndex);
      setRevealedLabel(label);
      setResult({ label, amount: outcome.rewardAmount });
      setSpinning(false);
      spinLockRef.current = false;
    };

    requestAnimationFrame(animate);
  };

  const handleClaim = async () => {
    if (claiming || claimed || !assignment || !result) return;
    setClaiming(true);
    try {
      const claim = await claimSpinAssignment();
      if (!claim) {
        toast.error('Your spin is saved, but the reward could not be claimed. Please try again.');
        return;
      }

      setAssignment(null);
      setClaimed(true);
      setClaimShortfall(claim.shortfall);
      invalidateProfileCache(userId);
      let balanceRefreshed = true;
      try {
        await refreshBalance();
        await onClaim();
      } catch (error) {
        balanceRefreshed = false;
        console.error('Spin & Win was claimed but profile synchronization failed:', error);
      }
      notifyEventClaimed('spin');
      if (!balanceRefreshed) {
        toast.error('Your reward was claimed, but the balance display could not refresh. Reload the page to see the latest balance.');
      } else if (claim.shortfall > 0) {
        toast.error(`Reward claimed. Your balance is -$${claim.shortfall.toFixed(2)}. Top up your balance before submitting tasks.`);
      } else if (claim.won) {
        toast.success(`You claimed $${claim.rewardAmount.toFixed(2)}!`);
      } else {
        toast.success('Spin reward claimed.');
      }
    } catch (error) {
      console.error('Failed to finish Spin & Win claim synchronization:', error);
      toast.error('Your reward claim was saved, but your balance could not be refreshed. Please reload the page.');
    } finally {
      setClaiming(false);
    }
  };

  const canSpin = Boolean(assignment) && !result && !assignmentLoading && !spinning && !claiming && config.enabled && segments.length > 0;
  const canClaim = Boolean(assignment) && Boolean(result) && !claimed && !assignmentLoading && !spinning && !claiming;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[92vh] max-w-[640px] overflow-y-auto rounded-[2rem] border border-cyan-100/20 bg-[radial-gradient(ellipse_at_50%_42%,rgba(13,112,130,0.42),transparent_58%),linear-gradient(145deg,#071527,#0c2740_52%,#102136)] p-6 text-white shadow-[0_0_60px_rgba(6,182,212,0.2)] sm:p-8">
        <DialogHeader className="pr-10">
          <div className="flex items-start justify-between gap-3">
            <div className="text-left">
              <DialogTitle className="font-display text-2xl font-bold text-white sm:text-3xl">Spin &amp; Win</DialogTitle>
              <p className="mt-1 text-sm text-slate-300">Spin the wheel for a chance to win</p>
            </div>
            <div className="shrink-0 rounded-full border border-teal-400/70 bg-teal-400/10 px-3 py-2 text-xs font-semibold text-teal-300 shadow-[0_0_18px_rgba(45,212,191,0.2)]">
              {assignmentLoading ? 'Checking spin...' : assignmentLoadError ? 'Spin Status Unavailable' : claimed ? 'Reward Claimed' : result ? 'Reward Ready' : assignment ? '1 Spin Available' : 'No Spins Available'}
            </div>
          </div>
        </DialogHeader>
        <div className="flex flex-col items-center gap-5">
          <canvas
            ref={canvasRef}
            width={520}
            height={520}
            onClick={() => { if (canSpin) void handleSpin(); }}
            className={`aspect-square w-full max-w-[520px] drop-shadow-[0_0_24px_rgba(34,211,238,0.28)] ${canSpin ? 'cursor-pointer' : 'cursor-default'}`}
            title={canSpin ? 'Tap to spin' : undefined}
          />

          {assignmentLoading && <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />}
          {result && (
            <div aria-live="polite" className={`text-center text-lg font-bold ${result.amount > 0 ? 'text-teal-300' : 'text-rose-300'}`}>
              {result.amount > 0 ? `🎉 Congratulations! You won ${result.label}!` : '😢 Lose — better luck next time!'}
            </div>
          )}
          {!assignmentLoading && !assignment && !result && (
            <p className="text-center text-sm text-slate-300">No active spin assignment. Ask an administrator to assign one.</p>
          )}
          {assignmentLoadError && (
            <p role="alert" className="text-center text-sm text-rose-300">Spin status could not be checked. Close and reopen this dialog to try again.</p>
          )}
          {assignment && !result && !config.enabled && (
            <p role="alert" className="text-center text-sm text-amber-200">Spin &amp; Win is temporarily disabled. Your task submission will remain locked until this assignment can be claimed.</p>
          )}
          {claimShortfall !== null && claimShortfall > 0 && (
            <p role="alert" className="text-center text-sm font-semibold text-rose-300">
              Your balance is short by ${claimShortfall.toFixed(2)}. Top up your balance before submitting tasks.
            </p>
          )}

          <Button
            onClick={() => { if (canClaim) void handleClaim(); else if (canSpin) void handleSpin(); }}
            disabled={!canClaim && !canSpin}
            size="lg"
            className="h-16 w-full rounded-2xl border border-cyan-300/40 bg-gradient-to-r from-blue-800 via-blue-600 to-teal-400 text-lg font-bold text-white shadow-[0_0_28px_rgba(20,184,166,0.32)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {claiming ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Claiming reward...</>
            ) : spinning ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Spinning...</>
            ) : assignmentLoading ? (
              <>Loading assignment...</>
            ) : assignmentLoadError ? (
              <>Unable to check assignment</>
            ) : canClaim ? (
              <>Claim Reward</>
            ) : claimed ? (
              <>Reward Claimed</>
            ) : assignment && !config.enabled ? (
              <>Spin &amp; Win Disabled</>
            ) : assignment ? (
              <>Spin</>
            ) : (
              <>No Spins Available</>
            )}
          </Button>
          <p className="text-center text-sm text-slate-400">
            {result && !claimed
              ? 'Your reward is ready. Click Claim Reward to continue.'
              : 'Tap to spin • Your assigned reward applies'}
          </p>

          {!spinning && (result || (!assignmentLoading && !assignment)) && (
            <Button onClick={() => onOpenChange(false)} variant="outline" className="w-full border-white/20 bg-white/5 text-white hover:bg-white/10">
              Close
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
