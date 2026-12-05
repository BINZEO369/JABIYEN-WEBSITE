import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { accountRequest, TOKEN_KEY, useAuth } from '../components/auth/AuthProvider';

type VerificationStatus = 'pending' | 'loading' | 'success' | 'error';

export default function VerifyEmailPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [status, setStatus] = useState<VerificationStatus>('loading');
  const [message, setMessage] = useState('Verifying your email address…');
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMessage, setResendMessage] = useState('');

  useEffect(() => {
    if (!router.isReady) return;
    const token = typeof router.query.token === 'string' ? router.query.token : '';
    const email = typeof router.query.email === 'string' ? router.query.email : '';
    const pending = router.query.pending === '1';
    if (pending && !token) {
      setStatus('pending');
      setMessage('We sent a verification link to your email address. Open that message and tap Verify email to activate your account.');
      return;
    }
    if (!token || !email) {
      setStatus('error');
      setMessage('This verification link is incomplete. Please request a new link.');
      return;
    }
    accountRequest<{ message?: string; data?: { session?: { access_token: string } } }>(`auth/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`)
      .then(async (result) => {
        if (result.data?.session?.access_token) {
          localStorage.setItem(TOKEN_KEY, result.data.session.access_token);
          await refresh();
        }
        setStatus('success');
        setMessage(result.message || 'Your email address has been verified successfully.');
        setTimeout(() => router.replace('/account'), 700);
      })
      .catch((error: any) => { setStatus('error'); setMessage(error.message || 'This verification link is invalid or expired.'); });
  }, [router.isReady, router.query.token, router.query.email, router.query.pending, refresh]);

  const email = typeof router.query.email === 'string' ? router.query.email : '';
  const resend = async () => {
    if (!email) return;
    setResendBusy(true);
    setResendMessage('');
    try {
      const result = await accountRequest<{ message?: string }>('auth/email-verification/resend', { method: 'POST', body: JSON.stringify({ email }) });
      setResendMessage(result.message || 'A new verification link has been sent.');
    } catch (error: any) {
      setResendMessage(error.message || 'We could not resend the verification email.');
    } finally { setResendBusy(false); }
  };

  const heading = status === 'pending' ? 'Check your inbox.' : status === 'loading' ? 'Verifying your email.' : status === 'success' ? 'Email verified.' : 'Verification failed.';
  return <><Head><title>{status === 'pending' ? 'Check Your Email' : 'Verify Email'} | JABIYEN</title></Head><main className="account-auth-page"><section className="account-auth-card verification-card"><div className={`verification-mark ${status}`} aria-hidden="true">{status === 'success' ? '✓' : status === 'error' ? '!' : '@'}</div><p className="account-eyebrow">JABIYEN ACCOUNT</p><h1>{heading}</h1>{email && <p className="verification-email">{email}</p>}<p className={status === 'error' ? 'account-error' : status === 'success' ? 'account-success' : 'account-muted'}>{message}</p>{status === 'pending' && <><div className="verification-steps"><p><strong>1.</strong> Open the email from JABIYEN.</p><p><strong>2.</strong> Tap the secure Verify email button.</p><p><strong>3.</strong> You’ll be taken straight to your account—no second sign in needed.</p></div><button className="account-secondary-button" onClick={resend} disabled={resendBusy || !email}>{resendBusy ? 'Sending…' : 'Resend verification email'}</button>{resendMessage && <p className="account-success verification-note">{resendMessage}</p>}</>}{status === 'success' && <p className="account-muted">Your account is ready. Taking you there now…</p>}{status === 'error' && <><p className="account-muted">The link may have expired or already been used.</p><Link className="account-primary-button verification-link" href={email ? `/verify-email?pending=1&email=${encodeURIComponent(email)}` : '/sign-in'}>{email ? 'Request a new link' : 'Go to sign in'}</Link></>}</section></main></>;
}
