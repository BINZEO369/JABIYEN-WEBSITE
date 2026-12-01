import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getJabiyenDb, hashToken } from './jabiyen-api';

type RequestLike = NextApiRequest | any;
type ResponseLike = NextApiResponse | any;

const send = (res: ResponseLike, status: number, body: unknown) => { res.status(status).json(body); return true; };
const id = (value: unknown) => String(value || '').trim();
const safeUser = (user: any) => user ? { id: user.id, email: user.email, phone: user.phone_number, created_at: user.account_created_at, first_name: user.first_name, last_name: user.last_name } : null;

const hashPassword = (password: string) => {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
};
const verifyPassword = (password: string, stored: string | null) => {
  if (!stored?.startsWith('scrypt$')) return false;
  const [, salt, digest] = stored.split('$');
  if (!salt || !digest) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(digest, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
const sessionExpiry = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

async function requireUser(req: RequestLike) {
  const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return { ok: false as const, status: 401, error: 'Sign-in required' };
  const db = getJabiyenDb();
  const { data: session, error: sessionError } = await db.from('user_sessions').select('id,user_id,session_expires_at').eq('session_token_hash', hashToken(token)).is('revoked_at', null).gt('session_expires_at', new Date().toISOString()).maybeSingle();
  if (sessionError || !session) return { ok: false as const, status: 401, error: 'Invalid or expired session' };
  await db.from('user_sessions').update({ last_activity_at: new Date().toISOString() }).eq('id', session.id);
  const { data: user, error: userError } = await db.from('users').select('*').eq('id', session.user_id).maybeSingle();
  if (userError || !user) return { ok: false as const, status: 401, error: 'Account not found' };
  return { ok: true as const, user, token, session };
}

const tableFor = (path: string) => ({
  preferences: 'user_preferences',
  sizes: 'user_sizes',
  'favorite-brands': 'user_favorite_brands',
  wishlists: 'user_wishlist',
  sessions: 'user_sessions',
  notifications: 'user_notifications',
  'notification-preferences': 'user_notification_preferences',
  'social-accounts': 'user_social_accounts',
  verifications: 'user_verifications',
  'login-history': 'user_login_history',
  settings: 'user_account_settings',
} as Record<string, string>)[path];

export async function handleAccountRequest(req: RequestLike, res: ResponseLike, path: string): Promise<boolean> {
  if (req.method === 'GET' && path === 'auth/session') {
    const auth = await requireUser(req);
    if (!auth.ok) return send(res, auth.status, { success: false, error: auth.error });
    return send(res, 200, { success: true, data: { user: safeUser(auth.user), session: { access_token: auth.token, expires_at: auth.session.session_expires_at } } });
  }

  if (req.method === 'POST' && path === 'auth/logout') {
    const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (token) await getJabiyenDb().from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('session_token_hash', hashToken(token));
    return send(res, 200, { success: true, message: 'Session ended.' });
  }

  if (req.method === 'POST' && path === 'auth/sign-up') {
    const email = id(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = id(req.body?.name) || id(req.body?.first_name);
    const countryCode = id(req.body?.country_code).toUpperCase();
    if (!email || password.length < 8) return send(res, 422, { success: false, error: 'A valid email and password of at least 8 characters are required.' });
    if (!countryCode) return send(res, 422, { success: false, error: 'Please select your country.' });
    const db = getJabiyenDb();
    const { data: country, error: countryError } = await db.from('countries').select('country_code,language_code,currency_code,timezone').eq('country_code', countryCode).eq('is_active', true).maybeSingle();
    if (countryError) throw countryError;
    if (!country) return send(res, 422, { success: false, error: 'Selected country is not available.' });
    const { data: existing, error: existingError } = await db.from('users').select('id').eq('email', email).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return send(res, 409, { success: false, error: 'An account with this email already exists.' });
    const user = { id: randomUUID(), first_name: id(req.body?.first_name) || name || null, last_name: id(req.body?.last_name) || null, email, password_hash: hashPassword(password), phone_number: null, country_code: countryCode, account_status: 'active', email_verified_at: new Date().toISOString() };
    const { data, error } = await db.from('users').insert(user).select('*').single();
    if (error) throw error;
    const rawToken = randomBytes(32).toString('hex');
    const expiresAt = sessionExpiry();
    await Promise.all([
      db.from('user_profiles').insert({ user_id: user.id }),
      db.from('user_preferences').insert({ user_id: user.id }),
      db.from('user_notification_preferences').insert({ user_id: user.id }),
      db.from('user_account_settings').insert({ user_id: user.id, country_code: country.country_code, preferred_language: country.language_code, preferred_currency: country.currency_code, timezone: country.timezone }),
      db.from('user_wishlist').insert({ user_id: user.id, wishlist_name: 'My Wishlist' }),
      db.from('user_sessions').insert({ user_id: user.id, session_token_hash: hashToken(rawToken), device_name: id(req.body?.device_name) || null, ip_address: req.headers?.['x-forwarded-for'] || null, browser_information: id(req.headers?.['user-agent']) || null, session_expires_at: expiresAt, last_activity_at: new Date().toISOString() }),
    ]);
    return send(res, 201, { success: true, data: { user: safeUser(data), session: { access_token: rawToken, expires_at: expiresAt }, requires_email_confirmation: false } });
  }

  if (req.method === 'POST' && path === 'auth/sign-in') {
    const email = id(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return send(res, 422, { success: false, error: 'Email and password are required.' });
    const db = getJabiyenDb();
    const { data: user } = await db.from('users').select('*').eq('email', email).maybeSingle();
    if (!user || !verifyPassword(password, user.password_hash)) {
      if (user) await db.from('user_login_history').insert({ user_id: user.id, ip_address: req.headers?.['x-forwarded-for'] || null, device_name: id(req.body?.device_name) || null, browser_information: id(req.headers?.['user-agent']) || null, login_status: 'failed' });
      return send(res, 401, { success: false, error: 'Invalid email or password.' });
    }
    const rawToken = randomBytes(32).toString('hex');
    const expiresAt = sessionExpiry();
    await Promise.all([
      db.from('users').update({ last_login_at: new Date().toISOString() }).eq('id', user.id),
      db.from('user_login_history').insert({ user_id: user.id, ip_address: req.headers?.['x-forwarded-for'] || null, device_name: id(req.body?.device_name) || null, browser_information: id(req.headers?.['user-agent']) || null, login_status: 'success' }),
      db.from('user_sessions').insert({ user_id: user.id, session_token_hash: hashToken(rawToken), device_name: id(req.body?.device_name) || null, ip_address: req.headers?.['x-forwarded-for'] || null, browser_information: id(req.headers?.['user-agent']) || null, session_expires_at: expiresAt, last_activity_at: new Date().toISOString() }),
    ]);
    return send(res, 200, { success: true, data: { user: safeUser(user), session: { access_token: rawToken, expires_at: expiresAt } } });
  }

  if (path !== 'account' && !path.startsWith('account/')) return false;
  const auth = await requireUser(req);
  if (!auth.ok) return send(res, auth.status, { success: false, error: auth.error });
  const db = getJabiyenDb();
  const userId = auth.user.id;
  const rest = path.slice('account/'.length);
  const parts = rest.split('/').filter(Boolean);
  const resource = parts[0] || '';
  const resourceId = parts[1];

  if (req.method === 'GET' && rest === '') {
    const [user, profile, addresses, preferences, sizes, brands, wishlists, sessions, notifications, notificationPreferences, socialAccounts, verifications, loginHistory, settings] = await Promise.all([
      db.from('users').select('id,first_name,last_name,email,phone_number,country_code,email_verified_at,phone_verified_at,account_status,account_created_at,last_login_at').eq('id', userId).maybeSingle(),
      db.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(),
      db.from('user_addresses').select('*').eq('user_id', userId).order('is_default', { ascending: false }).order('created_at', { ascending: false }),
      db.from('user_preferences').select('*').eq('user_id', userId).maybeSingle(),
      db.from('user_sizes').select('*').eq('user_id', userId).order('created_at'),
      db.from('user_favorite_brands').select('*').eq('user_id', userId).order('brand_name'),
      db.from('user_wishlist').select('*,user_wishlist_items(*)').eq('user_id', userId).order('created_at'),
      db.from('user_sessions').select('id,device_name,ip_address,browser_information,session_expires_at,last_activity_at,revoked_at,created_at').eq('user_id', userId).order('last_activity_at', { ascending: false }),
      db.from('user_notifications').select('id,notification_type,title,message,is_read,read_at,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
      db.from('user_notification_preferences').select('*').eq('user_id', userId).maybeSingle(),
      db.from('user_social_accounts').select('id,provider,provider_user_id,provider_email,created_at').eq('user_id', userId).order('created_at'),
      db.from('user_verifications').select('id,verification_type,token_expires_at,verification_date,created_at').eq('user_id', userId).order('created_at', { ascending: false }),
      db.from('user_login_history').select('id,ip_address,device_name,browser_information,login_status,login_date').eq('user_id', userId).order('login_date', { ascending: false }).limit(50),
      db.from('user_account_settings').select('*').eq('user_id', userId).maybeSingle(),
    ]);
    const failed = [user, profile, addresses, preferences, sizes, brands, wishlists, sessions, notifications, notificationPreferences, socialAccounts, verifications, loginHistory, settings].find((x: any) => x.error);
    if (failed?.error) throw failed.error;
    return send(res, 200, { success: true, data: { user: user.data, profile: profile.data, addresses: addresses.data || [], preferences: preferences.data, sizes: sizes.data || [], favorite_brands: brands.data || [], wishlists: wishlists.data || [], sessions: sessions.data || [], notifications: notifications.data || [], notification_preferences: notificationPreferences.data, social_accounts: socialAccounts.data || [], verifications: verifications.data || [], login_history: loginHistory.data || [], account_settings: settings.data } });
  }

  if (resource === 'profile' && ['GET', 'PATCH', 'PUT'].includes(req.method || '')) {
    if (req.method === 'GET') { const { data, error } = await db.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(); if (error) throw error; return send(res, 200, { success: true, data }); }
    const { data, error } = await db.from('user_profiles').upsert({ user_id: userId, profile_picture: req.body?.profile_picture ?? null, date_of_birth: req.body?.date_of_birth || null, gender: req.body?.gender || null }, { onConflict: 'user_id' }).select().single(); if (error) throw error; return send(res, 200, { success: true, data });
  }

  if (resource === 'addresses') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_addresses').select('*').eq('user_id', userId).order('is_default', { ascending: false }).order('created_at', { ascending: false }); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (req.method === 'POST') { const payload = { ...req.body, user_id: userId }; delete payload.id; const { data, error } = await db.from('user_addresses').insert(payload).select().single(); if (error) throw error; return send(res, 201, { success: true, data }); }
    if (resourceId && req.method === 'PATCH') { const { user_id: _ignored, id: _id, ...changes } = req.body || {}; const { data, error } = await db.from('user_addresses').update(changes).eq('id', resourceId).eq('user_id', userId).select().single(); if (error) throw error; return send(res, 200, { success: true, data }); }
    if (resourceId && req.method === 'DELETE') { const { error } = await db.from('user_addresses').delete().eq('id', resourceId).eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true }); }
  }

  if (resource === 'preferences' || resource === 'notification-preferences' || resource === 'settings') {
    const table = resource === 'preferences' ? 'user_preferences' : resource === 'notification-preferences' ? 'user_notification_preferences' : 'user_account_settings';
    if (req.method === 'GET') { const { data, error } = await db.from(table).select('*').eq('user_id', userId).maybeSingle(); if (error) throw error; return send(res, 200, { success: true, data }); }
    if (req.method === 'PATCH' || req.method === 'PUT') { const { data, error } = await db.from(table).upsert({ ...req.body, user_id: userId }, { onConflict: 'user_id' }).select().single(); if (error) throw error; return send(res, 200, { success: true, data }); }
  }

  if (resource === 'sizes' || resource === 'favorite-brands') {
    const table = resource === 'sizes' ? 'user_sizes' : 'user_favorite_brands';
    if (req.method === 'GET') { const { data, error } = await db.from(table).select('*').eq('user_id', userId).order('created_at'); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (req.method === 'POST') { const { data, error } = await db.from(table).insert({ ...req.body, user_id: userId }).select().single(); if (error) throw error; return send(res, 201, { success: true, data }); }
    if (resourceId && req.method === 'DELETE') { const { error } = await db.from(table).delete().eq('id', resourceId).eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true }); }
  }

  if (resource === 'wishlists') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_wishlist').select('*,user_wishlist_items(*)').eq('user_id', userId).order('created_at'); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (req.method === 'POST' && !resourceId) { const { data, error } = await db.from('user_wishlist').insert({ user_id: userId, wishlist_name: id(req.body?.wishlist_name) || 'My Wishlist' }).select().single(); if (error) throw error; return send(res, 201, { success: true, data }); }
    if (resourceId && parts[2] === 'items' && req.method === 'POST') { const { data: owner, error: ownerError } = await db.from('user_wishlist').select('id').eq('id', resourceId).eq('user_id', userId).maybeSingle(); if (ownerError) throw ownerError; if (!owner) return send(res, 404, { success: false, error: 'Wishlist not found.' }); const { data, error } = await db.from('user_wishlist_items').insert({ wishlist_id: resourceId, product_id: Number(req.body?.product_id) }).select().single(); if (error) throw error; return send(res, 201, { success: true, data }); }
    if (resourceId && parts[2] === 'items' && parts[3] && req.method === 'DELETE') { const { data: owner, error: ownerError } = await db.from('user_wishlist').select('id').eq('id', resourceId).eq('user_id', userId).maybeSingle(); if (ownerError) throw ownerError; if (!owner) return send(res, 404, { success: false, error: 'Wishlist not found.' }); const { error } = await db.from('user_wishlist_items').delete().eq('id', parts[3]).eq('wishlist_id', resourceId); if (error) throw error; return send(res, 200, { success: true }); }
    if (resourceId && req.method === 'DELETE') { const { error } = await db.from('user_wishlist').delete().eq('id', resourceId).eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true }); }
  }

  if (resource === 'sessions') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_sessions').select('id,device_name,ip_address,browser_information,session_expires_at,last_activity_at,revoked_at,created_at').eq('user_id', userId).order('last_activity_at', { ascending: false }); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (resourceId && req.method === 'DELETE') { const { error } = await db.from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', resourceId).eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true }); }
  }

  if (resource === 'notifications') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_notifications').select('id,notification_type,title,message,is_read,read_at,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (resourceId && req.method === 'PATCH') { const { data, error } = await db.from('user_notifications').update({ is_read: req.body?.is_read !== false, read_at: req.body?.is_read === false ? null : new Date().toISOString() }).eq('id', resourceId).eq('user_id', userId).select().single(); if (error) throw error; return send(res, 200, { success: true, data }); }
  }

  if (resource === 'social-accounts') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_social_accounts').select('id,provider,provider_user_id,provider_email,created_at').eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (req.method === 'POST') { const { data, error } = await db.from('user_social_accounts').insert({ ...req.body, user_id: userId }).select('id,provider,provider_user_id,provider_email,created_at').single(); if (error) throw error; return send(res, 201, { success: true, data }); }
    if (resourceId && req.method === 'DELETE') { const { error } = await db.from('user_social_accounts').delete().eq('id', resourceId).eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true }); }
  }

  if (resource === 'verifications') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_verifications').select('id,verification_type,token_expires_at,verification_date,created_at').eq('user_id', userId).order('created_at', { ascending: false }); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (req.method === 'POST') { const rawToken = randomBytes(32).toString('hex'); const { data, error } = await db.from('user_verifications').insert({ user_id: userId, verification_type: id(req.body?.verification_type) || 'email', verification_token_hash: hashToken(rawToken), token_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }).select('id,verification_type,token_expires_at,created_at').single(); if (error) throw error; return send(res, 201, { success: true, data }); }
  }

  if (resource === 'login-history' && req.method === 'GET') { const { data, error } = await db.from('user_login_history').select('id,ip_address,device_name,browser_information,login_status,login_date').eq('user_id', userId).order('login_date', { ascending: false }).limit(100); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }

  if (rest === '' && (req.method === 'PATCH' || req.method === 'PUT')) {
    const allowed = ['first_name', 'last_name', 'phone_number', 'country_code'];
    const payload = Object.fromEntries(allowed.filter((key) => req.body?.[key] !== undefined).map((key) => [key, req.body[key]]));
    const { data, error } = await db.from('users').update(payload).eq('id', userId).select('id,first_name,last_name,email,phone_number,country_code,email_verified_at,phone_verified_at,account_status,account_created_at,last_login_at').single(); if (error) throw error; return send(res, 200, { success: true, data });
  }

  return send(res, 404, { success: false, error: 'Account endpoint not found.' });
}
