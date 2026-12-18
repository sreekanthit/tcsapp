/**
 * Webhooks – outside services calling this server (no sign-in, so each one is
 * protected by a secret or Meta's signature). Mounted at /api/hooks.
 *
 *  POST /api/hooks/leads?secret=…          website form / Zapier / manual import → new lead
 *  GET  /api/hooks/meta                    Meta webhook verification (Lead Ads)
 *  POST /api/hooks/meta                    Facebook / Instagram Lead Ads → new lead
 *  GET  /api/hooks/whatsapp                WhatsApp webhook verification
 *  POST /api/hooks/whatsapp                WhatsApp replies (STOP = opt out)
 *  POST /api/hooks/exotel/status?secret=…  Exotel call status (answered, missed, recording)
 *  GET  /api/hooks/exotel/route?secret=…   Exotel Passthru after the AI: 200 = connect to sales, 302 = hang up
 *  GET  /api/hooks/unsubscribe?l=…&t=…      unsubscribe link in emails (signed per lead)
 *  GET  /api/hooks/invoice/:id?t=…          printable invoice of a payment (signed link)
 *  GET  /api/hooks/agreement/:id?t=…        printable agreement (signed link)
 */
import crypto from 'node:crypto';
import express, { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma, prismaAll } from '../services/prisma.js';
import { runAsCompany } from '../services/tenant.js';
import { asyncHandler as h, HttpError } from '../middleware/errors.js';
import { callingEnv } from './env.js';
import { normalizePhone, getSettings } from './util.js';
import { scoreLead } from './scoring.js';
import { handleExotelStatus } from './dialer.js';
import { unsubscribeToken } from './messages.js';
import { docToken } from './billing.js';
import { agreementHtml, invoiceHtml } from './billingDocs.js';
import { recordConsentChanges, type ConsentSource } from './consent.js';
import { getActivePricing } from '../controllers/pricingController.js';

type RawReq = Request & { rawBody?: Buffer };

export const hooks = Router();
hooks.use(express.json({ limit: '1mb', verify: (req, _res, buf) => ((req as RawReq).rawBody = buf) }));
hooks.use(express.urlencoded({ extended: false, limit: '1mb' }));

/** Constant-time comparison of the shared secret (query ?secret= or header X-Cubik-Secret). */
function hasSecret(req: Request) {
  const want = callingEnv.webhookSecret;
  if (!want) return false;
  const got = String(req.query.secret ?? req.header('x-cubik-secret') ?? '');
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function requireSecret(req: Request) {
  if (!callingEnv.webhookSecret) throw new HttpError(503, 'Webhooks are off: set CALLING_WEBHOOK_SECRET in server/.env');
  if (!hasSecret(req)) throw new HttpError(401, 'Wrong or missing secret');
}
/** Meta signs webhook bodies with the app secret (X-Hub-Signature-256). Without META_APP_SECRET, ?secret= is required. */
function requireMeta(req: RawReq) {
  const appSecret = (process.env.META_APP_SECRET ?? '').trim();
  const sig = req.header('x-hub-signature-256') ?? '';
  if (appSecret && req.rawBody && sig.startsWith('sha256=')) {
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex');
    if (expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return;
    throw new HttpError(401, 'Bad signature');
  }
  requireSecret(req);
}

/* ---------------- New leads ---------------- */

const truthy = (v: unknown) => v === true || ['true', 'yes', 'y', '1', 'on', 'agree', 'agreed'].includes(String(v ?? '').trim().toLowerCase());

/** Creates the lead, or adds to the existing one with the same phone number. */
async function upsertLead(input: { name: string; phone: string; email?: string | null; source: string; sourceRef?: string | null; location?: string | null; bhk?: string | null; notes?: string; consentCall: boolean; consentWhatsapp: boolean; consentEmail?: boolean; consentOffers?: boolean; consentNote: string; language?: string | null; consentSource: ConsentSource; consentWording?: string | null }) {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new HttpError(400, 'Invalid phone number');
  const existing = await prisma.lead.findFirst({ where: { phone } });
  const settings = await getSettings();
  const consentMeta = { source: input.consentSource, wording: input.consentWording ?? input.consentNote, recordedBy: 'customer' };
  if (existing) {
    // Duplicate: keep one lead, add the new enquiry to its notes. Never turn consent back on for someone who opted out.
    const updated = await prisma.lead.update({
      where: { id: existing.id },
      data: {
        notes: `${existing.notes}\n${new Date().toISOString().slice(0, 10)} New enquiry again from ${input.source}.${input.notes ? ' ' + input.notes : ''}`.trim().slice(0, 4000),
        consentCall: existing.optedOut ? false : existing.consentCall || input.consentCall,
        consentWhatsapp: existing.optedOut ? false : existing.consentWhatsapp || input.consentWhatsapp,
        consentEmail: existing.optedOut ? false : existing.consentEmail || !!input.consentEmail,
        consentOffers: existing.optedOut ? false : existing.consentOffers || !!input.consentOffers,
        location: existing.location ?? input.location ?? null,
      },
    });
    await recordConsentChanges(updated.id, existing, updated, consentMeta);
    return updated;
  }
  const sc = scoreLead({ location: input.location, bhk: input.bhk });
  const auto = settings.autoCallNewLeads && !settings.testMode && input.consentCall ? { nextFollowUpAt: new Date(), followUpReason: 'new_lead' } : {};
  const created = await prisma.lead.create({
    data: {
      name: input.name.slice(0, 120) || 'Website enquiry', phone, email: input.email ?? null, source: input.source, sourceRef: input.sourceRef ?? null,
      location: input.location ?? null, bhk: input.bhk ?? null, notes: input.notes ?? '', language: input.language ?? null,
      consentCall: input.consentCall, consentWhatsapp: input.consentWhatsapp, consentEmail: !!input.consentEmail, consentOffers: !!input.consentOffers, offersConsentAt: input.consentOffers ? new Date() : null,
      consentAt: input.consentCall || input.consentWhatsapp || input.consentEmail ? new Date() : null, consentNote: input.consentNote,
      score: sc.score, scoreValue: sc.value, ...auto,
    },
  });
  await recordConsentChanges(created.id, null, created, consentMeta);
  return created;
}

const webLead = z.object({
  name: z.string().trim().max(120).default(''),
  phone: z.string().trim().min(6),
  email: z.string().trim().max(160).optional().nullable(),
  source: z.enum(['website', 'facebook', 'instagram', 'whatsapp', 'manual', 'import']).default('website'),
  location: z.string().trim().max(200).optional().nullable(),
  bhk: z.string().trim().max(20).optional().nullable(),
  message: z.string().trim().max(2000).optional(),
  language: z.enum(['en', 'te', 'hi']).optional().nullable(),
  consentCall: z.unknown().optional(),
  consentWhatsapp: z.unknown().optional(),
  consentEmail: z.unknown().optional(),
  consentOffers: z.unknown().optional(),
  /** The exact consent sentence shown next to the tick boxes on the form (saved as evidence). */
  consentText: z.string().trim().max(1000).optional(),
});

hooks.post(
  '/leads',
  h(async (req, res) => {
    requireSecret(req);
    const b = webLead.parse(req.body);
    const lead = await upsertLead({
      ...b, notes: b.message, consentCall: truthy(b.consentCall), consentWhatsapp: truthy(b.consentWhatsapp), consentEmail: truthy(b.consentEmail), consentOffers: truthy(b.consentOffers),
      consentNote: `Consent from the ${b.source} form on ${new Date().toISOString().slice(0, 10)}`,
      consentSource: b.source === 'import' ? 'import' : b.source === 'manual' ? 'staff' : 'website_form',
      consentWording: b.consentText ? `Form text: "${b.consentText}"` : `Ticked on the ${b.source} form (the form did not send its consent wording)`,
    });
    res.status(201).json({ id: lead.id });
  }),
);

/* ---------------- Meta Lead Ads (Facebook / Instagram) ---------------- */

function verify(token: string) {
  return (req: Request, res: Response) => {
    if (token && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === token) return res.status(200).send(String(req.query['hub.challenge'] ?? ''));
    res.status(403).end();
  };
}
hooks.get('/meta', verify(callingEnv.meta.verifyToken));

hooks.post(
  '/meta',
  h(async (req: RawReq, res) => {
    requireMeta(req);
    res.sendStatus(200); // answer Meta at once; fetch the lead details after
    const entries = (req.body?.entry ?? []) as { changes?: { field?: string; value?: { leadgen_id?: string } }[] }[];
    for (const e of entries) {
      for (const ch of e.changes ?? []) {
        const id = ch.value?.leadgen_id;
        if (ch.field !== 'leadgen' || !id || !callingEnv.meta.pageAccessToken) continue;
        try {
          const r = await fetch(`https://graph.facebook.com/${callingEnv.meta.apiVersion}/${encodeURIComponent(id)}?fields=field_data,platform,created_time&access_token=${encodeURIComponent(callingEnv.meta.pageAccessToken)}`);
          const j = (await r.json()) as { field_data?: { name: string; values: string[] }[]; platform?: string };
          const f = (k: RegExp) => j.field_data?.find((x) => k.test(x.name))?.values?.[0] ?? '';
          const consentQ = /call.*consent|consent.*call|can_we_call|whatsapp|email.*(consent|updates)|(consent|updates).*email|offer|promot|marketing/i;
          const answers = (j.field_data ?? []).filter((x) => consentQ.test(x.name)).map((x) => `${x.name} = ${x.values?.[0] ?? ''}`);
          await upsertLead({
            name: f(/full_name|^name$/i), phone: f(/phone/i), email: f(/email/i) || null,
            source: j.platform === 'ig' ? 'instagram' : 'facebook', sourceRef: id, location: f(/city|location|area/i) || null, bhk: f(/bhk/i) || null,
            // Add a "Can we call / WhatsApp you?" question to the lead form; without it the AI will not call.
            consentCall: truthy(f(/call.*consent|consent.*call|can_we_call/i)),
            consentWhatsapp: truthy(f(/whatsapp/i)),
            consentEmail: truthy(f(/email.*(consent|updates)|(consent|updates).*email/i)),
            consentOffers: truthy(f(/offer|promot|marketing/i)),
            consentNote: `Consent from the Meta lead form on ${new Date().toISOString().slice(0, 10)}`,
            consentSource: 'meta_form',
            consentWording: answers.length ? `Lead form answers: ${answers.join('; ')}` : 'The lead form had no consent question',
          });
        } catch (err) {
          console.warn('[calling] Meta lead not saved:', (err as Error).message);
        }
      }
    }
  }),
);

/* ---------------- WhatsApp replies ---------------- */

hooks.get('/whatsapp', verify(callingEnv.whatsapp.verifyToken));

hooks.post(
  '/whatsapp',
  h(async (req: RawReq, res) => {
    requireMeta(req);
    const entries = (req.body?.entry ?? []) as { changes?: { value?: { messages?: { from: string; type: string; text?: { body?: string } }[] } }[] }[];
    for (const e of entries) {
      for (const ch of e.changes ?? []) {
        for (const m of ch.value?.messages ?? []) {
          const phone = normalizePhone(m.from);
          if (!phone) continue;
          const lead = await prisma.lead.findFirst({ where: { phone } });
          if (!lead) continue;
          const body = (m.text?.body ?? '').trim();
          const stop = /^(stop|unsubscribe|opt.?out|వద్దు|बंद|रोकें)\b/i.test(body);
          await prisma.callLog.create({ data: { leadId: lead.id, direction: 'inbound', channel: 'whatsapp', mode: 'live', provider: 'whatsapp', status: 'completed', outcome: stop ? 'opted_out' : 'message_received', messageText: body.slice(0, 1000), triggeredBy: 'inbound', startedAt: new Date(), endedAt: new Date() } });
          if (stop) {
            const off = { consentCall: false, consentWhatsapp: false, consentEmail: false, consentOffers: false };
            await prisma.lead.update({ where: { id: lead.id }, data: { optedOut: true, optedOutAt: new Date(), ...off, status: 'DoNotCall', nextFollowUpAt: null, followUpReason: null } });
            await recordConsentChanges(lead.id, lead, off, { source: 'whatsapp_reply', wording: `Replied on WhatsApp: "${body.slice(0, 200)}"`, recordedBy: 'customer' });
          }
          else await prisma.lead.update({ where: { id: lead.id }, data: { nextAction: 'Customer replied on WhatsApp – read and answer.', nextFollowUpAt: new Date(), followUpReason: 'human_callback' } });
        }
      }
    }
    res.sendStatus(200);
  }),
);

/* ---------------- Exotel ---------------- */

const pick = (req: Request, k: string) => String((req.body as Record<string, unknown>)?.[k] ?? req.query[k] ?? '') || undefined;

const exotelStatus = h(async (req, res) => {
  requireSecret(req);
  await handleExotelStatus({
    callId: typeof req.query.callId === 'string' ? req.query.callId : undefined,
    callSid: pick(req, 'CallSid'),
    status: pick(req, 'Status') ?? pick(req, 'CallStatus'),
    duration: pick(req, 'ConversationDuration') ?? pick(req, 'Duration') ?? pick(req, 'DialCallDuration'),
    recordingUrl: pick(req, 'RecordingUrl'),
  });
  res.sendStatus(200);
});
hooks.post('/exotel/status', exotelStatus);
hooks.get('/exotel/status', exotelStatus);

/** Passthru applet after the Voicebot: 200 → next applet connects to the sales team, 302 → hang up. */
hooks.get(
  '/exotel/route',
  h(async (req, res) => {
    requireSecret(req);
    const sid = pick(req, 'CallSid');
    const log = sid ? await prisma.callLog.findFirst({ where: { providerCallId: sid }, orderBy: { createdAt: 'desc' } }) : null;
    const handover = !!log && (log.outcome === 'handover' || ((log.extracted as { handoverNow?: boolean } | null)?.handoverNow ?? false));
    res.status(handover ? 200 : 302).send(handover ? 'connect' : 'hangup');
  }),
);

/* ---------------- Email unsubscribe ---------------- */

/** The link at the bottom of every email: stops emails and offers for this lead. */
hooks.get(
  '/unsubscribe',
  h(async (req, res) => {
    const id = typeof req.query.l === 'string' ? req.query.l : '';
    const t = typeof req.query.t === 'string' ? req.query.t : '';
    const good = id && t.length === 32 && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(unsubscribeToken(id)));
    const owner = good ? await prismaAll.lead.findUnique({ where: { id }, select: { companyId: true } }) : null;
    const lead = owner ? await runAsCompany(owner.companyId, () => prisma.lead.findUnique({ where: { id } })) : null;
    if (lead && owner) await runAsCompany(owner.companyId, async () => {
      await prisma.lead.update({ where: { id }, data: { consentEmail: false, consentOffers: false, notes: `${lead.notes}\nUnsubscribed from emails and offers on ${new Date().toISOString().slice(0, 10)} (email link).`.trim() } });
      await recordConsentChanges(id, lead, { consentEmail: false, consentOffers: false }, { source: 'email_link', wording: 'Clicked the unsubscribe link in an email', recordedBy: 'customer' });
      await prisma.callLog.create({ data: { leadId: id, direction: 'inbound', channel: 'email', mode: 'live', provider: 'link', status: 'completed', outcome: 'opted_out', messageText: 'Unsubscribed from emails and offers', triggeredBy: 'inbound', startedAt: new Date(), endedAt: new Date() } });
    });
    res.type('html').send(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:32px;max-width:520px;margin:auto"><h2>${lead ? 'Done' : 'Sorry'}</h2><p>${lead ? 'You will not get more emails or offers from us.' : 'This link is not valid.'}</p></body>`);
  }),
);

/* ---------------- Invoices and agreements (signed links) ---------------- */

function goodDocToken(kind: 'invoice' | 'agreement', id: string, t: unknown) {
  const want = docToken(kind, id);
  return typeof t === 'string' && t.length === want.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(want));
}
const notValid = (res: Response) => res.status(404).type('html').send('<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:32px;max-width:520px;margin:auto"><h2>Link not valid</h2><p>This link is not valid. Please ask the company for a new one.</p></body>');

hooks.get(
  '/invoice/:id',
  h(async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!goodDocToken('invoice', id, req.query.t)) return notValid(res);
    // The link is signed for this payment; show it with its own company's details.
    const owner = await prismaAll.payment.findUnique({ where: { id }, select: { companyId: true } });
    if (!owner) return notValid(res);
    const { payment, rules } = await runAsCompany(owner.companyId, async () => ({
      payment: await prisma.payment.findUnique({ where: { id }, include: { order: { include: { customer: true, instalments: true, quotation: true } } } }),
      rules: (await getActivePricing()).rules,
    }));
    if (!payment) return notValid(res);
    res.set('Cache-Control', 'private, no-store').type('html').send(invoiceHtml({ company: rules.company, order: payment.order, payment }));
  }),
);

hooks.get(
  '/agreement/:id',
  h(async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!goodDocToken('agreement', id, req.query.t)) return notValid(res);
    const owner = await prismaAll.agreement.findUnique({ where: { id }, select: { companyId: true } });
    if (!owner) return notValid(res);
    const { agreement, rules } = await runAsCompany(owner.companyId, async () => ({
      agreement: await prisma.agreement.findUnique({ where: { id }, include: { order: { include: { customer: true } } } }),
      rules: (await getActivePricing()).rules,
    }));
    if (!agreement || agreement.status === 'cancelled') return notValid(res);
    res.set('Cache-Control', 'private, no-store').type('html').send(agreementHtml({ company: rules.company, order: agreement.order, agreement }));
  }),
);
