import Head from 'next/head';
import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { accountRequest, TOKEN_KEY, useAuth } from '../components/auth/AuthProvider';
import GoogleButton from '../components/auth/GoogleButton';

export default function SignInPage() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [verificationBlocked, setVerificationBlocked] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const authContainerRef = useRef<HTMLElement>(null);

  useEffect(() => { if (user) router.replace('/account'); }, [user, router]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setResendMessage(''); setVerificationBlocked(false);
    try {
      const result = await accountRequest<{ data: { session: { access_token: string } } }>('auth/sign-in', { method: 'POST', body: JSON.stringify({ email, password }) });
      localStorage.setItem(TOKEN_KEY, result.data.session.access_token);
      await refresh();
      router.replace('/account');
    } catch (err: any) {
      setError(err.message || 'Could not sign in.');
      if (err.message?.toLowerCase().includes('verify your email')) setVerificationBlocked(true);
    } finally { setBusy(false); }
  };

  const resend = async () => {
    setBusy(true); setResendMessage('');
    try {
      const result = await accountRequest<{ message?: string }>('auth/email-verification/resend', { method: 'POST', body: JSON.stringify({ email }) });
      setResendMessage(result.message || 'If your account is awaiting verification, a new link has been sent.');
    } catch (err: any) { setResendMessage(err.message || 'Could not resend the verification email.'); }
    finally { setBusy(false); }
  };

  const googleSignIn = () => { window.location.href = `/api/auth/google/start?next=${encodeURIComponent('/account')}`; };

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
      <Head><title>Sign In | JABIYEN</title></Head>
      <main className="account-auth-page">
        <section ref={authContainerRef} className="account-auth-container" aria-labelledby="sign-in-title">
          <div className="account-auth-banner"><img src="/accountbanner.png" alt="JABIYEN" /></div>
          <div className="account-auth-content">
            <h1 id="sign-in-title">Welcome back.</h1>
            <p className="account-auth-description">Sign in to view your orders, saved items and account details.</p>
            <GoogleButton onClick={googleSignIn} />
            {!showEmailForm ? (
              <button type="button" className="account-email-button" onClick={revealEmailForm}><img src="/email-icon.svg" alt="" aria-hidden="true" className="account-email-icon" />Continue with email</button>
            ) : (
              <form onSubmit={submit} className="account-form">
                <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
                <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
                {error && <p className="account-error">{error}</p>}
                {resendMessage && <p className="account-success">{resendMessage}</p>}
                <button className="account-primary-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
                {verificationBlocked && <button type="button" className="account-secondary-button" onClick={resend} disabled={busy}>Resend verification email</button>}
              </form>
            )}
            <p className="account-switch">New to JABIYEN? <Link href="/sign-up">Create an account</Link></p>
          </div>
        </section>
      </main>
    </>
  );
}
