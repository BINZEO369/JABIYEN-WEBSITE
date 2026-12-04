import { Router } from 'express';
import { randomUUID, createHash, createHmac } from 'node:crypto';
import { db } from './db';
import { config } from './config';
import { requireUser } from './account';

const router = Router();
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
const requestFingerprint = (req: any) =>
  createHmac('sha256', config.supabaseServiceKey || config.supabaseAnonKey || 'jabiyen')
    .update(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .digest('hex');
const orderServiceError = (error: any) => /function .*create_jabiyen_account_cod_order.*does not exist|could not find the function|schema cache/i.test(String(error?.message || ''))
  ? 'Secure checkout is not fully deployed yet. Please ask the JABIYEN administrator to apply the latest database migrations.'
  : 'JABIYEN service is temporarily unavailable.';

router.post('/api/orders', async (req, res) => {
  try {
    const auth = await requireUser(req);
    if (!auth.ok) return res.status(auth.status).json({ success: false, error: auth.error });
    if (!auth.user.email_verified_at || auth.user.account_status !== 'active') return res.status(403).json({ success: false, error: 'A verified active account is required to place an order.' });
    const body = req.body || {};
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 20 || !body.address_id || !['Standard', 'Express'].includes(body.delivery_type || 'Standard')) {
      return res.status(400).json({ success: false, error: 'Please select a saved delivery address and delivery method.' });
    }
    const token = String(body.order_access_token || '');
    if (!/^[0-9a-f]{64}$/i.test(token)) return res.status(400).json({ success: false, error: 'This secure checkout session is incomplete. Please return to checkout and start again.' });
    const idempotency = body.idempotency_key || randomUUID();
    const { data, error } = await db.rpc('create_jabiyen_account_cod_order', {
      p_user_id: auth.user.id,
      p_address_id: String(body.address_id),
      p_idempotency_key: idempotency,
      p_access_token_hash: hashToken(token),
      p_request_fingerprint: requestFingerprint(req),
      p_delivery_type: body.delivery_type || 'Standard',
      p_items: body.items.map((item: any) => ({ product_id: item.product_id, variant_id: item.variant_id || null, quantity: Number(item.quantity) })),
    });
    if (error) throw error;
    if (!data?.ok) return res.status(409).json({ success: false, error: data?.message || 'We could not complete this order.' });
    return res.status(data.duplicate ? 200 : 201).json({
      success: true,
      order: data.order,
      access_token: token,
      message: 'Your cash-on-delivery order has been received.',
    });
  } catch (error: any) {
    console.error('[JABIYEN_ORDER_CREATE]', error?.code || error?.message || 'unknown');
    return res.status(503).json({ success: false, error: orderServiceError(error) });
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
