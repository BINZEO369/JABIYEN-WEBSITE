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
  const [accountProfile, setAccountProfile] = useState<{ profile_picture?: string | null }>({});
  const [addressId, setAddressId] = useState('');
  const [deliveryType, setDeliveryType] = useState<'Standard' | 'Express' | ''>('');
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
    checkoutRequest<{ data: { addresses: any[]; contact: { name: string; phone: string }; profile?: { profile_picture?: string | null } } }>('checkout/context', {}, token)
      .then((result) => {
        const saved = result.data.addresses || [];
        setAddresses(saved);
        setContact(result.data.contact || { name: '', phone: '' });
        setAccountProfile(result.data.profile || {});
        setAddressId('');
      })
      .catch((err: any) => setError(err.message || 'Your account could not be loaded.'))
      .finally(() => setAccountLoading(false));
  }, [token]);

  const subtotal = useMemo(() => cart.reduce((sum, item: any) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0), [cart]);
  const selectedAddress = addresses.find((item) => String(item.id) === String(addressId));
  const profileContactComplete = contact.name.trim().length >= 2 && contact.name.trim().length <= 120 && contact.phone.trim().length >= 8 && contact.phone.trim().length <= 24;
  const metadata = user?.user_metadata || {};
  const profileImage = accountProfile.profile_picture || (typeof metadata.avatar_url === 'string' ? metadata.avatar_url : typeof metadata.picture === 'string' ? metadata.picture : '');
  const profileName = contact.name || (typeof metadata.full_name === 'string' ? metadata.full_name : typeof metadata.name === 'string' ? metadata.name : user?.email?.split('@')[0]) || 'JABIYEN member';
  const profileInitials = profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'J';

  useEffect(() => {
    if (!token || !selectedAddress || !deliveryType || !cart.length) { setQuote(null); return; }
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
    if (!deliveryType) return setError('Please select Standard or Express delivery.');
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
    <Head><title>Secure checkout | JABIYEN</title><meta name="robots" content="noindex" /><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" /><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Roboto:wght@400;500;700&display=swap" rel="stylesheet" /></Head>
    <main className="checkout-page">
      <div className="checkout-shell">
        <div className="checkout-account-banner"><img src="/accountbanner.png" alt="JABIYEN checkout" /></div>
        <div className="checkout-heading"><h1>Review your order.</h1></div>
        {!cart.length ? <section className="checkout-empty"><div className="empty-mark">—</div><h2>Your shopping bag is empty</h2><p>Explore the collection and add something you love.</p><Link href="/" className="checkout-button">Explore collection</Link></section> :
          <form onSubmit={submit} className="checkout-grid">
            <div className="checkout-main">
              <section className="checkout-card"><div className="card-heading"><span className="card-number">01</span><div><h2>Delivery address</h2></div></div>
                <div className="checkout-profile checkout-profile-inline" aria-label="Account details">
                  {profileImage ? <img src={profileImage} alt={profileName} referrerPolicy="no-referrer" /> : <span className="checkout-profile-fallback" aria-hidden="true">{profileInitials}</span>}
                  <div><strong>{profileName}</strong><span>{user?.email || 'Email not available'}</span>{contact.phone && <small>{contact.phone}</small>}</div>
                </div>
                {!profileContactComplete && <div className="checkout-security-note"><strong>Complete your account details</strong><span>{contact.name ? 'A valid phone number is required.' : 'Your full name and phone number are required.'}</span><Link href="/account" className="account-checkout-link">Update Account →</Link></div>}
                {addresses.length ? <div className="saved-addresses">{addresses.map((item) => <label key={item.id} className={`saved-address ${String(item.id) === String(addressId) ? 'selected' : ''}`}><input type="radio" name="address" value={item.id} checked={String(item.id) === String(addressId)} onChange={() => setAddressId(String(item.id))} /><span><strong>Delivery address {item.is_default && <em>Default</em>}</strong><small>{[item.street_address, item.apartment_suite, item.city, item.state_province, item.country, item.postal_code].filter(Boolean).join(', ')}</small></span></label>)}</div> : <div className="checkout-empty checkout-empty-inline"><h2>Add a delivery address in Account</h2><p>Save your country, city and street address. The recipient name and phone number will come from your profile.</p><Link href="/account" className="checkout-button">Open account</Link></div>}
                {addresses.length > 0 && <Link href="/account" className="account-checkout-link">Edit address →</Link>}
              </section>
              <section className="checkout-card"><div className="card-heading"><span className="card-number">02</span><div><h2>Delivery</h2></div></div><p className="delivery-prompt">{!selectedAddress ? 'Select a delivery address above to calculate delivery fees.' : !deliveryType ? 'Now select Standard or Express delivery.' : quoteLoading ? 'Calculating your delivery fee…' : quote?.quote ? 'Delivery fee calculated from your selected address.' : 'Select a delivery method to continue.'}</p><div className="delivery-options"><label className={`${deliveryType === 'Standard' ? 'delivery-option selected' : 'delivery-option'}${!selectedAddress ? ' disabled' : ''}`}><input type="radio" name="delivery" value="Standard" checked={deliveryType === 'Standard'} onChange={() => setDeliveryType('Standard')} disabled={!selectedAddress} /><span><strong>Standard</strong><small>{quote?.quote?.estimated_days_min ? `${quote.quote.estimated_days_min}–${quote.quote.estimated_days_max} days` : 'Regular delivery'}</small></span><em>{!selectedAddress ? 'Select address' : !deliveryType ? 'Choose method' : quoteLoading ? 'Calculating…' : quote?.quote?.delivery_fee == null ? 'Unavailable' : formatMoney(quote.quote.delivery_fee)}</em></label><label className={`${deliveryType === 'Express' ? 'delivery-option selected' : 'delivery-option'}${!selectedAddress ? ' disabled' : ''}`}><input type="radio" name="delivery" value="Express" checked={deliveryType === 'Express'} onChange={() => setDeliveryType('Express')} disabled={!selectedAddress} /><span><strong>Express</strong><small>{quote?.quote?.estimated_days_min ? `${quote.quote.estimated_days_min}–${quote.quote.estimated_days_max} days` : 'Faster delivery'}</small></span><em>{!selectedAddress ? 'Select address' : !deliveryType ? 'Choose method' : quoteLoading ? 'Calculating…' : quote?.quote?.delivery_fee == null ? 'Unavailable' : formatMoney(quote.quote.delivery_fee)}</em></label></div>{quote?.quote && <p className="delivery-estimate">{quote.quote.city || selectedAddress?.city} · {quote.quote.currency}</p>}</section>
              {error && <p className="checkout-error" role="alert">{error}</p>}
              <button className="checkout-button checkout-submit" disabled={!addresses.length || !selectedAddress || !deliveryType || quoteLoading || !quote}>Continue to confirm <span>→</span></button>
            </div>
            <aside className="checkout-summary"><div className="summary-top"><span>Order estimate</span><strong>{cart.length} {cart.length === 1 ? 'item' : 'items'}</strong></div><div className="summary-items">{cart.map((item: any, index: number) => <div className="summary-item" key={`${item.product_id}-${index}`}><img className="item-img" src={item.img || '/logo.png'} alt="" /><div><strong>{item.title}</strong><span>Qty {item.quantity || 1}{item.color_name ? ` · ${item.color_name}` : ''}{item.size_name ? ` · ${item.size_name}` : ''}</span><div className="summary-identifiers">{item.sku && <span>SKU {item.sku}</span>}{(item.variant_barcode || item.main_barcode) && <span>BARCODE {item.variant_barcode || item.main_barcode}</span>}</div></div><b>{formatMoney(Number(item.price || 0) * Number(item.quantity || 1))}</b></div>)}</div><div className="summary-total"><div><span>Verified subtotal</span><b>{quote ? formatMoney(quote.subtotal) : formatMoney(subtotal)}</b></div><div><span>Delivery</span><b>{!selectedAddress ? 'Select address' : !deliveryType ? 'Choose method' : quoteLoading ? 'Calculating…' : quote?.quote?.delivery_fee == null ? 'Unavailable' : formatMoney(quote.quote.delivery_fee)}</b></div><div className="total-line"><span>Verified total</span><strong>{!selectedAddress ? 'Select address' : !deliveryType ? 'Choose method' : quoteLoading ? 'Calculating…' : quote?.quote?.delivery_fee == null ? 'Unavailable' : formatMoney(Number(quote.subtotal) + Number(quote.quote.delivery_fee))}</strong></div></div><p className="secure-note">Matched from database · USD base pricing</p></aside>
          </form>}
      </div>
    </main>
  </>;
}
