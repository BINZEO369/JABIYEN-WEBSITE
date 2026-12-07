import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FormEvent, useRef, useState } from 'react';
import { accountRequest } from '../components/auth/AuthProvider';
import GoogleButton from '../components/auth/GoogleButton';

export default function SignUpPage() {
  const router = useRouter();
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const authContainerRef = useRef<HTMLElement>(null);

  const update = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await accountRequest<{ message?: string }>('auth/sign-up', { method: 'POST', body: JSON.stringify(form) });
      router.replace(`/verify-email?pending=1&email=${encodeURIComponent(form.email.trim().toLowerCase())}`);
    } catch (err: any) { setError(err.message || 'Could not create your account.'); }
    finally { setBusy(false); }
  };

  const googleSignUp = () => { window.location.href = `/api/auth/google/start?next=${encodeURIComponent('/account')}`; };

  const revealEmailForm = () => {
    if (showEmailForm) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShowEmailForm(true); return; }
    const container = authContainerRef.current;
    if (!container) { setShowEmailForm(true); return; }
    const before = container.getBoundingClientRect();
    setShowEmailForm(true);
    requestAnimationFrame(() => {
      const after = container.getBoundingClientRect();
      const offset = before.top - after.top;
      container.style.transition = 'none';
      container.style.transform = `translateY(${offset}px)`;
      requestAnimationFrame(() => {
        container.style.transition = 'transform .62s cubic-bezier(.16, 1, .3, 1)';
        container.style.transform = 'translateY(0)';
        window.setTimeout(() => { container.style.transition = ''; container.style.transform = ''; }, 700);
      });
    });
  };

  return (
    <>
      <Head><title>Create Account | JABIYEN</title></Head>
      <main className="account-auth-page">
        <section ref={authContainerRef} className="account-auth-container" aria-labelledby="sign-up-title">
          <div className="account-auth-banner"><img src="/accountbanner.png" alt="JABIYEN" /></div>
          <div className="account-auth-content">
            <h1 id="sign-up-title">Create your account.</h1>
            <p className="account-auth-description">Create an account to manage orders, save items and check out faster.</p>
            <GoogleButton onClick={googleSignUp} />
            {!showEmailForm ? (
              <button type="button" className="account-email-button" onClick={revealEmailForm}><img src="/email-icon.svg" alt="" aria-hidden="true" className="account-email-icon" />Continue with email</button>
            ) : (
              <form onSubmit={submit} className="account-form">
                <div className="account-form-grid">
                  <label>First name<input value={form.first_name} onChange={(e) => update('first_name', e.target.value)} required autoComplete="given-name" /></label>
                  <label>Last name<input value={form.last_name} onChange={(e) => update('last_name', e.target.value)} required autoComplete="family-name" /></label>
                </div>
                <label>Email address<input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} required autoComplete="email" /></label>
                <label>Password<input type="password" minLength={8} value={form.password} onChange={(e) => update('password', e.target.value)} required autoComplete="new-password" /></label>
                {error && <p className="account-error">{error}</p>}
                {message && <p className="account-success">{message}</p>}
                <button className="account-primary-button" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
              </form>
            )}
            <p className="account-switch">Already registered? <Link href="/sign-in">Sign in</Link></p>
          </div>
        </section>
      </main>
    </>
  );
}
