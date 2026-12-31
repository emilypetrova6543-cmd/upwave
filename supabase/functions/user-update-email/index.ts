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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return json({ success: false, error: 'Unauthorized' }, 401);

    // Verify the caller via their session token
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return json({ success: false, error: 'Unauthorized' }, 401);
    }

    const callerId = userData.user.id;
    const { email, password } = await req.json().catch(() => ({}));

    if (!email && !password) {
      return json({ success: false, error: 'Nothing to update' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const updates: Record<string, unknown> = {};
    if (email) {
      updates.email = String(email).trim().toLowerCase();
      updates.email_confirm = true;
    }
    if (password) {
      updates.password = String(password);
    }

    const { error: updErr } = await admin.auth.admin.updateUserById(callerId, updates);
    if (updErr) {
      return json({ success: false, error: updErr.message }, 400);
    }

    // Mirror email into profiles so resolver/UI stay consistent
    if (email) {
      await admin
        .from('profiles')
        .update({ email: updates.email })
        .eq('user_id', callerId);
    }

    return json({ success: true });
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});
