import { supabase } from '@/integrations/supabase/client';

const ROLE_LOOKUP_TIMEOUT_MS = 4000;

export function isAdminRole(role: unknown): boolean {
  return role === 'admin' || role === 'super_admin';
}

function getProfileRole(role: unknown): 'admin' | 'super_admin' | 'user' {
  if (role === 'super_admin') return 'super_admin';
  return isAdminRole(role) ? 'admin' : 'user';
}

function isMissingRoleTable(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST205'
    || error.code === '42P01'
    || (error.message?.toLowerCase().includes('user_roles') === true
      && error.message.toLowerCase().includes('not found'));
}

/** Reconcile protected roles with the profile role used by older deployments. */
export async function fetchAccountRole(userId: string, profileRole?: unknown): Promise<'admin' | 'super_admin' | 'user'> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const { data, error } = await Promise.race([
      supabase.from('user_roles')
        .select('role').eq('user_id', userId).in('role', ['admin', 'super_admin']).limit(1).maybeSingle(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Account role lookup timed out')), ROLE_LOOKUP_TIMEOUT_MS);
      }),
    ]);

    if (error) {
      if (isMissingRoleTable(error)) return getProfileRole(profileRole);
      throw error;
    }

    if (data?.role === 'super_admin' || profileRole === 'super_admin') return 'super_admin';
    return isAdminRole(data?.role) || isAdminRole(profileRole) ? 'admin' : 'user';
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && isMissingRoleTable(error)) {
      return getProfileRole(profileRole);
    }
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}