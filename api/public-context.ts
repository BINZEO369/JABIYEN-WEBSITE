// @ts-nocheck
import { createClient } from "@supabase/supabase-js";

let client;
function getSupabase() {
  if (!client) {
    const url = process.env.JABIYEN_SUPABASE_URL;
    const key = process.env.JABIYEN_SUPABASE_ANON_KEY || process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("JABIYEN database environment is not configured");
    client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  }
  return client;
}
export const supabase = new Proxy({}, {
  get(_target, property) {
    const value = getSupabase()[property];
    return typeof value === "function" ? value.bind(getSupabase()) : value;
  },
});

export function createSlug(text) {
  if (!text) return "";
  return text.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}
export function formatProduct(product) {
  if (!product) return null;
  return { ...product, category: product.categories?.name || null, subcategory: product.subcategories?.name || null };
}
export function formatProducts(products) { return (products || []).map(formatProduct); }
