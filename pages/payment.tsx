import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCartState } from '../components/layout/CartDrawer';
import { useCurrency } from '../components/currency/CurrencyProvider';

const DRAFT = 'jabiyen_checkout_draft_v1';
const ACCESS = 'jabiyen_order_access_v1';
const SNAPSHOT = 'jabiyen_last_order_snapshot';

export default function PaymentPage() {
  const router = useRouter();
  const { clearCart } = useCartState();
  const { formatMoney } = useCurrency();
  const [draft, setDraft] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT) || 'null');
      if (saved?.items?.length) setDraft(saved);
    } catch { /* Session storage may be unavailable in private browsing. */ }
  }, []);

  const subtotal = useMemo(() => draft?.display_items?.reduce((sum: number, item: any) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0) || 0, [draft]);
  const fee = draft?.shipping_quote?.delivery_fee == null ? null : Number(draft.shipping_quote.delivery_fee);
  const total = fee == null ? null : subtotal + fee;

  const place = async (event: any) => {
    event.preventDefault();
    if (!draft) return;
    setLoading(true);
    setError('');
    try {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const access_token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      const idempotency_key = crypto.randomUUID();
      const response = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, idempotency_key, access_token, payment_method: 'cod', quoted_delivery_fee: fee }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Order could not be placed.');
      sessionStorage.setItem(ACCESS, JSON.stringify({ order_number: result.order.order_number, access_token: result.access_token || access_token, created_at: Date.now() }));
      sessionStorage.setItem(SNAPSHOT, JSON.stringify({ ...draft, order_number: result.order.order_number, subtotal, delivery_fee: fee, total }));
      sessionStorage.removeItem(DRAFT);
      clearCart();
      await router.push(`/order-confirmation?order=${encodeURIComponent(result.order.order_number)}`);
    } catch (submitError: any) {
      setError(submitError.message || 'Order could not be placed.');
    } finally { setLoading(false); }
  };

  return (
    <>
      <Head><title>Confirm order | JABIYEN</title><meta name="robots" content="noindex" /></Head>
      <main className="checkout-page">
        <div className="checkout-shell">
          <header className="checkout-header"><Link href="/" className="checkout-brand"><img src="/logo.png" alt="JABIYEN" /><span>JABIYEN</span></Link><div className="checkout-steps"><Link href="/checkout">01 Details</Link><i /><span className="is-current">02 Confirm</span></div></header>
          <div className="checkout-heading"><p className="eyebrow">Final step</p><h1>Confirm your order</h1><p>Review the details below before placing your cash-on-delivery order.</p></div>
          {!draft ? (
            <section className="checkout-empty"><div className="empty-mark">—</div><h2>Your checkout session has expired</h2><p>Return to checkout to enter your delivery details again.</p><Link href="/checkout" className="checkout-button">Return to checkout</Link></section>
          ) : (
            <form onSubmit={place} className="payment-grid">
              <div className="payment-main"><section className="checkout-card payment-method-card"><div className="card-heading"><span className="card-number">01</span><div><h2>Payment method</h2><p>Safe and simple payment on delivery.</p></div></div><div className="cod-method"><span className="cod-icon">৳</span><div><strong>Cash on delivery</strong><p>Pay in cash when your JABIYEN order arrives.</p></div><span className="selected-check">✓</span></div></section><section className="checkout-card"><div className="card-heading"><span className="card-number">02</span><div><h2>Delivering to</h2><p>{draft.customer?.name}</p></div><Link href="/checkout" className="edit-link">Edit</Link></div><div className="address-review"><strong>{draft.customer?.address?.line1}</strong><span>{[draft.customer?.address?.city, draft.customer?.address?.district, draft.customer?.address?.postal_code].filter(Boolean).join(', ')}</span><span>{draft.customer?.phone}</span></div></section>{error && <p className="checkout-error" role="alert">{error}</p>}<button className="checkout-button checkout-submit" disabled={loading}>{loading ? 'Placing your order…' : 'Place cash-on-delivery order'}<span>→</span></button><p className="payment-terms">By placing this order, you agree to our delivery terms and confirm that the information provided is accurate.</p></div>
              <aside className="checkout-summary"><div className="summary-top"><span>Order summary</span><strong>{draft.display_items?.length || 0} items</strong></div><div className="summary-items">{draft.display_items?.map((item: any, index: number) => <div className="summary-item" key={`${item.product_id}-${index}`}><img className="item-img" src={item.img || '/logo.png'} alt="" /><div><strong>{item.title}</strong><span>Qty {item.quantity || 1}</span></div><b>{formatMoney(Number(item.price || 0) * Number(item.quantity || 1))}</b></div>)}</div><div className="summary-total"><div><span>Subtotal</span><b>{formatMoney(subtotal)}</b></div><div><span>Delivery</span><b>{fee == null ? '—' : formatMoney(fee)}</b></div><div className="total-line"><span>Total</span><strong>{total == null ? '—' : formatMoney(total)}</strong></div></div><p className="secure-note">Secure checkout · No payment collected now</p></aside>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
