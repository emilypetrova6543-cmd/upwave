import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, isAuthorizedAdmin } from '../_shared/admin-auth.ts';

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json();
    const { action, userId: updateUserId, name, username, email, password, transactionPassword, membership, balance, referredBy, referralCommissionEnabled } = body;

    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return respond({ error: 'Missing server configuration' }, 500);
    const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    if (!(await isAuthorizedAdmin(req, supabase))) return respond({ error: 'Administrator access required' }, 403);
    if (action && !['delete-all-training', 'delete-one', 'update-password'].includes(action)) return respond({ error: 'Unsupported action' }, 400);
    if (action === 'delete-one' || action === 'update-password') {
      if (typeof updateUserId !== 'string' || !/^[0-9a-f-]{36}$/i.test(updateUserId)) return respond({ error: 'Invalid userId' }, 400);
      const { data: target, error } = await supabase.from('profiles').select('is_training,status').eq('user_id', updateUserId).maybeSingle();
      if (error || !target || (!target.is_training && target.status !== 'virtual')) return respond({ error: 'Training account not found' }, 404);
    }

    // Handle delete-all-training action
    if (action === 'delete-all-training') {
      // Get all training/virtual profiles
      const { data: trainingProfiles, error: fetchErr } = await supabase
        .from("profiles")
        .select("user_id")
        .or("is_training.eq.true,status.eq.virtual");

      if (fetchErr) return respond({ error: fetchErr.message }, 400);

      const userIds = (trainingProfiles || []).map(p => p.user_id);
      let deleted = 0;

      for (const uid of userIds) {
        // Delete profile first
        await supabase.from("profiles").delete().eq("user_id", uid);
        // Delete related data
        await supabase.from("task_assignments").delete().eq("user_id", uid);
        await supabase.from("transactions").delete().eq("user_id", uid);
        await supabase.from("submissions").delete().eq("user_id", uid);
        await supabase.from("chat_messages").delete().eq("conversation_id", uid);
        // Delete auth user
        await supabase.auth.admin.deleteUser(uid);
        deleted++;
      }

      return respond({ success: true, deleted });
    }

    // Handle delete single training account
    if (action === 'delete-one' && updateUserId) {
      await supabase.from("profiles").delete().eq("user_id", updateUserId);
      await supabase.from("task_assignments").delete().eq("user_id", updateUserId);
      await supabase.from("transactions").delete().eq("user_id", updateUserId);
      await supabase.from("submissions").delete().eq("user_id", updateUserId);
      await supabase.from("chat_messages").delete().eq("conversation_id", updateUserId);
      const { error: delErr } = await supabase.auth.admin.deleteUser(updateUserId);
      if (delErr) return respond({ error: delErr.message }, 400);
      return respond({ success: true });
    }

    // Handle password update action
    if (action === 'update-password' && updateUserId && password) {
      const { error } = await supabase.auth.admin.updateUserById(updateUserId, { password });
      return error ? respond({ error: error.message }, 400) : respond({ success: true });
    }

    // Handle create training account
    if (typeof name !== 'string' || typeof username !== 'string' || typeof password !== 'string' || !name.trim() || !username.trim() || password.length < 6) {
      return respond({ error: "Name, username and password are required" }, 400);
    }

    const baseEmail = email || `${username.toLowerCase().replace(/\s+/g, '')}@training.local`;
    let finalEmail = baseEmail;

    let authData: any = null;
    let authError: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const result = await supabase.auth.admin.createUser({
        email: finalEmail,
        password,
        email_confirm: true,
        user_metadata: { name, username, transaction_password: transactionPassword || "000000", initial_balance: balance || 0 },
      });
      if (!result.error) { authData = result.data; authError = null; break; }
      authError = result.error;
      const msg = (result.error.message || '').toLowerCase();
      const isDup = msg.includes('already') || msg.includes('registered') || msg.includes('exists');
      if (!isDup || email) break; // only auto-suffix when email was auto-derived
      const suffix = Math.random().toString(36).slice(2, 6);
      const [local, domain] = baseEmail.split('@');
      finalEmail = `${local}+${suffix}@${domain}`;
    }

    if (authError || !authData) {
      return respond({ error: authError?.message || 'Failed to create user' }, 400);
    }

    const userId = authData.user.id;

    // Wait for profile trigger
    let retries = 0;
    let profileExists = false;
    while (retries < 8 && !profileExists) {
      await new Promise(r => setTimeout(r, 250));
      const { data: check } = await supabase.from("profiles").select("id").eq("user_id", userId).maybeSingle();
      if (check) profileExists = true;
      retries++;
    }

    if (profileExists) {
      await supabase
        .from("profiles")
        .update({
          membership: membership || "normal",
          balance: balance || 0,
          is_training: true,
          transaction_password: transactionPassword || "000000",
          referred_by: referredBy || "",
          referral_commission_enabled: !!referralCommissionEnabled,
        })
        .eq("user_id", userId);
    }

    const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();

    return respond({ success: true, userId, profile });
  } catch (err: any) {
    console.error("Error:", err);
    return respond({ error: err.message || "Internal server error" }, 500);
  }
});
