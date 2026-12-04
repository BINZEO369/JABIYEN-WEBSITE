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

// SVG Icons (City Black & White Vibe)
const IconUser = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>;
const IconSettings = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>;
const IconLocation = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>;
const IconOrder = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>;
const IconHeart = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>;
const IconBell = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>;
const IconShield = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>;
const IconChevron = ({ isOpen }: { isOpen: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
    <polyline points="9 18 15 12 9 6"></polyline>
  </svg>
);

export default function AccountPage() {
  const router = useRouter();
  const { user, loading, signOut, token } = useAuth();
  const { countries, selectedCurrency, selectCountry } = useCurrency();
  const [data, setData] = useState<AccountData>(empty);
  const [dataLoading, setDataLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  
  // UI State for Accordion
  const [openSection, setOpenSection] = useState<string | null>('personal');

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

  const toggleSection = (section: string) => {
    setOpenSection(openSection === section ? null : section);
  };

  if (loading || !user) return <main className="account-loading"><div className="account-loader"><span /><span /><span /><p>{loading ? 'Preparing your account…' : 'Redirecting to sign in…'}</p></div></main>;
  if (dataLoading) return <main className="account-loading"><div className="account-loader"><span /><span /><span /><p>Loading your account securely…</p></div></main>;

  const fullName = `${profile.first_name} ${profile.last_name}`.trim() || user.email?.split('@')[0] || 'Member';
  const initials = fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';

  return (
    <>
      <Head><title>My Account | JABIYEN</title></Head>
      
      <main className="account-page">
        <div className="account-container">
          
          {/* Top Nav */}
          <nav className="top-nav">
            <button onClick={() => router.push('/')} className="back-btn" aria-label="Go back">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <span className="nav-title">Settings</span>
            <button className="sign-out-btn" onClick={() => { signOut(); router.replace('/sign-in'); }}>Sign out</button>
          </nav>

          {/* Profile Header */}
          <header className="profile-header">
            <div className="avatar-container">
              {data.profile?.profile_picture ? (
                <img className="avatar" src={data.profile.profile_picture} alt={fullName} referrerPolicy="no-referrer" />
              ) : (
                <div className="avatar avatar-fallback" aria-hidden="true">{initials}</div>
              )}
            </div>
            <h1>{fullName}</h1>
            <p>{data.user?.email || 'Email not added'}</p>
            
            {/* Banner Image */}
            <div className="banner-wrapper">
              <img src="/accountbanner.png" alt="Account Banner" className="account-banner-img" />
            </div>
          </header>

          {message && <div className="alert-message success">{message}</div>}
          {error && <div className="alert-message error">{error}</div>}

          <div className="account-menu">
            
            {/* 1. Personal Details */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'personal' ? 'active' : ''}`} onClick={() => toggleSection('personal')}>
                <div className="menu-title"><IconUser /> <span>Personal Details</span></div>
                <IconChevron isOpen={openSection === 'personal'} />
              </button>
              {openSection === 'personal' && (
                <div className="menu-content">
                  <div className="form-grid">
                    <label>
                      <span>First name</span>
                      <input value={profile.first_name} onChange={(e) => setProfile({ ...profile, first_name: e.target.value })} placeholder="First name" />
                    </label>
                    <label>
                      <span>Last name</span>
                      <input value={profile.last_name} onChange={(e) => setProfile({ ...profile, last_name: e.target.value })} placeholder="Last name" />
                    </label>
                    <label className="full-width">
                      <span>Email address</span>
                      <input value={data.user?.email || ''} readOnly className="read-only" />
                    </label>
                    <label className="full-width">
                      <span>Phone number</span>
                      <input value={profile.phone_number} onChange={(e) => setProfile({ ...profile, phone_number: e.target.value })} placeholder="Phone number" />
                    </label>
                  </div>
                  <button className="btn-primary" disabled={busy} onClick={() => save('account', profile)}>Save profile</button>
                  
                  <div className="divider" />
                  
                  <h3 className="sub-heading">Additional Info</h3>
                  <div className="form-grid">
                    <label className="full-width">
                      <span>Profile picture URL</span>
                      <input value={data.profile?.profile_picture || ''} onChange={(e) => setData({ ...data, profile: { ...data.profile, profile_picture: e.target.value } })} placeholder="https://..." />
                    </label>
                    <label>
                      <span>Gender</span>
                      <input value={data.profile?.gender || ''} onChange={(e) => setData({ ...data, profile: { ...data.profile, gender: e.target.value } })} placeholder="Gender" />
                    </label>
                    <label>
                      <span>Date of birth</span>
                      <input type="date" value={data.profile?.date_of_birth || ''} onChange={(e) => setData({ ...data, profile: { ...data.profile, date_of_birth: e.target.value } })} />
                    </label>
                  </div>
                  <button className="btn-secondary" onClick={() => save('account/profile', data.profile || {})}>Save details</button>
                </div>
              )}
            </div>

            {/* 2. Account Preferences */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'preferences' ? 'active' : ''}`} onClick={() => toggleSection('preferences')}>
                <div className="menu-title"><IconSettings /> <span>Account Preferences</span></div>
                <IconChevron isOpen={openSection === 'preferences'} />
              </button>
              {openSection === 'preferences' && (
                <div className="menu-content">
                  <div className="form-grid">
                    <label className="full-width">
                      <span>Country</span>
                      <select value={settings.country_code} onChange={(e) => chooseCountry(e.target.value)}>
                        {countries.map((country) => <option key={country.country_code} value={country.country_code}>{country.country_name || country.country_code}</option>)}
                      </select>
                    </label>
                    <label className="full-width">
                      <span>Currency</span>
                      <select value={settings.preferred_currency} onChange={(e) => { const country = countries.find((item) => item.currency_code === e.target.value); if (country) chooseCountry(country.country_code); }}>
                        {countries.filter((country, index, all) => all.findIndex((item) => item.currency_code === country.currency_code) === index).map((country) => (
                          <option key={country.currency_code} value={country.currency_code}>{country.currency_symbol || ''} {country.currency_name || country.currency_code} ({country.currency_code})</option>
                        ))}
                      </select>
                      <small className="field-hint">Currently {selectedCurrency.currency_code}</small>
                    </label>
                    <label className="full-width">
                      <span>Timezone</span>
                      <input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
                    </label>
                  </div>
                  <button className="btn-primary" onClick={() => save('account/settings', settings)}>Save preferences</button>
                  
                  <div className="divider" />
                  
                  <h3 className="sub-heading">Notifications</h3>
                  <div className="checkbox-group">
                    <label className="checkbox-label">
                      <input type="checkbox" checked={data.notification_preferences?.email_enabled ?? true} onChange={(e) => save('account/notification-preferences', { ...data.notification_preferences, email_enabled: e.target.checked })} />
                      <span>Email updates</span>
                    </label>
                    <label className="checkbox-label">
                      <input type="checkbox" checked={data.notification_preferences?.promotional_enabled ?? false} onChange={(e) => save('account/notification-preferences', { ...data.notification_preferences, promotional_enabled: e.target.checked })} />
                      <span>Collection and offer updates</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Delivery Addresses */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'addresses' ? 'active' : ''}`} onClick={() => toggleSection('addresses')}>
                <div className="menu-title"><IconLocation /> <span>Delivery Addresses</span></div>
                <IconChevron isOpen={openSection === 'addresses'} />
              </button>
              {openSection === 'addresses' && (
                <div className="menu-content">
                  <div className="section-sub-heading">
                    <span>{data.addresses.length} of 2 saved</span>
                  </div>
                  
                  <div className="address-list">
                    {data.addresses.length ? data.addresses.map((item) => (
                      <div className="address-item" key={item.id}>
                        <div className="address-info">
                          <strong>
                            {item.address_type === 'shipping' ? 'Delivery address' : item.address_type || 'Saved address'} 
                            {item.is_default && <span className="tag">Default</span>}
                          </strong>
                          <p>{item.street_address}{item.apartment_suite ? `, ${item.apartment_suite}` : ''}</p>
                          <p className="address-city">{item.city}, {item.country} {item.postal_code || ''}</p>
                        </div>
                        <button className="text-btn danger" onClick={() => remove(`account/addresses/${item.id}`)}>Remove</button>
                      </div>
                    )) : (
                      <p className="empty-state">No saved addresses yet.</p>
                    )}
                  </div>

                  {data.addresses.length < 2 ? (
                    <form onSubmit={addAddress} className="address-form">
                      <h3 className="sub-heading">Add New Address</h3>
                      <div className="form-grid">
                        <label>
                          <span>Country</span>
                          <select required value={address.country_code} onChange={(e) => { const country = countries.find((item) => item.country_code === e.target.value); if (country) setAddress({ ...address, country_code: country.country_code, country: country.country_name || country.country_code }); }}>
                            {countries.map((country) => <option key={country.country_code} value={country.country_code}>{country.country_name || country.country_code}</option>)}
                          </select>
                        </label>
                        <label>
                          <span>City</span>
                          <input required value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
                        </label>
                        <label className="full-width">
                          <span>Street address</span>
                          <input required value={address.street_address} onChange={(e) => setAddress({ ...address, street_address: e.target.value })} />
                        </label>
                        <label className="full-width">
                          <span>Apartment / suite</span>
                          <input value={address.apartment_suite} onChange={(e) => setAddress({ ...address, apartment_suite: e.target.value })} />
                        </label>
                        <label>
                          <span>State / Province</span>
                          <input value={address.state_province} onChange={(e) => setAddress({ ...address, state_province: e.target.value })} />
                        </label>
                        <label>
                          <span>Postal code</span>
                          <input value={address.postal_code} onChange={(e) => setAddress({ ...address, postal_code: e.target.value })} />
                        </label>
                      </div>
                      <label className="checkbox-label mt-2">
                        <input type="checkbox" checked={address.is_default} onChange={(e) => setAddress({ ...address, is_default: e.target.checked })} />
                        <span>Make default address</span>
                      </label>
                      <button className="btn-secondary" disabled={busy}>Add address</button>
                    </form>
                  ) : (
                    <p className="field-hint mt-4">You’ve reached the 2-address limit. Remove a saved address to add a different one.</p>
                  )}
                </div>
              )}
            </div>

            {/* 4. Order History */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'orders' ? 'active' : ''}`} onClick={() => toggleSection('orders')}>
                <div className="menu-title"><IconOrder /> <span>Order History</span></div>
                <IconChevron isOpen={openSection === 'orders'} />
              </button>
              {openSection === 'orders' && (
                <div className="menu-content">
                  {data.orders.length ? (
                    <div className="order-list">
                      {data.orders.map((order) => (
                        <div className="order-item" key={order.id}>
                          <div className="order-header">
                            <strong>#{order.order_number || order.id.slice(0, 8)}</strong>
                            <span className="status-tag">{orderStatusLabel(order.status)}</span>
                          </div>
                          <p className="order-meta">
                            Placed {orderDate(order.created_at)} {orderMoney(order) ? `· ${orderMoney(order)}` : ''} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'}
                          </p>
                          {order.items.length > 0 && (
                            <p className="order-items">
                              {order.items.slice(0, 3).map((item: any) => `${item.product_name}${item.quantity > 1 ? ` × ${item.quantity}` : ''}`).join(' · ')}
                              {order.items.length > 3 ? ` · +${order.items.length - 3} more` : ''}
                            </p>
                          )}
                          {order.status_history.length > 0 && (
                            <p className="order-meta">
                              Latest: {orderStatusLabel(order.status_history[order.status_history.length - 1].to_status)} on {orderDate(order.status_history[order.status_history.length - 1].created_at)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="empty-state">You have not placed any orders yet.</p>
                  )}
                </div>
              )}
            </div>

            {/* 5. Wishlists & Notifications */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'wishlists' ? 'active' : ''}`} onClick={() => toggleSection('wishlists')}>
                <div className="menu-title"><IconHeart /> <span>Wishlists & Saved Items</span></div>
                <IconChevron isOpen={openSection === 'wishlists'} />
              </button>
              {openSection === 'wishlists' && (
                <div className="menu-content">
                  <form onSubmit={createWishlist} className="inline-form">
                    <input value={wishlistName} onChange={(e) => setWishlistName(e.target.value)} placeholder="Wishlist name" />
                    <button className="btn-icon" type="submit">+</button>
                  </form>
                  {data.wishlists.length ? data.wishlists.map((list) => (
                    <div className="list-item" key={list.id}>
                      <div>
                        <strong>{list.wishlist_name}</strong>
                        <p>{list.user_wishlist_items?.length || 0} saved products</p>
                      </div>
                      <button className="text-btn danger" onClick={() => remove(`account/wishlists/${list.id}`)}>Remove</button>
                    </div>
                  )) : <p className="empty-state">No wishlists created.</p>}
                </div>
              )}
            </div>

            {/* 6. Notifications */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'notifications' ? 'active' : ''}`} onClick={() => toggleSection('notifications')}>
                <div className="menu-title"><IconBell /> <span>Notifications</span></div>
                <IconChevron isOpen={openSection === 'notifications'} />
              </button>
              {openSection === 'notifications' && (
                <div className="menu-content">
                  {data.notifications.length ? data.notifications.map((item) => (
                    <div className={`notification-item ${item.is_read ? '' : 'unread'}`} key={item.id}>
                      <strong>{item.title}</strong>
                      <p>{item.message}</p>
                      {!item.is_read && <button className="text-btn" onClick={() => save(`account/notifications/${item.id}`, { is_read: true })}>Mark read</button>}
                    </div>
                  )) : <p className="empty-state">No new notifications.</p>}
                </div>
              )}
            </div>

            {/* 7. Security */}
            <div className="menu-section">
              <button className={`menu-header ${openSection === 'security' ? 'active' : ''}`} onClick={() => toggleSection('security')}>
                <div className="menu-title"><IconShield /> <span>Security & Sessions</span></div>
                <IconChevron isOpen={openSection === 'security'} />
              </button>
              {openSection === 'security' && (
                <div className="menu-content">
                  <h3 className="sub-heading">Active Sessions</h3>
                  {data.sessions.length ? data.sessions.map((session) => (
                    <div className="list-item" key={session.id}>
                      <div>
                        <strong>{session.device_name || 'Browser session'}</strong>
                        <p>{session.browser_information || 'Unknown browser'} · Last active {new Date(session.last_activity_at).toLocaleDateString()}</p>
                      </div>
                      <button className="text-btn danger" onClick={() => remove(`account/sessions/${session.id}`)}>Revoke</button>
                    </div>
                  )) : <p className="empty-state">No active session records.</p>}

                  <div className="divider" />

                  <h3 className="sub-heading">Login History</h3>
                  {data.login_history.slice(0, 5).map((entry) => (
                    <div className="history-row" key={entry.id}>
                      <span>{entry.login_status}</span>
                      <span className="history-date">{new Date(entry.login_date).toLocaleString()}</span>
                    </div>
                  ))}
                  
                  <div className="divider" />
                  
                  <h3 className="sub-heading">Connected Accounts</h3>
                  {data.social_accounts.length ? data.social_accounts.map((item) => (
                    <p className="simple-row" key={item.id}>{item.provider} · {item.provider_email || item.provider_user_id}</p>
                  )) : <p className="empty-state">No social accounts connected.</p>}
                </div>
              )}
            </div>

          </div>
        </div>
      </main>

      <style jsx>{`
        .account-page {
          min-height: 100vh;
          background: #fafafa;
          color: #111111;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          padding: 0 16px 80px;
          display: flex;
          justify-content: center;
        }

        .account-container {
          width: 100%;
          max-width: 580px; /* Mobile-app feel */
        }

        /* Top Nav */
        .top-nav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 24px 0;
          position: sticky;
          top: 0;
          background: rgba(250, 250, 250, 0.9);
          backdrop-filter: blur(8px);
          z-index: 10;
        }

        .back-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: #ffffff;
          border: 1px solid #eaeaea;
          color: #111;
          cursor: pointer;
          transition: all 0.2s;
        }

        .back-btn:hover { background: #f0f0f0; }

        .nav-title {
          font-size: 16px;
          font-weight: 600;
          color: #000;
        }

        .sign-out-btn {
          background: transparent;
          border: none;
          font-size: 13px;
          font-weight: 600;
          color: #666;
          cursor: pointer;
          padding: 8px;
        }
        .sign-out-btn:hover { color: #d32f2f; }

        /* Profile Header */
        .profile-header {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 10px 0 30px;
        }

        .avatar-container {
          margin-bottom: 16px;
        }

        .avatar {
          width: 90px;
          height: 90px;
          border-radius: 50%;
          object-fit: cover;
          background: #f0f0f0;
          border: 2px solid #ffffff;
          box-shadow: 0 4px 12px rgba(0,0,0,0.05);
        }

        .avatar-fallback {
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          background: #000000;
          font-size: 28px;
          font-weight: 600;
        }

        .profile-header h1 {
          font-size: 24px;
          font-weight: 600;
          margin: 0 0 6px;
          letter-spacing: -0.5px;
        }

        .profile-header p {
          margin: 0 0 20px;
          font-size: 13px;
          color: #666666;
        }

        /* Banner Image */
        .banner-wrapper {
          width: 100%;
          border-radius: 16px;
          overflow: hidden;
          margin-top: 4px;
        }

        .account-banner-img {
          width: 100%;
          height: auto;
          display: block;
          object-fit: cover;
          border-radius: 16px;
        }

        /* Alert Messages */
        .alert-message {
          padding: 14px 16px;
          border-radius: 12px;
          font-size: 13px;
          margin-bottom: 20px;
          text-align: center;
          font-weight: 500;
        }
        .alert-message.success { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
        .alert-message.error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

        /* Menu Sections (Accordion) */
        .account-menu {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .menu-section {
          background: #ffffff;
          border: 1px solid #eaeaea;
          border-radius: 16px;
          overflow: hidden;
          transition: box-shadow 0.2s;
        }
        
        .menu-section:hover {
          box-shadow: 0 4px 12px rgba(0,0,0,0.02);
        }

        .menu-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          padding: 18px 20px;
          background: transparent;
          border: none;
          cursor: pointer;
          text-align: left;
        }

        .menu-title {
          display: flex;
          align-items: center;
          gap: 14px;
          font-size: 15px;
          font-weight: 600;
          color: #111;
        }

        .menu-title svg {
          color: #111;
        }

        .menu-content {
          padding: 0 20px 20px;
          border-top: 1px solid #f5f5f5;
        }

        /* Forms */
        .form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
          margin-bottom: 20px;
          margin-top: 16px;
        }

        .full-width {
          grid-column: 1 / -1;
        }

        label {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        label span {
          font-size: 12px;
          font-weight: 600;
          color: #666;
        }

        input, select {
          width: 100%;
          padding: 12px 14px;
          border: 1px solid #eaeaea;
          border-radius: 10px;
          font-size: 14px;
          background: #fafafa;
          color: #111;
          outline: none;
          transition: border-color 0.2s;
        }

        input:focus, select:focus {
          border-color: #000;
          background: #fff;
        }

        input.read-only {
          background: #f0f0f0;
          color: #888;
          cursor: not-allowed;
        }

        .field-hint {
          font-size: 11px;
          color: #888;
          margin-top: 4px;
        }

        /* Buttons */
        .btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 48px;
          padding: 0 24px;
          background: #000;
          color: #fff;
          border-radius: 24px;
          font-size: 14px;
          font-weight: 600;
          border: none;
          cursor: pointer;
          transition: opacity 0.2s;
          width: 100%;
        }
        .btn-primary:hover { opacity: 0.8; }
        
        .btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 48px;
          padding: 0 24px;
          background: #fff;
          color: #111;
          border: 1px solid #eaeaea;
          border-radius: 24px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s;
          width: 100%;
        }
        .btn-secondary:hover { background: #f5f5f5; }

        .btn-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #000;
          color: #fff;
          border: none;
          font-size: 20px;
          cursor: pointer;
          flex-shrink: 0;
        }

        .text-btn {
          background: none;
          border: none;
          font-size: 12px;
          font-weight: 600;
          color: #111;
          text-decoration: underline;
          cursor: pointer;
          padding: 0;
          white-space: nowrap;
        }
        .text-btn.danger { color: #d32f2f; }

        /* Checkboxes */
        .checkbox-group {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: 12px;
        }
        .checkbox-label {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 14px;
          cursor: pointer;
        }
        .checkbox-label input {
          width: 18px;
          height: 18px;
          accent-color: #000;
          cursor: pointer;
        }

        /* Addresses */
        .section-sub-heading {
          font-size: 12px;
          color: #888;
          margin: 16px 0;
          font-weight: 500;
        }

        .address-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-bottom: 24px;
        }

        .address-item {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 16px;
          border: 1px solid #eaeaea;
          border-radius: 12px;
          background: #fafafa;
          position: relative;
        }

        .address-info strong {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          color: #111;
        }

        .address-info p {
          margin: 4px 0 0;
          font-size: 13px;
          color: #666;
          line-height: 1.4;
        }

        .address-city {
          font-weight: 500;
          color: #444 !important;
        }

        .address-item .text-btn {
          align-self: flex-start;
          margin-top: 4px;
        }

        .tag {
          font-size: 9px;
          font-weight: 700;
          background: #000;
          color: #fff;
          padding: 2px 8px;
          border-radius: 10px;
          text-transform: uppercase;
        }

        /* Order History */
        .order-list {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-top: 16px;
        }

        .order-item {
          padding: 16px;
          border: 1px solid #eaeaea;
          border-radius: 12px;
        }

        .order-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }

        .order-header strong { font-size: 14px; color: #111; }

        .status-tag {
          font-size: 10px;
          font-weight: 600;
          background: #f0f0f0;
          color: #555;
          padding: 4px 8px;
          border-radius: 8px;
          text-transform: capitalize;
        }

        .order-meta {
          font-size: 12px;
          color: #888;
          margin: 0 0 8px;
        }

        .order-items {
          font-size: 13px;
          color: #444;
          margin: 0;
          line-height: 1.5;
        }

        /* Generic List Items */
        .list-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px 0;
          border-bottom: 1px solid #eaeaea;
        }
        .list-item:last-child { border-bottom: none; }
        .list-item strong { font-size: 14px; color: #111; }
        .list-item p { font-size: 12px; color: #888; margin: 2px 0 0; }

        /* Inline Form */
        .inline-form {
          display: flex;
          gap: 8px;
          margin-top: 16px;
          margin-bottom: 16px;
        }
        .inline-form input { flex: 1; }

        /* Notifications */
        .notification-item {
          padding: 12px;
          border-radius: 10px;
          margin-top: 12px;
          background: #fafafa;
        }
        .notification-item.unread {
          background: #f0f7ff;
          border: 1px solid #cce3ff;
        }
        .notification-item strong { display: block; font-size: 13px; color: #111; margin-bottom: 4px; }
        .notification-item p { font-size: 12px; color: #666; margin: 0 0 8px; }

        /* History Row */
        .history-row {
          display: flex;
          justify-content: space-between;
          padding: 10px 0;
          border-bottom: 1px solid #eaeaea;
          font-size: 12px;
        }
        .history-row:last-child { border-bottom: none; }
        .history-date { color: #888; }

        .simple-row {
          font-size: 13px;
          color: #444;
          padding: 8px 0;
          border-bottom: 1px solid #eaeaea;
          margin: 0;
        }
        .simple-row:last-child { border-bottom: none; }

        .empty-state {
          font-size: 13px;
          color: #888;
          font-style: italic;
          margin: 0;
          padding: 10px 0;
        }

        .divider {
          height: 1px;
          background: #eaeaea;
          margin: 20px 0;
        }

        .sub-heading {
          font-size: 14px;
          font-weight: 600;
          color: #111;
          margin: 0 0 12px;
        }

        @media (max-width: 600px) {
          .form-grid { grid-template-columns: 1fr; }
          .menu-header { padding: 16px; }
          .menu-content { padding: 0 16px 16px; }
        }

        /* Loading Screen */
        .account-loading {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #fafafa;
        }
        .account-loader {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }
        .account-loader span {
          width: 10px;
          height: 10px;
          background: #111;
          border-radius: 50%;
          display: inline-block;
          animation: bounce 1.4s infinite ease-in-out both;
        }
        .account-loader span:nth-child(1) { animation-delay: -0.32s; }
        .account-loader span:nth-child(2) { animation-delay: -0.16s; }
        .account-loader p { margin-top: 16px; font-size: 14px; color: #666; font-weight: 500; }
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }
      `}</style>
    </>
  );
}
