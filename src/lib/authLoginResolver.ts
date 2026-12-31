import { supabase } from '@/integrations/supabase/client';

export interface ResolvedLoginTarget {
  email: string;
  profile: {
    user_id: string;
    name: string;
    username: string;
    email: string;
    role: string | null;
    membership: string | null;
    joined_at: string | null;
    avatar_url: string | null;
    status: string | null;
  } | null;
}

/**
 * Resolves an identifier (username or email) to the real Supabase Auth email.
 * Runs edge function and direct profile query in parallel for speed.
 */
export async function resolveLoginTarget(identifier: string): Promise<ResolvedLoginTarget | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;

  // If it's an email, race profile lookup AND edge function (edge function resolves
  // the actual auth email which may differ from profiles.email).
  if (trimmed.includes('@')) {
    const directQuery = supabase
      .from('profiles')
      .select('user_id, name, username, email, role, membership, joined_at, avatar_url, status')
      .ilike('email', trimmed)
      .maybeSingle()
      .then(({ data }) => data);

    const edgeQuery = supabase.functions
      .invoke('resolve-login-identifier', { body: { identifier: trimmed } })
      .then(({ data, error }) => {
        if (error || !data?.email) return null;
        return data as { email: string; profile: any };
      })
      .catch(() => null);

    try {
      const [directResult, edgeResult] = await Promise.all([
        Promise.race([directQuery, new Promise<null>((r) => setTimeout(() => r(null), 1500))]),
        Promise.race([edgeQuery, new Promise<null>((r) => setTimeout(() => r(null), 1800))]),
      ]);

      // Prefer edge function (returns real auth email)
      if (edgeResult?.email) {
        return { email: edgeResult.email, profile: edgeResult.profile ?? directResult ?? null };
      }
      if (directResult?.email) {
        return { email: directResult.email, profile: directResult };
      }
    } catch { /* ignore */ }
    return { email: trimmed, profile: null };
  }

  // Username login: race edge function vs direct profile query
  const directQuery = supabase
    .from('profiles')
    .select('user_id, name, username, email, role, membership, joined_at, avatar_url, status')
    .ilike('username', trimmed)
    .maybeSingle()
    .then(({ data }) => data);

  const edgeQuery = supabase.functions
    .invoke('resolve-login-identifier', { body: { identifier: trimmed } })
    .then(({ data, error }) => {
      if (error || !data?.email) return null;
      return data as { email: string; profile: any };
    })
    .catch(() => null);

  // Use Promise.any-like: first successful result wins
  try {
    const [directResult, edgeResult] = await Promise.all([
      Promise.race([directQuery, new Promise<null>((r) => setTimeout(() => r(null), 1500))]),
      Promise.race([edgeQuery, new Promise<null>((r) => setTimeout(() => r(null), 1800))]),
    ]);

    // Prefer edge function result (has auth email), fall back to direct query
    if (edgeResult?.email) {
      return { email: edgeResult.email, profile: edgeResult.profile ?? null };
    }

    if (directResult?.email) {
      return { email: directResult.email, profile: directResult };
    }
  } catch { /* ignore */ }

  return null;
}
