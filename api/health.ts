import { Router } from 'express';
import { db } from './db';

const router = Router();

router.get('/api/health', async (_req, res) => {
  const started = Date.now();
  try {
    const [products, orders, categories] = await Promise.all([
      db.from('products').select('id', { count: 'exact', head: true }),
      db.from('orders').select('id', { count: 'exact', head: true }),
      db.from('categories').select('id', { count: 'exact', head: true }),
    ]);
    const failed = [products, orders, categories].find((result) => result.error);
    if (failed?.error) throw failed.error;
    return res.status(200).json({
      success: true,
      status: 'healthy',
      service: 'JABIYEN API',
      database: 'connected',
      latency_ms: Date.now() - started,
      counts: { products: products.count ?? 0, orders: orders.count ?? 0, categories: categories.count ?? 0 },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return res.status(503).json({
      success: false,
      status: 'unhealthy',
      database: 'unavailable',
      error: error?.message || 'Database check failed',
      timestamp: new Date().toISOString(),
    });
  }
});

router.get('/api/endpoints', (_req, res) => {
  return res.status(200).json({
    success: true,
    service: 'JABIYEN API',
    version: '1.0.0',
    endpoints: [
      { method: 'GET', path: '/api/health' },
      { method: 'GET', path: '/api/endpoints' },
      { method: 'GET', path: '/api/products' },
      { method: 'GET', path: '/api/product/:slug' },
      { method: 'GET', path: '/api/categories' },
      { method: 'GET', path: '/api/categories/:slug/products' },
      { method: 'GET', path: '/api/subcategories/:slug' },
      { method: 'GET', path: '/api/subcategories/:slug/products' },
      { method: 'GET', path: '/api/menu' },
      { method: 'GET', path: '/api/hero' },
      { method: 'GET', path: '/api/hero-videos' },
      { method: 'GET', path: '/api/hero-secondary' },
      { method: 'GET', path: '/api/home-showcase/complete' },
      { method: 'GET', path: '/api/product-colors' },
      { method: 'GET', path: '/api/product-variants' },
      { method: 'GET', path: '/api/product-videos' },
      { method: 'GET', path: '/api/product-banners' },
      { method: 'GET', path: '/api/footer/complete' },
      { method: 'GET', path: '/api/footer/currencies' },
      { method: 'GET', path: '/api/about-us/all' },
      { method: 'GET', path: '/api/stories' },
      { method: 'GET', path: '/api/faqs' },
      { method: 'GET', path: '/api/blog/all' },
      { method: 'GET', path: '/api/shipping/quote' },
      { method: 'POST', path: '/api/orders' },
      { method: 'GET', path: '/api/orders/:orderNumber' },
    ],
  });
});

export default router;
