import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAuthorizedAdmin } from '../_shared/admin-auth.ts';

function clientFor(role: string | null, authenticated = true) {
  const query: any = {};
  query.select = () => query;
  query.eq = () => query;
  query.in = () => query;
  query.limit = () => query;
  query.maybeSingle = async () => ({ data: role ? { role } : null, error: null });
  return {
    auth: { getUser: async () => ({ data: { user: authenticated ? { id: 'admin-id' } : null }, error: null }) },
    from: () => query,
  } as unknown as ReturnType<typeof createClient>;
}

const signedRequest = () => new Request('https://example.test', { headers: { Authorization: 'Bearer test-session' } });

Deno.test('A signed-in administrator can manage the platform', async () => {
  if (!await isAuthorizedAdmin(signedRequest(), clientFor('admin'))) throw new Error('Administrator was denied');
});
Deno.test('A signed-in super administrator can manage the platform', async () => {
  if (!await isAuthorizedAdmin(signedRequest(), clientFor('super_admin'))) throw new Error('Super Administrator was denied');
});
Deno.test('An administrator without a protected role is denied', async () => {
  if (await isAuthorizedAdmin(signedRequest(), clientFor(null))) throw new Error('Account without an administrator role was allowed');
});
Deno.test('An ordinary signed-in user cannot manage the platform', async () => {
  if (await isAuthorizedAdmin(signedRequest(), clientFor('user'))) throw new Error('User was allowed');
});
Deno.test('Invalid sessions cannot grant administrator access', async () => {
  if (await isAuthorizedAdmin(signedRequest(), clientFor('admin', false))) throw new Error('Invalid session was allowed');
});
Deno.test('Stored body credentials do not grant administrator access', async () => {
  const request = new Request('https://example.test', { method: 'POST', body: JSON.stringify({ adminEmail: 'admin', adminPassword: 'legacy-password' }) });
  if (await isAuthorizedAdmin(request, clientFor('admin'))) throw new Error('Missing session was allowed');
});