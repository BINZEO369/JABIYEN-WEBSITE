import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
export function getJabiyenDb() {
  if (!client) {
    const url = process.env.JABIYEN_SUPABASE_URL;
    const key = process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY || process.env.JABIYEN_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('JABIYEN database is not configured');
    client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  }
  return client;
}

export const slugify = (value: unknown) => String(value || '').toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
export const formatProduct = (p: any) => p ? { ...p, category: p.categories?.name || null, subcategory: p.subcategories?.name || null } : p;
export const formatProducts = (rows: any[]) => (rows || []).map(formatProduct);
export const orderToken = () => randomBytes(32).toString('hex');
export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
export const requestFingerprint = (req: any) => createHmac('sha256', process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY || 'jabiyen').update(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').digest('hex');
