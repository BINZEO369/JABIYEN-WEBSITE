import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { accountRequest, useAuth } from '../components/auth/AuthProvider';
import { useCurrency } from '../components/currency/CurrencyProvider';

type WishlistItem = { id: string; product_id: number; product?: any };
type Wishlist = { id: string; wishlist_name: string; user_wishlist_items?: WishlistItem[] };

export default function WishlistPage() {
  const router = useRouter();
  const { user, token, loading: authLoading } = useAuth();
  const { formatMoney } = useCurrency();
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [wishlistResult, productsResult] = await Promise.all([
        accountRequest<{ data: Wishlist[] }>('account/wishlists', {}, token),
        fetch('/api/products').then((response) => response.json()),
      ]);
      const selected = wishlistResult.data?.[0] || null;
      setWishlist(selected);
      setProducts(Array.isArray(productsResult) ? productsResult : productsResult.data || []);
    } catch (err: any) {
      setError(err.message || 'Wishlist could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && !user) router.replace('/sign-in?next=/wishlist');
    if (user && token) load();
  }, [authLoading, user, token]);

  const productById = useMemo(() => Object.fromEntries(products.map((product) => [String(product.id), product])), [products]);
  const items = (wishlist?.user_wishlist_items || []).map((item) => ({ ...item, product: productById[String(item.product_id)] })).filter((item) => item.product);

  const remove = async (item: WishlistItem) => {
    if (!wishlist || !token) return;
    setBusyId(item.id);
    setError('');
    try {
      await accountRequest(`account/wishlists/${wishlist.id}/items/${item.id}`, { method: 'DELETE' }, token);
      setWishlist({ ...wishlist, user_wishlist_items: (wishlist.user_wishlist_items || []).filter((saved) => saved.id !== item.id) });
    } catch (err: any) {
      setError(err.message || 'Could not remove this item.');
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading || (!user && loading)) return <main className="account-loading"><div className="account-loader"><span /><span /><span /><p>Loading your wishlist…</p></div></main>;
  if (!user) return <main className="account-loading"><div className="account-loader"><p>Redirecting to sign in…</p></div></main>;

  return <>
    <Head><title>Wishlist | JABIYEN</title><meta name="description" content="Your saved JABIYEN pieces." /></Head>
    <main className="account-page">
      <div className="account-hero">
        <div><p className="account-eyebrow">JABIYEN ACCOUNT</p><h1>Your wishlist.</h1><p className="account-muted">Saved pieces are securely linked to your account and available on any device.</p></div>
        <Link href="/account" className="account-secondary-button">Account</Link>
      </div>
      {error && <p className="account-error account-notice">{error}</p>}
      <section className="account-panel account-panel-wide">
        <div className="account-panel-heading"><div><p className="account-eyebrow">SAVED PIECES</p><h2>{wishlist?.wishlist_name || 'My Wishlist'}</h2></div><span className="account-muted">{items.length} {items.length === 1 ? 'piece' : 'pieces'}</span></div>
        {loading ? <p className="account-muted">Loading saved pieces…</p> : items.length ? <div className="wishlist-grid">{items.map((item) => <article className="wishlist-card" key={item.id}>
          <Link href={`/product/${item.product.slug || item.product.id}`} className="wishlist-image-link"><img src={item.product.img || item.product.image_url || '/logo.png'} alt={item.product.title || 'Saved product'} onError={(event) => { event.currentTarget.src = '/logo.png'; }} /></Link>
          <div className="wishlist-card-body"><p className="account-eyebrow">{item.product.category || 'JABIYEN'}</p><Link href={`/product/${item.product.slug || item.product.id}`} className="wishlist-title">{item.product.title}</Link><strong>{formatMoney(item.product.price || 0)}</strong><button className="account-link-button" disabled={busyId === item.id} onClick={() => remove(item)}>{busyId === item.id ? 'Removing…' : 'Remove'}</button></div>
        </article>)}</div> : <div className="wishlist-empty"><p className="account-eyebrow">NOTHING SAVED YET</p><h2>Keep the pieces you love close.</h2><p className="account-muted">Save a product from its product page and it will appear here on every device.</p><Link href="/" className="account-primary-button">Explore collection</Link></div>}
      </section>
    </main>
  </>;
}
