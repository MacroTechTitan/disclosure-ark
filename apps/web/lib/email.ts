import 'server-only';
import { arkConfig } from '@da/config';

/**
 * Email adapter (SPEC §14): Resend when RESEND_API_KEY is set, otherwise "not sent" and the
 * console shows the link for the keyholder to pass on. Auth emails (sign-in links) are sent by
 * Supabase Auth through its own SMTP settings, not from here.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<{ sent: boolean; reason?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM ?? `${arkConfig.name} <archive@${arkConfig.domain}>`;
  if (!key) return { sent: false, reason: 'email is not configured (RESEND_API_KEY is not set)' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
    cache: 'no-store',
  });
  return res.ok ? { sent: true } : { sent: false, reason: `the email service answered ${res.status}` };
}
