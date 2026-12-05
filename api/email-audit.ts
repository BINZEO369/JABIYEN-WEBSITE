import type { SupabaseClient } from '@supabase/supabase-js';
import { sendMail, type MailMessage } from './mailer';

type EmailAuditContext = {
  email_type: string;
  reason: string;
  user_id?: string | null;
  order_id?: string | null;
  order_number?: string | null;
  confirmation_stage?: string | null;
  metadata?: Record<string, unknown>;
};

export async function sendAuditedMail(db: SupabaseClient, message: MailMessage, context: EmailAuditContext) {
  let auditId: string | null = null;
  const base = {
    user_id: context.user_id || null,
    order_id: context.order_id || null,
    order_number: context.order_number || null,
    recipient_email: message.to,
    email_type: context.email_type,
    reason: context.reason,
    confirmation_stage: context.confirmation_stage || null,
    subject: message.subject,
    status: 'sending',
    metadata: context.metadata || {},
  };

  try {
    const { data, error } = await db.from('email_delivery_logs').insert(base).select('id').single();
    if (!error) auditId = data?.id || null;
    else console.error('[JABIYEN_EMAIL_AUDIT_INSERT]', error.message);
  } catch (error: any) {
    console.error('[JABIYEN_EMAIL_AUDIT_INSERT]', error?.message || 'unknown');
  }

  try {
    const result = await sendMail(message);
    if (auditId) {
      try {
        await db.from('email_delivery_logs').update({
          status: 'sent',
          provider_message_id: result?.messageId || null,
          sent_at: new Date().toISOString(),
          provider_response: { accepted: result?.accepted || [], rejected: result?.rejected || [], response: result?.response || null },
        }).eq('id', auditId);
      } catch (auditError: any) { console.error('[JABIYEN_EMAIL_AUDIT_UPDATE]', auditError?.message || 'unknown'); }
    }
    return result;
  } catch (error: any) {
    if (auditId) {
      try { await db.from('email_delivery_logs').update({ status: 'failed', error_message: String(error?.message || error), failed_at: new Date().toISOString() }).eq('id', auditId); } catch (auditError: any) { console.error('[JABIYEN_EMAIL_AUDIT_UPDATE]', auditError?.message || 'unknown'); }
    }
    throw error;
  }
}
