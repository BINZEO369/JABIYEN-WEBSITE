import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { accountRequest, TOKEN_KEY } from '../components/auth/AuthProvider';

export default function VerifyEmailPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email address…');

  useEffect(() => {
    if (!router.isReady) return;
    const token = typeof router.query.token === 'string' ? router.query.token : '';
    const email = typeof router.query.email === 'string' ? router.query.email : '';
    if (!token || !email) {
      setStatus('error');
      setMessage('This verification link is incomplete. Please request a new link.');
      return;
    }
    accountRequest<{ message?: string; data?: { session?: { access_token: string } } }>(`auth/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`)
      .then((result) => { if (result.data?.session?.access_token) localStorage.setItem(TOKEN_KEY, result.data.session.access_token); setStatus('success'); setMessage(result.message || 'Your email address has been verified successfully.'); setTimeout(() => router.replace('/account'), 900); })
      .catch((error: any) => { setStatus('error'); setMessage(error.message || 'This verification link is invalid or expired.'); });
  }, [router.isReady, router.query.token, router.query.email]);

  return <><Head><title>Verify Email | JABIYEN</title></Head><main className="account-auth-page"><section className="account-auth-card"><p className="account-eyebrow">JABIYEN ACCOUNT</p><h1>{status === 'loading' ? 'Verifying your email.' : status === 'success' ? 'Email verified.' : 'Verification failed.'}</h1><p className={status === 'error' ? 'account-error' : status === 'success' ? 'account-success' : 'account-muted'}>{message}</p>{status === 'success' ? <p className="account-muted">Taking you to your account…</p> : status === 'error' ? <><p className="account-muted">The link may have expired or already been used.</p><Link className="account-primary-button" href="/sign-in">Go to sign in</Link></> : null}</section></main></>;
}
