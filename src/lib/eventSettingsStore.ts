import { supabase } from '@/integrations/supabase/client';

export interface SpinSegment {
  label: string;
  amount: number;
  color: string;
}

export interface MagicBoxTier {
  name: string;
  amount: number;
  color: string;
  icon: string;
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

export interface MagicBoxConfig {
  enabled: boolean;
  tiers: MagicBoxTier[];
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

const DEFAULT_MAGIC_BOX: MagicBoxConfig = {
  enabled: false,
  tiers: [
    { name: 'Bronze', amount: 0.5, color: '#cd7f32', icon: '🥉' },
    { name: 'Silver', amount: 1.5, color: '#c0c0c0', icon: '🥈' },
    { name: 'Gold', amount: 3, color: '#ffd700', icon: '🥇' },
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

export async function getMagicBoxConfig(): Promise<MagicBoxConfig> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'magic_box_config').single();
  if (data?.value) return data.value as unknown as MagicBoxConfig;
  return DEFAULT_MAGIC_BOX;
}

export async function saveMagicBoxConfig(config: MagicBoxConfig) {
  const { error } = await supabase.from('platform_settings').upsert({ key: 'magic_box_config', value: config as any, updated_at: new Date().toISOString() });
  if (error) console.error('Failed to save magic box config:', error);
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

export type SpinForcedMode = 'random' | 'force_win' | 'force_lose';

export interface SpinAssignment {
  submissionPosition: number | null;
  forcedMode: SpinForcedMode;
  targetPosition: number | null;
  customWinAmount: number | null;
}

export interface ConsumedSpinResult {
  targetPosition: number;
  rewardAmount: number;
  segmentLabel: string;
  won: boolean;
}

export interface UnclaimedAssignedEvent {
  type: 'checkin' | 'spin' | 'magic_box';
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
    .eq('user_id', userId);
  if (assignmentError) {
    console.error('Failed to load assigned events:', assignmentError);
    return [];
  }

  const results: UnclaimedAssignedEvent[] = [];
  for (const a of assignments ?? []) {
    const type = a.event_type as 'checkin' | 'spin' | 'magic_box';
    if (type === 'spin') continue;
    let intervalHours = 24;
    let enabled = false;
    if (type === 'checkin') {
      const cfg = await getCheckInConfig();
      enabled = cfg.enabled; intervalHours = cfg.intervalHours;
    } else {
      const cfg = await getMagicBoxConfig();
      enabled = cfg.enabled;
    }
    if (!enabled) continue;
    const claimable = await canClaimEvent(userId, type, intervalHours);
    if (!claimable) continue;
    results.push({ type, position: a.event_position ?? null });
  }

  const spinConfig = await getSpinConfig();
  if (spinConfig.enabled) {
    const { data: spinAssignment, error: spinError } = await supabase
      .from('spin_assignments')
      .select('submission_position')
      .eq('user_id', userId)
      .eq('consumed', false)
      .maybeSingle();
    if (spinError) {
      console.error('Failed to load active Spin & Win assignment:', spinError);
    } else if (spinAssignment?.submission_position != null) {
      results.push({ type: 'spin', position: spinAssignment.submission_position });
    }
  }

  return results;
}

export async function getSpinAssignment(userId: string): Promise<SpinAssignment | null> {
  const { data, error } = await supabase
    .from('spin_assignments')
    .select('submission_position, forced_mode, target_position, custom_win_amount')
    .eq('user_id', userId)
    .eq('consumed', false)
    .maybeSingle();

  if (error) {
    console.error('Failed to load active Spin & Win assignment:', error);
    return null;
  }
  if (!data) return null;

  return {
    submissionPosition: data.submission_position,
    forcedMode: data.forced_mode as SpinForcedMode,
    targetPosition: data.target_position,
    customWinAmount: data.custom_win_amount === null ? null : Number(data.custom_win_amount),
  };
}

export async function consumeSpinAssignment(): Promise<ConsumedSpinResult | null> {
  const { data, error } = await supabase.rpc('consume_spin_assignment');
  if (error) {
    console.error('Failed to consume Spin & Win assignment:', error);
    return null;
  }

  const result = data?.[0];
  if (!result) {
    console.error('Spin & Win consume RPC returned no result');
    return null;
  }

  return {
    targetPosition: result.target_position,
    rewardAmount: Number(result.reward_amount),
    segmentLabel: result.segment_label,
    won: result.won,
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
