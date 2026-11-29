import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

let client: SupabaseClient | null = null;

export function getDb() {
  if (!client) {
    const { url, key } = getSupabaseConfig();
    client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return client;
}

export const db = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    return (getDb() as any)[prop];
  },
});

export const slugify = (value: unknown) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

export const formatProduct = (product: any) =>
  product
    ? {
        ...product,
        category: product.categories?.name || null,
        subcategory: product.subcategories?.name || null,
      }
    : product;

export const formatProducts = (rows: any[]) => (rows || []).map(formatProduct);
