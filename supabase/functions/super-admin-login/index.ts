import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, isAuthorizedAdmin } from '../_shared/admin-auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ success: false, error: 'Missing server configuration' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token || !(await isAuthorizedAdmin(req, adminClient))) {
    return json({ success: false, error: 'Administrator access required' }, 403);
  }

  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) {
    return json({ success: false, error: 'Invalid authentication session' }, 401);
  }

  const { data: profile, error } = await adminClient
    .from('profiles')
    .select('user_id, name, username, email, role, membership, joined_at, avatar_url, status')
    .eq('user_id', authData.user.id)
    .maybeSingle();

  if (error) return json({ success: false, error: 'Unable to load account profile' }, 500);
  if (!profile) return json({ success: false, error: 'Account profile not found' }, 404);

  return json({ success: true, profile });
});
