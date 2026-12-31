/** Sales Agents: the Lead Agent's first WhatsApp message, sent by the server when the person has turned that on. */
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { providerStatus } from '../calling/env.js';
import { recordConsentChanges } from '../calling/consent.js';
import { firstMessage } from '../calling/firstMessage.js';
import { sendLeadMessage } from '../calling/messages.js';
import { addDays, getSettings, normalizePhone } from '../calling/util.js';
import { logActivity, nextLeadCode } from '../services/journey.js';
import { checkLeadLimit } from '../services/saas.js';
import { currentCompanyId, isOwnerCompany } from '../services/tenant.js';

/** Whether a first message would really go out, and if not, why. */
async function autoSendState() {
  const settings = await getSettings();
  const reason = !isOwnerCompany()
    ? 'Automatic sending is not set up for your company.'
    : !providerStatus().messaging.firstMessage
      ? 'WhatsApp Business API is not set up yet (WHATSAPP_* values in server/.env).'
      : settings.testMode
        ? 'Test mode is on in AI Calling Setup, so nothing is sent.'
        : null;
  return { settings, reason };
}

export async function autoSendStatus(_req: Request, res: Response) {
  const { reason } = await autoSendState();
  res.json({ ready: !reason, reason });
}

const line = (max: number) => z.string().trim().min(1).max(max);
const schema = z.object({
  name: line(120), phone: line(20), flatSize: line(60), budget: line(60), requirement: line(300), replyTo: line(20),
  /** The person ticked that this customer agreed to WhatsApp messages. */
  agreed: z.literal(true, { errorMap: () => ({ message: 'The customer must agree to WhatsApp messages first' }) }),
});

/** Phones being sent to right now, so a double click cannot send twice. */
const sending = new Set<string>();

export async function sendFirstMessage(req: Request, res: Response) {
  const input = schema.parse(req.body);
  // normalizePhone drops the +, so a 10-digit foreign number (+65 …) would be taken for an Indian one.
  const phone = /^(\+|00)(?!\D*91)/.test(input.phone) ? null : normalizePhone(input.phone);
  if (!phone) throw new HttpError(400, 'Automatic sending needs a 10-digit Indian mobile number');
  const { settings, reason } = await autoSendState();
  if (reason) throw new HttpError(409, reason);
  if (sending.has(phone)) throw new HttpError(409, 'This message is already being sent.');
  sending.add(phone);
  try {
    const by = req.user?.name ?? 'user';
    let lead = await prisma.lead.findFirst({ where: { phone } });
    if (lead) {
      const before = await prisma.callLog.findFirst({ where: { leadId: lead.id, kind: 'first_message', mode: 'live', status: 'sent', createdAt: { gte: addDays(new Date(), -1) } } });
      if (before) throw new HttpError(409, 'This customer already got the first message in the last 24 hours. It was not sent again.');
    }
    const wording = 'Agreed to WhatsApp messages about the enquiry (ticked in Sales Agents)';
    if (!lead) {
      await checkLeadLimit(currentCompanyId());
      lead = await prisma.lead.create({
        data: {
          name: input.name, phone, source: 'manual', leadCode: await nextLeadCode(), consentWhatsapp: true, consentAt: new Date(), consentNote: `${wording}, recorded by ${by}`,
          requirement: `${input.requirement} for ${input.flatSize}. Budget ${input.budget}.`,
        },
      });
      await recordConsentChanges(lead.id, null, lead, { source: 'staff', wording, recordedBy: by });
      await logActivity(req, { leadId: lead.id, entity: 'lead', entityId: lead.id, action: 'created', summary: `Lead ${lead.leadCode} added from Sales Agents` });
    } else if (!lead.optedOut && !lead.consentWhatsapp) {
      const prev = lead;
      lead = await prisma.lead.update({ where: { id: lead.id }, data: { consentWhatsapp: true, consentAt: new Date() } });
      await recordConsentChanges(lead.id, prev, lead, { source: 'staff', wording, recordedBy: by });
    }
    const message = firstMessage(input);
    const r = await sendLeadMessage(lead, settings, { kind: 'first_message', channel: 'whatsapp', language: 'en', detail: message.text, params: message.params, triggeredBy: by }).catch((e: unknown) => {
      // Meta's own words (wrong token, template not approved…) help the person fix it.
      throw new HttpError(502, e instanceof Error ? e.message : 'WhatsApp did not accept the message.');
    });
    if (!r.sent) throw new HttpError(409, r.decision.reason ?? 'The message was not sent.');
    res.status(201).json({ sent: true, text: message.text, leadId: lead.id });
  } finally {
    sending.delete(phone);
  }
}
