import Head from 'next/head';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { accountRequest, useAuth } from '../components/auth/AuthProvider';
import { useCurrency } from '../components/currency/CurrencyProvider';

type AccountData = {
  user: any;
  profile: any;
  addresses: any[];
  orders: any[];
  wishlists: any[];
  sessions: any[];
  notifications: any[];
  notification_preferences: any;
  social_accounts: any[];
  verifications: any[];
  login_history: any[];
  account_settings: any;
};

const empty: AccountData = {
  user: null,
  profile: null,
  addresses: [],
  orders: [],
  wishlists: [],
  sessions: [],
  notifications: [],
  notification_preferences: null,
  social_accounts: [],
  verifications: [],
  login_history: [],
  account_settings: null,
};

const orderStatusLabel = (status: string) => String(status || 'pending_confirmation').replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const orderDate = (value: string) => value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
const orderMoney = (order: any) => {
  const checkout = order.checkout_session;
  if (!checkout || checkout.total_amount == null) return null;
  return `${checkout.currency || 'USD'} ${Number(checkout.total_amount).toFixed(2)}`;
};

export default function AccountPage() {
  const router = useRouter();
  const { user, loading, signOut, token } = useAuth();
  const { countries, selectedCurrency, selectCountry } = useCurrency();
  const [data, setData] = useState<AccountData>(empty);
  const [dataLoading, setDataLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [profile, setProfile] = useState({ first_name: '', last_name: '', phone_number: '', country_code: '' });
  const [settings, setSettings] = useState({ country_code: 'BD', preferred_language: 'en', preferred_currency: 'USD', timezone: 'UTC' });
  const [address, setAddress] = useState({ address_type: 'shipping', country: 'Bangladesh', country_code: 'BD', state_province: '', city: '', street_address: '', apartment_suite: '', postal_code: '', is_default: false });
  const [wishlistName, setWishlistName] = useState('My Wishlist');

  const load = async () => {
    try {
      const result = await accountRequest<{ data: AccountData }>('account', {}, token);
      setData(result.data);
      setProfile({
        first_name: result.data.user?.first_name || '',
        last_name: result.data.user?.last_name || '',
        phone_number: result.data.user?.phone_number || '',
        country_code: result.data.user?.country_code || '',
      });
      const nextSettings = { ...settings, ...(result.data.account_settings || {}) };
      const preferredCountry = result.data.user?.country_code || nextSettings.country_code || 'BD';
      const country = countries.find((item) => item.country_code === preferredCountry);
      setSettings({ ...nextSettings, country_code: preferredCountry, preferred_currency: country?.currency_code || nextSettings.preferred_currency || 'USD' });
      if (country) selectCountry(country.country_code);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) router.replace('/sign-in');
    if (user) load();
  }, [loading, user]);

  useEffect(() => {
    if (!countries.length || !settings.country_code) return;
    const country = countries.find((item) => item.country_code === settings.country_code);
    if (country) selectCountry(country.country_code);
    if (country && settings.preferred_currency !== country.currency_code) setSettings((current) => ({ ...current, preferred_currency: country.currency_code }));
  }, [countries, settings.country_code, selectCountry]);

  const chooseCountry = (countryCode: string) => {
    const country = countries.find((item) => item.country_code === countryCode);
    if (!country) return;
    selectCountry(country.country_code);
    setSettings((current) => ({ ...current, country_code: country.country_code, preferred_currency: country.currency_code, preferred_language: country.language_code || current.preferred_language, timezone: country.timezone || current.timezone }));
    setProfile((current) => ({ ...current, country_code: country.country_code }));
    setAddress((current) => ({ ...current, country: country.country_name || country.country_code, country_code: country.country_code }));
  };

  const save = async (path: string, body: any) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await accountRequest(path, { method: 'PATCH', body: JSON.stringify(body) }, token);
      await load();
      setMessage('Saved successfully.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addAddress = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (data.addresses.length >= 2) {
      setError('You can save up to 2 delivery addresses. Remove one before adding another.');
      return;
    }
    setBusy(true);
    try {
      await accountRequest('account/addresses', { method: 'POST', body: JSON.stringify(address) }, token);
      setAddress({ ...address, state_province: '', city: '', street_address: '', apartment_suite: '', postal_code: '', is_default: false });
      await load();
      setMessage('Address added.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createWishlist = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await accountRequest('account/wishlists', { method: 'POST', body: JSON.stringify({ wishlist_name: wishlistName }) }, token);
      await load();
      setMessage('Wishlist created.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const remove = async (path: string) => {
    try {
      await accountRequest(path, { method: 'DELETE' }, token);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading || !user) return <main className="account-loading"><div className="account-loader"><span /><span /><span /><p>{loading ? 'Preparing your account…' : 'Redirecting to sign in…'}</p></div></main>;
  if (dataLoading) return <main className="account-loading"><div className="account-loader"><span /><span /><span /><p>Loading your account securely…</p></div></main>;

  return <>
    <Head><title>My Account | JABIYEN</title></Head>
    <main className="account-page">
      <div className="account-hero">
        <div>
          <p className="account-eyebrow">JABIYEN ACCOUNT</p>
          <h1>Hello, {data.user?.first_name || user.email?.split('@')[0] || 'there'}.</h1>
          <p className="account-muted">Your profile, preferences, addresses and saved pieces.</p>
        </div>
        <button className="account-secondary-button" onClick={() => { signOut(); router.replace('/sign-in'); }}>Sign out</button>
      </div>
      {message && <p className="account-success account-notice">{message}</p>}
      {error && <p className="account-error account-notice">{error}</p>}

      <div className="account-grid">
        <section className="account-panel account-panel-wide">
          <div className="account-panel-heading"><div><p className="account-eyebrow">PROFILE</p><h2>Personal details</h2></div></div>
          <div className="account-form-grid">
            <label>First name<input value={profile.first_name} onChange={(e) => setProfile({ ...profile, first_name: e.target.value })} /></label>
            <label>Last name<input value={profile.last_name} onChange={(e) => setProfile({ ...profile, last_name: e.target.value })} /></label>
            <label>Email address<input value={data.user?.email || ''} readOnly /></label>
            <label>Phone number<input value={profile.phone_number} onChange={(e) => setProfile({ ...profile, phone_number: e.target.value })} /></label>
          </div>
          <button className="account-primary-button account-small-button" disabled={busy} onClick={() => save('account', profile)}>Save profile</button>
          <div className="account-divider" />
          <p className="account-eyebrow">PROFILE DETAILS</p>
          <div className="account-form-grid">
            <label>Profile picture URL<input value={data.profile?.profile_picture || ''} onChange={(e) => setData({ ...data, profile: { ...data.profile, profile_picture: e.target.value } })} /></label>
            <label>Gender<input value={data.profile?.gender || ''} onChange={(e) => setData({ ...data, profile: { ...data.profile, gender: e.target.value } })} /></label>
            <label>Date of birth<input type="date" value={data.profile?.date_of_birth || ''} onChange={(e) => setData({ ...data, profile: { ...data.profile, date_of_birth: e.target.value } })} /></label>
          </div>
          <button className="account-secondary-button account-small-button" onClick={() => save('account/profile', data.profile || {})}>Save profile details</button>
        </section>

        <section className="account-panel">
          <p className="account-eyebrow">SETTINGS</p>
          <h2>Account preferences</h2>
          <label>Country<select value={settings.country_code} onChange={(e) => chooseCountry(e.target.value)}>{countries.map((country) => <option key={country.country_code} value={country.country_code}>{country.country_name || country.country_code}</option>)}</select></label>
          <label>Currency<select value={settings.preferred_currency} onChange={(e) => { const country = countries.find((item) => item.currency_code === e.target.value); if (country) chooseCountry(country.country_code); }}>{countries.filter((country, index, all) => all.findIndex((item) => item.currency_code === country.currency_code) === index).map((country) => <option key={country.currency_code} value={country.currency_code}>{country.currency_symbol || ''} {country.currency_name || country.currency_code} ({country.currency_code})</option>)}</select><small className="account-field-hint">Automatically matched to your selected country · currently {selectedCurrency.currency_code}</small></label>
          <label>Timezone<input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} /></label>
          <button className="account-primary-button account-small-button" onClick={() => save('account/settings', settings)}>Save settings</button>
          <div className="account-divider" />
          <p className="account-eyebrow">NOTIFICATIONS</p>
          {(data.notification_preferences || { email_enabled: true, sms_enabled: false, push_enabled: true, promotional_enabled: false }).email_enabled !== undefined && <label className="account-checkbox"><input type="checkbox" checked={data.notification_preferences?.email_enabled ?? true} onChange={(e) => save('account/notification-preferences', { ...data.notification_preferences, email_enabled: e.target.checked })} /> Email updates</label>}
          <label className="account-checkbox"><input type="checkbox" checked={data.notification_preferences?.promotional_enabled ?? false} onChange={(e) => save('account/notification-preferences', { ...data.notification_preferences, promotional_enabled: e.target.checked })} /> Collection and offer updates</label>
        </section>

        <section className="account-panel account-panel-wide">
          <div className="account-panel-heading"><div><p className="account-eyebrow">ADDRESSES</p><h2>Delivery addresses</h2></div></div>
          <p className="account-muted">{data.addresses.length} of 2 saved.</p>
          {data.addresses.length ? <div className="account-list">{data.addresses.map((item) => <article className="account-list-item" key={item.id}>
            <div><strong>{item.address_type === 'shipping' ? 'Delivery address' : item.address_type || 'Saved address'} {item.is_default && <span className="account-tag">Default</span>}</strong><p>{item.street_address}{item.apartment_suite ? `, ${item.apartment_suite}` : ''}, {item.city}, {item.country} {item.postal_code || ''}</p></div>
            <button className="account-link-button" onClick={() => remove(`account/addresses/${item.id}`)}>Remove</button>
          </article>)}</div> : <p className="account-muted">No saved addresses yet.</p>}
          {data.addresses.length < 2 ? <form onSubmit={addAddress} className="account-form account-address-form">
            <div className="account-form-grid">
              <label>Country<select required value={address.country_code} onChange={(e) => { const country = countries.find((item) => item.country_code === e.target.value); if (country) setAddress({ ...address, country_code: country.country_code, country: country.country_name || country.country_code }); }}>{countries.map((country) => <option key={country.country_code} value={country.country_code}>{country.country_name || country.country_code}</option>)}</select></label>
              <label>City<input required value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} /></label>
            </div>
            <label>Street address<input required value={address.street_address} onChange={(e) => setAddress({ ...address, street_address: e.target.value })} /></label>
            <label>Apartment / suite<input value={address.apartment_suite} onChange={(e) => setAddress({ ...address, apartment_suite: e.target.value })} /></label>
            <div className="account-form-grid">
              <label>State / Province<input value={address.state_province} onChange={(e) => setAddress({ ...address, state_province: e.target.value })} /></label>
              <label>Postal code<input value={address.postal_code} onChange={(e) => setAddress({ ...address, postal_code: e.target.value })} /></label>
            </div>
            <label className="account-checkbox"><input type="checkbox" checked={address.is_default} onChange={(e) => setAddress({ ...address, is_default: e.target.checked })} /> Make default address</label>
            <button className="account-secondary-button account-small-button" disabled={busy}>Add address</button>
          </form> : <p className="account-muted">You’ve reached the 2-address limit. Remove a saved address to add a different one.</p>}
        </section>

        <section className="account-panel account-panel-wide">
          <div className="account-panel-heading"><div><p className="account-eyebrow">ORDER HISTORY</p><h2>Your orders</h2></div></div>
          {data.orders.length ? <div className="account-list">{data.orders.map((order) => <article className="account-list-item" key={order.id}>
            <div>
              <strong>#{order.order_number || order.id.slice(0, 8)} <span className="account-tag">{orderStatusLabel(order.status)}</span></strong>
              <p>Placed {orderDate(order.created_at)}{orderMoney(order) ? ` · ${orderMoney(order)}` : ''} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'}</p>
              {order.items.length > 0 && <p className="account-muted">{order.items.slice(0, 3).map((item: any) => `${item.product_name}${item.quantity > 1 ? ` × ${item.quantity}` : ''}`).join(' · ')}{order.items.length > 3 ? ` · +${order.items.length - 3} more` : ''}</p>}
              {order.status_history.length > 0 && <p className="account-muted">Latest update: {orderStatusLabel(order.status_history[order.status_history.length - 1].to_status)} on {orderDate(order.status_history[order.status_history.length - 1].created_at)}</p>}
            </div>
          </article>)}</div> : <p className="account-muted">You have not placed any orders yet.</p>}
        </section>

        <section className="account-panel">
          <p className="account-eyebrow">WISHLISTS</p>
          <h2>Saved pieces</h2>
          <form onSubmit={createWishlist} className="account-inline-form"><input value={wishlistName} onChange={(e) => setWishlistName(e.target.value)} /><button className="account-primary-button">Add</button></form>
          {data.wishlists.map((list) => <div className="account-list-item" key={list.id}><div><strong>{list.wishlist_name}</strong><p>{list.user_wishlist_items?.length || 0} saved products</p></div><button className="account-link-button" onClick={() => remove(`account/wishlists/${list.id}`)}>Remove</button></div>)}
          <p className="account-muted account-caption">Wishlist items are linked to the catalog product IDs and ready for product-page integration.</p>
        </section>

        <section className="account-panel">
          <p className="account-eyebrow">NOTIFICATIONS</p>
          <h2>Updates</h2>
          {data.notifications.length ? data.notifications.map((item) => <article className={`account-notification ${item.is_read ? '' : 'unread'}`} key={item.id}><strong>{item.title}</strong><p>{item.message}</p>{!item.is_read && <button className="account-link-button" onClick={() => save(`account/notifications/${item.id}`, { is_read: true })}>Mark read</button>}</article>) : <p className="account-muted">You have no notifications.</p>}
        </section>

        <section className="account-panel">
          <p className="account-eyebrow">SECURITY</p>
          <h2>Signed-in sessions</h2>
          {data.sessions.length ? data.sessions.map((session) => <div className="account-list-item" key={session.id}><div><strong>{session.device_name || 'Browser session'}</strong><p>{session.browser_information || 'Unknown browser'} · Last active {new Date(session.last_activity_at).toLocaleDateString()}</p></div><button className="account-link-button" onClick={() => remove(`account/sessions/${session.id}`)}>Revoke</button></div>) : <p className="account-muted">No active session records.</p>}
          <div className="account-divider" />
          <p className="account-eyebrow">RECENT LOGIN HISTORY</p>
          {data.login_history.slice(0, 5).map((entry) => <p className="account-history-row" key={entry.id}><span>{entry.login_status}</span><span>{new Date(entry.login_date).toLocaleString()}</span></p>)}
        </section>

        <section className="account-panel">
          <p className="account-eyebrow">CONNECTED ACCOUNTS</p>
          <h2>Connected accounts</h2>
          {data.social_accounts.length ? data.social_accounts.map((item) => <p key={item.id}>{item.provider} · {item.provider_email || item.provider_user_id}</p>) : <p className="account-muted">No social accounts connected.</p>}
          <div className="account-divider" />
          <p className="account-eyebrow">VERIFICATION</p>
          {data.verifications.length ? data.verifications.map((item) => <p key={item.id}>{item.verification_type} · {item.verification_date ? 'verified' : 'pending'}</p>) : <p className="account-muted">Email and phone verification records will appear here.</p>}
        </section>
      </div>
    </main>
  </>;
}
