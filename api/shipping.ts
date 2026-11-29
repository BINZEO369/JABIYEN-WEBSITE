import { Router } from 'express';
import { db } from './db';

const router = Router();

router.get('/api/shipping/quote', async (req, res) => {
  try {
    const { data, error } = await db.rpc('get_jabiyen_shipping_quote', {
      p_country_code: String(req.query.country_code || 'BD').toUpperCase(),
      p_state: String(req.query.state || ''),
      p_city: String(req.query.city || ''),
      p_postal_code: String(req.query.postal_code || ''),
      p_delivery_type: String(req.query.delivery_type || 'Standard'),
      p_subtotal: Number(req.query.subtotal || 0),
    });
    if (error) throw error;
    return data?.ok
      ? res.status(200).json({ success: true, quote: data.quote })
      : res.status(409).json({ success: false, error: data?.message || 'Delivery is not available.' });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'JABIYEN service is temporarily unavailable.' });
  }
});

export default router;
