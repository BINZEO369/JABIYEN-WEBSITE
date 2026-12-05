import { Router } from 'express';
import { randomUUID, randomBytes, createHash, createHmac } from 'node:crypto';
import { db } from './db';
import { config } from './config';
import { requireUser } from './account';
import { appBaseUrl, isMailConfigured, orderConfirmationMinutes, orderConfirmedEmail, orderConfirmationRequestEmail, sendMail } from './mailer';

const router = Router();
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
const requestFingerprint = (req: any) =>
  createHmac('sha256', config.supabaseServiceKey || config.supabaseAnonKey || 'jabiyen')
    .update(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .digest('hex');
const orderServiceError = (error: any) => /function .*create_jabiyen_account_cod_order.*does not exist|could not find the function|schema cache/i.test(String(error?.message || ''))
  ? 'Secure checkout is not fully deployed yet. Please ask the JABIYEN administrator to apply the latest database migrations.'
  : 'JABIYEN service is temporarily unavailable.';

const shippingAddressText = (address: any) => [address?.line1, address?.line2, address?.city, address?.state, address?.postal_code, address?.country].filter(Boolean).join(', ');

async function getOrderEmailPayload(orderNumber: string) {
  const { data: order, error: orderError } = await db.from('orders').select('id,order_number,status,checkout_id,created_at').eq('order_number', orderNumber).maybeSingle();
  if (orderError) throw orderError;
  if (!order) return null;
  const [{ data: checkout, error: checkoutError }, { data: items, error: itemsError }] = await Promise.all([
    db.from('checkout_sessions').select('customer_name,customer_phone,customer_email,shipping_address,subtotal,delivery_fee,total_amount,delivery_type,currency').eq('id', order.checkout_id).maybeSingle(),
    db.from('order_items').select('product_name,variant_name,quantity,line_total').eq('order_id', order.id).order('created_at', { ascending: true }),
  ]);
  if (checkoutError || itemsError) throw checkoutError || itemsError;
  return { ...order, customer: { name: checkout?.customer_name, phone: checkout?.customer_phone, email: checkout?.customer_email }, shipping_address_text: shippingAddressText(checkout?.shipping_address), items: items || [], subtotal: checkout?.subtotal, delivery_fee: checkout?.delivery_fee, total_amount: checkout?.total_amount, delivery_type: checkout?.delivery_type, currency: checkout?.currency };
}

router.post('/api/orders/:orderNumber/confirm', async (req, res) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').toUpperCase();
    const confirmationToken = String(req.body?.token || '');
    if (!/^[0-9a-f]{64}$/i.test(confirmationToken)) return res.status(400).json({ success: false, error: 'This order confirmation link is invalid.' });
    const now = new Date().toISOString();
    const tokenHash = hashToken(confirmationToken);
    const { data: candidate, error: candidateError } = await db.from('orders').select('id,order_number,status').eq('order_number', orderNumber).eq('confirmation_token_hash', tokenHash).gt('confirmation_expires_at', now).maybeSingle();
    if (candidateError) throw candidateError;
    if (!candidate) return res.status(400).json({ success: false, error: 'This order confirmation link is invalid or expired.' });
    if (candidate.status !== 'pending_confirmation') return res.status(409).json({ success: false, error: 'This order has already been confirmed or is no longer awaiting confirmation.' });
    const { data: confirmed, error: confirmError } = await db.from('orders').update({ status: 'confirmed', confirmed_at: now, confirmation_token_hash: null, confirmation_expires_at: null, updated_at: now }).eq('id', candidate.id).eq('status', 'pending_confirmation').eq('confirmation_token_hash', tokenHash).select('id,order_number,status').maybeSingle();
    if (confirmError) throw confirmError;
    if (!confirmed) return res.status(409).json({ success: false, error: 'This order was already confirmed. Please check your email for the order details.' });
    const { error: historyError } = await db.from('order_status_history').insert({ order_id: confirmed.id, from_status: 'pending_confirmation', to_status: 'confirmed', changed_by: 'customer_email', note: 'Order confirmed through customer email link.' });
    if (historyError) throw historyError;
    const payload = await getOrderEmailPayload(confirmed.order_number);
    let confirmationEmailSent = false;
    if (payload?.customer?.email && isMailConfigured()) {
      try { await sendMail({ to: payload.customer.email, ...orderConfirmedEmail(payload) }); confirmationEmailSent = true; } catch (mailError: any) { console.error('[JABIYEN_ORDER_CONFIRMED_EMAIL]', mailError?.message || 'unknown'); }
    }
    return res.status(200).json({ success: true, order: payload ? { ...payload, status: confirmed.status } : confirmed, confirmation_email_sent: confirmationEmailSent, message: confirmationEmailSent ? 'Your order is confirmed. Order details have been emailed to you.' : 'Your order is confirmed.' });
  } catch (error: any) {
    console.error('[JABIYEN_ORDER_CONFIRM]', error?.code || error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'JABIYEN order confirmation is temporarily unavailable.' });
  }
});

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
    let confirmationEmailSent = false;
    if (!data.duplicate && data.order?.order_number) {
      const confirmationToken = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + orderConfirmationMinutes() * 60 * 1000).toISOString();
      const { error: tokenError } = await db.from('orders').update({ confirmation_token_hash: hashToken(confirmationToken), confirmation_expires_at: expiresAt }).eq('order_number', data.order.order_number).eq('customer_user_id', auth.user.id);
      if (tokenError) throw tokenError;
      const payload = await getOrderEmailPayload(data.order.order_number);
      if (payload?.customer?.email && isMailConfigured()) {
        try {
          const url = `${appBaseUrl()}/order-confirm?order=${encodeURIComponent(data.order.order_number)}&token=${encodeURIComponent(confirmationToken)}`;
          await sendMail({ to: payload.customer.email, ...orderConfirmationRequestEmail(payload.customer.name || auth.user.first_name, data.order.order_number, url, orderConfirmationMinutes()) });
          confirmationEmailSent = true;
        } catch (mailError: any) { console.error('[JABIYEN_ORDER_CONFIRMATION_REQUEST]', mailError?.message || 'unknown'); }
      }
    }
    return res.status(data.duplicate ? 200 : 201).json({
      success: true,
      order: data.order,
      access_token: token,
      confirmation_email_sent: confirmationEmailSent,
      message: data.duplicate ? 'Your order has already been received.' : confirmationEmailSent ? 'Your order is pending confirmation. Check your email to confirm it.' : 'Your order is pending confirmation.',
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
