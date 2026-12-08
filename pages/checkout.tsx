import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCartState } from '../components/layout/CartDrawer';
import { useCurrency } from '../components/currency/CurrencyProvider';
import { checkoutRequest, useAuth } from '../components/auth/AuthProvider';

const DRAFT = 'jabiyen_checkout_draft_v2';

const randomHex = (bytes: number) => {
  const values = new Uint8Array(bytes);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
};

export default function CheckoutPage() {
  const router = useRouter();
  const { cart } = useCartState();
  const { formatMoney } = useCurrency();
  const { user, token, loading: authLoading } = useAuth();
  const [addresses, setAddresses] = useState<any[]>([]);
  const [contact, setContact] = useState({ name: '', phone: '' });
  const [addressId, setAddressId] = useState('');
  const [deliveryType, setDeliveryType] = useState<'Standard' | 'Express'>('Standard');
  const [accountLoading, setAccountLoading] = useState(true);
  const [quote, setQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/sign-in?next=/checkout');
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!token) return;
    setAccountLoading(true);
    checkoutRequest<{ data: { addresses: any[]; contact: { name: string; phone: string } } }>('checkout/context', {}, token)
      .then((result) => {
        const saved = result.data.addresses || [];
        setAddresses(saved);
        setContact(result.data.contact || { name: '', phone: '' });
        setAddressId(String(saved.find((item: any) => item.is_default)?.id || saved[0]?.id || ''));
      })
      .catch((err: any) => setError(err.message || 'Your account could not be loaded.'))
      .finally(() => setAccountLoading(false));
  }, [token]);

  const subtotal = useMemo(() => cart.reduce((sum, item: any) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0), [cart]);
  const selectedAddress = addresses.find((item) => String(item.id) === String(addressId));
  const profileContactComplete = contact.name.trim().length >= 2 && contact.name.trim().length <= 120 && contact.phone.trim().length >= 8 && contact.phone.trim().length <= 24;

  useEffect(() => {
    if (!token || !selectedAddress || !cart.length) { setQuote(null); return; }
    setQuote(null); setQuoteLoading(true); setError('');
    checkoutRequest<any>('checkout/quote', {
      method: 'POST',
      body: JSON.stringify({ address_id: String(selectedAddress.id), delivery_type: deliveryType, items: cart.map((item: any) => ({ product_id: item.product_id, variant_id: item.variant_id || null, quantity: Number(item.quantity || 1) })) }),
    }, token)
      .then((result) => setQuote(result))
      .catch((err: any) => setError(err.message || 'We could not match this address to a delivery area. Please make the city and postal code more specific in Account.'))
      .finally(() => setQuoteLoading(false));
  }, [token, selectedAddress, deliveryType, cart]);

  const submit = (event: any) => {
    event.preventDefault();
    setError('');
    if (!cart.length) return setError('Your shopping bag is empty.');
    if (!selectedAddress) return setError('Please select a complete saved delivery address from your account.');
    if (!quote) return setError('Please complete the address so we can match a delivery fee.');
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({
        version: 2,
        created_at: Date.now(),
        idempotency_key: crypto.randomUUID(),
        order_access_token: randomHex(32),
        address_id: String(selectedAddress.id),
        delivery_type: deliveryType,
        items: cart.map((item: any) => ({ product_id: item.product_id, variant_id: item.variant_id || null, quantity: Number(item.quantity || 1) })),
        display_items: cart.map((item: any) => ({ ...item, price: Number(item.price || 0) })),
      }));
      router.push('/payment');
    } catch { setError('Checkout could not continue. Please try again.'); }
  };

  if (authLoading || (user && accountLoading)) return <main className="checkout-page"><div className="checkout-empty"><h2>Preparing secure checkout…</h2><p>Loading your verified account and saved delivery details.</p></div></main>;

  return <>
    <Head><title>Secure checkout | JABIYEN</title><meta name="robots" content="noindex" /></Head>
    <main className="checkout-page">
      <div className="checkout-shell">
        <header className="checkout-header"><Link href="/" className="checkout-brand"><img src="/logo.png" alt="JABIYEN" /><span>JABIYEN</span></Link><div className="checkout-steps"><span className="is-current">01 Address</span><i /><span>02 Confirm</span></div></header>
        <div className="checkout-account-banner"><img src="/accountbanner.png" alt="JABIYEN checkout" /></div>
        <div className="checkout-heading"><p className="eyebrow">Verified account checkout</p><h1>Review your delivery.</h1><p>Your order uses the name and phone number in your profile plus the saved delivery address. You only need to enter an address once.</p></div>
        {!cart.length ? <section className="checkout-empty"><div className="empty-mark">—</div><h2>Your shopping bag is empty</h2><p>Explore the collection and add something you love.</p><Link href="/" className="checkout-button">Explore collection</Link></section> :
          <form onSubmit={submit} className="checkout-grid">
            <div className="checkout-main">
              <section className="checkout-card"><div className="card-heading"><span className="card-number">01</span><div><h2>Saved delivery address</h2><p>Choose an address already saved in your account.</p></div></div>
                <div className="checkout-security-note"><strong>Recipient from your profile</strong><span>{contact.name || 'Name missing from profile'} · {contact.phone || 'Phone missing from profile'}</span>{!profileContactComplete && <Link href="/account" className="account-checkout-link">Add your name and phone in Account →</Link>}</div>
                {addresses.length ? <div className="saved-addresses">{addresses.map((item) => <label key={item.id} className={`saved-address ${String(item.id) === String(addressId) ? 'selected' : ''}`}><input type="radio" name="address" value={item.id} checked={String(item.id) === String(addressId)} onChange={() => setAddressId(String(item.id))} /><span><strong>Delivery address {item.is_default && <em>Default</em>}</strong><small>{[item.street_address, item.apartment_suite, item.city, item.state_province, item.country, item.postal_code].filter(Boolean).join(', ')}</small></span><b>✓</b></label>)}</div> : <div className="checkout-empty checkout-empty-inline"><h2>Add a delivery address in Account</h2><p>Save your country, city and street address. The recipient name and phone number will come from your profile.</p><Link href="/account" className="checkout-button">Open account</Link></div>}
                {addresses.length > 0 && <Link href="/account" className="account-checkout-link">Manage saved address in Account →</Link>}
              </section>
              <section className="checkout-card"><div className="card-heading"><span className="card-number">02</span><div><h2>Delivery method</h2><p>Matched from the country and city delivery table.</p></div></div><div className="delivery-options"><label className={deliveryType === 'Standard' ? 'delivery-option selected' : 'delivery-option'}><input type="radio" name="delivery" value="Standard" checked={deliveryType === 'Standard'} onChange={() => setDeliveryType('Standard')} /><span><strong>Standard delivery</strong><small>{quote?.quote?.estimated_days_min ? `Estimated ${quote.quote.estimated_days_min}–${quote.quote.estimated_days_max} days` : 'Reliable delivery service'}</small></span><em>{quoteLoading ? 'Checking…' : quote?.quote?.delivery_fee == null ? 'Not matched' : formatMoney(quote.quote.delivery_fee)}</em></label><label className={deliveryType === 'Express' ? 'delivery-option selected' : 'delivery-option'}><input type="radio" name="delivery" value="Express" checked={deliveryType === 'Express'} onChange={() => setDeliveryType('Express')} /><span><strong>Express delivery</strong><small>{quote?.quote?.estimated_days_min ? `Estimated ${quote.quote.estimated_days_min}–${quote.quote.estimated_days_max} days` : 'For a faster arrival'}</small></span><em>{quoteLoading ? 'Checking…' : quote?.quote?.delivery_fee == null ? 'Not matched' : formatMoney(quote.quote.delivery_fee)}</em></label></div>{quote?.quote && <p className="delivery-estimate">Matched {quote.quote.country_name} · {quote.quote.city || selectedAddress?.city} · {quote.quote.currency}</p>}</section>
              <div className="checkout-security-note"><strong>Server-verified order</strong><span>Product variant, colour, size, stock, USD price, address ownership and delivery fee are rechecked before acceptance.</span></div>
              {error && <p className="checkout-error" role="alert">{error}</p>}
              <button className="checkout-button checkout-submit" disabled={!addresses.length || quoteLoading || !quote}>Continue to secure confirmation <span>→</span></button>
            </div>
            <aside className="checkout-summary"><div className="summary-top"><span>Order estimate</span><strong>{cart.length} {cart.length === 1 ? 'item' : 'items'}</strong></div><div className="summary-items">{cart.map((item: any, index: number) => <div className="summary-item" key={`${item.product_id}-${index}`}><img className="item-img" src={item.img || '/logo.png'} alt="" /><div><strong>{item.title}</strong><span>Qty {item.quantity || 1}{item.color_name ? ` · ${item.color_name}` : ''}{item.size_name ? ` · ${item.size_name}` : ''}</span></div><b>{formatMoney(Number(item.price || 0) * Number(item.quantity || 1))}</b></div>)}</div><div className="summary-total"><div><span>Verified subtotal</span><b>{quote ? formatMoney(quote.subtotal) : formatMoney(subtotal)}</b></div><div><span>Delivery</span><b>{quote?.quote?.delivery_fee == null ? '—' : formatMoney(quote.quote.delivery_fee)}</b></div><div className="total-line"><span>Verified total</span><strong>{quote?.quote?.delivery_fee == null ? '—' : formatMoney(Number(quote.subtotal) + Number(quote.quote.delivery_fee))}</strong></div></div><p className="secure-note">Matched from database · USD base pricing</p></aside>
          </form>}
      </div>
    </main>
  </>;
}
