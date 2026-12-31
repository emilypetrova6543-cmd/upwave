import { supabase } from '@/integrations/supabase/client';

export interface SpinSegment {
  label: string;
  amount: number;
  color: string;
}

export interface CheckInConfig {
  enabled: boolean;
  intervalHours: number;
  reward: number;
}

export interface SpinConfig {
  enabled: boolean;
  segments: SpinSegment[];
}

const DEFAULT_CHECKIN: CheckInConfig = {
  enabled: false,
  intervalHours: 24,
  reward: 1,
};

const DEFAULT_SPIN: SpinConfig = {
  enabled: false,
  segments: [
    { label: '$0.50', amount: 0.5, color: '#f59e0b' },
    { label: '$1', amount: 1, color: '#10b981' },
    { label: 'Lose', amount: 0, color: '#ef4444' },
    { label: '$2', amount: 2, color: '#8b5cf6' },
    { label: '$0.25', amount: 0.25, color: '#3b82f6' },
    { label: 'Lose', amount: 0, color: '#ef4444' },
  ],
};

export async function getCheckInConfig(): Promise<CheckInConfig> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'checkin_config').single();
  if (data?.value) return data.value as unknown as CheckInConfig;
  return DEFAULT_CHECKIN;
}

export async function saveCheckInConfig(config: CheckInConfig) {
  const { error } = await supabase.from('platform_settings').upsert({ key: 'checkin_config', value: config as any, updated_at: new Date().toISOString() });
  if (error) console.error('Failed to save checkin config:', error);
}

export async function getSpinConfig(): Promise<SpinConfig> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'spin_config').single();
  if (data?.value) return data.value as unknown as SpinConfig;
  return DEFAULT_SPIN;
}

export async function saveSpinConfig(config: SpinConfig) {
  const { error } = await supabase.from('platform_settings').upsert({ key: 'spin_config', value: config as any, updated_at: new Date().toISOString() });
  if (error) console.error('Failed to save spin config:', error);
}

// Check if user can claim an event
export async function canClaimEvent(userId: string, eventType: string, intervalHours: number): Promise<boolean> {
  const { data } = await supabase
    .from('event_claims')
    .select('claimed_at')
    .eq('user_id', userId)
    .eq('event_type', eventType)
    .order('claimed_at', { ascending: false })
    .limit(1);

  if (!data || data.length === 0) return true;

  const lastClaim = new Date(data[0].claimed_at);
  const now = new Date();
  const diffMs = now.getTime() - lastClaim.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  return diffHours >= intervalHours;
}

export interface SpinAssignment {
  submissionPosition: number | null;
  targetPosition: number | null;
  customRewardAmount: number | null;
  spunAt: string | null;
  spunTargetPosition: number | null;
  spunRewardAmount: number | null;
  spunSegmentLabel: string | null;
}

export interface SpinOutcome {
  targetPosition: number;
  rewardAmount: number;
  segmentLabel: string;
  won: boolean;
}

export interface SpinClaimResult extends SpinOutcome {
  balance: number;
  onHoldBalance: number;
  shortfall: number;
}

export interface SpinSubmissionGate {
  assignment: SpinAssignment | null;
  submissionPosition: number;
  blocked: boolean;
}

export interface UnclaimedAssignedEvent {
  type: 'checkin' | 'spin';
  position: number | null;
}

/**
 * Returns the list of events assigned to the user that are still unclaimed
 * (within their claim interval). Includes the admin-set position when present.
 * Used by TaskSubmission to gate task starts on a specific product position.
 */
export async function getUnclaimedAssignedEvents(userId: string): Promise<UnclaimedAssignedEvent[]> {
  const { data: assignments, error: assignmentError } = await supabase
    .from('event_assignments')
    .select('event_type, event_position')
    .eq('user_id', userId)
    .eq('event_type', 'checkin');
  if (assignmentError) {
    console.error('Failed to load assigned events:', assignmentError);
    return [];
  }

  const results: UnclaimedAssignedEvent[] = [];
  for (const a of assignments ?? []) {
    const type = 'checkin' as const;
    const cfg = await getCheckInConfig();
    if (!cfg.enabled) continue;
    const claimable = await canClaimEvent(userId, type, cfg.intervalHours);
    if (!claimable) continue;
    results.push({ type, position: a.event_position ?? null });
  }

  try {
    const spinAssignment = await getActiveSpinAssignment(userId);
    if (spinAssignment?.submissionPosition != null) {
      results.push({ type: 'spin', position: spinAssignment.submissionPosition });
    }
  } catch (error) {
    console.error('Failed to load active Spin & Win assignment:', error);
  }

  return results;
}

export async function getActiveSpinAssignment(userId: string): Promise<SpinAssignment | null> {
  const { data, error } = await supabase
    .from('spin_assignments')
    .select('submission_position, target_position, custom_reward_amount, spun_at, spun_target_position, spun_reward_amount, spun_segment_label')
    .eq('user_id', userId)
    .eq('consumed', false)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    submissionPosition: data.submission_position,
    targetPosition: data.target_position,
    customRewardAmount: data.custom_reward_amount === null ? null : Number(data.custom_reward_amount),
    spunAt: data.spun_at,
    spunTargetPosition: data.spun_target_position,
    spunRewardAmount: data.spun_reward_amount === null ? null : Number(data.spun_reward_amount),
    spunSegmentLabel: data.spun_segment_label,
  };
}

export async function getSpinAssignment(userId: string): Promise<SpinAssignment | null> {
  try {
    return await getActiveSpinAssignment(userId);
  } catch (error) {
    console.error('Failed to load active Spin & Win assignment:', error);
    return null;
  }
}

export async function checkSpinSubmissionGate(userId: string): Promise<SpinSubmissionGate> {
  const [assignment, submissions] = await Promise.all([
    getActiveSpinAssignment(userId),
    supabase
      .from('submissions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
  ]);
  if (submissions.error) throw submissions.error;

  const submissionPosition = (submissions.count ?? 0) + 1;
  return {
    assignment,
    submissionPosition,
    blocked: assignment?.submissionPosition != null
      && assignment.submissionPosition <= submissionPosition,
  };
}

function mapSpinOutcome(result: {
  target_position: number;
  reward_amount: number;
  segment_label: string;
  won: boolean;
}): SpinOutcome {
  return {
    targetPosition: result.target_position,
    rewardAmount: Number(result.reward_amount),
    segmentLabel: result.segment_label,
    won: result.won,
  };
}

export async function spinAssignedReward(): Promise<SpinOutcome | null> {
  const { data, error } = await supabase.rpc('spin_spin_assignment');
  if (error) {
    console.error('Failed to spin assigned Spin & Win reward:', error);
    return null;
  }

  const result = data?.[0];
  if (!result) {
    console.error('Spin & Win spin RPC returned no result');
    return null;
  }

  return mapSpinOutcome(result);
}

export async function claimSpinAssignment(): Promise<SpinClaimResult | null> {
  const { data, error } = await supabase.rpc('claim_spin_assignment');
  if (error) {
    console.error('Failed to claim Spin & Win reward:', error);
    return null;
  }

  const result = data?.[0];
  if (!result) {
    console.error('Spin & Win claim RPC returned no result');
    return null;
  }

  return {
    ...mapSpinOutcome(result),
    balance: Number(result.balance),
    onHoldBalance: Number(result.on_hold_balance),
    shortfall: Number(result.shortfall),
  };
}

export async function recordClaim(userId: string, eventType: string, rewardAmount: number) {
  await supabase.from('event_claims').insert({ user_id: userId, event_type: eventType, reward_amount: rewardAmount });
}

export async function creditUserBalance(userId: string, amount: number) {
  if (amount <= 0) return;
  const { data: profile } = await supabase.from('profiles').select('balance').eq('user_id', userId).single();
  if (!profile) return;
  const newBalance = (profile.balance ?? 0) + amount;
  await supabase.from('profiles').update({ balance: newBalance }).eq('user_id', userId);
}
