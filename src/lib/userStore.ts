import { supabase } from '@/integrations/supabase/client';

export const SUPER_ADMIN_LOGIN_EMAIL = 'admin@upwave.com';
const BONUS_SETTINGS_KEY = 'dm_registration_bonus';

export interface RegistrationBonusSettings {
  enabled: boolean;
  amount: number;
}

// Registration bonus settings
export function getRegistrationBonus(): RegistrationBonusSettings {
  try {
    const saved = localStorage.getItem(BONUS_SETTINGS_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return { enabled: true, amount: 10 };
}

export function saveRegistrationBonus(settings: RegistrationBonusSettings): void {
  localStorage.setItem(BONUS_SETTINGS_KEY, JSON.stringify(settings));
}

// Protect Super Admin by role or canonical auth email; IDs come from Supabase profiles.
export function isSuperAdmin(_userId: string, email?: string | null, role?: unknown): boolean {
  return role === 'super_admin' || email?.trim().toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL;
}

// ─── Deposit Wallet Addresses ───
const WALLET_ADDRESSES_KEY = 'dm_wallet_addresses';

export interface DepositWalletAddresses {
  btc: string;
  eth: string;
  usdt_trc: string;
  usdt_erc: string;
  bnb: string;
}

const emptyWalletAddresses: DepositWalletAddresses = {
  btc: '',
  eth: '',
  usdt_trc: '',
  usdt_erc: '',
  bnb: '',
};

export function getWalletAddresses(): DepositWalletAddresses {
  try {
    const data = localStorage.getItem(WALLET_ADDRESSES_KEY);
    return data ? { ...emptyWalletAddresses, ...JSON.parse(data) } : { ...emptyWalletAddresses };
  } catch { return { ...emptyWalletAddresses }; }
}

export async function saveWalletAddresses(addresses: DepositWalletAddresses) {
  // Persist exactly what admin entered — no merging with defaults.
  const clean: DepositWalletAddresses = {
    btc: (addresses.btc || '').trim(),
    eth: (addresses.eth || '').trim(),
    usdt_trc: (addresses.usdt_trc || '').trim(),
    usdt_erc: (addresses.usdt_erc || '').trim(),
    bnb: (addresses.bnb || '').trim(),
  };
  const { error } = await supabase.from('platform_settings').upsert(
    { key: 'wallet_addresses', value: clean as any, updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (error) throw error;
  // Only cache to localStorage AFTER successful DB write so a failed save can't poison the cache.
  localStorage.setItem(WALLET_ADDRESSES_KEY, JSON.stringify(clean));
}

export async function loadWalletAddresses(): Promise<DepositWalletAddresses> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', 'wallet_addresses')
    .maybeSingle();
  if (error) throw error;
  if (data?.value && typeof data.value === 'object') {
    // DB is the single source of truth — replace cache exactly, no defaults merged in.
    const fresh: DepositWalletAddresses = { ...emptyWalletAddresses, ...(data.value as any) };
    localStorage.setItem(WALLET_ADDRESSES_KEY, JSON.stringify(fresh));
    return fresh;
  }
  // No row in DB yet — return empty so admin must set them. Never auto-write demo addresses.
  localStorage.setItem(WALLET_ADDRESSES_KEY, JSON.stringify(emptyWalletAddresses));
  return { ...emptyWalletAddresses };
}

// ─── WhatsApp Number ───
const WHATSAPP_KEY = 'dm_whatsapp_number';

export function getWhatsAppNumber(): string {
  return localStorage.getItem(WHATSAPP_KEY) || '';
}

export async function saveWhatsAppNumber(number: string) {
  const clean = number.trim();
  const { error } = await supabase.from('platform_settings').upsert(
    { key: 'whatsapp_number', value: JSON.stringify(clean), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (error) throw error;
  localStorage.setItem(WHATSAPP_KEY, clean);
}

export async function loadWhatsAppNumber(): Promise<string> {
  const { data, error } = await supabase.from('platform_settings').select('value').eq('key', 'whatsapp_number').maybeSingle();
  if (error) throw error;
  const val = data?.value ? (typeof data.value === 'string' ? data.value : JSON.stringify(data.value)).replace(/^"|"$/g, '') : '';
  localStorage.setItem(WHATSAPP_KEY, val);
  return val;
}

const TELEGRAM_KEY = 'dm_telegram_username';

export function getTelegramUsername(): string {
  return localStorage.getItem(TELEGRAM_KEY) || '';
}

export async function saveTelegramUsername(username: string) {
  const clean = username.trim();
  const { error } = await supabase.from('platform_settings').upsert(
    { key: 'telegram_username', value: JSON.stringify(clean), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (error) throw error;
  localStorage.setItem(TELEGRAM_KEY, clean);
}

export async function loadTelegramUsername(): Promise<string> {
  const { data, error } = await supabase.from('platform_settings').select('value').eq('key', 'telegram_username').maybeSingle();
  if (error) throw error;
  const val = data?.value ? (typeof data.value === 'string' ? data.value : JSON.stringify(data.value)).replace(/^"|"$/g, '') : '';
  localStorage.setItem(TELEGRAM_KEY, val);
  return val;
}

