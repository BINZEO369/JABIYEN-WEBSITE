import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
let authClient: SupabaseClient | null = null;
export function getJabiyenDb() {
  if (!client) {
    const url = process.env.JABIYEN_SUPABASE_URL;
    const key = process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY || process.env.JABIYEN_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('JABIYEN database is not configured');
    client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  }
  return client;
}

export function getJabiyenAuthClient() {
  if (!authClient) {
    const url = process.env.JABIYEN_SUPABASE_URL;
    const key = process.env.JABIYEN_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('JABIYEN Auth environment is not configured');
    authClient = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  }
  return authClient;
}

export async function getJabiyenAdmin(userId: string) {
  const result = await getJabiyenDb().from('admins').select('id,user_id,email,full_name,role_id,is_active,last_login_at,admin_roles(role_name,permissions)').eq('user_id', userId).maybeSingle();
  if (result.error || !result.data) return result;
  const role = Array.isArray((result.data as any).admin_roles) ? (result.data as any).admin_roles[0] : (result.data as any).admin_roles;
  return { ...result, data: { ...(result.data as any), role: role?.role_name || null, permissions: role?.permissions || {}, admin_roles: undefined } };
}

export async function authenticateJabiyenAdmin(req: any) {
  const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return { ok: false as const, status: 401, error: 'JABIYEN admin session required' };
  const { data: { user }, error } = await getJabiyenAuthClient().auth.getUser(token);
  if (error || !user) return { ok: false as const, status: 401, error: 'Invalid JABIYEN admin session' };
  const { data: admin, error: adminError } = await getJabiyenAdmin(user.id);
  if (adminError) return { ok: false as const, status: 503, error: 'Could not verify JABIYEN admin access' };
  if (!admin || admin.is_active !== true) return { ok: false as const, status: 403, error: 'Active JABIYEN admin access required' };
  return { ok: true as const, user, admin };
}

export const slugify = (value: unknown) => String(value || '').toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
export const formatProduct = (p: any) => p ? { ...p, category: p.categories?.name || null, subcategory: p.subcategories?.name || null } : p;
export const formatProducts = (rows: any[]) => (rows || []).map(formatProduct);
export const orderToken = () => randomBytes(32).toString('hex');
export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
export const requestFingerprint = (req: any) => createHmac('sha256', process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY || 'jabiyen').update(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').digest('hex');
