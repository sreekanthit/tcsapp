/**
 * Consent history. Every time a customer gives or takes back permission to be
 * called, messaged, emailed or sent offers, one row is saved with the words
 * they agreed to, where it came from, why we contact them and who recorded it.
 * The Lead's consent ticks stay the source of truth for what is allowed now;
 * this history is the evidence behind them (and the audit trail of opt-outs).
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '../services/prisma.js';

export type ConsentChannel = 'call' | 'whatsapp' | 'email' | 'offers';
export type ConsentSource = 'website_form' | 'meta_form' | 'staff' | 'ai_call' | 'test_call' | 'whatsapp_reply' | 'email_link' | 'import';

const FIELD = { call: 'consentCall', whatsapp: 'consentWhatsapp', email: 'consentEmail', offers: 'consentOffers' } as const;
type Flags = { consentCall?: boolean | null; consentWhatsapp?: boolean | null; consentEmail?: boolean | null; consentOffers?: boolean | null };

/** What each permission is used for (saved with the record). */
export const CONSENT_PURPOSE: Record<ConsentChannel, string> = {
  call: 'Phone calls about their interiors enquiry (AI assistant and our team)',
  whatsapp: 'WhatsApp / SMS updates: call summaries, appointments, site updates and bills',
  email: 'Email updates: call summaries, appointments, site updates and bills',
  offers: 'Offers and new designs (marketing)',
};

/**
 * Saves one history row for every permission that changed from `before` to `after`.
 * `before` null means a new lead: only permissions that were given are saved.
 */
export async function recordConsentChanges(
  leadId: string,
  before: Flags | null,
  after: Flags,
  meta: { source: ConsentSource; wording?: string | null; recordedBy?: string | null },
  db: Prisma.TransactionClient = prisma,
) {
  const rows: Prisma.ConsentRecordCreateManyInput[] = [];
  for (const ch of Object.keys(FIELD) as ConsentChannel[]) {
    const now = after[FIELD[ch]];
    if (now === undefined || now === null) continue;
    const was = before ? before[FIELD[ch]] === true : false;
    if (now === was) continue;
    rows.push({ leadId, channel: ch, granted: now, source: meta.source, wording: meta.wording?.slice(0, 1000) || null, purpose: CONSENT_PURPOSE[ch], recordedBy: meta.recordedBy ?? null });
  }
  if (rows.length) await db.consentRecord.createMany({ data: rows });
  return rows.length;
}
