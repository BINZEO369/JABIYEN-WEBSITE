import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCartState } from '../components/layout/CartDrawer';
import { useCurrency } from '../components/currency/CurrencyProvider';

const DRAFT = 'jabiyen_checkout_draft_v1';
const fields = ['name', 'email', 'phone', 'line1', 'city', 'district', 'postal_code'] as const;
const requiredFields = ['name', 'email', 'phone', 'line1', 'city'];

export default function CheckoutPage() {
  const router = useRouter();
  const { cart: storedCart } = useCartState();
  const { formatMoney } = useCurrency();
  const [cart, setCart] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ name: '', email: '', phone: '', line1: '', line2: '', city: '', district: '', postal_code: '', country_code: 'BD', delivery_notes: '' });
  const [deliveryType, setDeliveryType] = useState('Standard');
  const [quote, setQuote] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => setCart(Array.isArray(storedCart) ? storedCart : []), [storedCart]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0), [cart]);

  useEffect(() => {
    if (!form.city || !subtotal) { setQuote(null); return; }
    const query = new URLSearchParams({ ...form, delivery_type: deliveryType, subtotal: String(subtotal) });
    fetch(`/api/shipping/quote?${query}`)
      .then((response) => response.json())
      .then((value) => setQuote(value.success ? value.quote : null))
      .catch(() => setQuote(null));
  }, [form.city, form.district, form.postal_code, deliveryType, subtotal]);

  const change = (key: string, nextValue: string) => setForm((current: any) => ({ ...current, [key]: nextValue }));

  const submit = async (event: any) => {
    event.preventDefault();
    setError('');
    if (!cart.length) return setError('Your shopping bag is empty.');
    if (!form.name || !form.email || !form.phone || !form.line1 || !form.city) return setError('Please complete your name, email, phone, and delivery address.');
    if (!quote) return setError('Delivery quote is not ready yet.');
    setLoading(true);
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({
        version: 1,
        created_at: Date.now(),
        customer: { name: form.name, email: form.email, phone: form.phone, address: { line1: form.line1, line2: form.line2, city: form.city, district: form.district, postal_code: form.postal_code, country_code: form.country_code }, delivery_notes: form.delivery_notes },
        delivery_type: deliveryType,
        shipping_quote: quote,
        items: cart.map((item) => ({ product_id: item.product_id, variant_id: item.variant_id || null, quantity: Number(item.quantity || 1) })),
        display_items: cart,
        website: '',
      }));
      await router.push('/payment');
    } catch { setError('Checkout could not continue.'); } finally { setLoading(false); }
  };

  return (
    <>
      <Head><title>Checkout | JABIYEN</title><meta name="robots" content="noindex" /></Head>
      <main className="checkout-page">
        <div className="checkout-shell">
          <header className="checkout-header">
            <Link href="/" className="checkout-brand"><img src="/logo.png" alt="JABIYEN" /><span>JABIYEN</span></Link>
            <div className="checkout-steps"><span className="is-current">01 Details</span><i /> <span>02 Confirm</span></div>
          </header>
          <div className="checkout-heading"><p className="eyebrow">Secure guest checkout</p><h1>Complete your order</h1><p>Simple, secure delivery to your address. No account is required.</p></div>
          {!cart.length ? (
            <section className="checkout-empty"><div className="empty-mark">—</div><h2>Your shopping bag is empty</h2><p>Explore the collection and add something you love.</p><Link href="/" className="checkout-button">Explore collection</Link></section>
          ) : (
            <form onSubmit={submit} className="checkout-grid">
              <div className="checkout-main">
                <section className="checkout-card"><div className="card-heading"><span className="card-number">01</span><div><h2>Delivery details</h2><p>Where should we deliver your order?</p></div></div><div className="guest-grid">{fields.map((key) => <label key={key} className={key === 'line1' ? 'field-wide' : ''}><span>{key === 'line1' ? 'Address' : key === 'postal_code' ? 'Postal code' : key.replace('_', ' ')}{requiredFields.includes(key) && <b>*</b>}</span><input required={requiredFields.includes(key)} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} value={form[key]} onChange={(event) => change(key, event.target.value)} autoComplete={key === 'line1' ? 'street-address' : key} /></label>)}<label><span>Address line 2</span><input value={form.line2} onChange={(event) => change('line2', event.target.value)} /></label><label className="field-wide"><span>Delivery notes</span><textarea value={form.delivery_notes} onChange={(event) => change('delivery_notes', event.target.value)} placeholder="Optional instructions for the courier" /></label></div></section>
                <section className="checkout-card"><div className="card-heading"><span className="card-number">02</span><div><h2>Delivery method</h2><p>Choose the service that works for you.</p></div></div><div className="delivery-options"><label className={deliveryType === 'Standard' ? 'delivery-option selected' : 'delivery-option'}><input type="radio" name="delivery" value="Standard" checked={deliveryType === 'Standard'} onChange={(event) => setDeliveryType(event.target.value)} /><span><strong>Standard delivery</strong><small>Reliable delivery service</small></span><em>{quote?.delivery_fee == null ? '—' : formatMoney(quote.delivery_fee)}</em></label><label className={deliveryType === 'Express' ? 'delivery-option selected' : 'delivery-option'}><input type="radio" name="delivery" value="Express" checked={deliveryType === 'Express'} onChange={(event) => setDeliveryType(event.target.value)} /><span><strong>Express delivery</strong><small>For a faster arrival</small></span><em>{quote?.delivery_fee == null ? '—' : formatMoney(quote.delivery_fee)}</em></label></div>{quote && <p className="delivery-estimate">Estimated arrival: {quote.estimated_days_min}–{quote.estimated_days_max} days</p>}</section>
                {error && <p className="checkout-error" role="alert">{error}</p>}
                <button className="checkout-button checkout-submit" disabled={loading}>{loading ? 'Preparing checkout…' : 'Continue to confirmation'}<span>→</span></button>
              </div>
              <aside className="checkout-summary"><div className="summary-top"><span>Order summary</span><strong>{cart.length} {cart.length === 1 ? 'item' : 'items'}</strong></div><div className="summary-items">{cart.map((item, index) => <div className="summary-item" key={`${item.product_id}-${index}`}><img className="item-img" src={item.img || '/logo.png'} alt="" /><div><strong>{item.title}</strong><span>Qty {item.quantity || 1}</span></div><b>{formatMoney(Number(item.price || 0) * Number(item.quantity || 1))}</b></div>)}</div><div className="summary-total"><div><span>Subtotal</span><b>{formatMoney(subtotal)}</b></div><div><span>Delivery</span><b>{quote?.delivery_fee == null ? '—' : formatMoney(quote.delivery_fee)}</b></div><div className="total-line"><span>Total</span><strong>{quote?.delivery_fee == null ? '—' : formatMoney(subtotal + Number(quote.delivery_fee))}</strong></div></div><p className="secure-note">Secure checkout · Cash on delivery</p></aside>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
