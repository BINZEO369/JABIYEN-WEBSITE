import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

export default function OrderConfirmPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Confirming your order securely…');

  useEffect(() => {
    if (!router.isReady) return;
    const order = typeof router.query.order === 'string' ? router.query.order : '';
    const token = typeof router.query.token === 'string' ? router.query.token : '';
    if (!order || !token) { setStatus('error'); setMessage('This order confirmation link is incomplete.'); return; }
    fetch(`/api/orders/${encodeURIComponent(order)}/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (response) => { const result = await response.json().catch(() => ({})); if (!response.ok || !result.success) throw new Error(result.error || 'This order confirmation link is invalid or expired.'); if (typeof window !== 'undefined' && result.order) sessionStorage.setItem('jabiyen_confirmed_order_snapshot', JSON.stringify(result.order)); setStatus('success'); setMessage(result.message || 'Your order is confirmed. Order details have been emailed to you.'); setTimeout(() => router.replace(`/order-confirmation?order=${encodeURIComponent(order)}&confirmed=1`), 900); })
      .catch((error: any) => { setStatus('error'); setMessage(error.message || 'We could not confirm this order.'); });
  }, [router.isReady, router.query.order, router.query.token]);

  return <><Head><title>Confirm Order | JABIYEN</title><meta name="robots" content="noindex,nofollow" /></Head><main className="account-auth-page"><section className="account-auth-card verification-card"><div className={`verification-mark ${status}`} aria-hidden="true">{status === 'success' ? '✓' : status === 'error' ? '!' : '…'}</div><p className="account-eyebrow">JABIYEN ORDER</p><h1>{status === 'loading' ? 'Confirming your order.' : status === 'success' ? 'Order confirmed.' : 'Confirmation failed.'}</h1><p className={status === 'success' ? 'account-success' : status === 'error' ? 'account-error' : 'account-muted'}>{message}</p>{status === 'success' && <p className="account-muted">A complete summary with your items, delivery address and account details has been sent to your email.</p>}{status === 'error' && <p className="account-muted">The link may have expired or already been used. If you already confirmed, please check your inbox.</p>}<div className="verification-actions"><Link href="/account" className="account-primary-button">Go to account</Link><Link href="/" className="account-secondary-button">Continue shopping</Link></div></section></main></>;
}
