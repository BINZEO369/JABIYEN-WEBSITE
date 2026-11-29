import express from 'express';
import cors from 'cors';
import { config } from './config';
import publicCatalog from './public-catalog';
import contentRouter from './content';
import footerHome from './footer-home';
import healthRouter from './health';
import shippingRouter from './shipping';
import ordersRouter from './orders';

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
