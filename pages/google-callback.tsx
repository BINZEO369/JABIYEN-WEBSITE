import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { TOKEN_KEY, useAuth } from '../components/auth/AuthProvider';

export default function GoogleCallbackPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [message, setMessage] = useState('Completing Google sign-in…');

  useEffect(() => {
    if (!router.isReady) return;
    const token = typeof router.query.google_token === 'string' ? router.query.google_token : '';
    const requested = typeof router.query.next === 'string' ? router.query.next : '/account';
    const next = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/account';
    if (!token) { setMessage('Google sign-in could not be completed.'); return; }
    localStorage.setItem(TOKEN_KEY, token);
    refresh().then(() => router.replace(next)).catch(() => { localStorage.removeItem(TOKEN_KEY); setMessage('Google sign-in could not be completed. Please try again.'); });
  }, [router.isReady, router.query.google_token, router.query.next, refresh, router]);

  return <><Head><title>Signing in | JABIYEN</title></Head><main className="account-auth-page"><section className="account-auth-card"><p className="account-eyebrow">JABIYEN ACCOUNT</p><h1>{message}</h1><p className="account-muted">Please wait while we securely prepare your account.</p></section></main></>;
}
