import { Router } from 'express';
import { randomUUID, randomBytes, createHash, createHmac } from 'node:crypto';
import { db } from './db';
import { config } from './config';

const router = Router();
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
const requestFingerprint = (req: any) =>
  createHmac('sha256', config.supabaseServiceKey || config.supabaseAnonKey || 'jabiyen')
    .update(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .digest('hex');

router.post('/api/orders', async (req, res) => {
  try {
    const body = req.body || {};
    if (!Array.isArray(body.items) || !body.items.length || !body.customer?.address) {
      return res.status(400).json({ success: false, error: 'Please check your contact, delivery, and cart details.' });
    }
    const token = typeof body.access_token === 'string' ? body.access_token : randomBytes(32).toString('hex');
    const idempotency = body.idempotency_key || randomUUID();
    const { data, error } = await db.rpc('create_jabiyen_cod_order', {
      p_idempotency_key: idempotency,
      p_access_token_hash: hashToken(token),
      p_request_fingerprint: requestFingerprint(req),
      p_customer: {
        ...body.customer,
        delivery_type: body.delivery_type || 'Standard',
        quoted_delivery_fee: body.quoted_delivery_fee ?? null,
      },
      p_items: body.items,
    });
    if (error) throw error;
    if (!data?.ok) {
      return res.status(409).json({ success: false, error: data?.message || 'We could not complete this order.' });
    }
    return res.status(data.duplicate ? 200 : 201).json({
      success: true,
      order: data.order,
      access_token: token,
      message: 'Your cash-on-delivery order has been received.',
    });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'JABIYEN service is temporarily unavailable.' });
  }
});

router.get('/api/orders/:orderNumber', async (req, res) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').toUpperCase();
    const token = String(req.headers['x-order-access-token'] || '');
    if (!token) return res.status(404).json({ success: false, error: 'Order not found.' });
    const { data, error } = await db.rpc('get_jabiyen_public_order', {
      p_order_number: orderNumber,
      p_access_token_hash: hashToken(token),
    });
    if (error) throw error;
    return data
      ? res.status(200).json({ success: true, order: data })
      : res.status(404).json({ success: false, error: 'Order not found.' });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'JABIYEN service is temporarily unavailable.' });
  }
});

export default router;
