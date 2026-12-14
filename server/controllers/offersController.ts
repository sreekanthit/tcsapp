/**
 * Offers to leads who agreed to receive them, and site updates that message the client.
 *
 * Offers: only leads with offers consent, not opted out, not "not interested", and not sent
 * another offer within the set gap. Every offer says how to stop (Reply STOP / unsubscribe link).
 * Site updates: saving one sends the client a WhatsApp message or email if they agreed to updates.
 * In test mode nothing is sent; each message is saved on the lead's history.
 */
import type { Request, Response } from 'express';
import type { Lead, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { canContact } from '../calling/compliance.js';
import { sendLeadMessage } from '../calling/messages.js';
import { addDays, getSettings, indiaDate, indiaDay, type Settings } from '../calling/util.js';
import type { Lang } from '../calling/prompts.js';

const param = (req: Request, k: string) => String(req.params[k] ?? '');
const actor = (req: Request) => req.user?.name ?? req.user?.id ?? 'user';

/* ------------------------------------------------------------------ */
/* Offers                                                              */
/* ------------------------------------------------------------------ */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const audienceSchema = z.object({
  statuses: z.array(z.string().max(30)).max(10).optional(),
  sources: z.array(z.string().max(30)).max(12).optional(),
  languages: z.array(z.enum(['en', 'te', 'hi'])).max(3).optional(),
  scores: z.array(z.enum(['HOT', 'WARM', 'COLD'])).max(3).optional(),
  createdFrom: day.optional().nullable(),
  createdTo: day.optional().nullable(),
});
const offerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  text: z.object({ en: z.string().trim().min(5).max(500), te: z.string().trim().max(500).optional(), hi: z.string().trim().max(500).optional() }),
  channel: z.enum(['whatsapp', 'email', 'both']).default('whatsapp'),
  audience: audienceSchema.default({}),
});
type Audience = z.infer<typeof audienceSchema>;

function audienceWhere(a: Audience): Prisma.LeadWhereInput {
  const w: Prisma.LeadWhereInput = {};
  if (a.statuses?.length) w.status = { in: a.statuses };
  if (a.sources?.length) w.source = { in: a.sources };
  if (a.languages?.length) w.language = { in: a.languages };
  if (a.scores?.length) w.score = { in: a.scores };
  if (a.createdFrom || a.createdTo) w.createdAt = { ...(a.createdFrom ? { gte: indiaDate(a.createdFrom, 0) } : {}), ...(a.createdTo ? { lt: addDays(indiaDate(a.createdTo, 0), 1) } : {}) };
  return w;
}

/** Which channel this lead gets the offer on, or why not. */
async function decide(lead: Lead, channel: 'whatsapp' | 'email' | 'both', settings: Settings) {
  const order: ('whatsapp' | 'email')[] = channel === 'both' ? ['whatsapp', 'email'] : [channel];
  let reason = '';
  for (const ch of order) {
    const d = await canContact(lead, ch, settings, new Date(), { purpose: 'offer' });
    if (d.allowed) return { channel: ch, reason: '' };
    reason ||= d.reason ?? 'Not allowed';
  }
  return { channel: null, reason };
}

async function audienceReport(offer: { channel: string; audience: unknown }, settings: Settings) {
  const leads = await prisma.lead.findMany({ where: audienceWhere((offer.audience ?? {}) as Audience), orderBy: { createdAt: 'desc' }, take: 5000 });
  const eligible: { lead: Lead; channel: 'whatsapp' | 'email' }[] = [];
  const byReason: Record<string, number> = {};
  for (const lead of leads) {
    const d = await decide(lead, offer.channel as 'whatsapp' | 'email' | 'both', settings);
    if (d.channel) eligible.push({ lead, channel: d.channel });
    else byReason[d.reason] = (byReason[d.reason] ?? 0) + 1;
  }
  return { matched: leads.length, eligible, byReason };
}

export async function listOffers(_req: Request, res: Response) {
  res.json(await prisma.offer.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }));
}

export async function createOffer(req: Request, res: Response) {
  const input = offerSchema.parse(req.body);
  res.status(201).json(await prisma.offer.create({ data: { ...input, createdBy: actor(req) } }));
}

export async function updateOffer(req: Request, res: Response) {
  const prev = await prisma.offer.findUnique({ where: { id: param(req, 'id') } });
  if (!prev) throw new HttpError(404, 'Offer not found');
  if (prev.status === 'sent') throw new HttpError(409, 'This offer was already sent. Make a copy to send it again.');
  const input = offerSchema.parse(req.body);
  res.json(await prisma.offer.update({ where: { id: prev.id }, data: input }));
}

export async function removeOffer(req: Request, res: Response) {
  await prisma.offer.delete({ where: { id: param(req, 'id') } });
  res.status(204).end();
}

/** Who would get it: counts, reasons others are left out, and a few names. Sends nothing. */
export async function previewOffer(req: Request, res: Response) {
  const offer = await prisma.offer.findUnique({ where: { id: param(req, 'id') } });
  if (!offer) throw new HttpError(404, 'Offer not found');
  const settings = await getSettings();
  const r = await audienceReport(offer, settings);
  res.json({
    matched: r.matched,
    eligible: r.eligible.length,
    whatsapp: r.eligible.filter((x) => x.channel === 'whatsapp').length,
    email: r.eligible.filter((x) => x.channel === 'email').length,
    leftOut: Object.entries(r.byReason).map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    sample: r.eligible.slice(0, 15).map((x) => ({ id: x.lead.id, name: x.lead.name, channel: x.channel, language: x.lead.language ?? 'en' })),
    testMode: settings.testMode,
  });
}

/** Sends the offer once (admin). In test mode every message is only saved. */
export async function sendOffer(req: Request, res: Response) {
  const offer = await prisma.offer.findUnique({ where: { id: param(req, 'id') } });
  if (!offer) throw new HttpError(404, 'Offer not found');
  if (offer.status === 'sent') throw new HttpError(409, 'This offer was already sent.');
  // Claim it first so two clicks cannot send it twice.
  const claimed = await prisma.offer.updateMany({ where: { id: offer.id, status: 'draft' }, data: { status: 'sending' } });
  if (!claimed.count) throw new HttpError(409, 'This offer is already being sent.');
  let updated;
  try {
    const settings = await getSettings();
    const r = await audienceReport(offer, settings);
    const text = offer.text as { en: string; te?: string; hi?: string };
    let sent = 0, test = 0, failed = 0;
    for (const { lead, channel } of r.eligible) {
      const lang = (['en', 'te', 'hi'].includes(lead.language ?? '') ? lead.language : 'en') as Lang;
      const useLang: Lang = text[lang]?.trim() ? lang : 'en';
      try {
        const m = await sendLeadMessage(lead, settings, { kind: 'offer', channel, language: useLang, detail: text[useLang] ?? text.en, title: offer.title, offerId: offer.id, triggeredBy: actor(req) });
        if (m.log.status === 'blocked') r.byReason[m.decision.reason ?? 'Blocked'] = (r.byReason[m.decision.reason ?? 'Blocked'] ?? 0) + 1;
        else if (m.sent) sent++;
        else test++;
      } catch (e) {
        failed++;
        console.warn('[offers] message failed:', (e as Error).message);
      }
    }
    const result = { matched: r.matched, sent, test, failed, leftOut: r.byReason, testMode: settings.testMode, at: new Date().toISOString() };
    // A test-mode run sends nothing, so the offer stays a draft and can be sent for real later.
    updated = await prisma.offer.update({ where: { id: offer.id }, data: settings.testMode ? { status: 'draft', result } : { status: 'sent', sentAt: new Date(), result } });
  } catch (e) {
    await prisma.offer.update({ where: { id: offer.id }, data: { status: 'draft' } }).catch(() => undefined);
    throw e;
  }
  res.json(updated);
}

/* ------------------------------------------------------------------ */
/* Site updates                                                        */
/* ------------------------------------------------------------------ */

export async function listSiteUpdates(req: Request, res: Response) {
  res.json(await prisma.siteUpdate.findMany({ where: { leadId: param(req, 'id') }, orderBy: [{ day: 'desc' }, { createdAt: 'desc' }], take: 200 }));
}

const siteSchema = z.object({
  day: day.optional(),
  text: z.string().trim().min(3).max(800),
  stage: z.string().trim().max(60).optional().nullable(),
  notify: z.boolean().default(true),
  channel: z.enum(['auto', 'whatsapp', 'email']).default('auto'),
  language: z.enum(['en', 'te', 'hi']).optional(),
});

export async function createSiteUpdate(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const input = siteSchema.parse(req.body);
  const d = input.day ?? indiaDay(new Date());
  const update = await prisma.siteUpdate.create({ data: { leadId: lead.id, day: d, text: input.text, stage: input.stage ?? null, createdBy: actor(req), messageStatus: input.notify ? null : 'not_sent' } });
  let message = null;
  if (input.notify) {
    const settings = await getSettings();
    const lang = (input.language ?? (['en', 'te', 'hi'].includes(lead.language ?? '') ? lead.language : 'en')) as Lang;
    const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(indiaDate(d, 12));
    const detail = `${when}${input.stage ? ` (${input.stage})` : ''}: ${input.text}`;
    try {
      const m = await sendLeadMessage(lead, settings, { kind: 'site_update', channel: input.channel, language: lang, detail, triggeredBy: actor(req) });
      const status = m.log.status === 'blocked' ? 'blocked' : m.sent ? 'sent' : 'test';
      message = { status, channel: m.channel, reason: m.decision.reason ?? null, text: m.log.messageText };
      await prisma.siteUpdate.update({ where: { id: update.id }, data: { messageId: m.log.id, messageStatus: status } });
    } catch (e) {
      await prisma.siteUpdate.update({ where: { id: update.id }, data: { messageStatus: 'failed' } });
      message = { status: 'failed', reason: (e as Error).message };
    }
  }
  res.status(201).json({ update: await prisma.siteUpdate.findUnique({ where: { id: update.id } }), message });
}

export async function removeSiteUpdate(req: Request, res: Response) {
  await prisma.siteUpdate.delete({ where: { id: param(req, 'updateId') } });
  res.status(204).end();
}
