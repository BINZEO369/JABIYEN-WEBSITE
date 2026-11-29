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
    origin: config.allowedOrigins,
    credentials: false,
  })
);
app.use(express.json({ limit: '1mb' }));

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
