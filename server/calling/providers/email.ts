/**
 * Email for call summaries, site updates and offers.
 * EMAIL_PROVIDER=resend or sendgrid with EMAIL_API_KEY and EMAIL_FROM (a verified sender).
 * In test mode, or with EMAIL_PROVIDER=simulator, nothing is sent; the email is only saved.
 */
import { callingEnv } from '../env.js';

export async function sendEmail(to: string, subject: string, text: string): Promise<{ providerId: string }> {
  const e = callingEnv.email;
  if (e.provider === 'simulator' || !e.apiKey || !e.from) throw new Error('Email is not set up. Fill EMAIL_PROVIDER, EMAIL_API_KEY and EMAIL_FROM in server/.env.');
  if (e.provider === 'resend') {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${e.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: e.from, to: [to], subject, text, ...(e.replyTo ? { reply_to: e.replyTo } : {}) }),
    });
    const body = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!r.ok) throw new Error(`Resend: ${body.message ?? r.status}`);
    return { providerId: body.id ?? '' };
  }
  // SendGrid v3
  const m = e.from.match(/^(.*)<(.+)>$/);
  const from = m ? { name: m[1].trim(), email: m[2].trim() } : { email: e.from };
  const r = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${e.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from,
      ...(e.replyTo ? { reply_to: { email: e.replyTo } } : {}),
      subject,
      content: [{ type: 'text/plain', value: text }],
    }),
  });
  if (!r.ok) throw new Error(`SendGrid: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return { providerId: r.headers.get('x-message-id') ?? '' };
}
