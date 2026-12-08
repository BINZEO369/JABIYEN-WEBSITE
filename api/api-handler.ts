import type { NextApiRequest, NextApiResponse } from 'next';
import { randomBytes, randomUUID } from 'node:crypto';
import { handleAccountRequest, requireUser } from './account';
import { getVerifiedCheckoutContext, getVerifiedCheckoutQuote } from './checkout-security';
import { authenticateJabiyenAdmin, formatProduct, formatProducts, getJabiyenAuthClient, getJabiyenDb, getJabiyenAdmin, hashToken, requestFingerprint, slugify } from './jabiyen-api';
import { appBaseUrl, isMailConfigured, orderConfirmationMinutes, orderConfirmedEmail, orderConfirmationRequestEmail } from './mailer';
import { sendAuditedMail } from './email-audit';

const active = (query: any, table: string) => query.from(table).select('*').eq('is_active', true);
const json = (res: NextApiResponse, status: number, body: unknown) => res.status(status).json(body);
const orderServiceError = (error: any) => /function .*create_jabiyen_account_cod_order.*does not exist|could not find the function|schema cache/i.test(String(error?.message || ''))
  ? 'Secure checkout is not fully deployed yet. Please ask the JABIYEN administrator to apply the latest database migrations.'
  : 'JABIYEN service is temporarily unavailable.';

const shippingAddressText = (address: any) => [address?.line1, address?.line2, address?.city, address?.state, address?.postal_code, address?.country].filter(Boolean).join(', ');

async function getOrderEmailPayload(db: any, orderNumber: string) {
  const { data: order, error: orderError } = await db.from('orders').select('id,order_number,status,checkout_id,created_at').eq('order_number', orderNumber).maybeSingle();
  if (orderError) throw orderError;
  if (!order) return null;
  const [{ data: checkout, error: checkoutError }, { data: items, error: itemsError }] = await Promise.all([
    db.from('checkout_sessions').select('customer_name,customer_phone,customer_email,shipping_address,subtotal,delivery_fee,total_amount,delivery_type,currency').eq('id', order.checkout_id).maybeSingle(),
    db.from('order_items').select('product_name,variant_name,quantity,line_total').eq('order_id', order.id).order('created_at', { ascending: true }),
  ]);
  if (checkoutError || itemsError) throw checkoutError || itemsError;
  return {
    ...order,
    customer: { name: checkout?.customer_name, phone: checkout?.customer_phone, email: checkout?.customer_email },
    shipping_address_text: shippingAddressText(checkout?.shipping_address),
    items: items || [],
    subtotal: checkout?.subtotal,
    delivery_fee: checkout?.delivery_fee,
    total_amount: checkout?.total_amount,
    delivery_type: checkout?.delivery_type,
    currency: checkout?.currency,
  };
}

async function findProduct(db: any, slug: string) {
  const { data, error } = await db.from('products').select('*,categories:category_id(name),subcategories:subcategory_id(name)').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).find((p: any) => (p.slug || slugify(p.title)) === slug);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', req.method === 'GET' ? 'public, max-age=30, stale-while-revalidate=120' : 'no-store');
  const origin = String(req.headers.origin || '');
  const allowedOrigins = String(process.env.JABIYEN_ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean);
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Order-Access-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  const path = (req.query.path as string[]).join('/');
  try {
    if (req.method === 'POST' && path === 'admin/login') {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) return json(res, 422, { success: false, error: 'Admin email and password are required' });
      const { data, error } = await getJabiyenAuthClient().auth.signInWithPassword({ email, password });
      if (error || !data.user || !data.session) return json(res, 401, { success: false, error: 'Invalid admin email or password' });
      const { data: admin, error: adminError } = await getJabiyenAdmin(data.user.id);
      if (adminError) return json(res, 503, { success: false, error: 'Could not verify JABIYEN admin access' });
      if (!admin || admin.is_active !== true) return json(res, 403, { success: false, error: 'Active JABIYEN admin access required' });
      await getJabiyenDb().from('admin_activity_logs').insert({ admin_id: admin.id, action: 'admin_login', entity_type: 'admin', entity_id: admin.id, details: { email } });
      return json(res, 200, { success: true, data: { session: data.session, user: data.user, admin } });
    }
    if (req.method === 'GET' && (path === 'admin/session' || path === 'admin/me')) {
      const auth = await authenticateJabiyenAdmin(req);
      if (!auth.ok) return json(res, auth.status, { success: false, error: auth.error });
      return json(res, 200, { success: true, data: { user: { id: auth.user.id, email: auth.user.email }, admin: auth.admin } });
    }
    if (req.method === 'GET' && path === 'countries') {
      const { data, error } = await getJabiyenDb().from('countries').select('country_code,country_name,calling_code,currency_code,currency_symbol,language_code,timezone,is_rtl,is_default,sort_order').eq('is_active', true).order('sort_order', { ascending: true }).limit(250);
      if (error) throw error;
      return json(res, 200, { success: true, data: data || [] });
    }
    const accountHandled = await handleAccountRequest(req, res, path);
    if (accountHandled) return;
    const db = getJabiyenDb();
    if (req.method === 'GET' && path === 'checkout/context') {
      const result = await getVerifiedCheckoutContext(req, db);
      if (!result.ok) return json(res, result.status, { success: false, error: result.error });
      return json(res, 200, { success: true, data: { addresses: result.addresses, contact: result.contact, profile: result.profile } });
    }
    if (req.method === 'POST' && path === 'checkout/quote') {
      const result = await getVerifiedCheckoutQuote(req, db);
      if (!result.ok) return json(res, result.status, { success: false, code: result.code, error: result.error });
      return json(res, 200, { success: true, subtotal: result.subtotal, quote: result.quote });
    }
    if (req.method === 'POST' && path.match(/^orders\/[^/]+\/confirm$/)) {
      const orderNumber = path.split('/')[1].toUpperCase();
      const confirmationToken = String(req.body?.token || '');
      if (!/^[0-9a-f]{64}$/i.test(confirmationToken)) return json(res, 400, { success: false, error: 'This order confirmation link is invalid.' });
      const now = new Date().toISOString();
      let matchedHashColumn = 'confirmation_token_hash';
      let matchedExpiryColumn = 'confirmation_expires_at';
      let { data: candidate, error: candidateError } = await db.from('orders').select('id,order_number,status').eq('order_number', orderNumber).eq(matchedHashColumn, hashToken(confirmationToken)).gt(matchedExpiryColumn, now).maybeSingle();
      if (candidateError) throw candidateError;
      if (!candidate) {
        matchedHashColumn = 'reminder_token_hash';
        matchedExpiryColumn = 'reminder_expires_at';
        const reminderResult = await db.from('orders').select('id,order_number,status').eq('order_number', orderNumber).eq(matchedHashColumn, hashToken(confirmationToken)).gt(matchedExpiryColumn, now).maybeSingle();
        candidate = reminderResult.data;
        candidateError = reminderResult.error;
        if (candidateError) throw candidateError;
      }
      if (!candidate) return json(res, 400, { success: false, error: 'This order confirmation link is invalid or expired.' });
      if (candidate.status !== 'pending_confirmation') return json(res, 409, { success: false, error: 'This order has already been confirmed or is no longer awaiting confirmation.' });
      const { data: confirmed, error: confirmError } = await db.from('orders').update({ status: 'confirmed', confirmed_at: now, confirmation_token_hash: null, confirmation_expires_at: null, reminder_token_hash: null, reminder_expires_at: null, updated_at: now }).eq('id', candidate.id).eq('status', 'pending_confirmation').eq(matchedHashColumn, hashToken(confirmationToken)).select('id,order_number,status').maybeSingle();
      if (confirmError) throw confirmError;
      if (!confirmed) return json(res, 409, { success: false, error: 'This order was already confirmed. Please check your email for the order details.' });
      await db.from('order_status_history').insert({ order_id: confirmed.id, from_status: 'pending_confirmation', to_status: 'confirmed', changed_by: 'customer_email', note: 'Order confirmed through customer email link.' });
      const payload = await getOrderEmailPayload(db, confirmed.order_number);
      let confirmationEmailSent = false;
      if (payload?.customer?.email && isMailConfigured()) {
        try { await sendAuditedMail(db, { to: payload.customer.email, ...orderConfirmedEmail(payload) }, { order_id: confirmed.id, order_number: confirmed.order_number, email_type: 'order_confirmed', reason: 'Customer confirmed order by email link' }); confirmationEmailSent = true; } catch (mailError: any) { console.error('[JABIYEN_ORDER_CONFIRMED_EMAIL]', mailError?.message || 'unknown'); }
      }
      return json(res, 200, { success: true, order: payload ? { ...payload, status: confirmed.status } : { order_number: confirmed.order_number, status: confirmed.status }, confirmation_email_sent: confirmationEmailSent, message: confirmationEmailSent ? 'Your order is confirmed. Order details have been emailed to you.' : 'Your order is confirmed.' });
    }
    if (req.method === 'GET' && path === 'health') {
      const started = Date.now();
      const [products, orders, categories] = await Promise.all([
        db.from('products').select('id', { count: 'exact', head: true }),
        db.from('orders').select('id', { count: 'exact', head: true }),
        db.from('categories').select('id', { count: 'exact', head: true }),
      ]); 
      const failed = [products, orders, categories].find((result: any) => result.error);
      if (failed?.error) throw failed.error;
      return json(res, 200, {
        success: true,
        status: 'healthy',
        service: 'JABIYEN API',
        database: 'connected',
        latency_ms: Date.now() - started,
        counts: { products: products.count ?? 0, orders: orders.count ?? 0, categories: categories.count ?? 0 },
        timestamp: new Date().toISOString(),
      });
    }
    if (req.method === 'GET' && path === 'endpoints') {
      return json(res, 200, {
        success: true,
        service: 'JABIYEN API',
        version: '1.0.0',
        endpoints: [
          { method: 'GET', path: '/api/health', description: 'Database and API health check' },
          { method: 'GET', path: '/api/endpoints', description: 'List all available API endpoints' },
          { method: 'GET', path: '/api/products', description: 'List active products' },
          { method: 'GET', path: '/api/product/[slug]', description: 'Product details by slug' },
          { method: 'GET', path: '/api/categories', description: 'List active categories' },
          { method: 'GET', path: '/api/categories/[slug]/products', description: 'Products in a category' },
          { method: 'GET', path: '/api/subcategories/[slug]', description: 'Subcategory details' },
          { method: 'GET', path: '/api/subcategories/[slug]/products', description: 'Products in a subcategory' },
          { method: 'GET', path: '/api/menu', description: 'Nested navigation menu' },
          { method: 'GET', path: '/api/hero', description: 'Homepage hero slides' },
          { method: 'GET', path: '/api/hero-videos', description: 'Homepage hero videos' },
          { method: 'GET', path: '/api/hero-secondary', description: 'Secondary homepage hero items' },
          { method: 'GET', path: '/api/home-showcase/complete', description: 'Homepage showcase data' },
          { method: 'GET', path: '/api/product-colors?slug=[slug]', description: 'Product colors' },
          { method: 'GET', path: '/api/product-variants?slug=[slug]', description: 'Product variants' },
          { method: 'GET', path: '/api/product-videos?slug=[slug]', description: 'Product videos' },
          { method: 'GET', path: '/api/product-banners?slug=[slug]', description: 'Product banners' },
          { method: 'GET', path: '/api/footer/complete', description: 'Complete footer payload' },
          { method: 'GET', path: '/api/footer/currencies', description: 'Active currency rates' },
          { method: 'GET', path: '/api/about-us/all', description: 'About Us entries' },
          { method: 'GET', path: '/api/stories', description: 'Active brand stories' },
          { method: 'GET', path: '/api/faqs', description: 'Active FAQs' },
          { method: 'GET', path: '/api/blog/all', description: 'Active blog posts' },
          { method: 'GET', path: '/api/shipping/quote', description: 'Shipping quote' },
          { method: 'POST', path: '/api/checkout/quote', description: 'Verified account delivery quote' },
          { method: 'GET', path: '/api/checkout/context', description: 'Verified checkout addresses' },
          { method: 'POST', path: '/api/orders', description: 'Create a cash-on-delivery order' },
          { method: 'POST', path: '/api/orders/[orderNumber]/confirm', description: 'Confirm a pending order using its secure email link' },
          { method: 'GET', path: '/api/orders/[orderNumber]', description: 'Track an order using access token' },
          { method: 'POST', path: '/api/auth/sign-up', description: 'Create a JABIYEN customer account' },
          { method: 'POST', path: '/api/auth/sign-in', description: 'Sign in a JABIYEN customer' },
          { method: 'GET', path: '/api/auth/google/start?next=/account', description: 'Start Google customer sign-in/sign-up' },
          { method: 'GET', path: '/api/auth/google/callback', description: 'Complete Google customer sign-in/sign-up callback' },
          { method: 'POST', path: '/api/auth/email-verification/request', description: 'Send an email verification link to the signed-in customer' },
          { method: 'POST', path: '/api/auth/email-verification/resend', description: 'Resend a verification link for an unverified customer' },
          { method: 'GET', path: '/api/auth/verify-email?token=...&email=...', description: 'Consume an email verification link' },
          { method: 'POST', path: '/api/auth/password-reset/request', description: 'Send a password reset link when the email exists' },
          { method: 'POST', path: '/api/auth/password-reset/confirm', description: 'Consume a reset token and set a new password' },
          { method: 'GET', path: '/api/auth/session', description: 'Verify a customer session' },
          { method: 'GET', path: '/api/countries', description: 'List active countries, calling codes and regional defaults' },
          { method: 'GET/PATCH', path: '/api/account', description: 'Read or update the authenticated customer account' },
          { method: 'GET/POST/PATCH/DELETE', path: '/api/account/addresses', description: 'Manage customer delivery addresses' },
          { method: 'GET/PATCH', path: '/api/account/profile', description: 'Manage customer profile details' },
          { method: 'GET/PATCH', path: '/api/account/settings', description: 'Manage language, currency and timezone' },
          { method: 'GET/POST/PATCH/DELETE', path: '/api/account/*', description: 'Manage authenticated customer wishlists, sessions, notifications, connected accounts, verifications and login history' },
        ],
      });
    }
    if (req.method === 'GET' && path === 'products') {
      const { data, error } = await db.from('products').select('*,categories:category_id(name),subcategories:subcategory_id(name)').order('created_at', { ascending: false });
      if (error) throw error; return json(res, 200, formatProducts(data || []));
    }
    if (req.method === 'GET' && path.match(/^categories\/[^/]+\/products$/)) {
      const slug = path.split('/')[1]; const { data: cats } = await db.from('categories').select('*').eq('is_active', true); const cat = (cats || []).find((c: any) => (c.slug || slugify(c.name)).replace(/^category\//, '') === slug); if (!cat) return json(res, 404, { error: 'Category not found' });
      const { data, error } = await db.from('products').select('*,categories:category_id(name),subcategories:subcategory_id(name)').eq('category_id', cat.id).order('created_at', { ascending: false }); if (error) throw error; return json(res, 200, formatProducts(data || []));
    }
    if (req.method === 'GET' && path.startsWith('product/')) {
      const product = await findProduct(db, path.slice(8));
      return product ? json(res, 200, formatProduct(product)) : json(res, 404, { error: 'Product not found' });
    }
    if (req.method === 'GET' && path === 'home-showcase/header') {
      const { data, error } = await db.from('home_showcase_header').select('*').eq('is_active', true).maybeSingle(); if (error) throw error; return json(res, 200, data || null);
    }
    if (req.method === 'GET' && path === 'home-showcase/items') {
      let query = db.from('home_showcase_items').select('*,categories:category_id(id,name,slug,image_url)').eq('is_active', true).order('sort_order', { ascending: true }); if (req.query.gender === 'Men' || req.query.gender === 'Women') query = query.eq('gender', req.query.gender); const { data, error } = await query; if (error) throw error; return json(res, 200, (data || []).map((x: any) => ({ ...x, categories: x.categories ? { ...x.categories, slug: x.categories.slug || slugify(x.categories.name) } : null })));
    }
    if (req.method === 'GET' && path === 'home-showcase/complete') {
      const [{ data: header }, { data: items, error }] = await Promise.all([
        db.from('home_showcase_header').select('*').eq('is_active', true).maybeSingle(),
        db.from('home_showcase_items').select('*,categories:category_id(id,name,slug,image_url)').eq('is_active', true).order('sort_order', { ascending: true }),
      ]); if (error) throw error;
      const enriched = (items || []).map((item: any) => ({ ...item, categories: item.categories ? { ...item.categories, slug: item.categories.slug || slugify(item.categories.name) } : null }));
      return json(res, 200, { header: header || null, menCategories: enriched.filter((i: any) => i.gender === 'Men'), womenCategories: enriched.filter((i: any) => i.gender === 'Women'), totalCategories: enriched.length });
    }
    if (req.method === 'GET' && (path === 'categories' || path === 'subcategories' || path === 'menu-items')) {
      const table = path === 'menu-items' ? 'menu_items' : path;
      let query = active(db, table).order('sort_order', { ascending: true });
      if (path === 'categories') query = db.from(table).select('*').eq('is_active', true).order('sort_order', { ascending: true });
      const { data, error } = await query; if (error) throw error;
      return json(res, 200, (data || []).map((row: any) => ({ ...row, slug: row.slug ? row.slug.replace(/^category(\/[^/]+)?\//, '') : slugify(row.name || row.title) })));
    }
    if (req.method === 'GET' && ['hero', 'hero-videos', 'hero-secondary', 'news'].includes(path)) {
      const table = ({ 'hero-secondary': 'hero_secondary', 'hero-videos': 'hero_videos' } as any)[path] || path;
      let query = db.from(table).select('*'); if (path !== 'hero' && path !== 'news') query = query.eq('is_active', true); query = query.order(path === 'news' ? 'created_at' : 'sort_order', { ascending: path !== 'news' });
      const { data, error } = await query; if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && ['product-colors', 'product-variants', 'product-videos', 'product-banners'].includes(path)) {
      const slug = String(req.query.slug || ''); if (!slug) return json(res, 400, { error: 'Slug required' });
      const product = await findProduct(db, slug); if (!product) return json(res, 200, []);
      const table = ({ 'product-colors': 'product_colors', 'product-variants': 'product_variants', 'product-videos': 'product_videos', 'product-banners': 'product_banners' } as any)[path];
      let query = db.from(table).select('*').eq('product_id', product.id).order('sort_order', { ascending: true }); if (path === 'product-videos' || path === 'product-banners') query = query.eq('is_active', true);
      const { data, error } = await query; if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && path.match(/^categories\/[^/]+$/)) {
      const slug = path.split('/')[1]; const { data, error } = await db.from('categories').select('*').eq('is_active', true); if (error) throw error;
      const row = (data || []).find((c: any) => (c.slug || slugify(c.name)).replace(/^category\//, '') === slug); return row ? json(res, 200, { ...row, slug: row.slug?.replace(/^category\//, '') || slugify(row.name) }) : json(res, 404, { error: 'Category not found' });
    }
    if (req.method === 'GET' && path.match(/^subcategories\/[^/]+\/products$/)) {
      const slug = path.split('/')[1]; const { data: subs } = await db.from('subcategories').select('*').eq('is_active', true); const sub = (subs || []).find((x: any) => (x.slug || slugify(x.name)).replace(/^category\/[^/]+\//, '') === slug); if (!sub) return json(res, 404, { error: 'Subcategory not found' });
      const { data, error } = await db.from('products').select('*,categories:category_id(name),subcategories:subcategory_id(name)').eq('subcategory_id', sub.id).order('created_at', { ascending: false }); if (error) throw error; return json(res, 200, formatProducts(data || []));
    }
    if (req.method === 'GET' && path.match(/^subcategories\/[^/]+$/)) {
      const slug = path.split('/')[1]; const { data, error } = await db.from('subcategories').select('*,categories(name,id,slug)').eq('is_active', true); if (error) throw error;
      const row = (data || []).find((x: any) => (x.slug || slugify(x.name)).replace(/^category\/[^/]+\//, '') === slug); return row ? json(res, 200, { ...row, slug: row.slug?.replace(/^category\/[^/]+\//, '') || slugify(row.name), category_slug: slugify(row.categories?.name) }) : json(res, 404, { error: 'Subcategory not found' });
    }
    if (req.method === 'GET' && path === 'menu') {
      const { data, error } = await db.from('menu_items').select('*,categories:category_id(id,name),subcategories:subcategory_id(id,name)').eq('is_active', true).order('sort_order', { ascending: true }); if (error) throw error;
      const build = (rows: any[], parent: any = null): any[] => rows.filter((x: any) => x.parent_id === parent).map((x: any) => ({ ...x, slug: slugify(x.title), category_slug: x.categories ? slugify(x.categories.name) : null, subcategory_slug: x.subcategories ? slugify(x.subcategories.name) : null, children: build(rows, x.id) })); return json(res, 200, build(data || []));
    }
    if (req.method === 'GET' && path.match(/^menu-items\/[^/]+$/)) {
      const slug = path.split('/')[1]; const { data, error } = await db.from('menu_items').select('*,categories:category_id(id,name),subcategories:subcategory_id(id,name)').eq('is_active', true); if (error) throw error; const row = (data || []).find((x: any) => slugify(x.title) === slug); return row ? json(res, 200, { ...row, slug: slugify(row.title) }) : json(res, 404, { error: 'Menu item not found' });
    }
    if (req.method === 'GET' && ['announcements','stories','faqs','shipping-policy/all','return-policy/all','blog/all','privacy-policy/all','terms/all','refund-policy/all','cookie-policy/all','store-locator/all'].includes(path)) {
      const table = ({ announcements:'announcement_bar', stories:'story', faqs:'faq', 'shipping-policy/all':'shipping_policy', 'return-policy/all':'return_policy', 'blog/all':'blog', 'privacy-policy/all':'privacy_policy', 'terms/all':'terms', 'refund-policy/all':'refund_policy', 'cookie-policy/all':'cookie_policy', 'store-locator/all':'store_locator' } as any)[path];
      let query = db.from(table).select('*').eq('is_active', true); if (path.startsWith('announcements')) { const now = new Date().toISOString(); query = query.lte('start_date', now).gte('end_date', now).order('created_at', { ascending: false }); } else query = query.order('sort_order', { ascending: true }); const { data, error } = await query; if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && path.match(/^(stories|faqs|shipping-policy|return-policy|blog|privacy-policy|terms|refund-policy|cookie-policy|store-locator)\/[^/]+$/)) {
      const [kind, id] = path.split('/'); const table = ({ stories:'story', faqs:'faq', 'shipping-policy':'shipping_policy', 'return-policy':'return_policy', blog:'blog', 'privacy-policy':'privacy_policy', terms:'terms', 'refund-policy':'refund_policy', 'cookie-policy':'cookie_policy', 'store-locator':'store_locator' } as any)[kind]; const { data, error } = await db.from(table).select('*').eq('id', id).eq('is_active', true).maybeSingle(); if (error) throw error; return data ? json(res, 200, data) : json(res, 404, { error: `${kind} entry not found` });
    }
    if (req.method === 'GET' && ['footer-content','footer/social-links','footer/menus','footer/quick-links','footer/payment-methods','footer/shipping-partners','footer/certifications','footer/app-links','footer/countries','footer/default-country','footer/trust-badges','footer/settings'].includes(path)) {
      const map: any = { 'footer-content':'footer_content', 'footer/social-links':'footer_social_links', 'footer/menus':'footer_menus', 'footer/quick-links':'footer_quick_links', 'footer/payment-methods':'footer_payment_methods', 'footer/shipping-partners':'footer_shipping_partners', 'footer/certifications':'footer_certifications', 'footer/app-links':'footer_app_links', 'footer/countries':'countries', 'footer/default-country':'countries', 'footer/trust-badges':'footer_trust_badges', 'footer/settings':'footer_settings' }; let query = active(db, map[path]); if (path === 'footer/default-country') query = query.eq('is_default', true).maybeSingle(); else query = query.order('sort_order', { ascending: true }); const { data, error } = await query; if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && path === 'product-reviews') {
      const slug = String(req.query.slug || ''); const product = await findProduct(db, slug); if (!product) return json(res, 200, []); const { data, error } = await db.from('product_reviews').select('*').eq('product_id', product.id).order('created_at', { ascending: false }); if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'POST' && path === 'submit-review') {
      const body = req.body || {}; if (!body.product_id || !body.rating || !body.review_text) return json(res, 400, { error: 'Missing required fields' }); const { data, error } = await db.from('product_reviews').insert([{ product_id: body.product_id, user_name: body.user_name || 'Guest User', rating: Number(body.rating), review_text: body.review_text }]).select(); if (error) throw error; return json(res, 200, { success: true, data });
    }
    if (req.method === 'GET' && path === 'color-sizes') {
      const ids = String(req.query.ids || '').split(',').map(Number).filter(Boolean); const { data, error } = await db.from('color_sizes').select('*').in('color_id', ids).order('sort_order', { ascending: true }); if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && path === 'announcement') {
      const now = new Date().toISOString(); const { data, error } = await db.from('announcement_bar').select('*').eq('is_active', true).lte('start_date', now).gte('end_date', now).order('created_at', { ascending: false }).limit(1); if (error) throw error; return json(res, 200, data?.[0] || null);
    }
    if (req.method === 'GET' && path.match(/^about-us\/[^/]+$/)) {
      const id = path.split('/')[1]; const { data, error } = await db.from('about_us').select('*').eq('id', id).eq('is_active', true).maybeSingle(); if (error) throw error; return data ? json(res, 200, data) : json(res, 404, { error: 'About Us entry not found' });
    }
    if (req.method === 'GET' && path === 'about-us/all') {
      const { data, error } = await active(db, 'about_us').order('sort_order', { ascending: true }); if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && path.startsWith('footer-content/')) {
      const section = path.slice('footer-content/'.length); const { data, error } = await active(db, 'footer_content').eq('section_name', section).maybeSingle(); if (error) throw error; return json(res, 200, data || null);
    }
    if (req.method === 'GET' && path === 'footer/complete') {
      const names = ['footer_content','footer_social_links','footer_menus','footer_quick_links','footer_payment_methods','footer_shipping_partners','footer_certifications','footer_app_links','countries','footer_trust_badges'];
      const results = await Promise.all(names.map((table) => active(db, table).order('sort_order', { ascending: true })));
      const values = results.map((r: any) => r.data || []); const { data: settings } = await active(db, 'footer_settings').maybeSingle();
      const menus = values[2].map((m: any) => ({ ...m, links: values[3].filter((l: any) => l.menu_id === m.id) }));
      return json(res, 200, { content: values[0], socialLinks: values[1], menus, paymentMethods: values[4], shippingPartners: values[5], certifications: values[6], appLinks: values[7], countries: values[8], trustBadges: values[9], settings: settings || null });
    }
    if (req.method === 'GET' && path === 'footer/currencies') {
      const { data, error } = await active(db, 'currency_rates').select('currency_code,currency_name,currency_symbol,exchange_rate,is_active,is_default,updated_at').order('is_default', { ascending: false }).limit(100); if (error) throw error; return json(res, 200, data || []);
    }
    if (req.method === 'GET' && path === 'shipping/quote') {
      const { data, error } = await db.rpc('get_jabiyen_shipping_quote', { p_country_code: String(req.query.country_code || 'BD').toUpperCase(), p_state: String(req.query.state || ''), p_city: String(req.query.city || ''), p_postal_code: String(req.query.postal_code || ''), p_delivery_type: String(req.query.delivery_type || 'Standard'), p_subtotal: Number(req.query.subtotal || 0) });
      if (error) throw error; return data?.ok ? json(res, 200, { success: true, quote: data.quote }) : json(res, 409, { success: false, error: data?.message || 'Delivery is not available.' });
    }
    if (req.method === 'POST' && path === 'orders') {
      const auth = await requireUser(req);
      if (!auth.ok) return json(res, auth.status, { success: false, error: auth.error });
      if (!auth.user.email_verified_at || auth.user.account_status !== 'active') return json(res, 403, { success: false, error: 'A verified active account is required to place an order.' });
      const body = req.body || {};
      if (!Array.isArray(body.items) || !body.items.length || body.items.length > 20 || !body.address_id || !['Standard', 'Express'].includes(body.delivery_type || 'Standard')) {
        return json(res, 400, { success: false, error: 'Please select a saved delivery address and delivery method.' });
      }
      const token = String(body.order_access_token || '');
      if (!/^[0-9a-f]{64}$/i.test(token)) return json(res, 400, { success: false, error: 'This secure checkout session is incomplete. Please return to checkout and start again.' });
      const idempotency = body.idempotency_key || randomUUID();
      const { data, error } = await db.rpc('create_jabiyen_account_cod_order', { p_user_id: auth.user.id, p_address_id: String(body.address_id), p_idempotency_key: idempotency, p_access_token_hash: hashToken(token), p_request_fingerprint: requestFingerprint(req), p_delivery_type: body.delivery_type || 'Standard', p_items: body.items.map((item: any) => ({ product_id: item.product_id, variant_id: item.variant_id || null, quantity: Number(item.quantity) })) });
      if (error) throw error; if (!data?.ok) return json(res, 409, { success: false, error: data?.message || 'We could not complete this order.' });
      let confirmationEmailSent = false;
      if (!data.duplicate && data.order?.order_number) {
        const confirmationToken = randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + orderConfirmationMinutes() * 60 * 1000).toISOString();
        const { error: tokenError } = await db.from('orders').update({ confirmation_token_hash: hashToken(confirmationToken), confirmation_expires_at: expiresAt }).eq('order_number', data.order.order_number).eq('customer_user_id', auth.user.id);
        if (tokenError) throw tokenError;
        const payload = await getOrderEmailPayload(db, data.order.order_number);
        if (payload?.customer?.email && isMailConfigured()) {
          try {
            const url = `${appBaseUrl()}/order-confirm?order=${encodeURIComponent(data.order.order_number)}&token=${encodeURIComponent(confirmationToken)}`;
            await sendAuditedMail(db, { to: payload.customer.email, ...orderConfirmationRequestEmail(payload.customer.name || auth.user.first_name, data.order.order_number, url, orderConfirmationMinutes()) }, { user_id: auth.user.id, order_id: data.order.id, order_number: data.order.order_number, email_type: 'order_confirmation_initial', reason: 'New cash-on-delivery order created', confirmation_stage: 'initial' });
            confirmationEmailSent = true;
          } catch (mailError: any) { console.error('[JABIYEN_ORDER_CONFIRMATION_REQUEST]', mailError?.message || 'unknown'); }
        }
      }
      return json(res, data.duplicate ? 200 : 201, { success: true, order: data.order, access_token: token, confirmation_email_sent: confirmationEmailSent, message: data.duplicate ? 'Your order has already been received.' : confirmationEmailSent ? 'Your order is pending confirmation. Check your email to confirm it.' : 'Your order is pending confirmation.' });
    }
    if (req.method === 'GET' && path.startsWith('orders/')) {
      const orderNumber = path.slice(7).toUpperCase(); const token = String(req.headers['x-order-access-token'] || ''); if (!token) return json(res, 404, { success: false, error: 'Order not found.' });
      const { data, error } = await db.rpc('get_jabiyen_public_order', { p_order_number: orderNumber, p_access_token_hash: hashToken(token) }); if (error) throw error; return data ? json(res, 200, { success: true, order: data }) : json(res, 404, { success: false, error: 'Order not found.' });
    }
    return json(res, 404, { error: 'JABIYEN API route not found.' });
  } catch (error: any) {
    console.error('[JABIYEN_LOCAL_API]', error?.code || error?.message || 'unknown');
    const detail = String(error?.message || '');
    const migrationError = /column .* does not exist|relation .* does not exist|schema cache|could not find the table/i.test(detail);
    return json(res, 503, { success: false, error: path === 'orders' ? orderServiceError(error) : migrationError && (path === 'account' || path.startsWith('account/')) ? 'Account database migration is incomplete. Please apply the latest JABIYEN Supabase migrations.' : 'JABIYEN service is temporarily unavailable.' });
  }
}
