import Head from 'next/head';
import { FormEvent, useEffect, useState, useMemo } from 'react';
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
const orderDate = (value: string) => value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
const orderMoney = (order: any) => {
  const checkout = order.checkout_session;
  if (!checkout || checkout.total_amount == null) return null;
  return `${checkout.currency || 'USD'} ${Number(checkout.total_amount).toFixed(2)}`;
};

// Country Code to Flag Emoji Converter
const getFlagEmoji = (countryCode: string) => {
  if (!countryCode) return '🌐';
  const codePoints = countryCode
    .toUpperCase()
    .split('')
    .map(char => 127397 + char.charCodeAt());
  return String.fromCodePoint(...codePoints);
};

// SVG Icons
const IconUser = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>;
const IconPhone = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>;
const IconCalendar = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>;
const IconGlobe = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>;
const IconLocation = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>;
const IconSettings = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>;
const IconOrder = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>;
const IconHeart = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>;
const IconBell = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>;
const IconShield = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>;
const IconChevron = ({ isOpen }: { isOpen: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform 0.3s ease' }}>
    <polyline points="9 18 15 12 9 6"></polyline>
  </svg>
);

// Flag Rain Confetti Component
const FlagRain = ({ flag }: { flag: string }) => {
  const [drops, setDrops] = useState<any[]>([]);

  useEffect(() => {
    // Generate 40 random drops
    const newDrops = Array.from({ length: 40 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100, // Random horizontal position (0-100%)
      delay: Math.random() * 2, // Random delay before falling (0-2s)
      duration: 2.5 + Math.random() * 2.5, // Random fall speed (2.5s - 5s)
      size: 16 + Math.random() * 24, // Random size (16px - 40px)
      rotation: Math.random() * 360,
    }));
    setDrops(newDrops);

    // Clear drops after 5 seconds to clean up
    const timer = setTimeout(() => setDrops([]), 6000);
    return () => clearTimeout(timer);
  }, [flag]);

  if (!drops.length) return null;

  return (
    <div className="flag-rain-container" aria-hidden="true">
      {drops.map((drop) => (
        <div
          key={drop.id}
          className="falling-flag"
          style={{
            left: `${drop.left}%`,
            animationDelay: `${drop.delay}s`,
            animationDuration: `${drop.duration}s`,
            fontSize: `${drop.size}px`,
            transform: `rotate(${drop.rotation}deg)`,
          }}
        >
          {flag}
        </div>
      ))}
    </div>
  );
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
  
  // UI State
  const [isSettingsMode, setIsSettingsMode] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false); // Control Flag Rain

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
      
      // Trigger Flag Rain after data loads
      setTimeout(() => setShowConfetti(true), 500);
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

  // Get Selected Country Data & Flag
  const selectedCountry = useMemo(() => {
    return countries.find((c) => c.country_code === settings.country_code) || null;
  }, [countries, settings.country_code]);
  
  const countryFlag = getFlagEmoji(settings.country_code);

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
  const primaryAddress = data.addresses.find((a) => a.is_default) || data.addresses[0];

  return (
    <>
      <Head>
        <title>My Account | JABIYEN</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </Head>

      {/* Flag Rain Animation Overlay */}
      {showConfetti && <FlagRain flag={countryFlag} />}
      
      <main className="account-page">
        <div className="account-container">
          
          {/* Header View */}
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
          </header>

          {message && <div className="alert-message success">{message}</div>}
          {error && <div className="alert-message error">{error}</div>}

          {!isSettingsMode ? (
            /* =========================================
               READ-ONLY PROFILE VIEW
               ========================================= */
            <div className="read-only-view">
              
              {/* Banner Image */}
              <div className="banner-wrapper">
                <img src="/accountbanner.png" alt="Account Banner" className="account-banner-img" />
              </div>

              {/* Info List */}
              <div className="info-list">
                <div className="info-row">
                  <div className="info-left">
                    <div className="info-icon"><IconUser /></div>
                    <div className="info-label">Name</div>
                  </div>
                  <div className="info-value">{fullName}</div>
                </div>

                <div className="info-row">
                  <div className="info-left">
                    <div className="info-icon"><IconPhone /></div>
                    <div className="info-label">Phone</div>
                  </div>
                  <div className="info-value">{profile.phone_number || 'Not added'}</div>
                </div>

                <div className="info-row">
                  <div className="info-left">
                    <div className="info-icon"><IconCalendar /></div>
                    <div className="info-label">Member Since</div>
                  </div>
                  <div className="info-value">{orderDate(data.user?.created_at)}</div>
                </div>

                {/* NEW: Country Row with Flag */}
                <div className="info-row">
                  <div className="info-left">
                    <div className="info-icon"><IconGlobe /></div>
                    <div className="info-label">Country</div>
                  </div>
                  <div className="info-value flex-value">
                    <span className="country-flag">{countryFlag}</span>
                    {selectedCountry?.country_name || 'Not set'}
                  </div>
                </div>

                <div className="info-row address-header-row">
                  <div className="info-left">
                    <div className="info-icon"><IconLocation /></div>
                    <div className="info-label">Addresses</div>
                  </div>
                  <div className="info-value">{data.addresses.length} saved</div>
                </div>

                {/* Primary Address Box (Like Screenshot) */}
                {primaryAddress && (
                  <div className="primary-address-box">
                    <div className="address-box-header">
                      <strong>{primaryAddress.address_type === 'shipping' ? 'Home' : primaryAddress.address_type || 'Address'}</strong>
                      {primaryAddress.is_default && <span className="primary-badge">Primary</span>}
                    </div>
                    <p>{primaryAddress.street_address}{primaryAddress.apartment_suite ? `, ${primaryAddress.apartment_suite}` : ''}</p>
                    <p>{primaryAddress.city}, {primaryAddress.country} {primaryAddress.postal_code || ''}</p>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="read-only-actions">
                <button className="btn-settings" onClick={() => setIsSettingsMode(true)}>
                  <IconSettings /> Manage Settings
                </button>
                <button className="btn-logout" onClick={() => { signOut(); router.replace('/sign-in'); }}>
                  Sign out
                </button>
              </div>

            </div>
          ) : (
            /* =========================================
               SETTINGS VIEW
               ========================================= */
            <div className="settings-view">
              
              <div className="settings-header">
                <button className="back-btn" onClick={() => setIsSettingsMode(false)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                  Back to Profile
                </button>
                <h2>Settings</h2>
              </div>

              <div className="account-menu">
                
                {/* 1. Personal Details */}
                <div className={`menu-section ${openSection === 'personal' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('personal')}>
                    <div className="menu-title"><span className="icon-wrap"><IconUser /></span> <span>Personal Details</span></div>
                    <IconChevron isOpen={openSection === 'personal'} />
                  </button>
                  <div className="menu-content-wrapper">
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
                  </div>
                </div>

                {/* 2. Account Preferences */}
                <div className={`menu-section ${openSection === 'preferences' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('preferences')}>
                    <div className="menu-title"><span className="icon-wrap"><IconSettings /></span> <span>Account Preferences</span></div>
                    <IconChevron isOpen={openSection === 'preferences'} />
                  </button>
                  <div className="menu-content-wrapper">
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
                  </div>
                </div>

                {/* 3. Delivery Addresses */}
                <div className={`menu-section ${openSection === 'addresses' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('addresses')}>
                    <div className="menu-title"><span className="icon-wrap"><IconLocation /></span> <span>Delivery Addresses</span></div>
                    <IconChevron isOpen={openSection === 'addresses'} />
                  </button>
                  <div className="menu-content-wrapper">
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
                  </div>
                </div>

                {/* 4. Order History */}
                <div className={`menu-section ${openSection === 'orders' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('orders')}>
                    <div className="menu-title"><span className="icon-wrap"><IconOrder /></span> <span>Order History</span></div>
                    <IconChevron isOpen={openSection === 'orders'} />
                  </button>
                  <div className="menu-content-wrapper">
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
                  </div>
                </div>

                {/* 5. Wishlists */}
                <div className={`menu-section ${openSection === 'wishlists' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('wishlists')}>
                    <div className="menu-title"><span className="icon-wrap"><IconHeart /></span> <span>Wishlists & Saved Items</span></div>
                    <IconChevron isOpen={openSection === 'wishlists'} />
                  </button>
                  <div className="menu-content-wrapper">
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
                  </div>
                </div>

                {/* 6. Notifications */}
                <div className={`menu-section ${openSection === 'notifications' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('notifications')}>
                    <div className="menu-title"><span className="icon-wrap"><IconBell /></span> <span>Notifications</span></div>
                    <IconChevron isOpen={openSection === 'notifications'} />
                  </button>
                  <div className="menu-content-wrapper">
                    <div className="menu-content">
                      {data.notifications.length ? data.notifications.map((item) => (
                        <div className={`notification-item ${item.is_read ? '' : 'unread'}`} key={item.id}>
                          <strong>{item.title}</strong>
                          <p>{item.message}</p>
                          {!item.is_read && <button className="text-btn" onClick={() => save(`account/notifications/${item.id}`, { is_read: true })}>Mark read</button>}
                        </div>
                      )) : <p className="empty-state">No new notifications.</p>}
                    </div>
                  </div>
                </div>

                {/* 7. Security */}
                <div className={`menu-section ${openSection === 'security' ? 'is-open' : ''}`}>
                  <button className="menu-header" onClick={() => toggleSection('security')}>
                    <div className="menu-title"><span className="icon-wrap"><IconShield /></span> <span>Security & Sessions</span></div>
                    <IconChevron isOpen={openSection === 'security'} />
                  </button>
                  <div className="menu-content-wrapper">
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
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>
      </main>

      <style jsx>{`
        .account-page {
          min-height: 100vh;
          background: #ffffff;
          color: #18181b;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          padding: 100px 16px 60px; 
          display: flex;
          justify-content: center;
          -webkit-font-smoothing: antialiased;
        }

        .account-container {
          width: 100%;
          max-width: 520px;
        }

        /* =========================================
           FLAG RAIN ANIMATION
           ========================================= */
        .flag-rain-container {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          pointer-events: none;
          z-index: 9999;
          overflow: hidden;
        }

        .falling-flag {
          position: absolute;
          top: -50px;
          animation-name: fall;
          animation-timing-function: linear;
          animation-fill-mode: forwards;
          opacity: 0.9;
        }

        @keyframes fall {
          to {
            transform: translateY(110vh) rotate(360deg);
          }
        }

        /* Profile Header */
        .profile-header {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 0 0 24px;
        }

        .avatar-container {
          margin-bottom: 16px;
          padding: 4px;
          border-radius: 50%;
          background: #ffffff;
          box-shadow: 0 4px 12px rgba(0,0,0,0.06);
        }

        .avatar {
          width: 88px;
          height: 88px;
          border-radius: 50%;
          object-fit: cover;
          background: #f4f4f5;
        }

        .avatar-fallback {
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          background: #18181b;
          font-size: 28px;
          font-weight: 600;
          letter-spacing: -0.5px;
        }

        .profile-header h1 {
          font-size: 24px;
          font-weight: 600;
          margin: 0 0 4px;
          letter-spacing: -0.6px;
          color: #18181b;
        }

        .profile-header p {
          margin: 0;
          font-size: 14px;
          color: #71717a;
          font-weight: 400;
        }

        /* Alert Messages */
        .alert-message {
          padding: 14px 16px;
          border-radius: 14px;
          font-size: 13px;
          margin-bottom: 20px;
          text-align: center;
          font-weight: 500;
        }
        .alert-message.success { background: #ecfdf5; color: #047857; }
        .alert-message.error { background: #fef2f2; color: #b91c1c; }

        /* =========================================
           READ-ONLY VIEW
           ========================================= */
        .read-only-view {
          width: 100%;
        }

        .banner-wrapper {
          width: 100%;
          border-radius: 20px;
          overflow: hidden;
          margin-bottom: 32px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.04);
        }

        .account-banner-img {
          width: 100%;
          height: 110px;
          object-fit: cover;
          display: block;
        }

        .info-list {
          display: flex;
          flex-direction: column;
          gap: 0;
          margin-bottom: 32px;
        }

        .info-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 20px 0;
          border-bottom: 1px solid #f4f4f5;
        }
        
        .info-row:last-child {
          border-bottom: none;
        }

        .info-left {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .info-icon {
          width: 24px;
          height: 24px;
          color: #a1a1aa;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .info-label {
          font-size: 15px;
          font-weight: 500;
          color: #18181b;
        }

        .info-value {
          font-size: 15px;
          color: #71717a;
          text-align: right;
          max-width: 50%;
          word-break: break-word;
        }

        .flex-value {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .country-flag {
          font-size: 20px;
          line-height: 1;
        }

        /* Address Box Specifics */
        .address-header-row {
          border-bottom: none;
          padding-bottom: 12px;
        }

        .primary-address-box {
          background: #f8f8f8;
          padding: 16px 20px;
          border-radius: 12px;
          margin: 0 0 24px 40px;
        }

        .address-box-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }

        .address-box-header strong {
          font-size: 15px;
          font-weight: 600;
          color: #18181b;
        }

        .primary-badge {
          font-size: 10px;
          font-weight: 700;
          background: #18181b;
          color: #ffffff;
          padding: 3px 10px;
          border-radius: 20px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .primary-address-box p {
          margin: 0 0 4px;
          font-size: 14px;
          color: #52525b;
          line-height: 1.5;
        }
        
        .primary-address-box p:last-child {
          margin-bottom: 0;
        }

        .read-only-actions {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .btn-settings {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          height: 52px;
          background: #18181b;
          color: #ffffff;
          border-radius: 999px;
          font-size: 15px;
          font-weight: 600;
          border: none;
          cursor: pointer;
          transition: background 0.2s;
        }
        
        .btn-settings:hover {
          background: #3f3f46;
        }

        /* =========================================
           SETTINGS VIEW (Simplified)
           ========================================= */
        .settings-view {
          width: 100%;
        }

        .settings-header {
          display: flex;
          flex-direction: column;
          margin-bottom: 24px;
        }

        .back-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: none;
          border: none;
          color: #71717a;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          padding: 0;
          margin-bottom: 16px;
          font-family: inherit;
        }

        .back-btn:hover {
          color: #18181b;
        }

        .settings-header h2 {
          font-size: 24px;
          font-weight: 600;
          margin: 0;
          letter-spacing: -0.5px;
        }

        /* Clean Menu Sections */
        .account-menu {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .menu-section {
          background: #ffffff;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid #f0f0f0;
          transition: all 0.2s ease;
        }
        
        .menu-section.is-open {
          border-color: #e4e4e7;
        }

        .menu-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          padding: 16px 20px;
          background: transparent;
          border: none;
          cursor: pointer;
          text-align: left;
        }

        .menu-title {
          display: flex;
          align-items: center;
          gap: 16px;
          font-size: 15px;
          font-weight: 500;
          color: #18181b;
        }

        .icon-wrap {
          display: flex;
          align-items: center;
          justify-content: center;
          color: #18181b;
        }

        /* Smooth Accordion Animation */
        .menu-content-wrapper {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .menu-section.is-open .menu-content-wrapper {
          grid-template-rows: 1fr;
        }

        .menu-content {
          overflow: hidden;
          padding: 0 20px;
        }

        .menu-section.is-open .menu-content {
          padding: 0 20px 24px;
        }

        /* Forms */
        .form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
          margin-bottom: 20px;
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
          font-weight: 500;
          color: #71717a;
        }

        input, select {
          width: 100%;
          padding: 14px 16px;
          border: 1px solid transparent;
          border-radius: 12px;
          font-size: 14px;
          font-family: inherit;
          background: #f9f9f9;
          color: #18181b;
          outline: none;
          transition: all 0.2s ease;
          appearance: none;
        }

        input:focus, select:focus {
          background: #ffffff;
          border-color: #18181b;
          box-shadow: 0 0 0 4px rgba(24, 24, 27, 0.1);
        }

        input.read-only {
          background: #f4f4f5;
          color: #a1a1aa;
          cursor: not-allowed;
        }

        .field-hint {
          font-size: 11px;
          color: #a1a1aa;
          margin-top: 4px;
        }

        /* Buttons */
        .btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 52px;
          padding: 0 24px;
          background: #18181b;
          color: #ffffff;
          border-radius: 999px;
          font-size: 14px;
          font-family: inherit;
          font-weight: 600;
          border: none;
          cursor: pointer;
          transition: background 0.2s ease;
          width: 100%;
        }
        .btn-primary:hover { background: #3f3f46; }
        
        .btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 52px;
          padding: 0 24px;
          background: #f4f4f5;
          color: #18181b;
          border: none;
          border-radius: 999px;
          font-size: 14px;
          font-family: inherit;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s ease;
          width: 100%;
        }
        .btn-secondary:hover { background: #e4e4e7; }

        .btn-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 52px;
          height: 52px;
          border-radius: 50%;
          background: #18181b;
          color: #ffffff;
          border: none;
          font-size: 24px;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.2s ease;
        }
        .btn-icon:hover { background: #3f3f46; }

        .text-btn {
          background: none;
          border: none;
          font-size: 13px;
          font-weight: 600;
          color: #18181b;
          text-decoration: underline;
          cursor: pointer;
          padding: 0;
          white-space: nowrap;
          font-family: inherit;
        }
        .text-btn.danger { color: #dc2626; }

        /* Checkboxes */
        .checkbox-group {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-top: 12px;
        }
        .checkbox-label {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 14px;
          font-weight: 500;
          color: #3f3f46;
          cursor: pointer;
        }
        .checkbox-label input {
          width: 22px;
          height: 22px;
          accent-color: #18181b;
          cursor: pointer;
          border-radius: 6px;
        }

        /* Addresses inside Settings */
        .section-sub-heading {
          font-size: 13px;
          color: #71717a;
          margin: 0 0 16px;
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
          gap: 8px;
          padding: 16px;
          border-radius: 16px;
          background: #f9f9f9;
        }

        .address-info strong {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          font-weight: 600;
          color: #18181b;
        }

        .address-info p {
          margin: 4px 0 0;
          font-size: 13px;
          color: #52525b;
          line-height: 1.5;
        }

        .address-city {
          font-weight: 500;
          color: #18181b !important;
        }

        .address-item .text-btn {
          align-self: flex-start;
          margin-top: 8px;
        }

        /* Order History */
        .order-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .order-item {
          padding: 16px;
          border-radius: 16px;
          background: #f9f9f9;
        }

        .order-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }

        .order-header strong { font-size: 14px; font-weight: 600; color: #18181b; }

        .status-tag {
          font-size: 11px;
          font-weight: 600;
          background: #e4e4e7;
          color: #3f3f46;
          padding: 4px 10px;
          border-radius: 8px;
        }

        .order-meta {
          font-size: 12px;
          color: #71717a;
          margin: 0 0 8px;
        }

        .order-items {
          font-size: 13px;
          color: #3f3f46;
          margin: 0;
          line-height: 1.6;
        }

        /* Generic List Items */
        .list-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 0;
          border-bottom: 1px solid #f0f0f0;
        }
        .list-item:last-child { border-bottom: none; }
        .list-item strong { font-size: 14px; font-weight: 600; color: #18181b; }
        .list-item p { font-size: 12px; color: #71717a; margin: 4px 0 0; }

        /* Inline Form */
        .inline-form {
          display: flex;
          gap: 12px;
          margin-bottom: 24px;
        }
        .inline-form input { flex: 1; }

        /* Notifications */
        .notification-item {
          padding: 16px;
          border-radius: 16px;
          margin-bottom: 12px;
          background: #f9f9f9;
        }
        .notification-item.unread {
          background: #eff6ff;
          border: 1px solid #bfdbfe;
        }
        .notification-item strong { display: block; font-size: 14px; font-weight: 600; color: #18181b; margin-bottom: 6px; }
        .notification-item p { font-size: 13px; color: #52525b; margin: 0 0 12px; line-height: 1.5; }

        /* History Row */
        .history-row {
          display: flex;
          justify-content: space-between;
          padding: 14px 0;
          border-bottom: 1px solid #f0f0f0;
          font-size: 13px;
          font-weight: 500;
        }
        .history-row:last-child { border-bottom: none; }
        .history-date { color: #71717a; }

        .simple-row {
          font-size: 13px;
          font-weight: 500;
          color: #3f3f46;
          padding: 12px 0;
          border-bottom: 1px solid #f0f0f0;
          margin: 0;
        }
        .simple-row:last-child { border-bottom: none; }

        .empty-state {
          font-size: 13px;
          color: #a1a1aa;
          margin: 0;
          padding: 12px 0;
        }

        .divider {
          height: 1px;
          background: #f0f0f0;
          margin: 24px 0;
        }

        .sub-heading {
          font-size: 15px;
          font-weight: 600;
          color: #18181b;
          margin: 0 0 16px;
        }

        /* Sign Out Button */
        .btn-logout {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 52px;
          width: 100%;
          background: #ffffff;
          color: #dc2626;
          border: 1px solid #fecaca;
          border-radius: 999px;
          font-size: 14px;
          font-family: inherit;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s ease;
        }
        .btn-logout:hover { background: #fef2f2; }

        @media (max-width: 768px) {
          .account-page { padding-top: 80px; }
        }

        @media (max-width: 600px) {
          .form-grid { grid-template-columns: 1fr; }
          .account-page { padding-top: 80px; padding-left: 16px; padding-right: 16px; }
          .menu-header { padding: 16px; }
          .menu-content { padding: 0 16px; }
          .menu-section.is-open .menu-content { padding: 0 16px 20px; }
          .primary-address-box { margin-left: 0; }
        }

        /* Loading Screen */
        .account-loading {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #ffffff;
        }
        .account-loader {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }
        .account-loader span {
          width: 8px;
          height: 8px;
          background: #18181b;
          border-radius: 50%;
          display: inline-block;
          animation: bounce 1.4s infinite ease-in-out both;
        }
        .account-loader span:nth-child(1) { animation-delay: -0.32s; }
        .account-loader span:nth-child(2) { animation-delay: -0.16s; }
        .account-loader p { margin-top: 16px; font-size: 14px; color: #71717a; font-weight: 500; font-family: 'Inter', sans-serif; }
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }
      `}</style>
    </>
  );
}
