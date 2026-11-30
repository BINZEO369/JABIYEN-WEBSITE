import express from 'express';
import cors from 'cors';
import { config } from './config';
import publicCatalog from './public-catalog';
import contentRouter from './content';
import footerHome from './footer-home';
import healthRouter from './health';
import shippingRouter from './shipping';
import ordersRouter from './orders';
import { authenticateJabiyenAdmin, getJabiyenAdmin, getJabiyenAuthClient } from './jabiyen-api';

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
    return res.status(200).json({ success: true, data: { session: data.session, user: data.user, admin } });
  } catch (error: any) {
    console.error('[JABIYEN_ADMIN_LOGIN]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'JABIYEN admin authentication is temporarily unavailable.' });
  }
});

app.get(['/api/admin/session', '/api/admin/me', '/api/auth/session'], async (req, res) => {
  try {
    return adminSessionResponse(res, await authenticateJabiyenAdmin(req));
  } catch (error: any) {
    console.error('[JABIYEN_ADMIN_SESSION]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'JABIYEN admin session verification is temporarily unavailable.' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  return res.status(200).json({ success: true, message: 'JABIYEN admin session cleared.' });
});

app.use(publicCatalog);
app.use(contentRouter);
app.use(footerHome);
app.use(healthRouter);
app.use(shippingRouter);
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
