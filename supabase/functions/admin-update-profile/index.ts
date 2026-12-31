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

  try {
    const { userId, updates, newPassword } = await req.json();
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) return json({ success: false, error: 'Missing server configuration' }, 500);
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    if (!(await isAuthorizedAdmin(req, adminClient))) return json({ success: false, error: 'Administrator access required' }, 403);
    if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) return json({ success: false, error: 'Invalid userId' }, 400);
    const baseHeaders = {
      'apikey': serviceRoleKey,
      'Authorization': `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    };

    // Sync auth email/password whenever credential-affecting fields change
    const authPayload: Record<string, unknown> = {};
    if (newPassword) authPayload.password = newPassword;
    if (updates && typeof updates.email === 'string' && updates.email.trim()) {
      authPayload.email = String(updates.email).trim().toLowerCase();
      authPayload.email_confirm = true;
    }
    if (Object.keys(authPayload).length > 0) {
      const authRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
        method: 'PUT',
        headers: baseHeaders,
        body: JSON.stringify(authPayload),
      });
      if (!authRes.ok) {
        const err = await authRes.text();
        return json({ success: false, error: 'Auth update failed: ' + err }, 500);
      }
    }

    const allowedFields = ['balance', 'on_hold_balance', 'today_earnings', 'negative_cleared', 'membership', 'status', 'credit_score', 'name', 'username', 'email', 'phone', 'transaction_password', 'avatar_url', 'role', 'location', 'referred_by', 'is_training', 'referral_commission_enabled'];
    const safeUpdates: Record<string, unknown> = {};
    for (const key of Object.keys(updates || {})) {
      if (allowedFields.includes(key)) {
        safeUpdates[key] = updates[key];
      }
    }

    if (Object.keys(safeUpdates).length === 0 && !newPassword) {
      return json({ success: false, error: 'No valid fields to update' }, 400);
    }

    if (Object.keys(safeUpdates).length === 0) {
      return json({ success: true, password_updated: true });
    }

    const dbRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?user_id=eq.${userId}&select=balance,on_hold_balance,negative_cleared`,
      {
        method: 'PATCH',
        headers: baseHeaders,
        body: JSON.stringify(safeUpdates),
      }
    );

    if (!dbRes.ok) {
      const err = await dbRes.text();
      return json({ success: false, error: 'Update failed: ' + err }, 500);
    }

    const rows = await dbRes.json();
    const data = rows[0];

    if (!data) {
      return json({ success: false, error: 'Profile not found' }, 404);
    }

    return json({
      success: true,
      balance: Number(data.balance),
      on_hold_balance: Number(data.on_hold_balance ?? 0),
      negative_cleared: !!data.negative_cleared,
    });
  } catch (error) {
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      500,
    );
  }
});
