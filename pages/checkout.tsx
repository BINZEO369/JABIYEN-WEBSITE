import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCartState } from '../components/layout/CartDrawer';
import { useCurrency } from '../components/currency/CurrencyProvider';
import { accountRequest, useAuth } from '../components/auth/AuthProvider';

const DRAFT = 'jabiyen_checkout_draft_v2';

export default function CheckoutPage() {
  const router = useRouter();
  const { cart } = useCartState();
  const { formatMoney } = useCurrency();
  const { user, token, loading: authLoading } = useAuth();
  const [addresses, setAddresses] = useState<any[]>([]);
  const [addressId, setAddressId] = useState('');
  const [deliveryType, setDeliveryType] = useState<'Standard' | 'Express'>('Standard');
  const [accountLoading, setAccountLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/sign-in?next=/checkout');
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!token) return;
    setAccountLoading(true);
    accountRequest<{ data: { addresses: any[] } }>('account', {}, token)
      .then((result) => {
        const saved = result.data.addresses || [];
        setAddresses(saved);
        setAddressId(String(saved.find((item: any) => item.is_default)?.id || saved[0]?.id || ''));
      })
      .catch((err: any) => setError(err.message || 'Your account could not be loaded.'))
      .finally(() => setAccountLoading(false));
  }, [token]);

  const subtotal = useMemo(() => cart.reduce((sum, item: any) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0), [cart]);
  const selectedAddress = addresses.find((item) => String(item.id) === String(addressId));

  const submit = (event: any) => {
    event.preventDefault();
    setError('');
    if (!cart.length) return setError('Your shopping bag is empty.');
    if (!selectedAddress) return setError('Please select a complete saved delivery address from your account.');
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({
        version: 2,
        created_at: Date.now(),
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
        <div className="checkout-heading"><p className="eyebrow">Verified account checkout</p><h1>Review your delivery.</h1><p>Your order will use the verified contact details and saved address from your JABIYEN account. Checkout never accepts or stores replacement customer details.</p></div>
        {!cart.length ? <section className="checkout-empty"><div className="empty-mark">—</div><h2>Your shopping bag is empty</h2><p>Explore the collection and add something you love.</p><Link href="/" className="checkout-button">Explore collection</Link></section> :
          <form onSubmit={submit} className="checkout-grid">
            <div className="checkout-main">
              <section className="checkout-card"><div className="card-heading"><span className="card-number">01</span><div><h2>Saved delivery address</h2><p>Choose an address already saved in your account.</p></div></div>
                {addresses.length ? <div className="saved-addresses">{addresses.map((item) => <label key={item.id} className={`saved-address ${String(item.id) === String(addressId) ? 'selected' : ''}`}><input type="radio" name="address" value={item.id} checked={String(item.id) === String(addressId)} onChange={() => setAddressId(String(item.id))} /><span><strong>{item.full_name || 'Saved address'} {item.is_default && <em>Default</em>}</strong><small>{[item.street_address, item.apartment_suite, item.city, item.state_province, item.country, item.postal_code].filter(Boolean).join(', ')}</small><small>{item.phone_number || 'Phone number not saved'}</small></span><b>✓</b></label>)}</div> : <div className="checkout-empty checkout-empty-inline"><h2>Add your delivery details in Account</h2><p>A complete name, phone, country, city and street address are required before an order can be placed.</p><Link href="/account" className="checkout-button">Open account</Link></div>}
                {addresses.length > 0 && <Link href="/account" className="account-checkout-link">Manage saved address in Account →</Link>}
              </section>
              <section className="checkout-card"><div className="card-heading"><span className="card-number">02</span><div><h2>Delivery method</h2><p>Delivery fee and final total are calculated again on the server.</p></div></div><div className="delivery-options"><label className={deliveryType === 'Standard' ? 'delivery-option selected' : 'delivery-option'}><input type="radio" name="delivery" value="Standard" checked={deliveryType === 'Standard'} onChange={() => setDeliveryType('Standard')} /><span><strong>Standard delivery</strong><small>Reliable delivery service</small></span><em>Calculated securely</em></label><label className={deliveryType === 'Express' ? 'delivery-option selected' : 'delivery-option'}><input type="radio" name="delivery" value="Express" checked={deliveryType === 'Express'} onChange={() => setDeliveryType('Express')} /><span><strong>Express delivery</strong><small>For a faster arrival</small></span><em>Calculated securely</em></label></div></section>
              <div className="checkout-security-note"><strong>Server-verified order</strong><span>Product variant, colour, size, stock, USD price, address ownership and delivery fee are rechecked before acceptance.</span></div>
              {error && <p className="checkout-error" role="alert">{error}</p>}
              <button className="checkout-button checkout-submit" disabled={!addresses.length}>Continue to secure confirmation <span>→</span></button>
            </div>
            <aside className="checkout-summary"><div className="summary-top"><span>Order estimate</span><strong>{cart.length} {cart.length === 1 ? 'item' : 'items'}</strong></div><div className="summary-items">{cart.map((item: any, index: number) => <div className="summary-item" key={`${item.product_id}-${index}`}><img className="item-img" src={item.img || '/logo.png'} alt="" /><div><strong>{item.title}</strong><span>Qty {item.quantity || 1}{item.color_name ? ` · ${item.color_name}` : ''}{item.size_name ? ` · ${item.size_name}` : ''}</span></div><b>{formatMoney(Number(item.price || 0) * Number(item.quantity || 1))}</b></div>)}</div><div className="summary-total"><div><span>Estimated subtotal</span><b>{formatMoney(subtotal)}</b></div><div><span>Delivery</span><b>Calculated at confirmation</b></div><div className="total-line"><span>Final total</span><strong>Server calculated</strong></div></div><p className="secure-note">Secure account checkout · Cash on delivery</p></aside>
          </form>}
      </div>
    </main>
  </>;
}
