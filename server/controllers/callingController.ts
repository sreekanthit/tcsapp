/**
 * AI calling: leads, follow-up calls and messages, call logs, appointments,
 * dashboard numbers and settings.
 */
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { activeLiveCalls, canContact } from '../calling/compliance.js';
import { providerStatus } from '../calling/env.js';
import { freeSlots, bookSlot } from '../calling/appointments.js';
import { sendLeadMessage } from '../calling/messages.js';
import { CallSession } from '../calling/session.js';
import { startLiveCall } from '../calling/dialer.js';
import { scoreLead } from '../calling/scoring.js';
import { FOLLOW_UP_LABEL, autoReasons } from '../calling/followUp.js';
import { DEFAULT_KNOWLEDGE } from '../calling/knowledge.js';
import { recordConsentChanges } from '../calling/consent.js';
import { nextLeadCode, logActivity } from '../services/journey.js';
import { label } from '../calling/agent.js';
import { callingSettingsId, getSettings, indiaDate, indiaDay, normalizePhone, addDays } from '../calling/util.js';
import { currentCompanyId, isOwnerCompany } from '../services/tenant.js';
import { checkLeadLimit } from '../services/saas.js';
import type { Lang } from '../calling/prompts.js';

const param = (req: Request, k: string) => String(req.params[k] ?? '');
const actor = (req: Request) => req.user?.name ?? req.user?.id ?? 'user';

/* ------------------------------------------------------------------ */
/* Leads                                                               */
/* ------------------------------------------------------------------ */

const optStr = (max = 200) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const optBool = z.boolean().optional().nullable();

export const leadSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  phone: z.string().trim().min(1, 'Phone is required'),
  email: optStr(160),
  source: z.enum(['facebook', 'instagram', 'google', 'website', 'referral', 'walkin', 'other', 'whatsapp', 'manual', 'customer', 'inbound_call', 'import']).default('manual'),
  language: z.enum(['en', 'te', 'hi']).optional().nullable(),
  propertyType: optStr(40),
  isNewPurchase: optBool,
  sizeSqft: z.number().int().min(100).max(50000).optional().nullable(),
  bhk: optStr(20),
  location: optStr(),
  community: optStr(),
  siteAvailable: optBool,
  startTimeline: optStr(20),
  budgetRange: optStr(20),
  services: z.array(z.string().max(40)).max(20).optional(),
  comparing: optBool,
  wantsConsultation: optBool,
  assignedTo: optStr(120),
  consentCall: z.boolean().optional(),
  consentWhatsapp: z.boolean().optional(),
  consentEmail: z.boolean().optional(),
  consentOffers: z.boolean().optional(),
  consentNote: optStr(300),
  dnd: z.boolean().optional(),
  optedOut: z.boolean().optional(),
  preferredCallTime: optStr(80),
  status: z.enum(['New', 'Contacted', 'Qualified', 'Appointment', 'Converted', 'NotInterested', 'DoNotCall']).optional(),
  notes: z.string().max(4000).optional(),
  nextFollowUpAt: z.string().datetime({ offset: true }).optional().nullable(),
  followUpReason: optStr(40),
  // customer journey
  campaign: optStr(160),
  sourceDetail: optStr(300),
  receivedAt: z.string().datetime({ offset: true }).optional(),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
  requirement: z.string().max(2000).optional(),
});

function rescore(l: Prisma.LeadUncheckedCreateInput | Record<string, unknown>) {
  const x = l as Record<string, unknown>;
  return scoreLead({
    startTimeline: x.startTimeline as string, budgetRange: x.budgetRange as string, siteAvailable: x.siteAvailable as boolean, wantsConsultation: x.wantsConsultation as boolean,
    comparing: x.comparing as boolean, services: x.services as string[], bhk: x.bhk as string, sizeSqft: x.sizeSqft as number, location: x.location as string,
    hasAppointment: x.status === 'Appointment', notInterested: x.status === 'NotInterested' || x.status === 'DoNotCall',
  });
}

function leadData(input: z.infer<typeof leadSchema>, prev?: { consentCall: boolean; consentWhatsapp: boolean; consentEmail: boolean; consentOffers: boolean; optedOut: boolean }) {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new HttpError(400, 'Enter a valid 10-digit Indian mobile number');
  const { nextFollowUpAt, receivedAt, ...rest } = input;
  const data: Record<string, unknown> = { ...rest, phone };
  if (receivedAt) data.receivedAt = new Date(receivedAt);
  if (nextFollowUpAt !== undefined) data.nextFollowUpAt = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
  const changed = (k: 'consentCall' | 'consentWhatsapp' | 'consentEmail') => input[k] !== undefined && input[k] !== prev?.[k];
  if ((changed('consentCall') || changed('consentWhatsapp') || changed('consentEmail')) && (input.consentCall || input.consentWhatsapp || input.consentEmail)) data.consentAt = new Date();
  if (input.consentOffers && !prev?.consentOffers) data.offersConsentAt = new Date();
  if (input.optedOut && !prev?.optedOut) Object.assign(data, { optedOutAt: new Date(), status: 'DoNotCall', consentCall: false, consentWhatsapp: false, consentEmail: false, consentOffers: false, nextFollowUpAt: null, followUpReason: null });
  if (input.status === 'Converted') data.convertedAt = new Date();
  return data;
}

function leadWhere(q: Request['query']): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = {};
  const s = (k: string) => (typeof q[k] === 'string' && q[k] ? String(q[k]) : '');
  if (s('q')) {
    const t = s('q');
    const digits = t.replace(/\D/g, '');
    where.OR = [{ name: { contains: t, mode: 'insensitive' } }, { location: { contains: t, mode: 'insensitive' } }, ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : [])];
  }
  if (s('status')) where.status = s('status');
  if (s('score')) where.score = s('score');
  if (s('source')) where.source = s('source');
  if (s('language')) where.language = s('language');
  if (s('assignedTo')) where.assignedTo = s('assignedTo');
  if (s('budget')) where.budgetRange = s('budget');
  if (s('from') || s('to')) where.createdAt = { ...(s('from') ? { gte: indiaDate(s('from'), 0) } : {}), ...(s('to') ? { lt: addDays(indiaDate(s('to'), 0), 1) } : {}) };
  if (s('followUp') === 'due') where.nextFollowUpAt = { lte: new Date() };
  if (s('followUp') === 'pending') where.nextFollowUpAt = { not: null };
  return where;
}

export async function listLeads(req: Request, res: Response) {
  const leads = await prisma.lead.findMany({ where: leadWhere(req.query), orderBy: [{ updatedAt: 'desc' }], take: 500, include: { _count: { select: { calls: true } } } });
  res.json(leads);
}

export async function getLead(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({
    where: { id: param(req, 'id') },
    include: { calls: { orderBy: { createdAt: 'desc' }, take: 50 }, appointments: { orderBy: { startsAt: 'desc' } } },
  });
  if (!lead) throw new HttpError(404, 'Lead not found');
  res.json(lead);
}

export async function createLead(req: Request, res: Response) {
  const input = leadSchema.parse(req.body);
  const data = leadData(input);
  const existing = await prisma.lead.findFirst({ where: { phone: data.phone as string } });
  if (existing) return res.status(409).json({ error: 'A lead with this phone number already exists', lead: existing });
  await checkLeadLimit(currentCompanyId());
  const sc = rescore(data);
  const settings = await getSettings();
  const auto = settings.autoCallNewLeads && !settings.testMode && input.consentCall ? { nextFollowUpAt: new Date(), followUpReason: 'new_lead' } : {};
  const lead = await prisma.lead.create({ data: { ...(data as Prisma.LeadUncheckedCreateInput), leadCode: await nextLeadCode(), score: sc.score, scoreValue: sc.value, consentNote: input.consentNote ?? (input.consentCall || input.consentWhatsapp || input.consentEmail || input.consentOffers ? `Recorded by ${actor(req)}` : null), ...auto } });
  await recordConsentChanges(lead.id, null, lead, { source: 'staff', wording: input.consentNote ?? 'Entered by the team (no wording given)', recordedBy: actor(req) });
  await logActivity(req, { leadId: lead.id, entity: 'lead', entityId: lead.id, action: 'created', summary: `Lead ${lead.leadCode} added from ${lead.source}` });
  res.status(201).json(lead);
}

export async function updateLead(req: Request, res: Response) {
  const prev = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!prev) throw new HttpError(404, 'Lead not found');
  const input = leadSchema.partial({ name: true, phone: true, source: true }).parse(req.body);
  const data = leadData({ ...prev, ...input, phone: input.phone ?? prev.phone, name: input.name ?? prev.name, source: (input.source ?? prev.source) as z.infer<typeof leadSchema>['source'] } as z.infer<typeof leadSchema>, prev);
  // Only change what was sent (plus the derived fields).
  const sent = new Set(Object.keys(input));
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) if (sent.has(k) || ['consentAt', 'offersConsentAt', 'optedOutAt', 'convertedAt'].includes(k) || (input.optedOut && !prev.optedOut)) patch[k] = v;
  if (sent.has('optedOut') && input.optedOut === false && prev.optedOut) Object.assign(patch, { optedOutAt: null, status: prev.status === 'DoNotCall' ? 'Contacted' : prev.status });
  if ((input.consentCall || input.consentWhatsapp || input.consentEmail || input.consentOffers) && !input.consentNote && !prev.consentNote) patch.consentNote = `Recorded by ${actor(req)}`;
  const sc = rescore({ ...prev, ...patch });
  // New permission to call a lead the AI has not called yet: first call in calling hours (when automatic calls are on).
  if (input.consentCall && !prev.consentCall && !prev.optedOut && prev.totalCalls === 0 && prev.status === 'New' && !prev.nextFollowUpAt) {
    const settings = await getSettings();
    if (settings.autoCallNewLeads && !settings.testMode) Object.assign(patch, { nextFollowUpAt: new Date(), followUpReason: 'new_lead' });
  }
  const lead = await prisma.lead.update({ where: { id: prev.id }, data: { ...patch, score: sc.score, scoreValue: sc.value } });
  await recordConsentChanges(lead.id, prev, lead, { source: 'staff', wording: input.consentNote ?? (input.optedOut ? 'Customer asked not to be contacted (recorded by the team)' : 'Changed by the team (no wording given)'), recordedBy: actor(req) });
  res.json(lead);
}

/** Consent history of a lead, newest first. */
export async function listConsents(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') }, select: { id: true } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  res.json(await prisma.consentRecord.findMany({ where: { leadId: lead.id }, orderBy: { createdAt: 'desc' }, take: 200 }));
}

const optOutSchema = z.object({
  /** How the customer asked, in their words if possible (phone call to the office, message to a partner…). */
  wording: z.string().trim().min(3, 'Write how the customer asked to stop').max(500),
});

/** The customer asked not to be contacted: stops every call, message and offer, and records it. */
export async function optOutLead(req: Request, res: Response) {
  const prev = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!prev) throw new HttpError(404, 'Lead not found');
  const { wording } = optOutSchema.parse(req.body);
  const off = { consentCall: false, consentWhatsapp: false, consentEmail: false, consentOffers: false };
  const lead = await prisma.lead.update({
    where: { id: prev.id },
    data: {
      ...off, optedOut: true, optedOutAt: prev.optedOutAt ?? new Date(), status: 'DoNotCall', nextFollowUpAt: null, followUpReason: null,
      nextAction: 'Do not contact: the customer asked us to stop.',
      notes: `${prev.notes}\n${new Date().toISOString().slice(0, 10)} Asked not to be contacted (recorded by ${actor(req)}): ${wording}`.trim().slice(0, 4000),
    },
  });
  await recordConsentChanges(lead.id, prev, off, { source: 'staff', wording: `Customer asked not to be contacted: ${wording}`, recordedBy: actor(req) });
  res.json(lead);
}

export async function removeLead(req: Request, res: Response) {
  await prisma.lead.delete({ where: { id: param(req, 'id') } });
  res.status(204).end();
}

/** The lead for a customer (created from the customer record the first time). */
export async function leadForCustomer(req: Request, res: Response) {
  const customer = await prisma.customer.findUnique({ where: { id: param(req, 'customerId') } });
  if (!customer) throw new HttpError(404, 'Customer not found');
  let lead = await prisma.lead.findUnique({ where: { customerId: customer.id } });
  if (!lead) {
    const phone = normalizePhone(customer.phone);
    if (!phone) throw new HttpError(400, "This customer's phone number is not a valid Indian mobile number. Edit the customer first.");
    const byPhone = await prisma.lead.findFirst({ where: { phone } });
    lead = byPhone
      ? await prisma.lead.update({ where: { id: byPhone.id }, data: { customerId: byPhone.customerId ?? customer.id } })
      : await prisma.lead.create({ data: { name: customer.name, phone, email: customer.email, location: customer.city, source: 'customer', customerId: customer.id, leadCode: await nextLeadCode() } });
  }
  res.json(lead);
}

/** Pre-call checks (consent, opt-out, DND, hours, limits). */
export async function checkLead(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const channel = req.query.channel === 'whatsapp' ? 'whatsapp' : req.query.channel === 'email' ? 'email' : 'voice';
  const settings = await getSettings();
  res.json({ ...(await canContact(lead, channel, settings)), testMode: settings.testMode, providers: providerStatus() });
}

/* ------------------------------------------------------------------ */
/* Calls                                                               */
/* ------------------------------------------------------------------ */

const startSchema = z.object({ mode: z.enum(['test', 'live']).default('test'), language: z.enum(['en', 'te', 'hi']).optional().nullable(), practice: z.boolean().optional() });

export async function startCall(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const input = startSchema.parse(req.body ?? {});
  if (input.mode === 'live') {
    const r = await startLiveCall(lead, actor(req));
    return res.status(201).json({ call: r.log, checks: r.decision.checks, allowed: r.decision.allowed, reason: r.decision.reason, error: r.error });
  }
  const settings = await getSettings();
  const decision = await canContact(lead, 'voice', settings);
  if (!decision.allowed && !input.practice) return res.status(200).json({ allowed: false, reason: decision.reason, checks: decision.checks, nextWindow: decision.nextWindow });
  const session = await CallSession.create(lead, {
    mode: 'test',
    direction: 'outbound',
    language: input.language ?? null,
    triggeredBy: actor(req),
    provider: 'simulator',
    note: decision.allowed ? 'Test call in the browser. No phone call is made.' : `Practice call. A real call would be blocked: ${decision.reason}.`,
  });
  const text = await session.open();
  res.status(201).json({ allowed: decision.allowed, checks: decision.checks, callId: session.callId, reply: text, language: session.state.language ?? 'en', brain: session.state.brain });
}

export async function callTurn(req: Request, res: Response) {
  const { text } = z.object({ text: z.string().trim().min(1).max(1000) }).parse(req.body);
  const session = await CallSession.get(param(req, 'id'));
  if (!session) throw new HttpError(404, 'This call has ended or was not found');
  const r = await session.turn(text);
  let call = null;
  if (r.action !== 'continue') call = await session.finish({ endedBy: r.action === 'handover' ? 'Transferred to the sales team (test call: nobody is dialled).' : undefined });
  res.json({ ...r, ended: r.action !== 'continue', call });
}

export async function endCall(req: Request, res: Response) {
  const session = await CallSession.get(param(req, 'id'));
  if (session) return res.json(await session.finish({ endedBy: 'Call ended by the tester.' }));
  const log = await prisma.callLog.findUnique({ where: { id: param(req, 'id') } });
  if (!log) throw new HttpError(404, 'Call not found');
  res.json(log);
}

export async function listCalls(req: Request, res: Response) {
  const q = req.query;
  const s = (k: string) => (typeof q[k] === 'string' && q[k] ? String(q[k]) : '');
  const where: Prisma.CallLogWhereInput = { lead: leadWhere({ ...q, from: '', to: '', followUp: '' }) };
  if (s('from') || s('to')) where.createdAt = { ...(s('from') ? { gte: indiaDate(s('from'), 0) } : {}), ...(s('to') ? { lt: addDays(indiaDate(s('to'), 0), 1) } : {}) };
  if (s('channel')) where.channel = s('channel');
  if (s('outcome')) where.outcome = s('outcome');
  if (s('leadId')) where.leadId = s('leadId');
  const calls = await prisma.callLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: Math.min(500, Number(q.limit) || 200), include: { lead: { select: { id: true, name: true, phone: true, score: true, source: true, status: true } } } });
  res.json(calls);
}

export async function getCall(req: Request, res: Response) {
  const call = await prisma.callLog.findUnique({ where: { id: param(req, 'id') }, include: { lead: true } });
  if (!call) throw new HttpError(404, 'Call not found');
  res.json(call);
}

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

export async function sendMessage(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const input = z.object({ kind: z.enum(['follow_up', 'appointment']).default('follow_up'), channel: z.enum(['whatsapp', 'email', 'auto']).default('auto'), language: z.enum(['en', 'te', 'hi']).default('en'), text: z.string().max(600).optional() }).parse(req.body ?? {});
  const settings = await getSettings();
  const r = await sendLeadMessage(lead, settings, { kind: input.kind, channel: input.channel, language: input.language as Lang, detail: input.text, triggeredBy: actor(req) });
  res.status(201).json({ call: r.log, sent: r.sent, allowed: r.decision.allowed, reason: r.decision.reason, checks: r.decision.checks });
}

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */

export async function listAppointments(req: Request, res: Response) {
  const from = typeof req.query.from === 'string' && req.query.from ? indiaDate(req.query.from, 0) : addDays(new Date(), -30);
  const list = await prisma.appointment.findMany({ where: { startsAt: { gte: from } }, orderBy: { startsAt: 'asc' }, take: 300, include: { lead: { select: { id: true, name: true, phone: true, location: true, score: true } } } });
  res.json(list);
}

export async function slots(req: Request, res: Response) {
  const settings = await getSettings();
  res.json(await freeSlots(settings, 'en', { limit: Math.min(20, Number(req.query.limit) || 8) }));
}

export async function createAppointment(req: Request, res: Response) {
  const input = z.object({ startsAt: z.string().datetime({ offset: true }), location: z.string().max(200).optional(), notes: z.string().max(1000).optional() }).parse(req.body);
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const settings = await getSettings();
  const appt = await bookSlot(settings, lead.id, new Date(input.startsAt), { location: input.location ?? lead.location, createdVia: 'manual', notes: input.notes });
  if (!appt) throw new HttpError(409, 'That time is already booked. Pick another slot.');
  await prisma.lead.update({ where: { id: lead.id }, data: { status: lead.status === 'Converted' ? lead.status : 'Appointment', wantsConsultation: true } });
  res.status(201).json(appt);
}

export async function updateAppointment(req: Request, res: Response) {
  const input = z.object({ status: z.enum(['confirmed', 'cancelled', 'completed']).optional(), assignedTo: z.string().max(120).optional().nullable(), notes: z.string().max(1000).optional(), location: z.string().max(200).optional().nullable() }).parse(req.body);
  const appt = await prisma.appointment.update({ where: { id: param(req, 'id') }, data: input });
  res.json(appt);
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export async function stats(req: Request, res: Response) {
  const leadW = leadWhere({ ...req.query, followUp: '' });
  const q = req.query;
  const s = (k: string) => (typeof q[k] === 'string' && q[k] ? String(q[k]) : '');
  const created: Prisma.DateTimeFilter | undefined = s('from') || s('to') ? { ...(s('from') ? { gte: indiaDate(s('from'), 0) } : {}), ...(s('to') ? { lt: addDays(indiaDate(s('to'), 0), 1) } : {}) } : undefined;
  const callW: Prisma.CallLogWhereInput = { channel: 'voice', lead: { ...leadW, createdAt: undefined }, ...(created ? { createdAt: created } : {}) };

  const [totalLeads, attempted, connected, missed, qualified, hot, warm, cold, appointments, followUpPending, followUpDue, converted, bySource, byLanguage, byOutcome, messages] = await Promise.all([
    prisma.lead.count({ where: leadW }),
    prisma.callLog.count({ where: { ...callW, status: { notIn: ['blocked'] } } }),
    prisma.callLog.count({ where: { ...callW, outcome: { notIn: ['no_answer', 'incomplete', 'blocked'] }, status: 'completed' } }),
    prisma.callLog.count({ where: { ...callW, status: { in: ['no_answer', 'busy', 'failed'] } } }),
    prisma.lead.count({ where: { ...leadW, status: { in: ['Qualified', 'Appointment', 'Converted'] } } }),
    prisma.lead.count({ where: { ...leadW, score: 'HOT' } }),
    prisma.lead.count({ where: { ...leadW, score: 'WARM' } }),
    prisma.lead.count({ where: { ...leadW, score: 'COLD' } }),
    prisma.appointment.count({ where: { status: { not: 'cancelled' }, lead: { ...leadW, createdAt: undefined }, ...(created ? { createdAt: created } : {}) } }),
    prisma.lead.count({ where: { ...leadW, nextFollowUpAt: { not: null } } }),
    prisma.lead.count({ where: { ...leadW, nextFollowUpAt: { lte: new Date() } } }),
    prisma.lead.count({ where: { ...leadW, status: 'Converted' } }),
    prisma.lead.groupBy({ by: ['source'], where: leadW, _count: { _all: true } }),
    prisma.lead.groupBy({ by: ['language'], where: leadW, _count: { _all: true } }),
    prisma.callLog.groupBy({ by: ['outcome'], where: callW, _count: { _all: true } }),
    prisma.callLog.count({ where: { ...callW, channel: { in: ['whatsapp', 'email'] }, status: 'sent' } }),
  ]);
  const settings = await getSettings();
  // Live calling right now (not filtered by the dashboard's dates).
  const since = indiaDate(indiaDay(), 0);
  const live: Prisma.CallLogWhereInput = { channel: 'voice', mode: 'live', createdAt: { gte: since } };
  const reasons = autoReasons(settings);
  const [eligibleNow, activeNow, completedToday, failedToday, blockedToday, visitRequests] = await Promise.all([
    reasons.length && !settings.testMode
      ? prisma.lead.count({ where: { nextFollowUpAt: { lte: new Date() }, followUpReason: { in: reasons }, optedOut: false, dnd: false, consentCall: true, status: { notIn: ['DoNotCall', 'NotInterested', 'Converted'] } } })
      : Promise.resolve(0),
    activeLiveCalls(),
    prisma.callLog.count({ where: { ...live, status: 'completed' } }),
    prisma.callLog.count({ where: { ...live, status: { in: ['no_answer', 'busy', 'failed'] } } }),
    prisma.callLog.count({ where: { ...live, status: 'blocked' } }),
    // Wanted a visit or consultation but has no booked time yet (the team fixes it).
    prisma.lead.count({ where: { wantsConsultation: true, optedOut: false, status: { notIn: ['Converted', 'NotInterested', 'DoNotCall'] }, appointments: { none: { status: { in: ['confirmed', 'completed'] } } } } }),
  ]);
  res.json({
    live: { eligibleNow, activeNow, completedToday, failedToday, blockedToday, maxConcurrentCalls: settings.maxConcurrentCalls, autoNewLeads: settings.autoCallNewLeads, autoFollowUps: settings.autoFollowUps },
    visitRequests,
    totalLeads, callsAttempted: attempted, callsConnected: connected, missedCalls: missed, qualifiedLeads: qualified,
    hotLeads: hot, warmLeads: warm, coldLeads: cold, appointmentsBooked: appointments, followUpPending, followUpDue, converted, messagesSent: messages,
    conversionRate: totalLeads ? Math.round((converted / totalLeads) * 1000) / 10 : 0,
    bySource: bySource.map((x) => ({ key: x.source, count: x._count._all })),
    byLanguage: byLanguage.map((x) => ({ key: x.language ?? 'unknown', count: x._count._all })),
    byOutcome: byOutcome.map((x) => ({ key: x.outcome ?? 'in_progress', count: x._count._all })),
    testMode: settings.testMode,
    salesTeam: settings.salesTeam.map((p) => p.name),
    followUpLabels: FOLLOW_UP_LABEL,
  });
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

const hour = z.number().int().min(0).max(24);
const days = z.array(z.number().int().min(0).max(6)).max(7);
const settingsSchema = z.object({
  testMode: z.boolean(),
  autoCallNewLeads: z.boolean(),
  autoFollowUps: z.boolean(),
  callStartHour: hour,
  callEndHour: hour,
  callDays: days,
  maxUnansweredCalls: z.number().int().min(1).max(10),
  retryAfterHours: z.number().int().min(1).max(168),
  warmFollowUpDays: z.number().int().min(1).max(90),
  coldFollowUpDays: z.number().int().min(1).max(365),
  afterConsultationDays: z.number().int().min(1).max(30),
  maxCallsPerLeadPerDay: z.number().int().min(1).max(5),
  maxConcurrentCalls: z.number().int().min(1).max(20),
  recordCalls: z.boolean(),
  retentionDays: z.number().int().min(0).max(3650),
  appointmentDays: days,
  appointmentStartHour: hour,
  appointmentEndHour: hour,
  appointmentSlotMin: z.number().int().min(30).max(240),
  appointmentsPerSlot: z.number().int().min(1).max(20),
  salesTeam: z.array(z.object({ name: z.string().trim().min(1).max(80), phone: z.string().trim().max(20) })).max(30),
  knowledgeBase: z.record(z.unknown()),
  sendCallSummary: z.boolean(),
  offerMinGapDays: z.number().int().min(1).max(90),
  autoBillReminders: z.boolean(),
  billReminderDaysBefore: z.number().int().min(0).max(30),
  billOverdueEveryDays: z.number().int().min(1).max(30),
  billMaxOverdueReminders: z.number().int().min(0).max(10),
}).partial();

export async function getCallingSettings(_req: Request, res: Response) {
  res.json({ settings: await getSettings(), providers: providerStatus(), defaults: { knowledgeBase: DEFAULT_KNOWLEDGE }, ownNumbers: isOwnerCompany() });
}

export async function updateCallingSettings(req: Request, res: Response) {
  const input = settingsSchema.parse(req.body);
  if (input.callStartHour != null && input.callEndHour != null && input.callStartHour >= input.callEndHour) throw new HttpError(400, 'Calling hours: the end must be after the start');
  if (input.callStartHour != null && input.callStartHour < 9) throw new HttpError(400, 'Calls cannot start before 9 AM (TRAI calling-hours rule)');
  if (input.callEndHour != null && input.callEndHour > 21) throw new HttpError(400, 'Calls must end by 9 PM (TRAI calling-hours rule)');
  if (input.salesTeam) input.salesTeam = input.salesTeam.map((p) => ({ ...p, phone: normalizePhone(p.phone) ?? p.phone }));
  if (input.testMode === false && !isOwnerCompany()) throw new HttpError(400, 'Live calls, WhatsApp and email need your own phone number and WhatsApp account. Test mode stays on until The Cubik Spaces sets them up for you.');
  if (input.testMode === false && !providerStatus().liveCallsReady && !providerStatus().messaging.ready && !providerStatus().email.ready) throw new HttpError(400, 'Live calls, WhatsApp and email are not set up yet, so test mode has to stay on. See the setup steps on this page.');
  const current = await getSettings();
  const data: Record<string, unknown> = { ...input };
  if (input.knowledgeBase) data.knowledgeBase = { ...current.knowledgeBase, ...input.knowledgeBase };
  await prisma.callingSettings.update({ where: { id: callingSettingsId() }, data: data as Prisma.CallingSettingsUpdateInput });
  res.json({ settings: await getSettings(), providers: providerStatus() });
}

/** Plain-words labels for codes (used by the app). */
export async function labels(_req: Request, res: Response) {
  const keys = ['new_apartment', 'existing_house', 'villa', 'independent_house', 'immediate', '1_3_months', '3_6_months', 'later', 'unknown', 'below_5L', '5_10L', '10_15L', '15_20L', 'above_20L', 'not_decided', 'complete_home', 'kitchen', 'wardrobes', 'bedrooms', 'tv_unit', 'pooja_unit', 'turnkey', 'living_room', 'false_ceiling', 'lighting'];
  res.json({ values: Object.fromEntries(keys.map((k) => [k, label(k)])), followUps: FOLLOW_UP_LABEL });
}
