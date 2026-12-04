import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCartState } from '../components/layout/CartDrawer';
import { useCurrency } from '../components/currency/CurrencyProvider';
import { checkoutRequest, useAuth } from '../components/auth/AuthProvider';

const DRAFT = 'jabiyen_checkout_draft_v2';
const ACCESS = 'jabiyen_order_access_v1';
const SNAPSHOT = 'jabiyen_last_order_snapshot';

export default function PaymentPage() {
  const router = useRouter();
  const { clearCart } = useCartState();
  const { formatMoney } = useCurrency();
  const { user, token, loading: authLoading } = useAuth();
  const [draft, setDraft] = useState<any>(null);
  const [address, setAddress] = useState<any>(null);
  const [contact, setContact] = useState({ name: '', phone: '' });
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [quote, setQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/sign-in?next=/payment');
  }, [authLoading, user, router]);

  useEffect(() => {
    try { setDraft(JSON.parse(sessionStorage.getItem(DRAFT) || 'null')); } catch { setDraft(null); }
  }, []);

  useEffect(() => {
    if (!token || !draft?.address_id) { if (draft && !draft.address_id) setPageLoading(false); return; }
    checkoutRequest<{ data: { addresses: any[]; contact: { name: string; phone: string } } }>('checkout/context', {}, token)
      .then((result) => {
        const saved = (result.data.addresses || []).find((item: any) => String(item.id) === String(draft.address_id));
        if (!saved) throw new Error('This saved address is no longer available. Please choose another address.');
        setAddress(saved);
        setContact(result.data.contact || { name: '', phone: '' });
      })
      .catch((err: any) => setError(err.message || 'Your account details could not be loaded.'))
      .finally(() => setPageLoading(false));
  }, [token, draft]);

  useEffect(() => {
    if (!token || !draft?.address_id || !draft?.items?.length) return;
    setQuote(null); setQuoteLoading(true); setError('');
    checkoutRequest<any>('checkout/quote', {
      method: 'POST',
      body: JSON.stringify({ address_id: draft.address_id, delivery_type: draft.delivery_type, items: draft.items }),
    }, token)
      .then((result) => setQuote(result))
      .catch((err: any) => setError(err.message || 'The live delivery quote could not be calculated. Please return to checkout and improve the address.'))
      .finally(() => setQuoteLoading(false));
  }, [token, draft]);

  const estimateSubtotal = useMemo(() => draft?.display_items?.reduce((sum: number, item: any) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0) || 0, [draft]);
  const profileContactComplete = contact.name.trim().length >= 2 && contact.name.trim().length <= 120 && contact.phone.trim().length >= 8 && contact.phone.trim().length <= 24;

  const place = async (event: any) => {
    event.preventDefault();
    if (!draft || !address || !token || !quote) return;
    setLoading(true); setError('');
    try {
      const idempotency_key = draft.idempotency_key;
      const order_access_token = draft.order_access_token;
      if (!idempotency_key || !/^[0-9a-f]{64}$/i.test(order_access_token || '')) throw new Error('This secure checkout session is incomplete. Please return to checkout and start again.');
      const result = await checkoutRequest<any>('orders', { method: 'POST', body: JSON.stringify({ address_id: draft.address_id, delivery_type: draft.delivery_type, items: draft.items, idempotency_key, order_access_token }) }, token, 15000);
      const order = result.order;
      sessionStorage.setItem(ACCESS, JSON.stringify({ order_number: order.order_number, access_token: result.access_token, created_at: Date.now() }));
      sessionStorage.setItem(SNAPSHOT, JSON.stringify({ order, display_items: draft.display_items, address }));
      sessionStorage.removeItem(DRAFT);
      clearCart();
      await router.push(`/order-confirmation?order=${encodeURIComponent(order.order_number)}`);
    } catch (submitError: any) {
      setError(submitError.message || 'Order could not be placed. Your cart was not changed.');
    } finally { setLoading(false); }
  };

  if (authLoading || pageLoading) return <main className="checkout-page"><div className="checkout-empty"><h2>Verifying your order…</h2><p>Checking your account, saved address and current delivery eligibility.</p></div></main>;

  return <>
    <Head><title>Confirm order | JABIYEN</title><meta name="robots" content="noindex" /></Head>
    <main className="checkout-page"><div className="checkout-shell">
      <header className="checkout-header"><Link href="/" className="checkout-brand"><img src="/logo.png" alt="JABIYEN" /><span>JABIYEN</span></Link><div className="checkout-steps"><Link href="/checkout">01 Address</Link><i /><span className="is-current">02 Confirm</span></div></header>
      <div className="checkout-heading"><p className="eyebrow">Final server check</p><h1>Confirm your order.</h1><p>Your recipient name and phone come from your profile. The server will calculate the final USD amount and verify every selected variant before acceptance.</p></div>
      {!draft || !address ? <section className="checkout-empty"><div className="empty-mark">—</div><h2>{error || 'Your secure checkout session has expired'}</h2><p>Return to checkout and select a valid saved address.</p><Link href="/checkout" className="checkout-button">Return to checkout</Link></section> : <form onSubmit={place} className="payment-grid">
        <div className="payment-main"><section className="checkout-card payment-method-card"><div className="card-heading"><span className="card-number">01</span><div><h2>Payment method</h2><p>Safe and simple payment on delivery.</p></div></div><div className="cod-method"><span className="cod-icon">$</span><div><strong>Cash on delivery</strong><p>Pay when your verified JABIYEN order arrives.</p></div><span className="selected-check">✓</span></div></section>
          <section className="checkout-card"><div className="card-heading"><span className="card-number">02</span><div><h2>Delivering to</h2><p>Address plus profile contact</p></div><Link href="/checkout" className="edit-link">Change</Link></div><div className="address-review"><strong>{contact.name || 'Name missing from profile'}</strong><span>{[address.street_address, address.apartment_suite, address.city, address.state_province, address.country, address.postal_code].filter(Boolean).join(', ')}</span><span>{contact.phone || 'Phone missing from profile'}</span>{!profileContactComplete && <Link href="/account" className="account-checkout-link">Update your profile →</Link>}<small className="read-only-label">Recipient details from your profile</small></div></section>
          {error && <p className="checkout-error" role="alert">{error}</p>}
          <button className="checkout-button checkout-submit" disabled={loading || quoteLoading || !quote}>{loading ? 'Verifying and placing order…' : quoteLoading ? 'Calculating live total…' : 'Place secure cash-on-delivery order'}<span>→</span></button><p className="payment-terms">By placing this order, you authorize JABIYEN to use the saved verified account address. Prices, stock, variants and delivery fee are verified server-side.</p>
        </div>
        <aside className="checkout-summary"><div className="summary-top"><span>Live order total</span><strong>{draft.display_items?.length || 0} items</strong></div><div className="summary-items">{draft.display_items?.map((item: any, index: number) => <div className="summary-item" key={`${item.product_id}-${index}`}><img className="item-img" src={item.img || '/logo.png'} alt="" /><div><strong>{item.title}</strong><span>Qty {item.quantity || 1}{item.color_name ? ` · ${item.color_name}` : ''}{item.size_name ? ` · ${item.size_name}` : ''}</span></div><b>{formatMoney(Number(item.price || 0) * Number(item.quantity || 1))}</b></div>)}</div><div className="summary-total"><div><span>Verified subtotal</span><b>{quote ? formatMoney(quote.subtotal) : formatMoney(estimateSubtotal)}</b></div><div><span>Delivery fee</span><b>{quote?.quote?.delivery_fee == null ? (quoteLoading ? 'Calculating…' : '—') : formatMoney(quote.quote.delivery_fee)}</b></div><div className="total-line"><span>Final USD total</span><strong>{quote?.quote?.delivery_fee == null ? '—' : formatMoney(Number(quote.subtotal) + Number(quote.quote.delivery_fee))}</strong></div></div>{quote?.quote && <p className="delivery-estimate">Live match: {quote.quote.country_name} · {quote.quote.city || address.city} · {quote.quote.estimated_days_min}–{quote.quote.estimated_days_max} days</p>}<p className="secure-note">Live database calculation · No payment collected now</p></aside>
      </form>}
    </div></main>
  </>;
}
