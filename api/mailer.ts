import nodemailer, { type Transporter } from 'nodemailer';

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
};

let transporter: Transporter | null = null;
let transporterKey = '';

const env = (name: string, fallback = '') => String(process.env[name] || fallback).trim();
const bool = (value: string, fallback: boolean) => value ? ['1', 'true', 'yes', 'on'].includes(value.toLowerCase()) : fallback;

export function getMailConfig(): MailConfig | null {
  const user = env('SMTP_USER');
  const password = env('SMTP_PASSWORD');
  if (!user || !password) return null;
  const host = env('SMTP_HOST', 'smtp.gmail.com');
  const port = Number(env('SMTP_PORT', '465')) || 465;
  return {
    host,
    port,
    secure: bool(env('SMTP_SECURE'), port === 465),
    user,
    password,
    fromName: env('SMTP_FROM_NAME', 'JABIYEN'),
    fromEmail: env('SMTP_FROM_EMAIL', user),
  };
}

export function isMailConfigured() {
  return Boolean(getMailConfig());
}

function getTransporter() {
  const config = getMailConfig();
  if (!config) throw new Error('SMTP is not configured. Add SMTP_USER and SMTP_PASSWORD.');
  const key = JSON.stringify(config);
  if (!transporter || transporterKey !== key) {
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.password },
    });
    transporterKey = key;
  }
  return { transporter, config };
}

export async function sendMail(message: MailMessage) {
  const { transporter, config } = getTransporter();
  return transporter.sendMail({
    from: { name: config.fromName, address: config.fromEmail },
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character] || character));
const layout = (title: string, content: string) => {
  const bannerUrl = `${appBaseUrl()}/email-banner.png`;
  const siteUrl = escapeHtml(appBaseUrl());
  return `<!doctype html><html><head><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"></head><body style="margin:0;padding:0;background:#f4f4f4;color:#272727;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#f4f4f4"><tr><td align="center" style="padding:18px 10px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:620px;background:#fff;border:1px solid #dedede;color:#272727"><tr><td style="padding:0;text-align:center"><a href="${siteUrl}" style="text-decoration:none;color:#272727"><img src="${escapeHtml(bannerUrl)}" width="620" alt="JABIYEN — Your journey starts here" style="display:block;width:100%;max-width:620px;height:auto;border:0;outline:none;text-decoration:none"></a></td></tr><tr><td style="padding:34px 42px 28px;color:#272727;text-align:center"><h1 style="margin:0 0 24px;font-size:28px;line-height:1.25;font-weight:700;color:#272727">${title}</h1><div style="font-size:15px;line-height:1.85;color:#454545">${content}</div></td></tr><tr><td style="padding:10px 42px 0;text-align:center"><div style="height:1px;background:#dedede;line-height:1px;font-size:1px">&nbsp;</div><p style="margin:20px 0 8px;font-size:12px;line-height:1.7;color:#555">Questions? Visit <a href="${siteUrl}" style="color:#e9681b;text-decoration:none;font-weight:600">JABIYEN</a> or contact our support team.</p><p style="margin:0 0 18px;font-size:12px;line-height:1.8;color:#777"><a href="${siteUrl}" style="color:#555;text-decoration:none">JABIYEN</a><span style="padding:0 9px;color:#bbb">|</span><a href="${siteUrl}" style="color:#555;text-decoration:none">Help</a><span style="padding:0 9px;color:#bbb">|</span><a href="${siteUrl}" style="color:#555;text-decoration:none">Privacy</a><span style="padding:0 9px;color:#bbb">|</span><a href="${siteUrl}" style="color:#555;text-decoration:none">Terms</a></p><p style="margin:0 0 22px;font-size:11px;line-height:1.6;color:#aaa">You received this email because you have an account or activity with JABIYEN.<br>This is an automated email. Please do not reply.</p></td></tr></table></td></tr></table></body></html>`;
};
const button = (url: string, label: string) => `<p style="margin:28px 0;text-align:center"><a href="${escapeHtml(url)}" style="display:inline-block;background:#f47721;color:#fff;text-decoration:none;padding:14px 32px;font-weight:700;border-radius:999px;border:1px solid #df6415;box-shadow:0 2px 0 #d45e13">${label}</a></p>`;

export function verificationEmail(firstName: string, url: string, minutes: number) {
  const name = escapeHtml(firstName || 'there');
  return { subject: 'Verify your JABIYEN email address', text: `Hi ${firstName || 'there'}, verify your JABIYEN email address: ${url}\nThis link expires in ${minutes} minutes.`, html: layout('Verify your email address', `<p>Hi ${name},</p><p>Please verify your email address to secure your JABIYEN account.</p>${button(url, 'Verify email address')}<p style="font-size:12px;color:#aaa">This link expires in ${minutes} minutes.</p>`) };
}

export function passwordResetEmail(firstName: string, url: string, minutes: number) {
  const name = escapeHtml(firstName || 'there');
  return { subject: 'Reset your JABIYEN password', text: `Hi ${firstName || 'there'}, reset your JABIYEN password: ${url}\nThis link expires in ${minutes} minutes.`, html: layout('Reset your password', `<p>Hi ${name},</p><p>We received a request to reset your JABIYEN password. If this was you, continue using the button below.</p>${button(url, 'Reset password')}<p style="font-size:12px;color:#aaa">This link expires in ${minutes} minutes. If you did not request this, you can safely ignore this email.</p>`) };
}

export function welcomeEmail(firstName: string) {
  const name = escapeHtml(firstName || 'there');
  return { subject: 'Welcome to JABIYEN', text: `Welcome to JABIYEN, ${firstName || 'there'}!`, html: layout('Welcome to JABIYEN', `<p>Hi ${name},</p><p>Welcome to JABIYEN. Your account is ready to use.</p>`) };
}

export function securityEmail(firstName: string, subject: string, message: string) {
  const name = escapeHtml(firstName || 'there');
  return { subject, text: `Hi ${firstName || 'there'},\n\n${message}`, html: layout('Security notification', `<p>Hi ${name},</p><p>${escapeHtml(message)}</p>`) };
}

export function orderConfirmationRequestEmail(firstName: string, orderNumber: string, url: string, minutes: number) {
  const name = escapeHtml(firstName || 'there');
  const order = escapeHtml(orderNumber);
  return {
    subject: `Confirm your JABIYEN order ${order}`,
    text: `Hi ${firstName || 'there'},\n\nYour JABIYEN order ${order} is waiting for your confirmation. Confirm it here: ${url}\nThis secure link expires in ${minutes} minutes.`,
    html: layout('Confirm your order', `<p>Hi ${name},</p><p>We received your JABIYEN cash-on-delivery order <strong>${order}</strong>.</p><p>Your order will remain pending until you confirm it using the secure button below.</p>${button(url, 'Confirm my order')}<p style="font-size:12px;color:#aaa">This confirmation link expires in ${minutes} minutes. If you did not place this order, you can ignore this email.</p>`),
  };
}

export function orderConfirmationReminderEmail(firstName: string, orderNumber: string, url: string, hours: number) {
  const name = escapeHtml(firstName || 'there');
  const order = escapeHtml(orderNumber);
  return {
    subject: `Reminder: confirm your JABIYEN order ${order}`,
    text: `Hi ${firstName || 'there'},\n\nYour JABIYEN order ${order} is still waiting for confirmation. Confirm it here: ${url}\nThis reminder link expires in ${hours} hours. If you do not confirm it during this period, the order will remain incomplete.`,
    html: layout('Your order still needs confirmation', `<p>Hi ${name},</p><p>Your JABIYEN cash-on-delivery order <strong>${order}</strong> is still waiting for your confirmation.</p>${button(url, 'Confirm my order')}<p style="font-size:12px;color:#aaa">This reminder link expires in ${hours} hours. If you do not confirm it during this period, the order will remain incomplete.</p>`),
  };
}

export function orderConfirmedEmail(order: any) {
  const customer = escapeHtml(order.customer?.name || 'there');
  const orderNumber = escapeHtml(order.order_number || 'JABIYEN order');
  const address = escapeHtml(order.shipping_address_text || 'Saved delivery address');
  const items = (order.items || []).map((item: any) => `<tr><td style="padding:8px 0;border-bottom:1px solid #333">${escapeHtml(item.product_name || 'JABIYEN item')}${item.variant_name ? `<br><span style="font-size:12px;color:#aaa">${escapeHtml(item.variant_name)}</span>` : ''}</td><td style="padding:8px 0;border-bottom:1px solid #333;text-align:center">${Number(item.quantity || 1)}</td><td style="padding:8px 0;border-bottom:1px solid #333;text-align:right">${escapeHtml(String(item.line_total ?? '—'))} ${escapeHtml(order.currency || 'USD')}</td></tr>`).join('');
  const itemRows = items || '<tr><td colspan="3" style="padding:8px 0">Order items</td></tr>';
  const customerEmail = order.customer?.email || '—';
  const customerPhone = order.customer?.phone || '—';
  const subtotal = `${order.subtotal ?? '—'} ${order.currency || 'USD'}`;
  const deliveryFee = `${order.delivery_fee ?? '—'} ${order.currency || 'USD'}`;
  const deliveryType = order.delivery_type || 'Standard';
  const total = `${order.total_amount ?? '—'} ${order.currency || 'USD'}`;
  const textItems = (order.items || []).map((item: any) => `- ${item.product_name || 'JABIYEN item'} x${item.quantity || 1}: ${item.line_total ?? '—'} ${order.currency || 'USD'}`).join('\n');
  return {
    subject: `JABIYEN order confirmed — ${orderNumber}`,
    text: `Hi ${order.customer?.name || 'there'},\n\nYour order ${orderNumber} is confirmed.\n\nCustomer details:\nName: ${order.customer?.name || '—'}\nEmail: ${customerEmail}\nPhone: ${customerPhone}\n\nItems:\n${textItems}\n\nDelivery address: ${order.shipping_address_text || 'Saved delivery address'}\nDelivery type: ${deliveryType}\nSubtotal: ${subtotal}\nDelivery fee: ${deliveryFee}\nTotal: ${total}\nPayment: Cash on delivery`,
    html: layout('Your order is confirmed', `<p>Hi ${customer},</p><p>Your order <strong>${orderNumber}</strong> is now confirmed and will be prepared for delivery.</p><h3 style="font-size:15px;margin-top:26px">Customer details</h3><p>Name: ${customer}<br>Email: ${escapeHtml(customerEmail)}<br>Phone: ${escapeHtml(customerPhone)}</p><h3 style="font-size:15px;margin-top:26px">Order details</h3><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="padding:8px 0;text-align:left;border-bottom:1px solid #333">Item</th><th style="padding:8px 0;text-align:center;border-bottom:1px solid #333">Qty</th><th style="padding:8px 0;text-align:right;border-bottom:1px solid #333">Amount</th></tr></thead><tbody>${itemRows}</tbody></table><p style="margin-top:22px"><strong>Delivery address</strong><br>${address}</p><p><strong>Delivery type:</strong> ${escapeHtml(deliveryType)}<br><strong>Subtotal:</strong> ${escapeHtml(subtotal)}<br><strong>Delivery fee:</strong> ${escapeHtml(deliveryFee)}<br><strong>Total:</strong> ${escapeHtml(total)}<br><strong>Payment:</strong> Cash on delivery</p>`),
  };
}

export const appBaseUrl = () => env('APP_BASE_URL', 'http://localhost:3000').replace(/\/$/, '');
export const verificationMinutes = () => Math.max(1, Number(env('EMAIL_VERIFICATION_EXPIRES_MINUTES', '5')) || 5);
export const resetMinutes = () => Math.max(5, Number(env('PASSWORD_RESET_EXPIRES_MINUTES', '30')) || 30);
export const orderConfirmationMinutes = () => Math.max(60, Number(env('ORDER_CONFIRMATION_EXPIRES_MINUTES', '1440')) || 1440);
export const orderReminderMinutes = () => Math.max(60, Number(env('ORDER_REMINDER_EXPIRES_MINUTES', '1440')) || 1440);
