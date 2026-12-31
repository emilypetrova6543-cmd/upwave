import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { consumeSpinAssignment, getSpinAssignment, type SpinConfig, type SpinAssignment } from '@/lib/eventSettingsStore';
import { notifyEventClaimed } from '@/components/EventRewardPopup';

interface SpinWheelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: SpinConfig;
  userId: string;
  onClaim: () => void;
}

export default function SpinWheelDialog({ open, onOpenChange, config, userId, onClaim }: SpinWheelDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);
  const spinLockRef = useRef(false);
  const [assignment, setAssignment] = useState<SpinAssignment | null>(null);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ label: string; amount: number } | null>(null);
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  const segments = config.segments;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const loadAssignment = async () => {
      setAssignmentLoading(true);
      const activeAssignment = await getSpinAssignment(userId);
      if (!cancelled) {
        setAssignment(activeAssignment);
        setAssignmentLoading(false);
      }
    };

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
  }, [open, userId]);

  const drawWheel = useCallback((rotation: number, revealIndex: number | null) => {
    const canvas = canvasRef.current;
    if (!canvas || segments.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const center = size / 2;
    const radius = center - 10;
    const segmentAngle = (2 * Math.PI) / segments.length;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(rotation);

    segments.forEach((segment, index) => {
      const startAngle = index * segmentAngle;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, startAngle, startAngle + segmentAngle);
      ctx.closePath();
      ctx.fillStyle = segment.color;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.rotate(startAngle + segmentAngle / 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      if (revealIndex === index) {
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(segment.label, radius * 0.6, 5);
      } else {
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('?', radius * 0.6, 8);
      }
      ctx.restore();
    });

    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(center + radius + 5, center);
    ctx.lineTo(center + radius - 15, center - 10);
    ctx.lineTo(center + radius - 15, center + 10);
    ctx.closePath();
    ctx.fillStyle = '#1f2937';
    ctx.fill();
  }, [segments]);

  useEffect(() => {
    if (open) drawWheel(rotationRef.current, revealedIndex);
  }, [open, drawWheel, revealedIndex]);

  const handleSpin = async () => {
    if (spinLockRef.current || spinning) return;
    if (!assignment) {
      toast.error('No active Spin & Win assignment is available.');
      return;
    }

    spinLockRef.current = true;
    setSpinning(true);
    setResult(null);
    setRevealedIndex(null);

    const outcome = await consumeSpinAssignment();
    if (!outcome) {
      spinLockRef.current = false;
      setSpinning(false);
      const latestAssignment = await getSpinAssignment(userId);
      setAssignment(latestAssignment);
      toast.error('Spin & Win could not be completed. Please try again.');
      return;
    }

    const targetIndex = outcome.targetPosition - 1;
    if (targetIndex < 0 || targetIndex >= segments.length) {
      spinLockRef.current = false;
      setSpinning(false);
      setAssignment(null);
      toast.error('The configured wheel changed. Please contact support.');
      return;
    }

    setAssignment(null);
    const segmentAngle = (2 * Math.PI) / segments.length;
    const targetCenter = targetIndex * segmentAngle + segmentAngle / 2;
    const desiredRotation = ((2 * Math.PI - targetCenter) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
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
      drawWheel(currentRotation, progress === 1 ? targetIndex : null);

      if (progress < 1) {
        requestAnimationFrame(animate);
        return;
      }

      rotationRef.current = currentRotation;
      setRevealedIndex(targetIndex);
      const configuredSegment = segments[targetIndex];
      const label = outcome.rewardAmount === configuredSegment.amount
        ? configuredSegment.label
        : `$${outcome.rewardAmount.toFixed(2)}`;
      setResult({ label, amount: outcome.rewardAmount });
      setSpinning(false);
      spinLockRef.current = false;
      notifyEventClaimed('spin');
      if (outcome.won) toast.success(`You won $${outcome.rewardAmount.toFixed(2)}!`);
      else toast.error('Better luck next time!');
      onClaim();
    };

    requestAnimationFrame(animate);
  };

  const canSpin = Boolean(assignment) && !assignmentLoading && !spinning;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] rounded-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-center">🎰 Spin &amp; Win</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <canvas
            ref={canvasRef}
            width={260}
            height={260}
            onClick={() => { if (canSpin) void handleSpin(); }}
            className={`rounded-full ${canSpin ? 'cursor-pointer' : 'cursor-default'}`}
            title={canSpin ? 'Tap to spin' : undefined}
          />

          {assignmentLoading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
          {result && (
            <div className={`text-center font-bold text-lg ${result.amount > 0 ? 'text-green-500' : 'text-destructive'}`}>
              {result.amount > 0 ? `🎉 Congratulations! You won ${result.label}!` : '😢 Better luck next time!'}
            </div>
          )}
          {!assignmentLoading && !assignment && !result && (
            <p className="text-xs text-center text-muted-foreground">No active spin assignment. Ask an administrator to assign one.</p>
          )}

          <Button
            onClick={() => { void handleSpin(); }}
            disabled={!canSpin}
            size="lg"
            className="w-full font-bold text-base bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {spinning ? (
              <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Spinning...</>
            ) : assignmentLoading ? (
              <>Loading assignment...</>
            ) : assignment ? (
              <>🎰 SPIN THE WHEEL</>
            ) : (
              <>No Spins Available</>
            )}
          </Button>

          {!spinning && (result || (!assignmentLoading && !assignment)) && (
            <Button onClick={() => onOpenChange(false)} variant="outline" className="w-full">Close</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
