import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { OAuth2Client } from 'google-auth-library';
import { getJabiyenDb, hashToken } from './jabiyen-api';
import { appBaseUrl, isMailConfigured, passwordResetEmail, resetMinutes, verificationEmail, verificationMinutes, welcomeEmail } from './mailer';
import { sendAuditedMail } from './email-audit';

type RequestLike = NextApiRequest | any;
type ResponseLike = NextApiResponse | any;

const send = (res: ResponseLike, status: number, body: unknown) => { res.status(status).json(body); return true; };
const id = (value: unknown) => String(value || '').trim();
const safeUser = (user: any) => user ? { id: user.id, email: user.email, phone: user.phone_number, phone_number: user.phone_number, country_code: user.country_code, email_verified_at: user.email_verified_at, account_status: user.account_status, created_at: user.account_created_at || user.created_at || null, first_name: user.first_name, last_name: user.last_name } : null;

const addressFields = ['address_type', 'country', 'state_province', 'city', 'street_address', 'apartment_suite', 'postal_code', 'is_default'];
const addressChanges = (body: any): Record<string, any> => Object.fromEntries(addressFields.filter((field) => body?.[field] !== undefined).map((field) => [field, field === 'is_default' ? body[field] === true : id(body[field]) || null]));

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
const verificationExpiry = (minutes: number) => new Date(Date.now() + minutes * 60 * 1000).toISOString();
const resetExpiry = (minutes: number) => new Date(Date.now() + minutes * 60 * 1000).toISOString();
const env = (name: string, fallback = '') => String(process.env[name] || fallback).trim();
const header = (req: RequestLike, name: string) => id(req.headers?.[name] || req.headers?.[name.toLowerCase()]);
const normalizedCountry = (value: unknown) => {
  const country = id(value).toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : '';
};
// Edge/proxy country is approximate (VPNs and proxies can affect it), not GPS.
const detectedCountryCode = (req: RequestLike) =>
  normalizedCountry(header(req, 'x-vercel-ip-country')) ||
  normalizedCountry(header(req, 'cf-ipcountry')) ||
  normalizedCountry(header(req, 'x-country-code')) ||
  normalizedCountry((header(req, 'accept-language').match(/[-_]([A-Za-z]{2})(?:,|;|$)/) || [])[1]) ||
  normalizedCountry(env('GOOGLE_DEFAULT_COUNTRY_CODE', 'BD')) || 'BD';
const googlePictureUrl = (value: unknown) => {
  const picture = id(value);
  try {
    const url = new URL(picture);
    return url.protocol === 'https:' && (url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com')) ? url.toString() : null;
  } catch { return null; }
};
const googleClient = () => {
  const clientId = env('GOOGLE_CLIENT_ID');
  const clientSecret = env('GOOGLE_CLIENT_SECRET');
  const redirectUri = env('GOOGLE_REDIRECT_URI');
  return clientId && clientSecret && redirectUri ? { clientId, clientSecret, redirectUri, client: new OAuth2Client(clientId, clientSecret, redirectUri) } : null;
};
const googleState = (next: string, secret: string) => {
  const payload = Buffer.from(JSON.stringify({ next, issued_at: Date.now() })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
};
const readGoogleState = (value: string, secret: string) => {
  const [payload, signature] = value.split('.');
  const expected = createHmac('sha256', secret).update(payload || '').digest('base64url');
  if (!payload || !signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.issued_at > Date.now() - 10 * 60 * 1000 ? parsed : null;
  } catch { return null; }
};

async function createVerification(db: any, user: any, type: 'email' | 'password_reset') {
  const rawToken = randomBytes(32).toString('hex');
  const expiresAt = type === 'email' ? verificationExpiry(verificationMinutes()) : resetExpiry(resetMinutes());
  const { data, error } = await db.from('user_verifications').insert({
    user_id: user.id,
    verification_type: type,
    verification_token_hash: hashToken(rawToken),
    token_expires_at: expiresAt,
  }).select('id,verification_type,token_expires_at,created_at').single();
  if (error) throw error;
  return { rawToken, expiresAt, record: data };
}

async function sendWelcomeEmailOnce(db: any, user: any, options: { allowUntracked?: boolean } = {}) {
  if (!user?.id || !user?.email) return false;
  if (!isMailConfigured()) {
    console.error('[JABIYEN_WELCOME_EMAIL] SMTP is not configured; delivery will retry on the next successful sign-in.');
    return false;
  }
  const { data: existing, error: lookupError } = await db.from('email_delivery_logs').select('id').eq('user_id', user.id).eq('email_type', 'welcome').limit(1).maybeSingle();
  if (lookupError) {
    console.error('[JABIYEN_WELCOME_EMAIL_LOOKUP]', lookupError.message || 'unknown');
    if (!options.allowUntracked) return false;
    // The audit migration may not have reached the database yet. Initial
    // verification/signup must still deliver the welcome email.
  }
  if (existing) return true;
  try {
    await sendAuditedMail(db, { to: user.email, ...welcomeEmail(user.first_name) }, { user_id: user.id, email_type: 'welcome', reason: 'Account verification completed' });
    return true;
  } catch (error: any) {
    // Verification remains successful even if SMTP is temporarily unavailable.
    console.error('[JABIYEN_WELCOME_EMAIL]', error?.message || 'unknown');
    return false;
  }
}

async function completeGoogleSignIn(req: RequestLike, res: ResponseLike) {
  const config = googleClient();
  const appBaseUrl = env('APP_BASE_URL', 'http://localhost:3000').replace(/\/$/, '');
  const stateSecret = env('GOOGLE_OAUTH_STATE_SECRET', config?.clientSecret || '');
  const state = id(req.query?.state);
  const next = state && stateSecret ? readGoogleState(state, stateSecret)?.next : '/account';
  if (!config || !stateSecret || !next || typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return res.redirect(`${appBaseUrl}/sign-in?google_error=invalid_request`);
  const code = id(req.query?.code);
  if (!code) return res.redirect(`${appBaseUrl}/sign-in?google_error=missing_code`);
  const { tokens } = await config.client.getToken(code);
  if (!tokens.id_token) return res.redirect(`${appBaseUrl}/sign-in?google_error=missing_identity`);
  const ticket = await config.client.verifyIdToken({ idToken: tokens.id_token, audience: config.clientId });
  const googleUser = ticket.getPayload();
  if (!googleUser?.sub || !googleUser.email || googleUser.email_verified !== true) return res.redirect(`${appBaseUrl}/sign-in?google_error=unverified_google_email`);
  const db = getJabiyenDb();
  let { data: user, error: userError } = await db.from('users').select('*').eq('email', googleUser.email.toLowerCase()).maybeSingle();
  if (userError) throw userError;
  if (user && user.account_status !== 'active') return res.redirect(`${appBaseUrl}/sign-in?google_error=account_unavailable`);
  const googlePicture = googlePictureUrl(googleUser.picture);
  let googleUserCreated = false;
  if (!user) {
    const countryCode = detectedCountryCode(req);
    const { data: country } = await db.from('countries').select('country_code,language_code,currency_code,timezone').eq('country_code', countryCode).eq('is_active', true).maybeSingle();
    const created = { id: randomUUID(), first_name: googleUser.given_name || googleUser.name?.split(' ')[0] || null, last_name: googleUser.family_name || googleUser.name?.split(' ').slice(1).join(' ') || null, email: googleUser.email.toLowerCase(), password_hash: hashPassword(randomBytes(32).toString('hex')), phone_number: null, country_code: country?.country_code || countryCode, account_status: 'active', email_verified_at: new Date().toISOString() };
    const result = await db.from('users').insert(created).select('*').single();
    if (result.error) throw result.error;
    user = result.data;
    googleUserCreated = true;
    await Promise.all([
      db.from('user_profiles').insert({ user_id: user.id, profile_picture: googlePicture }),
      db.from('user_notification_preferences').insert({ user_id: user.id }),
      db.from('user_account_settings').insert({ user_id: user.id, country_code: country?.country_code || countryCode, preferred_language: country?.language_code || 'en', preferred_currency: country?.currency_code || 'USD', timezone: country?.timezone || 'UTC' }),
      db.from('user_wishlist').insert({ user_id: user.id, wishlist_name: 'My Wishlist' }),
    ]);
  } else {
    // Preserve a user-chosen avatar; hydrate only an empty profile from the
    // verified Google ID-token picture claim.
    if (googlePicture) {
      const { data: currentProfile } = await db.from('user_profiles').select('profile_picture').eq('user_id', user.id).maybeSingle();
      if (!currentProfile?.profile_picture) await db.from('user_profiles').upsert({ user_id: user.id, profile_picture: googlePicture }, { onConflict: 'user_id' });
    }
    if (!user.email_verified_at) {
      const verifiedAt = new Date().toISOString();
      const result = await db.from('users').update({ email_verified_at: verifiedAt }).eq('id', user.id).select('*').single();
      if (result.error) throw result.error;
      user = result.data;
    }
  }
  await sendWelcomeEmailOnce(db, user, { allowUntracked: googleUserCreated });
  const rawToken = randomBytes(32).toString('hex');
  const expiresAt = sessionExpiry();
  const now = new Date().toISOString();
  await Promise.all([
    db.from('users').update({ last_login_at: now }).eq('id', user.id),
    db.from('user_login_history').insert({ user_id: user.id, ip_address: req.headers?.['x-forwarded-for'] || null, device_name: 'Google OAuth', browser_information: id(req.headers?.['user-agent']) || null, login_status: 'success' }),
    db.from('user_sessions').insert({ user_id: user.id, session_token_hash: hashToken(rawToken), device_name: 'Google OAuth', ip_address: req.headers?.['x-forwarded-for'] || null, browser_information: id(req.headers?.['user-agent']) || null, session_expires_at: expiresAt, last_activity_at: now }),
  ]);
  return res.redirect(`${appBaseUrl}/google-callback?google_token=${encodeURIComponent(rawToken)}&next=${encodeURIComponent(next)}`);
}

async function sendVerificationEmail(db: any, user: any) {
  if (!isMailConfigured()) throw new Error('SMTP is not configured');
  const token = await createVerification(db, user, 'email');
  const url = `${appBaseUrl()}/verify-email?token=${encodeURIComponent(token.rawToken)}&email=${encodeURIComponent(user.email)}`;
  await sendAuditedMail(db, { to: user.email, ...verificationEmail(user.first_name, url, verificationMinutes()) }, { user_id: user.id, email_type: 'email_verification', reason: 'Account email verification requested' });
  return token.record;
}

async function getUserOrders(db: any, userId: string) {
  const { data: orderRows, error: orderError } = await db.from('orders')
    .select('id,order_number,status,created_at,updated_at,checkout_id')
    .eq('customer_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (orderError || !orderRows?.length) return [];
  const orderIds = orderRows.map((order: any) => order.id);
  const checkoutIds = orderRows.map((order: any) => order.checkout_id).filter(Boolean);
  const [{ data: checkouts }, { data: items }, { data: history }] = await Promise.all([
    checkoutIds.length ? db.from('checkout_sessions').select('id,currency,subtotal,delivery_fee,total_amount,delivery_type').in('id', checkoutIds) : Promise.resolve({ data: [] }),
    db.from('order_items').select('id,order_id,product_id,product_name,variant_name,sku,image_url,quantity,unit_price,line_total').in('order_id', orderIds).order('created_at', { ascending: true }),
    db.from('order_status_history').select('id,order_id,from_status,to_status,changed_by,note,created_at').in('order_id', orderIds).order('created_at', { ascending: true }),
  ]);
  const checkoutById = Object.fromEntries((checkouts || []).map((checkout: any) => [checkout.id, checkout]));
  const itemsByOrder = (items || []).reduce((result: Record<string, any[]>, item: any) => { (result[item.order_id] ||= []).push(item); return result; }, {});
  const historyByOrder = (history || []).reduce((result: Record<string, any[]>, entry: any) => { (result[entry.order_id] ||= []).push(entry); return result; }, {});
  return orderRows.map((order: any) => ({ ...order, checkout_session: checkoutById[order.checkout_id] || null, items: itemsByOrder[order.id] || [], status_history: historyByOrder[order.id] || [] }));
}

export async function requireUser(req: RequestLike) {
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

export async function handleAccountRequest(req: RequestLike, res: ResponseLike, path: string): Promise<boolean> {
  if (req.method === 'GET' && path === 'auth/google/start') {
    const config = googleClient();
    const appBaseUrl = env('APP_BASE_URL', 'http://localhost:3000').replace(/\/$/, '');
    const stateSecret = env('GOOGLE_OAUTH_STATE_SECRET', config?.clientSecret || '');
    if (!config || !stateSecret) return send(res, 503, { success: false, error: 'Google sign-in is not configured yet.' });
    const next = id(req.query?.next);
    const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/account';
    const url = config.client.generateAuthUrl({ access_type: 'offline', scope: ['openid', 'email', 'profile'], prompt: 'select_account', state: googleState(safeNext, stateSecret) });
    return res.redirect(url);
  }
  if (req.method === 'GET' && path === 'auth/google/callback') {
    try { return await completeGoogleSignIn(req, res); }
    catch (error: any) { console.error('[JABIYEN_GOOGLE_OAUTH]', error?.message || 'unknown'); return res.redirect(`${env('APP_BASE_URL', 'http://localhost:3000').replace(/\/$/, '')}/sign-in?google_error=oauth_failed`); }
  }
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

  if (req.method === 'GET' && path === 'auth/verify-email') {
    const token = id(req.query?.token);
    const email = id(req.query?.email).toLowerCase();
    if (!token || !email) return send(res, 422, { success: false, error: 'Verification token and email are required.' });
    const db = getJabiyenDb();
    const { data: user, error: userError } = await db.from('users').select('id,email,first_name').eq('email', email).maybeSingle();
    if (userError || !user) return send(res, 400, { success: false, error: 'Invalid verification link.' });
    const { data: verification, error } = await db.from('user_verifications').select('id,token_expires_at').eq('user_id', user.id).eq('verification_type', 'email').eq('verification_token_hash', hashToken(token)).is('verification_date', null).gt('token_expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error || !verification) return send(res, 400, { success: false, error: 'This verification link is invalid or expired.' });
    const verifiedAt = new Date().toISOString();
    const { data: consumed, error: tokenUpdateError } = await db.from('user_verifications').update({ verification_date: verifiedAt }).eq('id', verification.id).is('verification_date', null).select('id').maybeSingle();
    if (tokenUpdateError || !consumed) return send(res, 400, { success: false, error: 'This verification link is invalid, expired, or already used.' });
    const { error: userUpdateError } = await db.from('users').update({ email_verified_at: verifiedAt }).eq('id', user.id).is('email_verified_at', null);
    if (userUpdateError) throw userUpdateError;
    await sendWelcomeEmailOnce(db, { ...user, email_verified_at: verifiedAt }, { allowUntracked: true });
    const rawSessionToken = randomBytes(32).toString('hex');
    const expiresAt = sessionExpiry();
    const [{ error: sessionError }, { error: historyError }] = await Promise.all([
      db.from('user_sessions').insert({ user_id: user.id, session_token_hash: hashToken(rawSessionToken), device_name: id(req.headers?.['user-agent']) || null, ip_address: req.headers?.['x-forwarded-for'] || null, browser_information: id(req.headers?.['user-agent']) || null, session_expires_at: expiresAt, last_activity_at: verifiedAt }),
      db.from('user_login_history').insert({ user_id: user.id, ip_address: req.headers?.['x-forwarded-for'] || null, device_name: null, browser_information: id(req.headers?.['user-agent']) || null, login_status: 'success' }),
    ]);
    if (sessionError || historyError) throw sessionError || historyError;
    return send(res, 200, { success: true, message: 'Email address verified successfully.', data: { user: safeUser({ ...user, email_verified_at: verifiedAt }), session: { access_token: rawSessionToken, expires_at: expiresAt } } });
  }

  if (req.method === 'POST' && path === 'auth/password-reset/request') {
    const email = id(req.body?.email).toLowerCase();
    if (!email) return send(res, 422, { success: false, error: 'Email is required.' });
    const db = getJabiyenDb();
    const { data: user } = await db.from('users').select('id,email,first_name').eq('email', email).maybeSingle();
    // Always return the same response so account existence cannot be enumerated.
    if (user && isMailConfigured()) {
      const token = await createVerification(db, user, 'password_reset');
      const url = `${appBaseUrl()}/reset-password?token=${encodeURIComponent(token.rawToken)}&email=${encodeURIComponent(user.email)}`;
      await sendAuditedMail(db, { to: user.email, ...passwordResetEmail(user.first_name, url, resetMinutes()) }, { user_id: user.id, email_type: 'password_reset', reason: 'Password reset requested' });
    }
    return send(res, 202, { success: true, message: 'If an account exists for that email, a password reset link has been sent.' });
  }

  if (req.method === 'POST' && path === 'auth/password-reset/confirm') {
    const email = id(req.body?.email).toLowerCase();
    const token = id(req.body?.token);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !token || password.length < 8) return send(res, 422, { success: false, error: 'Email, reset token and a password of at least 8 characters are required.' });
    const db = getJabiyenDb();
    const { data: user } = await db.from('users').select('id').eq('email', email).maybeSingle();
    if (!user) return send(res, 400, { success: false, error: 'Invalid or expired password reset link.' });
    const { data: verification } = await db.from('user_verifications').select('id,token_expires_at').eq('user_id', user.id).eq('verification_type', 'password_reset').eq('verification_token_hash', hashToken(token)).is('verification_date', null).gt('token_expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!verification) return send(res, 400, { success: false, error: 'Invalid or expired password reset link.' });
    const resetAt = new Date().toISOString();
    const [{ error: passwordError }, { error: tokenError }] = await Promise.all([
      db.from('users').update({ password_hash: hashPassword(password) }).eq('id', user.id),
      db.from('user_verifications').update({ verification_date: resetAt }).eq('id', verification.id),
    ]);
    if (passwordError || tokenError) throw passwordError || tokenError;
    await db.from('user_sessions').update({ revoked_at: resetAt }).eq('user_id', user.id).is('revoked_at', null);
    return send(res, 200, { success: true, message: 'Password reset successfully. Please sign in again.' });
  }

  if (req.method === 'POST' && path === 'auth/email-verification/request') {
    const auth = await requireUser(req);
    if (!auth.ok) return send(res, auth.status, { success: false, error: auth.error });
    if (auth.user.email_verified_at) return send(res, 200, { success: true, message: 'Email address is already verified.' });
    try {
      const record = await sendVerificationEmail(getJabiyenDb(), auth.user);
      return send(res, 201, { success: true, data: record, message: 'Verification email sent.' });
    } catch (error: any) {
      console.error('[JABIYEN_EMAIL_VERIFICATION]', error?.message || 'unknown');
      return send(res, 503, { success: false, error: 'Verification email could not be sent. Please try again later.' });
    }
  }

  if (req.method === 'POST' && path === 'auth/email-verification/resend') {
    const email = id(req.body?.email).toLowerCase();
    if (!email) return send(res, 422, { success: false, error: 'Email is required.' });
    const db = getJabiyenDb();
    const { data: user } = await db.from('users').select('id,email,first_name,email_verified_at').eq('email', email).maybeSingle();
    if (user && !user.email_verified_at && isMailConfigured()) {
      try { await sendVerificationEmail(db, user); } catch (error: any) { console.error('[JABIYEN_EMAIL_VERIFICATION_RESEND]', error?.message || 'unknown'); }
    }
    return send(res, 202, { success: true, message: 'If the account is awaiting verification, a new verification link has been sent.' });
  }

  if (req.method === 'POST' && path === 'auth/sign-up') {
    const email = id(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = id(req.body?.name) || id(req.body?.first_name);
    const countryCode = detectedCountryCode(req);
    if (!email || password.length < 8) return send(res, 422, { success: false, error: 'A valid email and password of at least 8 characters are required.' });
    const db = getJabiyenDb();
    const { data: country, error: countryError } = await db.from('countries').select('country_code,language_code,currency_code,timezone').eq('country_code', countryCode).eq('is_active', true).maybeSingle();
    if (countryError) throw countryError;
    if (!country) return send(res, 422, { success: false, error: 'Selected country is not available.' });
    const { data: existing, error: existingError } = await db.from('users').select('id').eq('email', email).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return send(res, 409, { success: false, error: 'An account with this email already exists.' });
    const user = { id: randomUUID(), first_name: id(req.body?.first_name) || name || null, last_name: id(req.body?.last_name) || null, email, password_hash: hashPassword(password), phone_number: null, country_code: countryCode, account_status: 'active', email_verified_at: null };
    const { data, error } = await db.from('users').insert(user).select('*').single();
    if (error) throw error;
    await Promise.all([
      db.from('user_profiles').insert({ user_id: user.id }),
      db.from('user_notification_preferences').insert({ user_id: user.id }),
      db.from('user_account_settings').insert({ user_id: user.id, country_code: country.country_code, preferred_language: country.language_code, preferred_currency: country.currency_code, timezone: country.timezone }),
      db.from('user_wishlist').insert({ user_id: user.id, wishlist_name: 'My Wishlist' }),
    ]);
    if (!isMailConfigured()) {
      await db.from('users').delete().eq('id', user.id);
      return send(res, 503, { success: false, error: 'Email verification is temporarily unavailable. Please try again later.' });
    }
    try {
      const verification = await sendVerificationEmail(db, user);
      return send(res, 201, { success: true, data: { user: safeUser(data), verification_expires_at: verification.token_expires_at }, requires_email_confirmation: true, message: 'Account created. Check your email and verify your address before signing in.' });
    } catch (mailError: any) {
      console.error('[JABIYEN_SIGNUP_VERIFICATION_EMAIL]', mailError?.message || 'unknown');
      await db.from('users').delete().eq('id', user.id);
      return send(res, 503, { success: false, error: 'We could not send the verification email. Please try again later.' });
    }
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
    if (!user.email_verified_at) return send(res, 403, { success: false, error: 'Please verify your email address before signing in.', requires_email_confirmation: true });
    const rawToken = randomBytes(32).toString('hex');
    const expiresAt = sessionExpiry();
    await sendWelcomeEmailOnce(db, user);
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
    const [user, profile, addresses, orders, wishlists, sessions, notifications, notificationPreferences, socialAccounts, verifications, loginHistory, settings] = await Promise.all([
      db.from('users').select('*').eq('id', userId).maybeSingle(),
      db.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(),
      db.from('user_addresses').select('*').eq('user_id', userId).order('is_default', { ascending: false }).order('created_at', { ascending: false }),
      getUserOrders(db, userId),
      db.from('user_wishlist').select('*,user_wishlist_items(*)').eq('user_id', userId).order('created_at'),
      db.from('user_sessions').select('id,device_name,ip_address,browser_information,session_expires_at,last_activity_at,revoked_at,created_at').eq('user_id', userId).order('last_activity_at', { ascending: false }),
      db.from('user_notifications').select('id,notification_type,title,message,is_read,read_at,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
      db.from('user_notification_preferences').select('*').eq('user_id', userId).maybeSingle(),
      db.from('user_social_accounts').select('id,provider,provider_user_id,provider_email,created_at').eq('user_id', userId).order('created_at'),
      db.from('user_verifications').select('id,verification_type,token_expires_at,verification_date,created_at').eq('user_id', userId).order('created_at', { ascending: false }),
      db.from('user_login_history').select('id,ip_address,device_name,browser_information,login_status,login_date').eq('user_id', userId).order('login_date', { ascending: false }).limit(50),
      db.from('user_account_settings').select('*').eq('user_id', userId).maybeSingle(),
    ]);
// The user row is required for rendering. Optional panels can safely fall back
    // to empty/default data while schemas are migrated independently.
    const failed = [user].find((x: any) => x.error);
    if (failed?.error) throw failed.error;
    return send(res, 200, { success: true, data: { user: safeUser(user.data), profile: profile.data, addresses: addresses.data || [], orders: orders || [], preferences: null, sizes: [], favorite_brands: [], wishlists: wishlists.data || [], sessions: sessions.data || [], notifications: notifications.data || [], notification_preferences: notificationPreferences.data, social_accounts: socialAccounts.data || [], verifications: verifications.data || [], login_history: loginHistory.data || [], account_settings: settings.data } });
  }

  if (resource === 'profile' && ['GET', 'PATCH', 'PUT'].includes(req.method || '')) {
    if (req.method === 'GET') { const { data, error } = await db.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(); if (error) throw error; return send(res, 200, { success: true, data }); }
    const { data, error } = await db.from('user_profiles').upsert({ user_id: userId, profile_picture: req.body?.profile_picture ?? null, date_of_birth: req.body?.date_of_birth || null, gender: req.body?.gender || null }, { onConflict: 'user_id' }).select().single(); if (error) throw error; return send(res, 200, { success: true, data });
  }

  if (resource === 'addresses') {
    if (req.method === 'GET') { const { data, error } = await db.from('user_addresses').select('*').eq('user_id', userId).order('is_default', { ascending: false }).order('created_at', { ascending: false }); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }
    if (req.method === 'POST') {
      const changes = addressChanges(req.body || {});
      const payload: Record<string, any> = { ...changes, user_id: userId, address_type: id(req.body?.address_type) || 'shipping', is_default: req.body?.is_default === true };
      if (!payload.country || !payload.city || !payload.street_address) return send(res, 422, { success: false, error: 'Country, city and street address are required.' });
      const { data: country, error: countryError } = await db.from('countries').select('country_name').eq('is_active', true).ilike('country_name', id(req.body?.country)).maybeSingle();
      if (countryError) throw countryError;
      if (!country) return send(res, 422, { success: false, error: 'Please select a valid delivery country.' });
      payload.country = country.country_name;
      const { count, error: countError } = await db.from('user_addresses').select('id', { count: 'exact', head: true }).eq('user_id', userId);
      if (countError) throw countError;
      if ((count || 0) >= 2) return send(res, 409, { success: false, code: 'ADDRESS_LIMIT_REACHED', error: 'You can save up to 2 delivery addresses. Remove one before adding another.' });
      if (payload.is_default === true) await db.from('user_addresses').update({ is_default: false }).eq('user_id', userId);
      const { data, error } = await db.from('user_addresses').insert(payload).select().single(); if (error) throw error; return send(res, 201, { success: true, data });
    }
    if (resourceId && req.method === 'PATCH') { const changes = addressChanges(req.body || {}); if (changes.is_default === true) await db.from('user_addresses').update({ is_default: false }).eq('user_id', userId).neq('id', resourceId); const { data, error } = await db.from('user_addresses').update(changes).eq('id', resourceId).eq('user_id', userId).select().single(); if (error) throw error; return send(res, 200, { success: true, data }); }
    if (resourceId && req.method === 'DELETE') { const { error } = await db.from('user_addresses').delete().eq('id', resourceId).eq('user_id', userId); if (error) throw error; return send(res, 200, { success: true }); }
  }

  if (resource === 'notification-preferences' || resource === 'settings') {
    const table = resource === 'notification-preferences' ? 'user_notification_preferences' : 'user_account_settings';
    if (req.method === 'GET') { const { data, error } = await db.from(table).select('*').eq('user_id', userId).maybeSingle(); if (error) throw error; return send(res, 200, { success: true, data }); }
    if (req.method === 'PATCH' || req.method === 'PUT') {
      let payload = { ...req.body, user_id: userId };
      if (resource === 'settings') {
        // Country is assigned by the server during registration and cannot be
        // changed by a browser request. Other preferences remain editable.
        payload = { ...payload, country_code: auth.user.country_code };
      }
      const { data, error } = await db.from(table).upsert(payload, { onConflict: 'user_id' }).select().single();
      if (error) throw error;
      return send(res, 200, { success: true, data });
    }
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
    if (req.method === 'POST') {
      if (id(req.body?.verification_type) !== 'email') return send(res, 422, { success: false, error: 'Only email verification is currently supported.' });
      try {
        const record = await sendVerificationEmail(db, auth.user);
        return send(res, 201, { success: true, data: record, message: 'Verification email sent.' });
      } catch (error: any) {
        console.error('[JABIYEN_ACCOUNT_VERIFICATION]', error?.message || 'unknown');
        return send(res, 503, { success: false, error: 'Verification email could not be sent. Please try again later.' });
      }
    }
  }

  if (resource === 'login-history' && req.method === 'GET') { const { data, error } = await db.from('user_login_history').select('id,ip_address,device_name,browser_information,login_status,login_date').eq('user_id', userId).order('login_date', { ascending: false }).limit(100); if (error) throw error; return send(res, 200, { success: true, data: data || [] }); }

  if (rest === '' && (req.method === 'PATCH' || req.method === 'PUT')) {
    const allowed = ['first_name', 'last_name', 'phone_number'];
    const payload = Object.fromEntries(allowed.filter((key) => req.body?.[key] !== undefined).map((key) => [key, req.body[key]]));
    const { data, error } = await db.from('users').update(payload).eq('id', userId).select('id,first_name,last_name,email,phone_number,country_code,email_verified_at,phone_verified_at,account_status,account_created_at,last_login_at').single(); if (error) throw error; return send(res, 200, { success: true, data });
  }

  return send(res, 404, { success: false, error: 'Account endpoint not found.' });
}
