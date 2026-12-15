/**
 * Customer journey (desktop app spec, Dec 2026):
 * Lead Source → Consultation → Site Visit → Office Discussion (Design Studio)
 * → Generate Design Code → Quotation (separate) → Follow-up → Won / Lost.
 *
 * Rules kept here, on the server, so no screen can skip them:
 *  - Design Studio data never carries prices.
 *  - A design code is made only by POST /journey/designs/:id/generate-code,
 *    never by saving. Codes are never changed; a new version gets a new code.
 *  - A quotation always starts from a generated code and is the only place with prices.
 *  - Every change is written to the activity history (who, what, when).
 */
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { saveFile } from '../services/storage.js';
import {
  STAGES,
  STAGE_LABEL,
  advanceStage,
  fillMissingLeadCodes,
  logActivity,
  missingForStage,
  nextDesignCode,
  nextQuotationNumber,
  stageIndex,
  withUniqueRetry,
  type Stage,
} from '../services/journey.js';

const param = (req: Request, k: string) => String(req.params[k] ?? '');
const actor = (req: Request) => req.user?.name ?? 'user';
const optStr = (max = 300) => z.string().trim().max(max).optional().nullable();
const optDate = z.string().datetime({ offset: true }).optional().nullable().or(z.literal('').transform(() => null));
const toDate = (v: string | null | undefined) => (v === undefined ? undefined : v ? new Date(v) : null);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const money = (v: number) => Math.round(v * 100) / 100;
const json = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue;

/** Drops undefined keys so a PATCH only changes what was sent. */
function defined<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/* ------------------------------------------------------------------ */
/* Stage statuses (spec section 4)                                     */
/* ------------------------------------------------------------------ */

const CONSULT_STATUS: Record<string, string> = { Pending: 'Pending', Scheduled: 'Scheduled', Completed: 'Completed', NeedsInfo: 'Needs More Information' };
const VISIT_STATUS: Record<string, string> = { NotScheduled: 'Not Scheduled', Scheduled: 'Scheduled', InProgress: 'In Progress', Submitted: 'Measurements Submitted' };
const DISCUSSION_STATUS: Record<string, string> = { Pending: 'Pending', Scheduled: 'Scheduled', InProgress: 'In Progress', Reviewed: 'Design Reviewed', ApprovalPending: 'Customer Approval Pending' };

type FullLead = Prisma.LeadGetPayload<{ include: typeof fullInclude }>;
type ListLead = Prisma.LeadGetPayload<{ include: typeof listInclude }>;

function stageStatuses(l: FullLead | ListLead) {
  const latest = <T extends { createdAt: Date }>(a: T[]) => [...a].sort((x, y) => +y.createdAt - +x.createdAt)[0];
  const c = latest(l.consultations);
  const v = latest(l.siteVisits);
  const d = [...l.designs].sort((x, y) => y.version - x.version)[0];
  const codes = l.designs.flatMap((x) => x.codes);
  const quotes = codes.flatMap((x) => ('quotations' in x ? (x.quotations as { status: string; createdAt: Date }[]) : []));
  const q = latest(quotes);
  const f = latest(l.followUps);
  const past = stageIndex(l.stage);
  return {
    lead_source:
      l.outcome === 'lost' && l.stage === 'lead_source' ? 'Disqualified' : past > 0 || l.status === 'Qualified' ? 'Qualified' : ['Contacted', 'Appointment'].includes(l.status) ? 'Contacted' : l.assignedTo ? 'Assigned' : 'New',
    consultation: c ? CONSULT_STATUS[c.status] ?? c.status : 'Pending',
    site_visit: v ? VISIT_STATUS[v.status] ?? v.status : 'Not Scheduled',
    office_discussion: d ? DISCUSSION_STATUS[d.discussionStatus] ?? d.discussionStatus : 'Pending',
    design_code: codes.some((x) => x.status === 'Generated') ? 'Generated' : codes.length ? 'Superseded' : 'Not Generated',
    quotation: q ? q.status : 'Not Started',
    follow_up: l.outcome === 'won' ? 'Won' : l.outcome === 'lost' ? 'Lost' : f ? f.status : '',
  } as Record<Stage, string>;
}

/** The short label shown on a lead row, as in the design: New, Consultation, Code Generated… */
function stagePill(l: { stage: string; outcome: string }) {
  if (l.outcome === 'won') return 'Won';
  if (l.outcome === 'lost') return 'Lost';
  if (l.outcome === 'on_hold') return 'On Hold';
  if (l.stage === 'lead_source') return 'New';
  if (l.stage === 'design_code') return 'Office Discussion';
  if (l.stage === 'quotation') return 'Code Generated';
  return STAGE_LABEL[l.stage as Stage] ?? l.stage;
}

/* ------------------------------------------------------------------ */
/* Leads                                                               */
/* ------------------------------------------------------------------ */

const listInclude = {
  consultations: { select: { status: true, createdAt: true } },
  siteVisits: { select: { status: true, createdAt: true } },
  designs: { select: { version: true, discussionStatus: true, codes: { select: { status: true, code: true, quotations: { select: { status: true, createdAt: true, grandTotal: true } } } } } },
  followUps: { select: { status: true, createdAt: true, dueAt: true } },
} satisfies Prisma.LeadInclude;

/** Rough lead value from the budget the customer gave, used until a quotation exists. */
const BUDGET_VALUE: Record<string, number> = { below_5L: 300000, '5_10L': 750000, '10_15L': 1250000, '15_20L': 1750000, above_20L: 2500000 };

const fullInclude = {
  consultations: { orderBy: { createdAt: 'desc' } },
  siteVisits: { orderBy: { createdAt: 'desc' }, include: { rooms: { orderBy: { position: 'asc' } } } },
  designs: {
    orderBy: { version: 'desc' },
    include: { rooms: { orderBy: { position: 'asc' } }, codes: { orderBy: { generatedAt: 'desc' }, include: { quotations: { orderBy: [{ number: 'asc' }, { version: 'desc' }] } } } },
  },
  followUps: { orderBy: { dueAt: 'desc' } },
  activity: { orderBy: { createdAt: 'desc' }, take: 80 },
  calls: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, channel: true, direction: true, status: true, outcome: true, startedAt: true, createdAt: true, durationSec: true } },
} satisfies Prisma.LeadInclude;

function leadRow(l: ListLead) {
  const { consultations: _c, siteVisits: _v, designs, followUps, ...rest } = l;
  const nextDue = followUps.filter((f) => f.status !== 'Completed').sort((a, b) => +a.dueAt - +b.dueAt)[0];
  // Lead value: the newest quotation's total, or the budget the customer gave.
  const latestQuote = designs.flatMap((d) => d.codes.flatMap((c) => c.quotations)).filter((q) => q.status !== 'Rejected').sort((a, b) => +b.createdAt - +a.createdAt)[0];
  const quoteValue = latestQuote ? num(latestQuote.grandTotal) : null;
  const budgetValue = rest.budgetRange ? BUDGET_VALUE[rest.budgetRange] ?? null : null;
  return {
    ...rest,
    value: quoteValue ?? budgetValue ?? null,
    valueFrom: quoteValue != null ? 'quote' : budgetValue != null ? 'budget' : null,
    pill: stagePill(l),
    statuses: stageStatuses(l),
    codes: designs.flatMap((d) => d.codes.map((c) => c.code)),
    nextFollowUpDue: nextDue?.dueAt ?? null,
  };
}

const roomOut = (r: Prisma.RoomMeasurementGetPayload<object>) => ({ ...r, width: num(r.width), height: num(r.height), depth: num(r.depth), ceiling: num(r.ceiling), boxes: Array.isArray(r.boxes) ? r.boxes : [] });

function quoteOut(q: Prisma.CodeQuotationGetPayload<object>) {
  return {
    ...q,
    labour: num(q.labour),
    installation: num(q.installation),
    transport: num(q.transport),
    discount: num(q.discount),
    taxPercent: num(q.taxPercent),
    subtotal: num(q.subtotal),
    tax: num(q.tax),
    grandTotal: num(q.grandTotal),
  };
}

function leadOut(l: FullLead) {
  return {
    ...l,
    pill: stagePill(l),
    statuses: stageStatuses(l),
    siteVisits: l.siteVisits.map((v) => ({ ...v, rooms: v.rooms.map(roomOut) })),
    // Design data goes out without the quotations: Design Studio never sees prices.
    designs: l.designs.map((d) => ({ ...d, codes: d.codes.map(({ quotations, ...c }) => ({ ...c, quotationCount: quotations.length })) })),
    quotations: l.designs.flatMap((d) => d.codes.flatMap((c) => c.quotations.map((q) => ({ ...quoteOut(q), code: c.code })))),
  };
}

const FILTERS: Record<string, Prisma.LeadWhereInput> = {
  all: {},
  new: { outcome: 'open', stage: 'lead_source', assignedTo: null },
  assigned: { outcome: 'open', stage: 'lead_source', NOT: { assignedTo: null } },
  in_progress: { outcome: 'open', NOT: { stage: 'lead_source' } },
  closed: { outcome: { in: ['won', 'lost'] } },
  won: { outcome: 'won' },
  lost: { outcome: 'lost' },
  on_hold: { outcome: 'on_hold' },
};

export async function listLeads(req: Request, res: Response) {
  await fillMissingLeadCodes();
  const filter = String(req.query.filter ?? 'all');
  const q = String(req.query.q ?? '').trim();
  const source = String(req.query.source ?? '').trim();
  const search: Prisma.LeadWhereInput = q
    ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q.replace(/\D/g, '') || q } }, { leadCode: { contains: q, mode: 'insensitive' } }, { assignedTo: { contains: q, mode: 'insensitive' } }, { source: { contains: q, mode: 'insensitive' } }, { location: { contains: q, mode: 'insensitive' } }] }
    : {};
  const stage = String(req.query.stage ?? '').trim();
  const base: Prisma.LeadWhereInput = { AND: [search, source ? { source } : {}, (STAGES as readonly string[]).includes(stage) ? { stage: stage as Stage, outcome: { in: ['open', 'on_hold'] } } : {}] };
  const [leads, ...counts] = await Promise.all([
    prisma.lead.findMany({ where: { AND: [base, FILTERS[filter] ?? {}] }, include: listInclude, orderBy: [{ updatedAt: 'desc' }], take: 300 }),
    ...Object.entries(FILTERS).map(([k, w]) => prisma.lead.count({ where: { AND: [search, w] } }).then((n) => [k, n] as const)),
  ]);
  const bySource = await prisma.lead.groupBy({ by: ['source'], where: search, _count: { _all: true } });
  res.json({
    leads: leads.map(leadRow),
    counts: Object.fromEntries(counts),
    sources: Object.fromEntries(bySource.map((s) => [s.source, s._count._all])),
  });
}

export async function getLead(req: Request, res: Response) {
  const lead = await prisma.lead.findUnique({ where: { id: param(req, 'id') }, include: fullInclude });
  if (!lead) throw new HttpError(404, 'Lead not found');
  res.json(leadOut(lead));
}

const leadPatch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: optStr(160),
  source: z.enum(['facebook', 'instagram', 'google', 'website', 'referral', 'walkin', 'other', 'whatsapp', 'manual', 'customer', 'inbound_call', 'import']).optional(),
  campaign: optStr(160),
  sourceDetail: optStr(300),
  receivedAt: optDate,
  assignedTo: optStr(120),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
  language: z.enum(['en', 'te', 'hi']).optional().nullable(),
  location: optStr(),
  propertyType: optStr(40),
  bhk: optStr(20),
  requirement: z.string().max(2000).optional(),
  budgetRange: optStr(20),
  preferredCallTime: optStr(80),
  status: z.enum(['New', 'Contacted', 'Qualified']).optional(),
  notes: z.string().max(5000).optional(),
});

export async function updateLead(req: Request, res: Response) {
  const id = param(req, 'id');
  const before = await prisma.lead.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, 'Lead not found');
  const p = leadPatch.parse(req.body);
  const data = defined({ ...p, receivedAt: toDate(p.receivedAt) ?? undefined }) as Prisma.LeadUpdateInput;
  const lead = await prisma.lead.update({ where: { id }, data });
  const changed = Object.keys(p).filter((k) => JSON.stringify((before as Record<string, unknown>)[k]) !== JSON.stringify((lead as Record<string, unknown>)[k]));
  if (changed.length) {
    const assigned = changed.includes('assignedTo') && lead.assignedTo;
    await logActivity(req, {
      leadId: id,
      entity: 'lead',
      entityId: id,
      action: assigned ? 'assigned' : 'updated',
      summary: assigned ? `Assigned to ${lead.assignedTo}` : `Updated ${changed.join(', ')}`,
      before: Object.fromEntries(changed.map((k) => [k, (before as Record<string, unknown>)[k]])),
      after: Object.fromEntries(changed.map((k) => [k, (lead as Record<string, unknown>)[k]])),
    });
  }
  res.json(lead);
}

const stageBody = z.object({ stage: z.enum(STAGES), reason: z.string().trim().max(300).optional() });

/** Moves a lead to a stage. Forward needs the mandatory details; going back is for admins, with a reason. */
export async function moveStage(req: Request, res: Response) {
  const id = param(req, 'id');
  const { stage, reason } = stageBody.parse(req.body);
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const back = stageIndex(stage) < stageIndex(lead.stage);
  if (back) {
    if (req.user?.role !== 'admin') throw new HttpError(403, 'Only an admin can reopen an earlier stage');
    if (!reason) throw new HttpError(400, 'Please give a reason for reopening the stage');
  } else {
    const missing = await missingForStage(id, stage);
    if (missing.length) return res.status(422).json({ error: `Please add: ${missing.join(', ')}`, missing });
  }
  const updated = await prisma.lead.update({
    where: { id },
    data: { stage, ...(lead.status === 'New' && stageIndex(stage) > 0 ? { status: 'Contacted' } : {}), ...(back && lead.outcome !== 'open' ? { outcome: 'open', closedAt: null } : {}) },
  });
  await logActivity(req, {
    leadId: id,
    entity: 'lead',
    entityId: id,
    action: back ? 'reopened' : 'stage',
    summary: back ? `Reopened ${STAGE_LABEL[stage]}: ${reason}` : `Moved to ${STAGE_LABEL[stage]}`,
    before: { stage: lead.stage },
    after: { stage },
  });
  res.json(updated);
}

/** What is still missing before the lead can move to a stage (shown before the button is pressed). */
export async function stageCheck(req: Request, res: Response) {
  const stage = z.enum(STAGES).parse(req.query.stage);
  res.json({ stage, missing: await missingForStage(param(req, 'id'), stage) });
}

const outcomeBody = z.object({ outcome: z.enum(['won', 'lost', 'on_hold', 'open']), reason: z.string().trim().max(300).optional(), feedback: z.string().trim().max(2000).optional() });

export async function setOutcome(req: Request, res: Response) {
  const id = param(req, 'id');
  const b = outcomeBody.parse(req.body);
  if (b.outcome === 'lost' && !b.reason) throw new HttpError(400, 'Please choose why the lead was lost');
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const updated = await prisma.lead.update({
    where: { id },
    data: {
      outcome: b.outcome,
      lostReason: b.outcome === 'lost' ? b.reason : null,
      lostFeedback: b.outcome === 'lost' ? b.feedback ?? null : null,
      closedAt: b.outcome === 'won' || b.outcome === 'lost' ? new Date() : null,
      ...(b.outcome === 'won' ? { status: 'Converted', convertedAt: new Date(), stage: 'follow_up' } : {}),
      ...(b.outcome === 'lost' ? { status: 'NotInterested' } : {}),
      ...(b.outcome === 'open' && ['Converted', 'NotInterested'].includes(lead.status) ? { status: 'Qualified' } : {}),
    },
  });
  if (b.outcome === 'won' || b.outcome === 'lost') {
    await prisma.followUp.updateMany({ where: { leadId: id, status: { not: 'Completed' } }, data: { status: 'Completed', completedAt: new Date() } });
  }
  const words = { won: 'Marked Won', lost: `Marked Lost: ${b.reason}`, on_hold: 'Put on hold', open: 'Reopened' }[b.outcome];
  await logActivity(req, { leadId: id, entity: 'lead', entityId: id, action: b.outcome, summary: words, before: { outcome: lead.outcome }, after: { outcome: b.outcome } });
  res.json(updated);
}

/* ------------------------------------------------------------------ */
/* Consultations                                                       */
/* ------------------------------------------------------------------ */

const consultBody = z.object({
  scheduledAt: optDate,
  mode: z.enum(['phone', 'video', 'in_person']).optional(),
  participants: z.string().max(500).optional(),
  consultant: optStr(120),
  status: z.enum(['Pending', 'Scheduled', 'Completed', 'NeedsInfo']).optional(),
  propertyType: optStr(60),
  bedrooms: z.number().int().min(0).max(20).optional().nullable(),
  builtUpArea: z.number().int().min(0).max(100000).optional().nullable(),
  possession: optStr(120),
  rooms: z.array(z.string().max(40)).max(20).optional(),
  style: z.string().max(500).optional(),
  storage: z.string().max(1000).optional(),
  materials: z.string().max(1000).optional(),
  referenceUrls: z.array(z.object({ url: z.string().max(1000), name: z.string().max(200).optional() })).max(30).optional(),
  budgetRange: optStr(40),
  expectedStart: optStr(60),
  decisionMakers: z.string().max(500).optional(),
  competitors: z.string().max(500).optional(),
  objections: z.string().max(1000).optional(),
  outcome: z.string().max(1000).optional(),
  missingInfo: z.string().max(1000).optional(),
  nextStep: z.string().max(500).optional(),
  notes: z.string().max(5000).optional(),
});

function consultData(b: z.infer<typeof consultBody>) {
  return defined({ ...b, scheduledAt: toDate(b.scheduledAt), referenceUrls: b.referenceUrls ? json(b.referenceUrls) : undefined });
}

export async function listConsultations(req: Request, res: Response) {
  const status = String(req.query.status ?? '');
  const list = await prisma.consultation.findMany({
    where: status ? { status } : {},
    include: { lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, propertyType: true, stage: true, outcome: true, source: true } } },
    orderBy: [{ scheduledAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    take: 300,
  });
  res.json(list);
}

export async function createConsultation(req: Request, res: Response) {
  const leadId = param(req, 'id');
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const b = consultBody.parse(req.body ?? {});
  const c = await prisma.consultation.create({
    data: {
      leadId,
      createdBy: actor(req),
      propertyType: lead.propertyType,
      budgetRange: lead.budgetRange,
      consultant: lead.assignedTo,
      ...consultData(b),
      status: b.status ?? (b.scheduledAt ? 'Scheduled' : 'Pending'),
    } as Prisma.ConsultationUncheckedCreateInput,
  });
  await advanceStage(req, leadId, 'consultation');
  await logActivity(req, { leadId, entity: 'consultation', entityId: c.id, action: 'created', summary: c.scheduledAt ? `Consultation scheduled (${c.mode.replace('_', ' ')})` : 'Consultation started' });
  res.status(201).json(c);
}

export async function updateConsultation(req: Request, res: Response) {
  const id = param(req, 'id');
  const before = await prisma.consultation.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, 'Consultation not found');
  const b = consultBody.parse(req.body);
  const c = await prisma.consultation.update({ where: { id }, data: consultData(b) as Prisma.ConsultationUpdateInput });
  const statusChanged = before.status !== c.status;
  await logActivity(req, { leadId: c.leadId, entity: 'consultation', entityId: id, action: statusChanged ? 'status' : 'updated', summary: statusChanged ? `Consultation ${CONSULT_STATUS[c.status] ?? c.status}` : 'Consultation details saved', before: statusChanged ? { status: before.status } : undefined, after: statusChanged ? { status: c.status } : undefined });
  res.json(c);
}

const visitScheduleBody = z.object({ scheduledAt: optDate, engineer: optStr(120), address: z.string().max(500).optional(), customerAvailability: z.string().max(300).optional() });

/** "Schedule Site Visit" from a consultation: completes the consultation and books the visit. */
export async function scheduleVisitFromConsultation(req: Request, res: Response) {
  const id = param(req, 'id');
  const c = await prisma.consultation.findUnique({ where: { id }, include: { lead: true } });
  if (!c) throw new HttpError(404, 'Consultation not found');
  const b = visitScheduleBody.parse(req.body ?? {});
  if (!c.rooms.length) return res.status(422).json({ error: 'Please add the rooms the customer needs first', missing: ['Rooms needed'] });
  const visit = await prisma.$transaction(async (tx) => {
    await tx.consultation.update({ where: { id }, data: { status: 'Completed', nextStep: c.nextStep || 'Site visit scheduled' } });
    const v = await tx.siteVisit.create({
      data: {
        leadId: c.leadId,
        scheduledAt: toDate(b.scheduledAt) ?? null,
        engineer: b.engineer ?? null,
        address: b.address ?? [c.lead.community, c.lead.location].filter(Boolean).join(', '),
        customerAvailability: b.customerAvailability ?? '',
        status: b.scheduledAt ? 'Scheduled' : 'NotScheduled',
        createdBy: actor(req),
        rooms: { create: c.rooms.map((r, i) => ({ position: i, roomType: r, name: ROOM_NAME[r] ?? r })) },
      },
    });
    await advanceStage(req, c.leadId, 'site_visit', tx);
    await logActivity(req, { leadId: c.leadId, entity: 'site_visit', entityId: v.id, action: 'scheduled', summary: v.scheduledAt ? `Site visit scheduled${v.engineer ? ` with ${v.engineer}` : ''}` : 'Site visit created' }, tx);
    return v;
  });
  res.status(201).json(visit);
}

/** "Request More Details": marks the consultation and adds a follow-up for the sales owner. */
export async function requestDetails(req: Request, res: Response) {
  const id = param(req, 'id');
  const b = z.object({ missingInfo: z.string().trim().min(1, 'Please say what is missing').max(1000), dueAt: optDate }).parse(req.body);
  const c = await prisma.consultation.findUnique({ where: { id }, include: { lead: true } });
  if (!c) throw new HttpError(404, 'Consultation not found');
  const dueAt = toDate(b.dueAt) ?? new Date(Date.now() + 24 * 3600 * 1000);
  await prisma.$transaction(async (tx) => {
    await tx.consultation.update({ where: { id }, data: { status: 'NeedsInfo', missingInfo: b.missingInfo } });
    await tx.followUp.create({ data: { leadId: c.leadId, dueAt, owner: c.lead.assignedTo ?? actor(req), channel: 'phone', notes: `Get details: ${b.missingInfo}`, createdBy: actor(req) } });
    await syncNextFollowUp(c.leadId, tx);
    await logActivity(req, { leadId: c.leadId, entity: 'consultation', entityId: id, action: 'needs_info', summary: `More details requested: ${b.missingInfo}` }, tx);
  });
  res.json({ ok: true });
}

/* ------------------------------------------------------------------ */
/* Site visits                                                         */
/* ------------------------------------------------------------------ */

export const ROOM_NAME: Record<string, string> = {
  wardrobe: 'Wardrobes',
  kitchen: 'Kitchen',
  tv_unit: 'TV Unit',
  pooja_unit: 'Pooja Unit',
  bedroom: 'Bedroom',
  living_dining: 'Living / Dining',
  other: 'Other',
  custom: 'Custom',
};

const measure = z.number().min(0).max(100000).optional().nullable();
const roomBox = z.object({
  id: z.string().max(40),
  kind: z.enum(['overhead', 'loft', 'extra']),
  label: z.string().trim().max(60).default(''),
  width: measure,
  height: measure,
  depth: measure,
  notes: z.string().max(300).default(''),
});
const roomBody = z.object({
  id: z.string().optional(),
  roomType: z.string().max(40),
  name: z.string().trim().min(1).max(80),
  width: measure,
  height: measure,
  depth: measure,
  ceiling: measure,
  unit: z.enum(['ft', 'in', 'mm']).default('ft'),
  wallLengths: z.string().max(500).default(''),
  offsets: z.string().max(500).default(''),
  doors: z.string().max(500).default(''),
  windows: z.string().max(500).default(''),
  obstructions: z.string().max(500).default(''),
  notes: z.string().max(1000).default(''),
  boxes: z.array(roomBox).max(20).default([]),
});

const visitBody = z.object({
  scheduledAt: optDate,
  address: z.string().max(500).optional(),
  engineer: optStr(120),
  customerAvailability: z.string().max(300).optional(),
  status: z.enum(['NotScheduled', 'Scheduled', 'InProgress']).optional(),
  services: z.record(z.string(), z.string().max(1000)).optional(),
  verification: z.enum(['Pending', 'Verified', 'NeedsRevisit']).optional(),
  customerSignoff: optStr(120),
  engineerSignoff: optStr(120),
  revisitNeeded: z.boolean().optional(),
  notes: z.string().max(5000).optional(),
  rooms: z.array(roomBody).max(40).optional(),
});

const visitInclude = { rooms: { orderBy: { position: 'asc' } }, lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, propertyType: true, stage: true, outcome: true } } } satisfies Prisma.SiteVisitInclude;
const visitOut = (v: Prisma.SiteVisitGetPayload<{ include: typeof visitInclude }>) => ({ ...v, rooms: v.rooms.map(roomOut) });

export async function listSiteVisits(req: Request, res: Response) {
  const status = String(req.query.status ?? '');
  const list = await prisma.siteVisit.findMany({ where: status ? { status } : {}, include: visitInclude, orderBy: [{ scheduledAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }], take: 300 });
  res.json(list.map(visitOut));
}

export async function createSiteVisit(req: Request, res: Response) {
  const leadId = param(req, 'id');
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const b = visitBody.parse(req.body ?? {});
  const v = await prisma.siteVisit.create({
    data: {
      leadId,
      createdBy: actor(req),
      scheduledAt: toDate(b.scheduledAt) ?? null,
      address: b.address ?? [lead.community, lead.location].filter(Boolean).join(', '),
      engineer: b.engineer ?? null,
      customerAvailability: b.customerAvailability ?? '',
      status: b.scheduledAt ? 'Scheduled' : 'NotScheduled',
    },
    include: visitInclude,
  });
  await advanceStage(req, leadId, 'site_visit');
  await logActivity(req, { leadId, entity: 'site_visit', entityId: v.id, action: 'created', summary: 'Site visit created' });
  res.status(201).json(visitOut(v));
}

async function getVisit(id: string) {
  const v = await prisma.siteVisit.findUnique({ where: { id }, include: visitInclude });
  if (!v) throw new HttpError(404, 'Site visit not found');
  return v;
}

export async function siteVisit(req: Request, res: Response) {
  res.json(visitOut(await getVisit(param(req, 'id'))));
}

export async function updateSiteVisit(req: Request, res: Response) {
  const id = param(req, 'id');
  const before = await getVisit(id);
  const b = visitBody.parse(req.body);
  const { rooms, services, ...rest } = b;
  await prisma.$transaction(async (tx) => {
    await tx.siteVisit.update({ where: { id }, data: defined({ ...rest, scheduledAt: toDate(rest.scheduledAt), services: services ? json(services) : undefined }) as Prisma.SiteVisitUpdateInput });
    if (rooms) {
      const keep = rooms.map((r) => r.id).filter((x): x is string => !!x);
      await tx.roomMeasurement.deleteMany({ where: { siteVisitId: id, id: { notIn: keep } } });
      for (const [i, { id: rid, ...r }] of rooms.entries()) {
        const data = { ...r, boxes: json(r.boxes), position: i };
        if (rid && before.rooms.some((x) => x.id === rid)) await tx.roomMeasurement.update({ where: { id: rid }, data });
        else await tx.roomMeasurement.create({ data: { ...data, siteVisitId: id } });
      }
    }
    await logActivity(req, { leadId: before.leadId, entity: 'site_visit', entityId: id, action: 'updated', summary: rooms ? `Measurements saved (${rooms.length} room${rooms.length === 1 ? '' : 's'})` : 'Site visit details saved' }, tx);
  });
  res.json(visitOut(await getVisit(id)));
}

export async function startSiteVisit(req: Request, res: Response) {
  const id = param(req, 'id');
  const v = await getVisit(id);
  if (v.status === 'Submitted') throw new HttpError(409, 'These measurements were already submitted');
  await prisma.siteVisit.update({ where: { id }, data: { status: 'InProgress', startedAt: v.startedAt ?? new Date() } });
  await logActivity(req, { leadId: v.leadId, entity: 'site_visit', entityId: id, action: 'started', summary: 'Site visit started' });
  res.json(visitOut(await getVisit(id)));
}

const PHOTO_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

export async function uploadVisitPhoto(req: Request, res: Response) {
  const id = param(req, 'id');
  const v = await getVisit(id);
  const file = req.file;
  if (!file) throw new HttpError(400, 'Please choose a photo, sketch or floor plan');
  if (!PHOTO_TYPES.has(file.mimetype)) throw new HttpError(400, 'Photos can be JPG, PNG or WebP, and plans can be PDF');
  const kind = z.enum(['photo', 'sketch', 'floor_plan', 'video']).catch('photo').parse(req.body?.kind);
  const stored = await saveFile('site-visits', file.buffer, file.mimetype, v.lead.leadCode ?? 'visit');
  const photos = [...((v.photos as unknown[]) ?? []), { url: stored.url, name: file.originalname.slice(0, 120), kind, room: String(req.body?.room ?? '').slice(0, 80), at: new Date().toISOString(), by: actor(req) }];
  await prisma.siteVisit.update({ where: { id }, data: { photos: json(photos) } });
  await logActivity(req, { leadId: v.leadId, entity: 'site_visit', entityId: id, action: 'photo', summary: `${kind === 'floor_plan' ? 'Floor plan' : kind === 'sketch' ? 'Sketch' : 'Photo'} added` });
  res.status(201).json(visitOut(await getVisit(id)));
}

export async function submitSiteVisit(req: Request, res: Response) {
  const id = param(req, 'id');
  const v = await getVisit(id);
  const missing: string[] = [];
  if (!v.rooms.length) missing.push('At least one room');
  for (const r of v.rooms) if (r.width === null || r.height === null) missing.push(`Width and height for ${r.name}`);
  if (missing.length) return res.status(422).json({ error: `Please add: ${missing.join(', ')}`, missing });
  await prisma.$transaction(async (tx) => {
    await tx.siteVisit.update({ where: { id }, data: { status: 'Submitted', submittedAt: new Date(), startedAt: v.startedAt ?? new Date() } });
    await advanceStage(req, v.leadId, 'office_discussion', tx);
    await logActivity(req, { leadId: v.leadId, entity: 'site_visit', entityId: id, action: 'submitted', summary: `Measurements submitted for ${v.rooms.length} room${v.rooms.length === 1 ? '' : 's'}` }, tx);
  });
  res.json(visitOut(await getVisit(id)));
}

/* ------------------------------------------------------------------ */
/* Office discussion / Design Studio (no prices anywhere here)         */
/* ------------------------------------------------------------------ */

const designInclude = {
  rooms: { orderBy: { position: 'asc' } },
  codes: { orderBy: { generatedAt: 'desc' }, select: { id: true, code: true, status: true, generatedAt: true, generatedBy: true, designVersion: true } },
  siteVisit: { include: { rooms: { orderBy: { position: 'asc' } } } },
  lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, propertyType: true, phone: true, email: true, stage: true, outcome: true } },
} satisfies Prisma.DesignInclude;

type DesignFull = Prisma.DesignGetPayload<{ include: typeof designInclude }>;
const designOut = (d: DesignFull) => ({ ...d, locked: d.codes.length > 0, siteVisit: d.siteVisit ? { ...d.siteVisit, rooms: d.siteVisit.rooms.map(roomOut) } : null });

async function getDesign(id: string) {
  const d = await prisma.design.findUnique({ where: { id }, include: designInclude });
  if (!d) throw new HttpError(404, 'Design not found');
  return d;
}

export async function listDesigns(req: Request, res: Response) {
  const leadId = String(req.query.leadId ?? '');
  const list = await prisma.design.findMany({ where: leadId ? { leadId } : {}, include: designInclude, orderBy: [{ updatedAt: 'desc' }], take: 200 });
  res.json(list.map(designOut));
}

export async function design(req: Request, res: Response) {
  res.json(designOut(await getDesign(param(req, 'id'))));
}

const designBody = z.object({
  name: z.string().trim().max(120).optional(),
  meetingAt: optDate,
  meetingRoom: z.string().max(120).optional(),
  attendees: z.string().max(500).optional(),
  designer: optStr(120),
  discussionStatus: z.enum(['Pending', 'Scheduled', 'InProgress', 'Reviewed', 'ApprovalPending']).optional(),
  customerPreference: z.string().max(1000).optional(),
  requestedChanges: z.string().max(2000).optional(),
  approvalStatus: z.enum(['Pending', 'Approved', 'ChangesRequested']).optional(),
  nextAction: z.string().max(500).optional(),
  discussionNotes: z.string().max(10000).optional(),
  customerFeedback: z.string().max(5000).optional(),
});

/** New design version for a lead. `copyFrom` copies the rooms of an earlier version (codes are never copied). */
export async function createDesign(req: Request, res: Response) {
  const leadId = param(req, 'id');
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, include: { siteVisits: { orderBy: { createdAt: 'desc' }, include: { rooms: true } } } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const b = designBody.extend({ copyFrom: z.string().optional(), siteVisitId: z.string().optional() }).parse(req.body ?? {});
  const source = b.copyFrom ? await prisma.design.findFirst({ where: { id: b.copyFrom, leadId }, include: { rooms: true } }) : null;
  const visit = lead.siteVisits.find((v) => v.id === b.siteVisitId) ?? lead.siteVisits.find((v) => v.status === 'Submitted') ?? lead.siteVisits[0];
  const { copyFrom: _c, siteVisitId: _s, ...fields } = b;
  const d = await withUniqueRetry(async () => {
    const last = await prisma.design.findFirst({ where: { leadId }, orderBy: { version: 'desc' }, select: { version: true } });
    const version = (last?.version ?? 0) + 1;
    return prisma.design.create({
      data: {
        leadId,
        version,
        siteVisitId: visit?.id ?? null,
        createdBy: actor(req),
        designer: req.user?.name ?? null,
        ...(defined({ ...fields, meetingAt: toDate(fields.meetingAt) }) as object),
        name: fields.name || `Version ${version}`,
        ...(source
          ? {
              customerPreference: source.customerPreference,
              discussionNotes: source.discussionNotes,
              rooms: { create: source.rooms.map((r) => ({ position: r.position, roomType: r.roomType, name: r.name, configuration: json(r.configuration), dimensions: json(r.dimensions), renderUrls: json(r.renderUrls), projectId: r.projectId, notes: r.notes })) },
            }
          : {}),
      },
    });
  });
  await advanceStage(req, leadId, 'office_discussion');
  await logActivity(req, { leadId, entity: 'design', entityId: d.id, action: 'created', summary: source ? `Design version ${d.version} made from version ${source.version}` : `Design version ${d.version} started` });
  res.status(201).json(designOut(await getDesign(d.id)));
}

function assertEditable(d: DesignFull) {
  if (d.codes.length) throw new HttpError(409, `This version already has code ${d.codes[0].code} and can't change. Make a new version to change the design.`);
}

export async function updateDesign(req: Request, res: Response) {
  const id = param(req, 'id');
  const d = await getDesign(id);
  const b = designBody.parse(req.body);
  // Notes and the meeting record can still be written after the code; the design itself cannot.
  const onlyNotes = Object.keys(b).every((k) => ['discussionNotes', 'customerFeedback', 'nextAction', 'meetingAt', 'meetingRoom', 'attendees', 'discussionStatus', 'approvalStatus'].includes(k));
  if (!onlyNotes) assertEditable(d);
  await prisma.design.update({ where: { id }, data: defined({ ...b, meetingAt: toDate(b.meetingAt) }) as Prisma.DesignUpdateInput });
  const notes = Object.keys(b).length === 1 && b.discussionNotes !== undefined;
  await logActivity(req, { leadId: d.leadId, entity: 'design', entityId: id, action: notes ? 'notes' : 'updated', summary: notes ? 'Discussion notes saved' : `Design version ${d.version} saved as draft` });
  res.json(designOut(await getDesign(id)));
}

const designRoomBody = z.object({
  id: z.string().optional(),
  roomType: z.string().max(40),
  name: z.string().trim().min(1).max(80),
  configuration: z.record(z.string(), z.unknown()).default({}),
  dimensions: z.object({ width: measure, height: measure, depth: measure, unit: z.enum(['ft', 'in', 'mm']).default('ft'), measurementId: z.string().optional().nullable() }).partial().default({}),
  projectId: z.string().optional().nullable(),
  notes: z.string().max(2000).default(''),
});

/** Words that would put a price into Design Studio. Rejected so prices only ever live in quotations. */
const PRICE_KEYS = /price|rate|amount|cost|total|discount|₹|rupee|mrp/i;
function assertNoPrices(v: unknown, path = ''): void {
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (PRICE_KEYS.test(k)) throw new HttpError(400, `Design Studio can't hold prices (${path}${k}). Add prices in the Quotation module.`);
    assertNoPrices(x, `${path}${k}.`);
  }
}

/** "Add to Design": adds or replaces one room's configuration in the draft. */
export async function saveDesignRoom(req: Request, res: Response) {
  const id = param(req, 'id');
  const d = await getDesign(id);
  assertEditable(d);
  const { id: roomId, ...r } = designRoomBody.parse(req.body);
  assertNoPrices(r.configuration);
  const data = { ...r, configuration: json(r.configuration), dimensions: json(r.dimensions) };
  const existing = roomId ? d.rooms.find((x) => x.id === roomId) : undefined;
  if (existing) await prisma.designRoom.update({ where: { id: existing.id }, data });
  else await prisma.designRoom.create({ data: { ...data, designId: id, position: d.rooms.length } });
  await prisma.design.update({ where: { id }, data: { discussionStatus: d.discussionStatus === 'Pending' || d.discussionStatus === 'Scheduled' ? 'InProgress' : d.discussionStatus } });
  await logActivity(req, { leadId: d.leadId, entity: 'design', entityId: id, action: existing ? 'room_updated' : 'room_added', summary: `${existing ? 'Updated' : 'Added'} ${r.name} in design version ${d.version}` });
  res.json(designOut(await getDesign(id)));
}

export async function removeDesignRoom(req: Request, res: Response) {
  const id = param(req, 'id');
  const d = await getDesign(id);
  assertEditable(d);
  const room = d.rooms.find((x) => x.id === param(req, 'roomId'));
  if (!room) throw new HttpError(404, 'Room not found in this design');
  await prisma.designRoom.delete({ where: { id: room.id } });
  await logActivity(req, { leadId: d.leadId, entity: 'design', entityId: id, action: 'room_removed', summary: `Removed ${room.name} from design version ${d.version}` });
  res.json(designOut(await getDesign(id)));
}

export async function uploadDesignRender(req: Request, res: Response) {
  const id = param(req, 'id');
  const d = await getDesign(id);
  assertEditable(d);
  const file = req.file;
  if (!file) throw new HttpError(400, 'Please choose an image');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) throw new HttpError(400, 'Renders can be JPG, PNG or WebP');
  const room = d.rooms.find((x) => x.id === String(req.body?.roomId ?? ''));
  if (!room) throw new HttpError(400, 'Please add the room to the design first');
  const stored = await saveFile('renders', file.buffer, file.mimetype, `${d.lead.leadCode ?? 'design'}_v${d.version}`);
  const urls = [...((room.renderUrls as unknown[]) ?? []), { url: stored.url, name: file.originalname.slice(0, 120) }];
  await prisma.designRoom.update({ where: { id: room.id }, data: { renderUrls: json(urls) } });
  await logActivity(req, { leadId: d.leadId, entity: 'design', entityId: id, action: 'render', summary: `Render added to ${room.name}` });
  res.status(201).json(designOut(await getDesign(id)));
}

function designChecklist(d: DesignFull) {
  const measured = d.siteVisit?.status === 'Submitted' && d.siteVisit.rooms.some((r) => r.width !== null && r.height !== null);
  const sized = d.rooms.length > 0 && d.rooms.every((r) => {
    const dim = (r.dimensions ?? {}) as { width?: number | null; height?: number | null };
    return !!dim.width && !!dim.height;
  });
  return [
    { key: 'measurements', label: 'Site measurements submitted', ok: !!measured },
    { key: 'rooms', label: 'At least one room selected', ok: d.rooms.length > 0 },
    { key: 'configuration', label: 'Room configurations saved with sizes', ok: d.rooms.length > 0 && sized },
    { key: 'version', label: 'Design version named', ok: !!d.name.trim() },
  ];
}

export async function checkDesign(req: Request, res: Response) {
  const d = await getDesign(param(req, 'id'));
  const checks = designChecklist(d);
  res.json({ checks, ready: checks.every((c) => c.ok) && !d.codes.length, code: d.codes[0] ?? null });
}

/**
 * The one place a design code is made. Runs only on an explicit request,
 * holds a lock on the design so a double click cannot make two codes,
 * and stores a frozen copy of the design with the code.
 */
export async function generateCode(req: Request, res: Response) {
  const id = param(req, 'id');
  const pre = await getDesign(id);
  const checks = designChecklist(pre);
  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  if (missing.length) return res.status(422).json({ error: `Please finish: ${missing.join(', ')}`, missing });
  const code = await withUniqueRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
      const existing = await tx.designCode.findFirst({ where: { designId: id } });
      if (existing) throw new HttpError(409, `This version already has code ${existing.code}`);
      const d = await tx.design.findUniqueOrThrow({ where: { id }, include: { rooms: { orderBy: { position: 'asc' } }, siteVisit: { include: { rooms: { orderBy: { position: 'asc' } } } }, lead: true } });
      const snapshot = {
        customer: { name: d.lead.name, leadCode: d.lead.leadCode, location: d.lead.location, bhk: d.lead.bhk, propertyType: d.lead.propertyType },
        design: { version: d.version, name: d.name, designer: d.designer, customerPreference: d.customerPreference, requestedChanges: d.requestedChanges, discussionNotes: d.discussionNotes },
        siteVisit: d.siteVisit ? { id: d.siteVisit.id, submittedAt: d.siteVisit.submittedAt, rooms: d.siteVisit.rooms.map(roomOut) } : null,
        rooms: d.rooms.map((r) => ({ id: r.id, roomType: r.roomType, name: r.name, configuration: r.configuration, dimensions: r.dimensions, renderUrls: r.renderUrls, notes: r.notes })),
      };
      const made = await tx.designCode.create({ data: { code: await nextDesignCode(tx), designId: id, leadId: d.leadId, designVersion: d.version, snapshot: json(snapshot), generatedBy: actor(req) } });
      const older = await tx.designCode.updateMany({ where: { leadId: d.leadId, id: { not: made.id }, status: 'Generated' }, data: { status: 'Superseded' } });
      await tx.design.update({ where: { id }, data: { status: 'Locked', discussionStatus: d.discussionStatus === 'ApprovalPending' ? 'ApprovalPending' : 'Reviewed' } });
      await advanceStage(req, d.leadId, 'quotation', tx);
      await logActivity(req, { leadId: d.leadId, entity: 'design_code', entityId: made.id, action: 'generated', summary: `Design code ${made.code} generated for version ${d.version}${older.count ? ` (earlier code superseded)` : ''}` }, tx);
      return made;
    }),
  );
  res.status(201).json({ id: code.id, code: code.code, generatedAt: code.generatedAt, generatedBy: code.generatedBy, designVersion: code.designVersion, status: code.status });
}

/* ------------------------------------------------------------------ */
/* Design codes                                                        */
/* ------------------------------------------------------------------ */

export async function listCodes(req: Request, res: Response) {
  const q = String(req.query.q ?? '').trim();
  const leadId = String(req.query.leadId ?? '');
  const list = await prisma.designCode.findMany({
    where: {
      ...(leadId ? { leadId } : {}),
      ...(q ? { OR: [{ code: { contains: q, mode: 'insensitive' } }, { design: { lead: { name: { contains: q, mode: 'insensitive' } } } }, { design: { lead: { leadCode: { contains: q, mode: 'insensitive' } } } }] } : {}),
    },
    include: { design: { select: { id: true, name: true, version: true, lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true } } } }, _count: { select: { quotations: true } } },
    orderBy: { generatedAt: 'desc' },
    take: 200,
  });
  res.json(list);
}

export async function codeByValue(req: Request, res: Response) {
  const c = await prisma.designCode.findUnique({ where: { code: param(req, 'code').toUpperCase() }, include: { design: { select: { id: true, name: true, version: true, lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, phone: true, email: true } } } } } });
  if (!c) throw new HttpError(404, 'No design with this code');
  res.json(c);
}

/* ------------------------------------------------------------------ */
/* Quotations (the only module with prices)                            */
/* ------------------------------------------------------------------ */

const itemBody = z.object({
  room: z.string().max(80).default(''),
  description: z.string().max(500).default(''),
  size: z.string().max(80).default(''),
  material: z.string().max(120).default(''),
  hardware: z.string().max(200).default(''),
  finish: z.string().max(120).default(''),
  scope: z.string().max(300).default(''),
  quantity: z.number().min(0).max(100000).default(1),
  unit: z.string().max(20).default('sqft'),
  rate: z.number().min(0).max(100000000).default(0),
});

const quoteBody = z.object({
  items: z.array(itemBody).max(200).optional(),
  labour: z.number().min(0).optional(),
  installation: z.number().min(0).optional(),
  transport: z.number().min(0).optional(),
  discount: z.number().min(0).optional(),
  taxPercent: z.number().min(0).max(40).optional(),
  inclusions: z.string().max(5000).optional(),
  exclusions: z.string().max(5000).optional(),
  assumptions: z.string().max(5000).optional(),
  milestones: z.array(z.object({ label: z.string().max(120), percent: z.number().min(0).max(100) })).max(12).optional(),
  validUntil: optDate,
  deliveryTimeline: z.string().max(300).optional(),
});

type Item = z.infer<typeof itemBody> & { amount?: number };

/** Totals are always worked out here, never trusted from the screen. */
function totals(items: Item[], extra: { labour: number; installation: number; transport: number; discount: number; taxPercent: number }) {
  const priced = items.map((i) => ({ ...i, amount: money(i.quantity * i.rate) }));
  const subtotal = money(priced.reduce((s, i) => s + i.amount, 0) + extra.labour + extra.installation + extra.transport);
  const taxable = Math.max(0, subtotal - extra.discount);
  const tax = money((taxable * extra.taxPercent) / 100);
  return { items: priced, subtotal, tax, grandTotal: money(taxable + tax) };
}

const quoteInclude = { designCode: { include: { design: { select: { id: true, name: true, version: true, lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, phone: true, email: true, propertyType: true } } } } } } } satisfies Prisma.CodeQuotationInclude;

async function getQuote(id: string) {
  const q = await prisma.codeQuotation.findUnique({ where: { id }, include: quoteInclude });
  if (!q) throw new HttpError(404, 'Quotation not found');
  return q;
}

async function quoteWithVersions(id: string) {
  const q = await getQuote(id);
  const versions = await prisma.codeQuotation.findMany({ where: { number: q.number }, orderBy: { version: 'desc' }, select: { id: true, version: true, status: true, grandTotal: true, createdAt: true, sharedAt: true, createdBy: true } });
  return { ...quoteOut(q), designCode: q.designCode, versions: versions.map((v) => ({ ...v, grandTotal: num(v.grandTotal) })) };
}

export async function listQuotations(req: Request, res: Response) {
  const q = String(req.query.q ?? '').trim();
  const list = await prisma.codeQuotation.findMany({
    where: q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { designCode: { code: { contains: q, mode: 'insensitive' } } }, { designCode: { design: { lead: { name: { contains: q, mode: 'insensitive' } } } } }] } : {},
    include: quoteInclude,
    orderBy: [{ updatedAt: 'desc' }],
    take: 300,
  });
  // Show the newest version of each quotation in the list.
  const latest = new Map<string, (typeof list)[number]>();
  for (const x of list) if (!latest.has(x.number) || latest.get(x.number)!.version < x.version) latest.set(x.number, x);
  res.json([...latest.values()].map((x) => ({ ...quoteOut(x), designCode: x.designCode })));
}

export async function getQuotation(req: Request, res: Response) {
  res.json(await quoteWithVersions(param(req, 'id')));
}

/** New quotation from a generated design code, with one line per room ready for rates. */
export async function createQuotation(req: Request, res: Response) {
  const { code } = z.object({ code: z.string().trim().min(1, 'Please choose a design code') }).parse(req.body);
  const dc = await prisma.designCode.findUnique({ where: { code: code.toUpperCase() } });
  if (!dc) throw new HttpError(404, 'No design with this code');
  const snap = dc.snapshot as { rooms?: { name: string; roomType: string; configuration?: Record<string, unknown>; dimensions?: { width?: number; height?: number; depth?: number; unit?: string } }[] };
  const FT: Record<string, number> = { ft: 1, in: 1 / 12, mm: 1 / 304.8, cm: 1 / 30.48, m: 3.28084 };
  const items: Item[] = (snap.rooms ?? []).flatMap((r) => {
    const c = r.configuration ?? {};
    // A kitchen comes in as its own sections, each with its running feet, so each gets its own rate.
    if (r.roomType === 'kitchen') {
      const d = r.dimensions ?? {};
      const f = FT[d.unit ?? 'ft'] ?? 1;
      const rft = money((Number(d.width) || 0) * f);
      const acc = Array.isArray(c.accessories) ? (c.accessories as string[]) : [];
      const common = { material: String(c.material ?? ''), finish: String(c.finish ?? ''), hardware: [...acc.filter((x) => x !== 'Loft'), ...(c.handle ? [String(c.handle)] : [])].join(', '), scope: String(c.scope ?? ''), rate: 0 };
      const line = (description: string, quantity: number, unit: string, size: string): Item => ({ room: r.name, description, size, quantity, unit, ...common });
      const out: Item[] = [];
      const kind = [c.type, c.layout].filter(Boolean).join(', ');
      const size = rft ? `${rft} ft run` : '';
      if (c.base !== false) out.push(line(`Base cabinets${kind ? ` (${kind})` : ''}`, rft || 1, rft ? 'rft' : 'unit', size));
      if (c.middle !== false) out.push(line('Middle (wall) cabinets', rft || 1, rft ? 'rft' : 'unit', size));
      if (acc.includes('Loft')) out.push(line(`Loft cabinets${c.loftHeight ? `, ${c.loftHeight} ${d.unit ?? 'ft'} high` : ''}`, rft || 1, rft ? 'rft' : 'unit', size));
      const back = money((Number(c.backside) || 0) * f);
      if (back > 0) out.push(line('Backside storage', back, 'rft', `${back} ft run`));
      const pantry = Math.round(Number(c.pantry) || 0);
      if (pantry > 0) out.push(line('Pantry units', pantry, 'unit', ''));
      if (out.length) return out;
    }
    const d = r.dimensions ?? {};
    const w = Number(d.width) || 0;
    const loftOn = (r.roomType === 'wardrobe' || r.roomType === 'kitchen') && Array.isArray(c.accessories) && (c.accessories as string[]).includes('Loft');
    const loft = loftOn ? Number(c.loftHeight) || (d.unit === 'mm' ? 610 : d.unit === 'in' ? 24 : 2) : 0;
    // A wardrobe's area includes its loft on top.
    const h = (Number(d.height) || 0) + (r.roomType === 'wardrobe' ? loft : 0);
    return {
      room: r.name,
      description: [c.type, c.layout, c.doors ? `${c.doors} doors` : '', r.roomType === 'wardrobe' && c.shelves != null ? `${c.shelves} shelves, ${c.rods ?? 0} rods, ${c.drawers ?? 0} drawers` : '', c.corner && c.corner !== 'None' ? `${c.corner} corner` : '', loft ? `loft ${loft} ${d.unit ?? 'ft'}` : ''].filter(Boolean).join(', ') || r.name,
      size: [d.width, d.height, d.depth].filter((x) => x !== undefined && x !== null).join(' × ') + (d.unit ? ` ${d.unit}` : ''),
      material: String(c.material ?? ''),
      hardware: [...(Array.isArray(c.accessories) ? (c.accessories as string[]) : c.hardware ? [String(c.hardware)] : []), ...(c.profile ? [`${c.profile} profile`] : []), ...(c.handle ? [String(c.handle)] : [])].join(', '),
      finish: String(c.finish ?? ''),
      scope: String(c.scope ?? ''),
      quantity: d.unit === 'ft' && w && h ? money(w * h) : 1,
      unit: d.unit === 'ft' && w && h ? 'sqft' : 'unit',
      rate: 0,
    } as Item;
  });
  const t = totals(items, { labour: 0, installation: 0, transport: 0, discount: 0, taxPercent: 18 });
  const q = await withUniqueRetry(async () =>
    prisma.codeQuotation.create({
      data: {
        number: await nextQuotationNumber(),
        designCodeId: dc.id,
        leadId: dc.leadId,
        items: json(t.items),
        subtotal: t.subtotal,
        tax: t.tax,
        grandTotal: t.grandTotal,
        milestones: json([
          { label: 'Booking advance', percent: 10 },
          { label: 'Design sign-off', percent: 40 },
          { label: 'Material delivery', percent: 40 },
          { label: 'Handover', percent: 10 },
        ]),
        inclusions: 'Design, manufacturing, delivery and installation as listed.',
        exclusions: 'Civil, electrical and plumbing work unless listed. Appliances.',
        validUntil: new Date(Date.now() + 15 * 24 * 3600 * 1000),
        deliveryTimeline: '45 working days from design sign-off',
        createdBy: actor(req),
      },
    }),
  );
  await logActivity(req, { leadId: dc.leadId, entity: 'quotation', entityId: q.id, action: 'created', summary: `Quotation ${q.number} started from code ${dc.code}` });
  res.status(201).json(await quoteWithVersions(q.id));
}

export async function updateQuotation(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  if (!['Draft', 'Revised'].includes(q.status)) throw new HttpError(409, `This version is ${q.status}. Make a revision to change it.`);
  const b = quoteBody.parse(req.body);
  const extra = {
    labour: b.labour ?? num(q.labour)!,
    installation: b.installation ?? num(q.installation)!,
    transport: b.transport ?? num(q.transport)!,
    discount: b.discount ?? num(q.discount)!,
    taxPercent: b.taxPercent ?? num(q.taxPercent)!,
  };
  const t = totals(b.items ?? ((q.items as Item[]) ?? []), extra);
  await prisma.codeQuotation.update({
    where: { id },
    data: {
      ...(defined({ inclusions: b.inclusions, exclusions: b.exclusions, assumptions: b.assumptions, deliveryTimeline: b.deliveryTimeline, validUntil: toDate(b.validUntil), milestones: b.milestones ? json(b.milestones) : undefined }) as object),
      ...extra,
      items: json(t.items),
      subtotal: t.subtotal,
      tax: t.tax,
      grandTotal: t.grandTotal,
    },
  });
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: 'updated', summary: `Quotation ${q.number} v${q.version} saved`, before: { grandTotal: num(q.grandTotal) }, after: { grandTotal: t.grandTotal } });
  res.json(await quoteWithVersions(id));
}

export async function shareQuotation(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  if (!['Draft', 'Revised', 'Shared'].includes(q.status)) throw new HttpError(409, `This version is already ${q.status}`);
  if (!(q.items as Item[]).some((i) => i.rate > 0)) return res.status(422).json({ error: 'Please add rates before sharing', missing: ['Rates for the line items'] });
  await prisma.$transaction(async (tx) => {
    await tx.codeQuotation.update({ where: { id }, data: { status: 'Shared', sharedAt: new Date() } });
    await advanceStage(req, q.leadId, 'follow_up', tx);
    await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: 'shared', summary: `Quotation ${q.number} v${q.version} shared with the customer` }, tx);
  });
  res.json(await quoteWithVersions(id));
}

/** A revision copies the version into a new one; the earlier version is kept as it was. */
export async function reviseQuotation(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  const latest = await prisma.codeQuotation.findFirst({ where: { number: q.number }, orderBy: { version: 'desc' } });
  if (latest && latest.id !== id) throw new HttpError(409, `Version ${latest.version} is newer. Revise that one.`);
  const { id: _id, createdAt: _c, updatedAt: _u, designCode: _d, sharedAt: _s, ...copy } = q;
  const made = await prisma.codeQuotation.create({ data: { ...copy, items: json(copy.items), milestones: json(copy.milestones), version: q.version + 1, status: 'Revised', createdBy: actor(req) } });
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: made.id, action: 'revised', summary: `Quotation ${q.number} revised to v${made.version} (v${q.version} kept)` });
  res.status(201).json(await quoteWithVersions(made.id));
}

export async function setQuotationStatus(req: Request, res: Response) {
  const id = param(req, 'id');
  const { status } = z.object({ status: z.enum(['Accepted', 'Rejected']) }).parse(req.body);
  const q = await getQuote(id);
  if (q.status !== 'Shared') throw new HttpError(409, 'Only a shared quotation can be accepted or rejected');
  await prisma.codeQuotation.update({ where: { id }, data: { status } });
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: status.toLowerCase(), summary: `Customer ${status.toLowerCase()} quotation ${q.number} v${q.version}` });
  res.json(await quoteWithVersions(id));
}

/** Stores the branded PDF made on the screen and records it in the history. */
export async function uploadQuotationPdf(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  const file = req.file;
  if (!file || file.mimetype !== 'application/pdf') throw new HttpError(400, 'Please send the quotation PDF');
  const stored = await saveFile('quotations', file.buffer, 'application/pdf', `${q.number}_v${q.version}`);
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: 'pdf', summary: `PDF made for ${q.number} v${q.version}`, after: { url: stored.url } });
  res.json({ url: stored.url });
}

/* ------------------------------------------------------------------ */
/* Follow-ups                                                          */
/* ------------------------------------------------------------------ */

async function syncNextFollowUp(leadId: string, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  const next = await tx.followUp.findFirst({ where: { leadId, status: { not: 'Completed' } }, orderBy: { dueAt: 'asc' } });
  await tx.lead.update({ where: { id: leadId }, data: { nextFollowUpAt: next?.dueAt ?? null, followUpReason: next ? 'scheduled' : null } });
}

const followBody = z.object({
  dueAt: z.string().datetime({ offset: true }),
  owner: optStr(120),
  channel: z.enum(['phone', 'whatsapp', 'email', 'meeting']).default('phone'),
  notes: z.string().max(2000).default(''),
  priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
  escalationOwner: optStr(120),
});

export async function listFollowUps(req: Request, res: Response) {
  const view = String(req.query.view ?? 'open');
  const where: Prisma.FollowUpWhereInput = view === 'all' ? {} : view === 'done' ? { status: 'Completed' } : { status: { not: 'Completed' } };
  const list = await prisma.followUp.findMany({
    where,
    include: { lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, phone: true, stage: true, outcome: true, assignedTo: true } } },
    orderBy: { dueAt: view === 'done' ? 'desc' : 'asc' },
    take: 400,
  });
  res.json(list);
}

export async function createFollowUp(req: Request, res: Response) {
  const leadId = param(req, 'id');
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const b = followBody.parse(req.body);
  const f = await prisma.followUp.create({ data: { ...b, dueAt: new Date(b.dueAt), leadId, owner: b.owner ?? lead.assignedTo ?? actor(req), createdBy: actor(req) } });
  await syncNextFollowUp(leadId);
  await logActivity(req, { leadId, entity: 'follow_up', entityId: f.id, action: 'scheduled', summary: `Follow-up by ${f.channel} scheduled for ${ist(f.dueAt)}` });
  res.status(201).json(f);
}

const followPatch = z.object({
  status: z.enum(['Due', 'Completed', 'Reschedule']).optional(),
  outcome: z.enum(['no_answer', 'interested', 'callback', 'visit_requested', 'quotation_discussion', 'negotiation']).optional().nullable(),
  notes: z.string().max(2000).optional(),
  objections: z.string().max(1000).optional(),
  competitor: z.string().max(200).optional(),
  requestedChanges: z.string().max(1000).optional(),
  decisionTimeline: z.string().max(200).optional(),
  dueAt: z.string().datetime({ offset: true }).optional(),
  owner: optStr(120),
  channel: z.enum(['phone', 'whatsapp', 'email', 'meeting']).optional(),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
  escalationOwner: optStr(120),
  /** When logging the activity: book the next follow-up at the same time. */
  next: followBody.partial({ channel: true, notes: true, priority: true }).optional(),
});

const ist = (d: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
const OUTCOME_LABEL: Record<string, string> = { no_answer: 'No answer', interested: 'Interested', callback: 'Callback requested', visit_requested: 'Visit requested', quotation_discussion: 'Quotation discussion', negotiation: 'Negotiation' };

/** "Log Activity": records how the follow-up went and, if asked, books the next one. */
export async function updateFollowUp(req: Request, res: Response) {
  const id = param(req, 'id');
  const before = await prisma.followUp.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, 'Follow-up not found');
  const { next, ...b } = followPatch.parse(req.body);
  const status = b.status ?? (b.outcome ? 'Completed' : undefined);
  const f = await prisma.followUp.update({
    where: { id },
    data: defined({ ...b, status, dueAt: b.dueAt ? new Date(b.dueAt) : undefined, completedAt: status === 'Completed' ? new Date() : status ? null : undefined }) as Prisma.FollowUpUpdateInput,
  });
  if (b.outcome || status === 'Completed') {
    await prisma.lead.update({ where: { id: f.leadId }, data: { lastContactedAt: new Date() } });
  }
  if (next?.dueAt) {
    await prisma.followUp.create({ data: { leadId: f.leadId, dueAt: new Date(next.dueAt), owner: next.owner ?? f.owner, channel: next.channel ?? f.channel, notes: next.notes ?? '', priority: next.priority ?? f.priority, escalationOwner: next.escalationOwner ?? f.escalationOwner, createdBy: actor(req) } });
  }
  await syncNextFollowUp(f.leadId);
  const what = b.outcome ? `Follow-up logged: ${OUTCOME_LABEL[b.outcome]}` : status === 'Reschedule' ? 'Follow-up rescheduled' : status === 'Completed' ? 'Follow-up completed' : 'Follow-up updated';
  await logActivity(req, { leadId: f.leadId, entity: 'follow_up', entityId: id, action: b.outcome ? 'logged' : 'updated', summary: next?.dueAt ? `${what}; next on ${ist(new Date(next.dueAt))}` : what, before: { status: before.status }, after: { status: f.status, outcome: f.outcome } });
  res.json(f);
}

/* ------------------------------------------------------------------ */
/* Dashboard, history and search                                       */
/* ------------------------------------------------------------------ */

export async function activity(req: Request, res: Response) {
  const leadId = String(req.query.leadId ?? '');
  const list = await prisma.activityLog.findMany({ where: leadId ? { leadId } : {}, include: { lead: { select: { id: true, name: true, leadCode: true } } }, orderBy: { createdAt: 'desc' }, take: Math.min(200, Number(req.query.take) || 50) });
  res.json(list);
}

/** Start and end of today in India time. */
function indiaToday() {
  const offset = 330 * 60 * 1000;
  const now = new Date(Date.now() + offset);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - offset);
  return { start, end: new Date(start.getTime() + 24 * 3600 * 1000) };
}

export async function summary(_req: Request, res: Response) {
  await fillMissingLeadCodes();
  const { start, end } = indiaToday();
  const [byStage, byOutcome, bySource, dueToday, overdue, consultsToday, visitsToday, recent, codesMade, quotesShared] = await Promise.all([
    prisma.lead.groupBy({ by: ['stage'], where: { outcome: 'open' }, _count: { _all: true } }),
    prisma.lead.groupBy({ by: ['outcome'], _count: { _all: true } }),
    prisma.lead.groupBy({ by: ['source'], _count: { _all: true } }),
    prisma.followUp.findMany({ where: { status: { not: 'Completed' }, dueAt: { gte: start, lt: end } }, include: { lead: { select: { id: true, name: true, leadCode: true } } }, orderBy: { dueAt: 'asc' } }),
    prisma.followUp.findMany({ where: { status: { not: 'Completed' }, dueAt: { lt: start } }, include: { lead: { select: { id: true, name: true, leadCode: true } } }, orderBy: { dueAt: 'asc' }, take: 30 }),
    prisma.consultation.findMany({ where: { scheduledAt: { gte: start, lt: end } }, include: { lead: { select: { id: true, name: true, leadCode: true } } }, orderBy: { scheduledAt: 'asc' } }),
    prisma.siteVisit.findMany({ where: { scheduledAt: { gte: start, lt: end } }, include: { lead: { select: { id: true, name: true, leadCode: true } } }, orderBy: { scheduledAt: 'asc' } }),
    prisma.activityLog.findMany({ include: { lead: { select: { id: true, name: true, leadCode: true } } }, orderBy: { createdAt: 'desc' }, take: 15 }),
    prisma.designCode.count(),
    prisma.codeQuotation.count({ where: { sharedAt: { not: null } } }),
  ]);
  const outcome = Object.fromEntries(byOutcome.map((o) => [o.outcome, o._count._all])) as Record<string, number>;
  const total = byOutcome.reduce((s, o) => s + o._count._all, 0);
  const won = outcome.won ?? 0;
  const lost = outcome.lost ?? 0;
  res.json({
    funnel: STAGES.map((s) => ({ stage: s, label: STAGE_LABEL[s], count: byStage.find((x) => x.stage === s)?._count._all ?? 0 })),
    total,
    open: outcome.open ?? 0,
    won,
    lost,
    onHold: outcome.on_hold ?? 0,
    conversion: won + lost ? Math.round((won / (won + lost)) * 1000) / 10 : 0,
    sources: Object.fromEntries(bySource.map((s) => [s.source, s._count._all])),
    codesMade,
    quotesShared,
    dueToday,
    overdue,
    consultsToday,
    visitsToday,
    recent,
  });
}

export async function search(req: Request, res: Response) {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return res.json({ leads: [], codes: [], quotations: [] });
  const digits = q.replace(/\D/g, '');
  const [leads, codes, quotations] = await Promise.all([
    prisma.lead.findMany({ where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { leadCode: { contains: q, mode: 'insensitive' } }, ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []), { location: { contains: q, mode: 'insensitive' } }] }, select: { id: true, name: true, leadCode: true, location: true, stage: true, outcome: true }, take: 8 }),
    prisma.designCode.findMany({ where: { code: { contains: q, mode: 'insensitive' } }, select: { id: true, code: true, leadId: true, status: true }, take: 5 }),
    prisma.codeQuotation.findMany({ where: { number: { contains: q, mode: 'insensitive' } }, select: { id: true, number: true, version: true, status: true }, orderBy: { version: 'desc' }, take: 5 }),
  ]);
  res.json({ leads, codes, quotations });
}
