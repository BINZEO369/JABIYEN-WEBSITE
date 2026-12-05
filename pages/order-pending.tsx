import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

export default function OrderPendingPage() {
  const router = useRouter();
  const order = typeof router.query.order === 'string' ? router.query.order : '';
  return <>
    <Head><title>Confirm Your Order by Email | JABIYEN</title><meta name="robots" content="noindex,nofollow" /></Head>
    <main className="pending-page">
      <section className="pending-card">
        <div className="pending-icon" aria-hidden="true">✉</div>
        <p className="eyebrow">ORDER RECEIVED</p>
        <h1>Check your inbox to confirm your order.</h1>
        {order && <p className="order-number">Order #{order}</p>}
        <p className="lead">Your cash-on-delivery order is safely saved, but it will stay pending until you click the secure confirmation link sent to your email.</p>
        <div className="steps">
          <div><span>01</span><p>Open the confirmation email from JABIYEN.</p></div>
          <div><span>02</span><p>Click <strong>Confirm my order</strong> inside the email.</p></div>
          <div><span>03</span><p>You will then be taken to your order confirmation page and receive the complete order details by email.</p></div>
        </div>
        <p className="note">The first confirmation link is valid for 24 hours. If it is not used, we will send one reminder link that is valid for another 24 hours. Until then, your order remains pending.</p>
        <div className="actions"><Link href="/account" className="primary">Go to my account</Link><Link href="/" className="secondary">Continue shopping</Link></div>
      </section>
    </main>
    <style jsx>{`
      .pending-page { min-height: 100vh; background: #f7f6f2; display: flex; align-items: center; justify-content: center; padding: 40px 20px; color: #1d1d1b; }
      .pending-card { width: 100%; max-width: 620px; background: #fff; border: 1px solid #e5e1d8; padding: 48px 42px; text-align: center; box-shadow: 0 18px 50px rgba(29,29,27,.06); }
      .pending-icon { width: 64px; height: 64px; margin: 0 auto 24px; border-radius: 50%; background: #1d1d1b; color: #fff; display: grid; place-items: center; font-size: 28px; }
      .eyebrow { margin: 0 0 12px; font-size: 11px; letter-spacing: 2px; font-weight: 700; color: #777; }
      h1 { margin: 0 auto 12px; max-width: 480px; font-size: clamp(28px, 5vw, 42px); line-height: 1.1; font-weight: 400; letter-spacing: -.5px; }
      .order-number { margin: 0 0 20px; font-size: 13px; letter-spacing: 1px; color: #777; }
      .lead { margin: 0 auto 30px; max-width: 500px; color: #555; font-size: 15px; line-height: 1.7; }
      .steps { border-top: 1px solid #eee; border-bottom: 1px solid #eee; padding: 20px 0; text-align: left; display: grid; gap: 16px; }
      .steps div { display: flex; gap: 14px; align-items: flex-start; }
      .steps span { flex: 0 0 28px; height: 28px; border: 1px solid #1d1d1b; border-radius: 50%; display: grid; place-items: center; font-size: 10px; }
      .steps p { margin: 4px 0 0; color: #444; font-size: 13px; line-height: 1.5; }
      .note { margin: 24px 0 0; color: #777; font-size: 12px; line-height: 1.6; }
      .actions { margin-top: 30px; display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }
      .actions a { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 20px; text-decoration: none; text-transform: uppercase; letter-spacing: 1.2px; font-size: 10px; }
      .primary { background: #1d1d1b; color: #fff; }
      .secondary { border: 1px solid #1d1d1b; color: #1d1d1b; }
      @media (max-width: 520px) { .pending-card { padding: 36px 22px; } }
    `}</style>
  </>;
}
