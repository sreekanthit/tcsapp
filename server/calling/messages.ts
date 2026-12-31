/**
 * Sends a message to a lead (WhatsApp or email) and logs it on the lead's history.
 * Test mode, or a channel that is not set up: the message is only saved, not sent.
 * Every message carries a way to stop: "Reply STOP" on WhatsApp, an unsubscribe line on email.
 */
import { createHmac } from 'node:crypto';
import type { Lead } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { callingEnv, providerStatus } from './env.js';
import { canContact, type ContactDecision } from './compliance.js';
import { defaultFollowUpDetail, emailSubject, isMarketing, messageText, sendWhatsappTemplate, whatsappTemplateFor, type MessageChannel, type MessageKind } from './providers/messaging.js';
import { sendEmail } from './providers/email.js';
import type { Lang } from './prompts.js';
import type { Settings } from './util.js';

export interface SendOptions {
  kind: MessageKind;
  language: Lang;
  /** whatsapp | email | auto (WhatsApp if they agreed to it, otherwise email). Default auto. */
  channel?: MessageChannel | 'auto';
  detail?: string;
  /** WhatsApp template values, when the template has more than {{1}} name and {{2}} detail. */
  params?: string[];
  /** Offer title, used as the email subject. */
  title?: string;
  offerId?: string;
  triggeredBy: string;
}

/** Signed link that unsubscribes a lead from email and offers (no sign-in needed). */
export function unsubscribeToken(leadId: string) {
  return createHmac('sha256', callingEnv.webhookSecret || 'cubik-unsubscribe').update(`unsub:${leadId}`).digest('hex').slice(0, 32);
}
export function unsubscribeUrl(leadId: string) {
  if (!callingEnv.publicUrl) return null;
  return `${callingEnv.publicUrl}/api/hooks/unsubscribe?l=${encodeURIComponent(leadId)}&t=${unsubscribeToken(leadId)}`;
}

function pickChannel(lead: Lead, wanted: SendOptions['channel']): MessageChannel {
  if (wanted === 'whatsapp' || wanted === 'email') return wanted;
  if (lead.consentWhatsapp) return 'whatsapp';
  if (lead.consentEmail && lead.email) return 'email';
  return 'whatsapp';
}

function channelReady(channel: MessageChannel, kind: MessageKind) {
  const p = providerStatus();
  if (channel === 'email') return p.email.ready;
  if (kind === 'first_message') return p.messaging.firstMessage;
  return p.messaging.ready && !!whatsappTemplateFor(kind);
}

export async function sendLeadMessage(lead: Lead, settings: Settings, opts: SendOptions): Promise<{ log: Awaited<ReturnType<typeof prisma.callLog.create>>; decision: ContactDecision; sent: boolean; channel: MessageChannel }> {
  const channel = pickChannel(lead, opts.channel);
  const detail = opts.detail?.trim() || defaultFollowUpDetail(opts.language);
  let text = messageText(opts.kind, opts.language, lead.name, detail, channel !== 'email').trim();
  if (channel === 'email') {
    const link = unsubscribeUrl(lead.id);
    const stop = link
      ? { en: `To stop these emails, open: ${link}`, te: `ఈ ఈమెయిల్స్ వద్దంటే ఇది ఓపెన్ చేయండి: ${link}`, hi: `ये ईमेल बंद करने के लिए खोलें: ${link}` }[opts.language]
      : { en: 'To stop these emails, reply with STOP.', te: 'ఈ ఈమెయిల్స్ వద్దంటే STOP అని రిప్లై చేయండి.', hi: 'ये ईमेल बंद करने के लिए STOP लिखकर जवाब दें।' }[opts.language];
    text = `${text}\n\n${stop}`;
  }
  const decision = await canContact(lead, channel, settings, new Date(), { purpose: isMarketing(opts.kind) ? 'offer' : undefined });
  const live = !settings.testMode && channelReady(channel, opts.kind);
  // Offer emails must carry a working unsubscribe link, so live offer emails need PUBLIC_URL.
  if (live && decision.allowed && channel === 'email' && isMarketing(opts.kind) && !unsubscribeUrl(lead.id)) {
    const reason = 'Offer emails need PUBLIC_URL set so they carry an unsubscribe link';
    decision.allowed = false;
    decision.reason = reason;
    decision.checks.push({ id: 'offers', ok: false, message: reason });
  }
  const base = {
    leadId: lead.id, direction: 'outbound', channel, kind: opts.kind, offerId: opts.offerId ?? null, language: opts.language, messageText: text,
    triggeredBy: opts.triggeredBy, mode: live ? 'live' : 'test', provider: live ? (channel === 'email' ? callingEnv.email.provider : 'whatsapp') : 'simulator',
  };

  if (!decision.allowed) {
    const log = await prisma.callLog.create({ data: { ...base, status: 'blocked', outcome: 'blocked', blockedReason: decision.reason } });
    return { log, decision, sent: false, channel };
  }
  let providerCallId: string | null = null;
  if (live) {
    if (channel === 'email') providerCallId = (await sendEmail(lead.email!, emailSubject(opts.kind, opts.language, opts.title), text)).providerId;
    // Template parameters: {{1}} first name, {{2}} the detail (summary, update, offer or appointment time).
    else providerCallId = (await sendWhatsappTemplate(lead.phone, opts.kind, opts.language, opts.params ?? [lead.name.split(/\s+/)[0] || 'there', detail])).providerId;
  }
  const why = settings.testMode ? 'test mode is on' : channel === 'email' ? 'email is not set up' : 'WhatsApp or its template is not set up';
  const log = await prisma.callLog.create({
    data: { ...base, status: 'sent', outcome: 'message_sent', providerCallId, startedAt: new Date(), endedAt: new Date(), summary: live ? `${channel === 'email' ? 'Email' : 'WhatsApp message'} sent.` : `Test mode: message not sent (${why}).` },
  });
  await prisma.lead.update({
    where: { id: lead.id },
    data: { lastContactedAt: new Date(), status: lead.status === 'New' ? 'Contacted' : undefined, lastOfferAt: isMarketing(opts.kind) && live ? new Date() : undefined },
  });
  return { log, decision, sent: live, channel };
}
