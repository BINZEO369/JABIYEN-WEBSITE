import { Router } from 'express';
import { db } from './db';
import { getVerifiedCheckoutContext, getVerifiedCheckoutQuote } from './checkout-security';

const router = Router();

router.get('/api/checkout/context', async (req, res) => {
  try {
    const result = await getVerifiedCheckoutContext(req, db);
    if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
    return res.status(200).json({ success: true, data: { addresses: result.addresses, contact: result.contact, profile: result.profile } });
  } catch (error: any) {
    console.error('[JABIYEN_CHECKOUT_CONTEXT]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'Checkout context is temporarily unavailable.' });
  }
});

router.post('/api/checkout/quote', async (req, res) => {
  try {
    const result = await getVerifiedCheckoutQuote(req, db);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.error });
    return res.status(200).json({ success: true, subtotal: result.subtotal, quote: result.quote });
  } catch (error: any) {
    console.error('[JABIYEN_CHECKOUT_QUOTE]', error?.message || 'unknown');
    return res.status(503).json({ success: false, error: 'Delivery quote is temporarily unavailable.' });
  }
});

export default router;
