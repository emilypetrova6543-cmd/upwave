import { createClient } from 'npm:@supabase/supabase-js@2';
export { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

export async function isAuthorizedAdmin(req: Request, client: ReturnType<typeof createClient>): Promise<boolean> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return false;
    const { data: role, error: roleError } = await client.from('user_roles')
      .select('role')
      .eq('user_id', data.user.id)
      .in('role', ['admin', 'super_admin'])
      .limit(1)
      .maybeSingle();
    if (roleError || !role) return false;
    return role.role === 'admin' || role.role === 'super_admin';
  } catch {
    return false;
  }
}