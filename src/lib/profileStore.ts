import { supabase } from '@/integrations/supabase/client';
import type { MembershipLevel } from '@/types/membership';
import type { Database } from '@/integrations/supabase/types';
import { SUPER_ADMIN_LOGIN_EMAIL } from '@/lib/userStore';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

const ADMIN_PROFILE_UPDATE_FIELDS: (keyof ProfileUpdate)[] = [
  'avatar_url',
  'balance',
  'credit_score',
  'email',
  'is_training',
  'location',
  'membership',
  'negative_cleared',
  'on_hold_balance',
  'name',
  'phone',
  'referral_commission_enabled',
  'referred_by',
  'role',
  'status',
  'today_earnings',
  'transaction_password',
  'username',
];

// In-memory profile cache with 5-second TTL to avoid redundant DB calls
const _profileCache = new Map<string, { data: ProfileData; ts: number }>();
const PROFILE_CACHE_TTL = 5000; // 5 seconds

function getCachedProfile(userId: string): ProfileData | null {
  const entry = _profileCache.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.ts > PROFILE_CACHE_TTL) {
    _profileCache.delete(userId);
    return null;
  }
  return entry.data;
}

function setCachedProfile(userId: string, data: ProfileData) {
  _profileCache.set(userId, { data, ts: Date.now() });
}

export function invalidateProfileCache(userId?: string) {
  if (userId) _profileCache.delete(userId);
  else _profileCache.clear();
}

export interface ProfileData {
  id: string;
  user_id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  membership: MembershipLevel;
  balance: number;
  credit_score: number;
  referred_by: string;
  invitation_code: string;
  location: string;
  status: 'active' | 'suspended';
  transaction_password: string;
  avatar_url: string;
  is_training: boolean;
  joined_at: string;
  on_hold_balance: number;
  negative_cleared: boolean;
  role: string;
  referral_commission_enabled?: boolean;
  today_earnings: number;
}

export interface AdminFundsAdjustmentResult {
  balance: number;
  on_hold_balance: number;
  negative_cleared: boolean;
  applied_to_negative: number;
  moved_to_on_hold: number;
}

export function isRegularUserProfile(profile: Pick<ProfileData, 'role' | 'email' | 'is_training' | 'status'>): boolean {
  const role = String(profile.role ?? '').trim().toLowerCase();
  const email = String(profile.email ?? '').trim().toLowerCase();
  if (role === 'admin' || role === 'super_admin' || email === SUPER_ADMIN_LOGIN_EMAIL) return false;
  return role === 'user'
    && !profile.is_training
    && String(profile.status) !== 'virtual';
}

// Fetch all profiles from Supabase
export async function fetchAllProfiles(): Promise<ProfileData[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('joined_at', { ascending: false });

  if (error) {
    console.error('Error fetching profiles:', error);
    throw error;
  }

  const profiles = (data ?? []).map(p => ({
    id: p.id,
    user_id: p.user_id,
    name: p.name,
    username: p.username,
    email: p.email,
    phone: p.phone || '',
    membership: p.membership as MembershipLevel,
    balance: Number(p.balance),
    credit_score: p.credit_score,
    referred_by: p.referred_by || '',
    invitation_code: p.invitation_code,
    location: p.location || '',
    status: p.status as 'active' | 'suspended',
    transaction_password: p.transaction_password,
    avatar_url: p.avatar_url || '',
    is_training: p.is_training,
    joined_at: p.joined_at,
    on_hold_balance: Number(p.on_hold_balance ?? 0),
    negative_cleared: !!p.negative_cleared,
    role: (p as any).role || 'user',
    referral_commission_enabled: !!(p as any).referral_commission_enabled,
    today_earnings: Number((p as any).today_earnings ?? 0),
  }));

  return profiles;
}

// Fetch a single profile by user_id
export async function fetchProfile(userId: string, skipCache = false): Promise<ProfileData | null> {
  if (!skipCache) {
    const cached = getCachedProfile(userId);
    if (cached) return cached;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error || !data) return null;

  const profile: ProfileData = {
    id: data.id,
    user_id: data.user_id,
    name: data.name,
    username: data.username,
    email: data.email,
    phone: data.phone || '',
    membership: data.membership as MembershipLevel,
    balance: Number(data.balance),
    credit_score: data.credit_score,
    referred_by: data.referred_by || '',
    invitation_code: data.invitation_code,
    location: data.location || '',
    status: data.status as 'active' | 'suspended',
    transaction_password: data.transaction_password,
    avatar_url: data.avatar_url || '',
    is_training: data.is_training,
    joined_at: data.joined_at,
    on_hold_balance: Number(data.on_hold_balance ?? 0),
    negative_cleared: !!data.negative_cleared,
    role: (data as any).role || 'user',
    referral_commission_enabled: !!(data as any).referral_commission_enabled,
    today_earnings: Number((data as any).today_earnings ?? 0),
  };

  setCachedProfile(userId, profile);
  return profile;
}

// Update a profile in Supabase (client-side - works for own profile only due to RLS)
export async function updateProfile(userId: string, updates: Partial<ProfileData>): Promise<boolean> {
  invalidateProfileCache(userId);
  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('user_id', userId);

  if (error) {
    console.error('Error updating profile:', error);
    return false;
  }
  invalidateProfileCache(userId);
  return true;
}

// Prefer the admin Edge Function; protected profile RLS is the direct-write fallback.
async function updateAdminProfileDirectly(userId: string, updates: Record<string, unknown>): Promise<boolean> {
  if (Object.prototype.hasOwnProperty.call(updates, 'email')) {
    console.error('Direct profile fallback skipped because email changes must also update Supabase Auth:', { userId });
    return false;
  }

  const allowedFields = new Set<string>(ADMIN_PROFILE_UPDATE_FIELDS);
  const directUpdates = Object.fromEntries(
    Object.entries(updates).filter(([field]) => allowedFields.has(field)),
  ) as ProfileUpdate;
  if (Object.keys(directUpdates).length === 0) return false;

  const { data, error } = await supabase
    .from('profiles')
    .update(directUpdates)
    .eq('user_id', userId)
    .select('user_id')
    .maybeSingle();

  if (error || !data) {
    console.error('Direct admin profile fallback failed:', {
      userId,
      message: error?.message || 'No profile row was updated',
      error,
    });
    return false;
  }

  invalidateProfileCache(userId);
  return true;
}

export async function adminUpdateProfile(userId: string, updates: Record<string, unknown>): Promise<boolean> {
  invalidateProfileCache(userId);
  let data: { success?: boolean; error?: string } | null = null;
  let error: { message: string; context?: unknown } | null = null;

  try {
    const response = await supabase.functions.invoke('admin-update-profile', {
      body: { userId, updates },
    });
    data = response.data;
    error = response.error;
  } catch (invokeError) {
    console.error('Admin profile Edge Function could not be reached; trying direct RLS update:', {
      userId,
      error: invokeError,
    });
    return updateAdminProfileDirectly(userId, updates);
  }

  if (error) {
    const context = error.context;
    const responseText = context instanceof Response
      ? await context.clone().text()
      : undefined;
    console.error('Admin profile Edge Function failed; trying direct RLS update:', {
      userId,
      message: error.message,
      status: context instanceof Response ? context.status : undefined,
      response: responseText ?? context,
      result: data,
    });
  } else if (data?.success) {
    invalidateProfileCache(userId);
    return true;
  } else {
    console.error('Admin profile update rejected:', {
      userId,
      error: data?.error || 'The server returned success=false without an error message',
      response: data,
    });
  }
  return updateAdminProfileDirectly(userId, updates);
}

// Update balance directly in Supabase
export async function updateBalance(userId: string, newBalance: number): Promise<boolean> {
  const { error } = await supabase
    .from('profiles')
    .update({ balance: newBalance })
    .eq('user_id', userId);

  if (error) {
    console.error('Error updating balance:', error);
    return false;
  }
  return true;
}

export async function clearNegativeBalance(userId: string): Promise<boolean> {
  const profile = await fetchProfile(userId, true);
  if (!profile) return false;
  if (profile.balance >= 0) return true;

  return adminUpdateProfile(userId, {
    balance: profile.on_hold_balance,
    on_hold_balance: 0,
    negative_cleared: true,
  });
}

export async function applyAdminFundsAdjustment(
  userId: string,
  amount: number,
  mode: 'add' | 'deduct'
): Promise<AdminFundsAdjustmentResult | null> {
  const profile = await fetchProfile(userId, true);
  if (!profile || !Number.isFinite(amount) || amount <= 0) return null;

  let updates: Record<string, unknown>;
  let result: AdminFundsAdjustmentResult;

  if (mode === 'deduct') {
    const nextBalance = profile.balance - amount;
    updates = {
      balance: nextBalance,
      negative_cleared: nextBalance < 0 ? false : profile.negative_cleared,
    };
    result = {
      balance: nextBalance,
      on_hold_balance: profile.on_hold_balance,
      negative_cleared: nextBalance < 0 ? false : profile.negative_cleared,
      applied_to_negative: 0,
      moved_to_on_hold: 0,
    };
  } else if (profile.balance < 0) {
    const negativeAmount = Math.abs(profile.balance);

    if (amount < negativeAmount) {
      const nextBalance = profile.balance + amount;
      updates = { balance: nextBalance, negative_cleared: false };
      result = {
        balance: nextBalance,
        on_hold_balance: profile.on_hold_balance,
        negative_cleared: false,
        applied_to_negative: amount,
        moved_to_on_hold: 0,
      };
    } else {
      const remainder = amount - negativeAmount;
      const nextOnHold = profile.on_hold_balance + remainder;
      updates = { balance: 0, on_hold_balance: nextOnHold, negative_cleared: true };
      result = {
        balance: 0,
        on_hold_balance: nextOnHold,
        negative_cleared: true,
        applied_to_negative: negativeAmount,
        moved_to_on_hold: remainder,
      };
    }
  } else {
    const nextBalance = profile.balance + amount;
    updates = { balance: nextBalance };
    result = {
      balance: nextBalance,
      on_hold_balance: profile.on_hold_balance,
      negative_cleared: profile.negative_cleared,
      applied_to_negative: 0,
      moved_to_on_hold: 0,
    };
  }

  // Use privileged backend to bypass RLS
  const success = await adminUpdateProfile(userId, updates);
  if (!success) return null;

  return result;
}

export async function holdFundsForTask(userId: string, amount: number): Promise<boolean> {
  const profile = await fetchProfile(userId);
  if (!profile || amount <= 0) return false;

  return updateProfile(userId, {
    balance: profile.balance - amount,
    on_hold_balance: profile.on_hold_balance + amount,
    negative_cleared: false,
  });
}

export async function releaseOnHoldFundsToBalance(userId: string, profitAmount: number): Promise<boolean> {
  const profile = await fetchProfile(userId);
  if (!profile) return false;

  return updateProfile(userId, {
    balance: Math.max(profile.balance, 0) + profile.on_hold_balance + profitAmount,
    on_hold_balance: 0,
    negative_cleared: false,
  });
}

// Add to balance (atomic-like via fetch + update)
export async function addToBalance(userId: string, amount: number): Promise<boolean> {
  const profile = await fetchProfile(userId);
  if (!profile) return false;
  return updateBalance(userId, profile.balance + amount);
}

// Deduct from balance
export async function deductFromBalance(userId: string, amount: number): Promise<boolean> {
  const profile = await fetchProfile(userId);
  if (!profile) return false;
  return updateBalance(userId, profile.balance - amount);
}

// Get balance
export async function getBalance(userId: string): Promise<number> {
  const profile = await fetchProfile(userId);
  return profile?.balance ?? 0;
}

// Resolve referrer by invitation code
export async function resolveReferrerCloud(code: string): Promise<string | null> {
  if (!code) return null;
  const { data } = await supabase
    .from('profiles')
    .select('name')
    .eq('invitation_code', code)
    .single();
  return data?.name || null;
}

// Credit referrer commission (only if submitter has referral_commission_enabled)
export async function creditReferrerCloud(referralCode: string, profitAmount: number, submitterUserId?: string): Promise<void> {
  if (!referralCode || profitAmount <= 0) return;

  const { data, error } = await supabase.functions.invoke('apply-referral-commission', {
    body: {
      submitterUserId,
      referralCode,
      profitAmount,
    },
  });

  if (error || data?.success === false) {
    console.error('Error crediting referral commission:', error || data?.error);
  }
}
