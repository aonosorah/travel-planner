// Deployed separately to Supabase Edge Functions; never bundled into Expo.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function response(status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return response(405, { error: 'Method not allowed' });
  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return response(401, { error: 'Sign in again.' });
    const url = Deno.env.get('SUPABASE_URL')!;
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options);
    const { data: { user }, error } = await admin.auth.getUser(token);
    if (error || !user?.email) return response(401, { error: 'Sign in again.' });
    const { password, confirmation } = await req.json();
    if (confirmation !== 'DELETE' || typeof password !== 'string' || !password || password.length > 1024)
      return response(400, { error: 'Password and DELETE confirmation required.' });
    const verifier = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options);
    const proof = await verifier.auth.signInWithPassword({ email: user.email, password });
    if (proof.error || proof.data.user?.id !== user.id) return response(403, { error: 'Incorrect password or verification unavailable.' });
    // Repeat the first page until empty, so deletions cannot skip later pages.
    for (let batch = 0; ; batch++) {
      const paths = await admin.rpc('account_storage_paths', { target: user.id }).range(0, 99);
      if (paths.error) throw paths.error;
      if (!paths.data?.length) break;
      if (batch >= 100) return response(409, { error: 'Cleanup is incomplete. Please retry deletion.' });
      const groups = new Map<string, string[]>();
      for (const row of paths.data) groups.set(row.bucket_id, [...(groups.get(row.bucket_id) ?? []), row.name]);
      for (const [bucket, names] of groups) {
        const removed = await admin.storage.from(bucket).remove(names);
        if (removed.error) throw removed.error;
      }
    }
    const deleted = await admin.auth.admin.deleteUser(user.id, false);
    if (deleted.error) throw deleted.error;
    return response(200, { deleted: true });
  } catch {
    return response(500, { error: 'Deletion could not finish. Some files may already be removed. Please retry.' });
  }
});
