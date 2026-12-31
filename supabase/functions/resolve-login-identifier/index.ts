import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { identifier } = await req.json();
    const trimmed = String(identifier ?? '').trim();
    const normalizedId = trimmed.toLowerCase();

    if (!normalizedId) {
      return json({ error: 'Identifier is required' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ error: 'Missing server configuration' }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const profileSelect = 'user_id, name, username, email, role, membership, joined_at, avatar_url, status';

    let profile: Record<string, unknown> | null = null;

    // Try email match first
    if (normalizedId.includes('@')) {
      const { data } = await adminClient
        .from('profiles')
        .select(profileSelect)
        .ilike('email', normalizedId)
        .maybeSingle();
      profile = data;
    }

    // Then try username match
    if (!profile) {
      const { data } = await adminClient
        .from('profiles')
        .select(profileSelect)
        .ilike('username', normalizedId)
        .maybeSingle();
      profile = data;
    }

    if (profile?.user_id) {
      // Resolve the actual auth email from Supabase Auth (may differ from profile email)
      const { data: authUserData } = await adminClient.auth.admin.getUserById(String(profile.user_id));
      return json({
        email: authUserData?.user?.email ?? profile.email,
        profile,
      });
    }

    // Fallback for super admin aliases
    if (normalizedId === 'superadmin' || normalizedId === 'admin@upwave.com') {
      return json({ email: 'admin@upwave.com', profile: null });
    }

    // If it looks like an email, return it directly
    if (normalizedId.includes('@')) {
      return json({ email: normalizedId, profile: null });
    }

    return json({ error: 'Account not found' }, 404);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});