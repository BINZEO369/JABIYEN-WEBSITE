import express from 'express';
import cors from 'cors';
import { config } from './config';
import publicCatalog from './public-catalog';
import contentRouter from './content';
import footerHome from './footer-home';
import healthRouter from './health';
import shippingRouter from './shipping';
import checkoutQuoteRouter from './checkout-quote';
import ordersRouter from './orders';
import { authenticateJabiyenAdmin, getJabiyenAdmin, getJabiyenAuthClient, getJabiyenDb } from './jabiyen-api';
import { handleAccountRequest } from './account';

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: false,
  })
);
app.use(express.json({ limit: '1mb' }));

const apiInfo = (_req: express.Request, res: express.Response) => res.status(200).json({
  success: true,
  service: 'JABIYEN API',
  status: 'online',
  message: 'Standalone JABIYEN API is running.',
  health: '/api/health',
  endpoints: '/api/endpoints',
  database: config.supabaseUrl ? 'configured' : 'not_configured',
});
app.get('/', apiInfo);
app.get('/api', apiInfo);

app.use('/api', async (req, res, next) => {
  const path = req.path.replace(/^\/+/, '');
  if (path.startsWith('auth/') || path === 'account' || path.startsWith('account/')) {
    try {
      if (await handleAccountRequest(req, res, path)) return;
    } catch (error: any) {
      console.error('[JABIYEN_ACCOUNT_API]', error?.message || 'unknown');
      const detail = String(error?.message || '');
      const migrationError = /column .* does not exist|relation .* does not exist|schema cache|could not find the table/i.test(detail);
      return res.status(503).json({ success: false, error: migrationError ? 'Account database migration is incomplete. Please apply the latest JABIYEN Supabase migrations.' : 'Account service is temporarily unavailable.' });
    }
  }
  return next();
});

const adminSessionResponse = (res: express.Response, auth: any) => {
  if (!auth.ok) return res.status(auth.status).json({ success: false, error: auth.error });
  return res.status(200).json({ success: true, data: { user: { id: auth.user.id, email: auth.user.email }, admin: auth.admin } });
};

app.post('/api/admin/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return res.status(422).json({ success: false, error: 'Admin email and password are required' });
    const { data, error } = await getJabiyenAuthClient().auth.signInWithPassword({ email, password });
    if (error || !data.user || !data.session) return res.status(401).json({ success: false, error: 'Invalid admin email or password' });
    const { data: admin, error: adminError } = await getJabiyenAdmin(data.user.id);
    if (adminError) return res.status(503).json({ success: false, error: 'Could not verify JABIYEN admin access' });
    if (!admin || admin.is_active !== true) return res.status(403).json({ success: false, error: 'Active JABIYEN admin access required' });
    await getJabiyenDb().from('admin_activity_logs').insert({ admin_id: admin.id, action: 'admin_login', entity_type: 'admin', entity_id: admin.id, details: { email } });
    return res.status(200).json({ success: true, data: { session: data.session, user: data.user, admin } });
  } catch (error: any) {
    console.error('[JABIYEN_ADMIN_LOGIN]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'JABIYEN admin authentication is temporarily unavailable.' });
  }
});

app.get(['/api/admin/session', '/api/admin/me'], async (req, res) => {
  try {
    return adminSessionResponse(res, await authenticateJabiyenAdmin(req));
  } catch (error: any) {
    console.error('[JABIYEN_ADMIN_SESSION]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'JABIYEN admin session verification is temporarily unavailable.' });
  }
});

app.get('/api/countries', async (_req, res) => {
  try {
    const { data, error } = await getJabiyenDb().from('countries').select('country_code,country_name,calling_code,currency_code,currency_symbol,language_code,timezone,is_rtl,is_default,sort_order').eq('is_active', true).order('sort_order', { ascending: true }).limit(250);
    if (error) throw error;
    return res.status(200).json({ success: true, data: data || [] });
  } catch (error: any) {
    console.error('[JABIYEN_COUNTRIES]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'Country list is temporarily unavailable.' });
  }
});

app.use(publicCatalog);
app.use(contentRouter);
app.use(footerHome);
app.use(healthRouter);
app.use(shippingRouter);
app.use(checkoutQuoteRouter);
app.use(ordersRouter);

app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'JABIYEN API route not found.' });
});

if (process.env.VERCEL !== '1') {
  app.listen(config.port, () => {
    console.log(`JABIYEN API listening on port ${config.port}`);
  });
}

export default app;
