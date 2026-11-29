import { createClient } from '@supabase/supabase-js';
import { config } from './config';

export const db = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false },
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
