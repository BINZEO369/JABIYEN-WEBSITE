import Head from 'next/head';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { accountRequest, TOKEN_KEY, useAuth } from '../components/auth/AuthProvider';
import { useRouter } from 'next/router';

export default function SignUpPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '' });
  const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const update = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(''); setMessage(''); try { const result = await accountRequest<{ data: { session?: { access_token: string } } }>('auth/sign-up', { method: 'POST', body: JSON.stringify(form) }); if (result.data.session) { localStorage.setItem(TOKEN_KEY, result.data.session.access_token); await refresh(); router.replace('/account'); } else setMessage('Account created. Please sign in to continue.'); } catch (err: any) { setError(err.message || 'Could not create your account.'); } finally { setBusy(false); } };
  return <><Head><title>Create Account | JABIYEN</title></Head><main className="account-auth-page"><section className="account-auth-card"><p className="account-eyebrow">JABIYEN ACCOUNT</p><h1>Create your account.</h1><p className="account-muted">Save your preferences, sizes, addresses and wishlist in one place.</p><form onSubmit={submit} className="account-form"><div className="account-form-grid"><label>First name<input value={form.first_name} onChange={(e) => update('first_name', e.target.value)} required autoComplete="given-name" /></label><label>Last name<input value={form.last_name} onChange={(e) => update('last_name', e.target.value)} required autoComplete="family-name" /></label></div><label>Email address<input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} required autoComplete="email" /></label><label>Password<input type="password" minLength={8} value={form.password} onChange={(e) => update('password', e.target.value)} required autoComplete="new-password" /></label>{error && <p className="account-error">{error}</p>}{message && <p className="account-success">{message}</p>}<button className="account-primary-button" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button></form><p className="account-switch">Already registered? <Link href="/sign-in">Sign in</Link></p></section></main></>;
}
