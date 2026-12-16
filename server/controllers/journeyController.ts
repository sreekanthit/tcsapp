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
import { normalizePhone } from '../calling/util.js';
import {
  STAGES,
  STAGE_LABEL,
  advanceStage,
  fillMissingLeadCodes,
  logActivity,
  missingForStage,
  nextDesignCode,
  nextLeadCode,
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
  designs: { select: { version: true, discussionStatus: true, codes: { select: { status: true, code: true, quotations: { where: { deletedAt: null }, select: { status: true, createdAt: true, grandTotal: true } } } } } },
  followUps: { select: { status: true, createdAt: true, dueAt: true } },
} satisfies Prisma.LeadInclude;

/** Rough lead value from the budget the customer gave, used until a quotation exists. */
const BUDGET_VALUE: Record<string, number> = { below_5L: 300000, '5_10L': 750000, '10_15L': 1250000, '15_20L': 1750000, above_20L: 2500000 };

const fullInclude = {
  consultations: { orderBy: { createdAt: 'desc' } },
  siteVisits: { orderBy: { createdAt: 'desc' }, include: { rooms: { orderBy: { position: 'asc' } } } },
  designs: {
    orderBy: { version: 'desc' },
    include: { rooms: { orderBy: { position: 'asc' } }, codes: { orderBy: { generatedAt: 'desc' }, include: { quotations: { where: { deletedAt: null }, orderBy: [{ number: 'asc' }, { version: 'desc' }] } } } },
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


function leadOut(l: FullLead, extra: Prisma.CodeQuotationGetPayload<object>[] = []) {
  return {
    ...l,
    pill: stagePill(l),
    statuses: stageStatuses(l),
    siteVisits: l.siteVisits.map((v) => ({ ...v, rooms: v.rooms.map(roomOut) })),
    // Design data goes out without the quotations: Design Studio never sees prices.
    designs: l.designs.map((d) => ({ ...d, codes: d.codes.map(({ quotations, ...c }) => ({ ...c, quotationCount: quotations.length })) })),
    quotations: [
      ...l.designs.flatMap((d) => d.codes.flatMap((c) => c.quotations.filter((q) => !q.deletedAt).map((q) => ({ ...quoteOut(q), code: c.code })))),
      // Quotations typed in without a design code
      ...extra.map((q) => ({ ...quoteOut(q), code: '' })),
    ],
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
  const typedIn = await prisma.codeQuotation.findMany({ where: { leadId: lead.id, designCodeId: null, deletedAt: null }, orderBy: [{ number: 'asc' }, { version: 'desc' }] });
  res.json(leadOut(lead, typedIn));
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

const num0 = (v: unknown) => num(v) ?? 0;

const itemBody = z.object({
  room: z.string().max(80).default(''),
  /** Short item name, such as "Wardrobe" or "TV unit" */
  name: z.string().max(160).default(''),
  description: z.string().max(500).default(''),
  size: z.string().max(80).default(''),
  material: z.string().max(120).default(''),
  hardware: z.string().max(200).default(''),
  finish: z.string().max(120).default(''),
  scope: z.string().max(300).default(''),
  length: z.number().min(0).max(100000).nullable().optional(),
  width: z.number().min(0).max(100000).nullable().optional(),
  height: z.number().min(0).max(100000).nullable().optional(),
  quantity: z.number().min(0).max(100000).default(1),
  unit: z.string().max(20).default('sqft'),
  rate: z.number().min(0).max(100000000).default(0),
});

const PROJECT_TYPES = ['full_home', 'kitchen', 'wardrobe', 'custom'] as const;
const OPEN_STATUSES = ['Sent', 'Viewed', 'Negotiation'];
const packageBody = z.object({ name: z.string().max(60), materials: z.string().max(2000).default(''), work: z.string().max(2000).default(''), services: z.string().max(2000).default(''), price: z.number().min(0).max(1000000000).default(0) });
const str = (max: number) => z.string().trim().max(max).optional();

const quoteBody = z.object({
  items: z.array(itemBody).max(300).optional(),
  labour: z.number().min(0).optional(),
  installation: z.number().min(0).optional(),
  transport: z.number().min(0).optional(),
  discount: z.number().min(0).optional(),
  taxPercent: z.number().min(0).max(40).optional(),
  gstMode: z.enum(['exclusive', 'inclusive']).optional(),
  inclusions: z.string().max(5000).optional(),
  exclusions: z.string().max(5000).optional(),
  assumptions: z.string().max(5000).optional(),
  milestones: z.array(z.object({ label: z.string().max(120), percent: z.number().min(0).max(100) })).max(12).optional(),
  validUntil: optDate,
  deliveryTimeline: z.string().max(300).optional(),
  customerName: str(160),
  customerPhone: str(20),
  customerEmail: str(160),
  projectName: str(160),
  projectLocation: str(200),
  projectType: z.enum(PROJECT_TYPES).optional(),
  bhk: str(20),
  materials: z.record(z.unknown()).optional(),
  packages: z.array(packageBody).max(3).optional(),
});

type Item = z.infer<typeof itemBody> & { amount?: number };
type Extra = { labour: number; installation: number; transport: number; discount: number; taxPercent: number; gstMode?: string };

/** Totals are always worked out here, never trusted from the screen. Inclusive GST means the rates already hold the tax. */
function totals(items: Item[], extra: Extra) {
  const priced = items.map((i) => ({ ...i, amount: money(i.quantity * i.rate) }));
  const subtotal = money(priced.reduce((s, i) => s + i.amount, 0) + extra.labour + extra.installation + extra.transport);
  const taxable = Math.max(0, subtotal - extra.discount);
  if (extra.gstMode === 'inclusive') {
    const tax = money((taxable * extra.taxPercent) / (100 + extra.taxPercent));
    return { items: priced, subtotal, tax, grandTotal: money(taxable) };
  }
  const tax = money((taxable * extra.taxPercent) / 100);
  return { items: priced, subtotal, tax, grandTotal: money(taxable + tax) };
}

const quoteInclude = { designCode: { include: { design: { select: { id: true, name: true, version: true, lead: { select: { id: true, name: true, leadCode: true, location: true, bhk: true, phone: true, email: true, propertyType: true } } } } } } } satisfies Prisma.CodeQuotationInclude;
type QuoteRow = Prisma.CodeQuotationGetPayload<{ include: typeof quoteInclude }>;

/** A sent quotation past its valid-until date reads as Expired. */
function effectiveStatus(q: { status: string; validUntil: Date | null }) {
  if (OPEN_STATUSES.includes(q.status) && q.validUntil && q.validUntil.getTime() < Date.now() - 24 * 3600 * 1000) return 'Expired';
  return q.status;
}

function quoteOut<T extends Prisma.CodeQuotationGetPayload<object>>(q: T) {
  return {
    ...q,
    status: effectiveStatus(q),
    storedStatus: q.status,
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

async function getQuote(id: string) {
  const q = await prisma.codeQuotation.findUnique({ where: { id }, include: quoteInclude });
  if (!q || q.deletedAt) throw new HttpError(404, 'Quotation not found');
  return q;
}

async function quoteWithVersions(id: string) {
  const q = await getQuote(id);
  const versions = await prisma.codeQuotation.findMany({ where: { number: q.number }, orderBy: { version: 'desc' }, select: { id: true, version: true, status: true, validUntil: true, grandTotal: true, createdAt: true, sharedAt: true, approvedAt: true, createdBy: true } });
  return { ...quoteOut(q), versions: versions.map((v) => ({ ...v, status: effectiveStatus(v), grandTotal: num(v.grandTotal) })) };
}

/** The newest version of each quotation, leaving out deleted ones. */
async function latestQuotes(where: Prisma.CodeQuotationWhereInput = {}, take = 1000) {
  const list = await prisma.codeQuotation.findMany({ where: { deletedAt: null, ...where }, include: quoteInclude, orderBy: [{ updatedAt: 'desc' }], take });
  const latest = new Map<string, QuoteRow>();
  for (const x of list) if (!latest.has(x.number) || latest.get(x.number)!.version < x.version) latest.set(x.number, x);
  return [...latest.values()].map(quoteOut);
}

export async function listQuotations(req: Request, res: Response) {
  const f = z
    .object({ q: z.string().trim().max(120).optional(), status: z.string().max(20).optional(), from: z.string().max(40).optional(), to: z.string().max(40).optional(), projectType: z.string().max(20).optional(), leadId: z.string().max(40).optional() })
    .parse(req.query);
  const q = f.q ?? '';
  const where: Prisma.CodeQuotationWhereInput = {
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: 'insensitive' } },
            { customerName: { contains: q, mode: 'insensitive' } },
            { customerPhone: { contains: q.replace(/\D/g, '') || q } },
            { projectName: { contains: q, mode: 'insensitive' } },
            { projectLocation: { contains: q, mode: 'insensitive' } },
            { designCode: { code: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...(f.projectType && f.projectType !== 'all' ? { projectType: f.projectType } : {}),
    ...(f.leadId ? { leadId: f.leadId } : {}),
    ...(f.from || f.to ? { createdAt: { ...(f.from ? { gte: new Date(f.from) } : {}), ...(f.to ? { lte: new Date(new Date(f.to).getTime() + 24 * 3600 * 1000 - 1) } : {}) } } : {}),
  };
  let rows = await latestQuotes(where, 600);
  if (f.status && f.status !== 'all') rows = rows.filter((r) => (f.status === 'Sent' ? OPEN_STATUSES.includes(r.status) : r.status === f.status));
  res.json(rows);
}

/** Everything the quotations dashboard shows, worked out from the saved quotations. */
export async function quotationOverview(_req: Request, res: Response) {
  const rows = await latestQuotes({}, 3000);
  const by = (s: string) => rows.filter((r) => r.status === s);
  const value = (a: typeof rows) => money(a.reduce((s, r) => s + (r.grandTotal ?? 0), 0));
  const open = rows.filter((r) => OPEN_STATUSES.includes(r.status));
  const pick = (r: (typeof rows)[number]) => ({ id: r.id, number: r.number, version: r.version, status: r.status, customerName: r.customerName, customerPhone: r.customerPhone, projectName: r.projectName, projectType: r.projectType, grandTotal: r.grandTotal, createdAt: r.createdAt, updatedAt: r.updatedAt, sharedAt: r.sharedAt, approvedAt: r.approvedAt, nextFollowUpAt: r.nextFollowUpAt, lastFollowUpAt: r.lastFollowUpAt });
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const inMonth = (d: Date | null) => !!d && d >= start && d < end;
    const made = rows.filter((r) => inMonth(r.createdAt));
    const won = rows.filter((r) => r.status === 'Approved' && inMonth(r.approvedAt ?? r.updatedAt));
    return { month: start.toISOString().slice(0, 7), created: made.length, createdValue: value(made), approved: won.length, approvedValue: value(won) };
  });
  res.json({
    counts: { total: rows.length, Draft: by('Draft').length, Sent: open.length, Viewed: by('Viewed').length, Negotiation: by('Negotiation').length, Approved: by('Approved').length, Rejected: by('Rejected').length, Expired: by('Expired').length },
    values: { open: value(open), approved: value(by('Approved')), total: value(rows) },
    recent: rows.slice(0, 6).map(pick),
    pending: [...open].sort((a, b) => +(a.sharedAt ?? a.updatedAt) - +(b.sharedAt ?? b.updatedAt)).slice(0, 6).map(pick),
    approved: by('Approved').sort((a, b) => +(b.approvedAt ?? b.updatedAt) - +(a.approvedAt ?? a.updatedAt)).slice(0, 5).map(pick),
    followUps: rows
      .filter((r) => r.nextFollowUpAt && !['Approved', 'Rejected', 'Draft'].includes(r.status))
      .sort((a, b) => +a.nextFollowUpAt! - +b.nextFollowUpAt!)
      .slice(0, 8)
      .map(pick),
    months,
  });
}

export async function getQuotation(req: Request, res: Response) {
  res.json(await quoteWithVersions(param(req, 'id')));
}

const DEFAULT_TERMS = {
  milestones: [
    { label: 'Booking advance', percent: 10 },
    { label: 'Design sign-off', percent: 40 },
    { label: 'Material delivery', percent: 40 },
    { label: 'Handover', percent: 10 },
  ],
  inclusions: 'Design, manufacturing, delivery and installation as listed.',
  exclusions: 'Civil, electrical and plumbing work unless listed. Appliances.',
  deliveryTimeline: '45 working days from design sign-off',
};

/** Lines for a quotation made from a generated design code, one per room ready for rates. */
function itemsFromCode(snapshot: unknown): Item[] {
  const snap = snapshot as { rooms?: { name: string; roomType: string; configuration?: Record<string, unknown>; dimensions?: { width?: number; height?: number; depth?: number; unit?: string } }[] };
  const FT: Record<string, number> = { ft: 1, in: 1 / 12, mm: 1 / 304.8, cm: 1 / 30.48, m: 3.28084 };
  return (snap.rooms ?? []).flatMap((r) => {
    const c = r.configuration ?? {};
    const base = { name: '', length: null, width: null, height: null };
    // A kitchen comes in as its own sections, each with its running feet, so each gets its own rate.
    if (r.roomType === 'kitchen') {
      const d = r.dimensions ?? {};
      const f = FT[d.unit ?? 'ft'] ?? 1;
      const rft = money((Number(d.width) || 0) * f);
      const acc = Array.isArray(c.accessories) ? (c.accessories as string[]) : [];
      const common = { material: String(c.material ?? ''), finish: String(c.finish ?? ''), hardware: [...acc.filter((x) => x !== 'Loft'), ...(c.handle ? [String(c.handle)] : [])].join(', '), scope: String(c.scope ?? ''), rate: 0 };
      const line = (name: string, description: string, quantity: number, unit: string, size: string): Item => ({ ...base, room: r.name, name, description, size, quantity, unit, ...common, length: unit === 'rft' ? quantity : null });
      const out: Item[] = [];
      const kind = [c.type, c.layout].filter(Boolean).join(', ');
      const size = rft ? `${rft} ft run` : '';
      if (c.base !== false) out.push(line('Base cabinets', `Base cabinets${kind ? ` (${kind})` : ''}`, rft || 1, rft ? 'rft' : 'unit', size));
      if (c.middle !== false) out.push(line('Middle (wall) cabinets', 'Middle (wall) cabinets', rft || 1, rft ? 'rft' : 'unit', size));
      if (acc.includes('Loft')) out.push(line('Loft cabinets', `Loft cabinets${c.loftHeight ? `, ${c.loftHeight} ${d.unit ?? 'ft'} high` : ''}`, rft || 1, rft ? 'rft' : 'unit', size));
      const back = money((Number(c.backside) || 0) * f);
      if (back > 0) out.push(line('Backside storage', 'Backside storage', back, 'rft', `${back} ft run`));
      const pantry = Math.round(Number(c.pantry) || 0);
      if (pantry > 0) out.push(line('Pantry units', 'Pantry units', pantry, 'unit', ''));
      if (out.length) return out;
    }
    const d = r.dimensions ?? {};
    const w = Number(d.width) || 0;
    const loftOn = (r.roomType === 'wardrobe' || r.roomType === 'kitchen') && Array.isArray(c.accessories) && (c.accessories as string[]).includes('Loft');
    const loft = loftOn ? Number(c.loftHeight) || (d.unit === 'mm' ? 610 : d.unit === 'in' ? 24 : 2) : 0;
    // A wardrobe's area includes its loft on top.
    const h = (Number(d.height) || 0) + (r.roomType === 'wardrobe' ? loft : 0);
    const ft = d.unit === 'ft' && w && h;
    return {
      ...base,
      room: r.name,
      name: r.roomType ? r.roomType.replace(/_/g, ' ').replace(/^\w/, (x) => x.toUpperCase()) : r.name,
      description: [c.type, c.layout, c.doors ? `${c.doors} doors` : '', r.roomType === 'wardrobe' && c.shelves != null ? `${c.shelves} shelves, ${c.rods ?? 0} rods, ${c.drawers ?? 0} drawers` : '', c.corner && c.corner !== 'None' ? `${c.corner} corner` : '', loft ? `loft ${loft} ${d.unit ?? 'ft'}` : ''].filter(Boolean).join(', ') || r.name,
      size: [d.width, d.height, d.depth].filter((x) => x !== undefined && x !== null).join(' × ') + (d.unit ? ` ${d.unit}` : ''),
      material: String(c.material ?? ''),
      hardware: [...(Array.isArray(c.accessories) ? (c.accessories as string[]) : c.hardware ? [String(c.hardware)] : []), ...(c.profile ? [`${c.profile} profile`] : []), ...(c.handle ? [String(c.handle)] : [])].join(', '),
      finish: String(c.finish ?? ''),
      scope: String(c.scope ?? ''),
      length: ft ? w : null,
      height: ft ? h : null,
      quantity: ft ? money(w * h) : 1,
      unit: ft ? 'sqft' : 'unit',
      rate: 0,
    } as Item;
  });
}

const manualBody = z.object({
  customer: z.object({
    leadId: z.string().max(40).optional(),
    customerId: z.string().max(40).optional(),
    name: z.string().trim().min(1, 'Please enter the customer name').max(160),
    phone: z.string().trim().max(20).default(''),
    email: z.string().trim().max(160).default(''),
  }),
  projectName: z.string().trim().max(160).default(''),
  projectLocation: z.string().trim().max(200).default(''),
  projectType: z.enum(PROJECT_TYPES).default('custom'),
  bhk: z.string().trim().max(20).default(''),
  gstMode: z.enum(['exclusive', 'inclusive']).default('exclusive'),
  taxPercent: z.number().min(0).max(40).default(18),
  items: z.array(itemBody).max(300).default([]),
});

/** Finds the lead for a customer typed in a quotation, or makes one, so every quotation stays on a customer's record. */
async function leadFor(c: z.infer<typeof manualBody>['customer'], extra: { location?: string; bhk?: string } = {}) {
  if (c.leadId) {
    const l = await prisma.lead.findUnique({ where: { id: c.leadId } });
    if (l) return l;
  }
  if (c.customerId) {
    const l = await prisma.lead.findUnique({ where: { customerId: c.customerId } });
    if (l) return l;
  }
  const phone = normalizePhone(c.phone);
  if (!phone) throw new HttpError(400, 'Please enter a valid 10 digit mobile number');
  const byPhone = await prisma.lead.findUnique({ where: { phone } });
  if (byPhone) return c.customerId && !byPhone.customerId ? prisma.lead.update({ where: { id: byPhone.id }, data: { customerId: c.customerId } }) : byPhone;
  return withUniqueRetry(async () => prisma.lead.create({ data: { name: c.name, phone, email: c.email || null, location: extra.location || null, bhk: extra.bhk || null, source: c.customerId ? 'customer' : 'manual', customerId: c.customerId ?? null, leadCode: await nextLeadCode() } }));
}

/** A new quotation: from a generated design code, or typed in (new, quick or from a template). */
export async function createQuotation(req: Request, res: Response) {
  if (req.body && typeof req.body.code === 'string') {
    const { code } = z.object({ code: z.string().trim().min(1, 'Please choose a design code') }).parse(req.body);
    const dc = await prisma.designCode.findUnique({ where: { code: code.toUpperCase() }, include: { design: { select: { name: true } } } });
    if (!dc) throw new HttpError(404, 'No design with this code');
    const lead = await prisma.lead.findUnique({ where: { id: dc.leadId } });
    const items = itemsFromCode(dc.snapshot);
    const kinds = new Set(((dc.snapshot as { rooms?: { roomType: string }[] }).rooms ?? []).map((r) => r.roomType));
    const projectType = kinds.size === 1 && kinds.has('kitchen') ? 'kitchen' : kinds.size === 1 && kinds.has('wardrobe') ? 'wardrobe' : kinds.size > 1 ? 'full_home' : 'custom';
    const t = totals(items, { labour: 0, installation: 0, transport: 0, discount: 0, taxPercent: 18 });
    const q = await withUniqueRetry(async () =>
      prisma.codeQuotation.create({
        data: {
          number: await nextQuotationNumber(),
          designCodeId: dc.id,
          leadId: dc.leadId,
          customerName: lead?.name ?? '',
          customerPhone: lead?.phone ?? '',
          customerEmail: lead?.email ?? '',
          projectName: /^version \d+$/i.test(dc.design?.name ?? '') ? '' : dc.design?.name ?? '',
          projectLocation: lead?.location ?? '',
          bhk: lead?.bhk ?? '',
          projectType,
          items: json(t.items),
          subtotal: t.subtotal,
          tax: t.tax,
          grandTotal: t.grandTotal,
          milestones: json(DEFAULT_TERMS.milestones),
          inclusions: DEFAULT_TERMS.inclusions,
          exclusions: DEFAULT_TERMS.exclusions,
          validUntil: new Date(Date.now() + 15 * 24 * 3600 * 1000),
          deliveryTimeline: DEFAULT_TERMS.deliveryTimeline,
          createdBy: actor(req),
        },
      }),
    );
    await logActivity(req, { leadId: dc.leadId, entity: 'quotation', entityId: q.id, action: 'created', summary: `Quotation ${q.number} started from code ${dc.code}` });
    return res.status(201).json(await quoteWithVersions(q.id));
  }
  const b = manualBody.parse(req.body);
  const lead = await leadFor(b.customer, { location: b.projectLocation, bhk: b.bhk });
  const t = totals(b.items, { labour: 0, installation: 0, transport: 0, discount: 0, taxPercent: b.taxPercent, gstMode: b.gstMode });
  const q = await withUniqueRetry(async () =>
    prisma.codeQuotation.create({
      data: {
        number: await nextQuotationNumber(),
        leadId: lead.id,
        customerName: b.customer.name,
        customerPhone: lead.phone,
        customerEmail: b.customer.email || lead.email || '',
        projectName: b.projectName,
        projectLocation: b.projectLocation || lead.location || '',
        projectType: b.projectType,
        bhk: b.bhk || lead.bhk || '',
        gstMode: b.gstMode,
        taxPercent: b.taxPercent,
        items: json(t.items),
        subtotal: t.subtotal,
        tax: t.tax,
        grandTotal: t.grandTotal,
        milestones: json(DEFAULT_TERMS.milestones),
        inclusions: DEFAULT_TERMS.inclusions,
        exclusions: DEFAULT_TERMS.exclusions,
        validUntil: new Date(Date.now() + 15 * 24 * 3600 * 1000),
        deliveryTimeline: DEFAULT_TERMS.deliveryTimeline,
        createdBy: actor(req),
      },
    }),
  );
  await advanceStage(req, lead.id, 'quotation');
  await logActivity(req, { leadId: lead.id, entity: 'quotation', entityId: q.id, action: 'created', summary: `Quotation ${q.number} started for ${b.customer.name}` });
  res.status(201).json(await quoteWithVersions(q.id));
}

export async function updateQuotation(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  if (q.status !== 'Draft') throw new HttpError(409, `This quotation is ${effectiveStatus(q)}. Create a revision to change it.`);
  const b = quoteBody.parse(req.body);
  const extra = {
    labour: b.labour ?? num0(q.labour),
    installation: b.installation ?? num0(q.installation),
    transport: b.transport ?? num0(q.transport),
    discount: b.discount ?? num0(q.discount),
    taxPercent: b.taxPercent ?? num0(q.taxPercent),
    gstMode: b.gstMode ?? q.gstMode,
  };
  const t = totals(b.items ?? ((q.items as Item[]) ?? []), extra);
  await prisma.codeQuotation.update({
    where: { id },
    data: {
      ...(defined({
        inclusions: b.inclusions,
        exclusions: b.exclusions,
        assumptions: b.assumptions,
        deliveryTimeline: b.deliveryTimeline,
        validUntil: toDate(b.validUntil),
        milestones: b.milestones ? json(b.milestones) : undefined,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        customerEmail: b.customerEmail,
        projectName: b.projectName,
        projectLocation: b.projectLocation,
        projectType: b.projectType,
        bhk: b.bhk,
        materials: b.materials ? json(b.materials) : undefined,
        packages: b.packages ? json(b.packages) : undefined,
      }) as object),
      ...extra,
      items: json(t.items),
      subtotal: t.subtotal,
      tax: t.tax,
      grandTotal: t.grandTotal,
    },
  });
  if (num0(q.grandTotal) !== t.grandTotal) await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: 'updated', summary: `Quotation ${q.number} v${q.version} saved`, before: { grandTotal: num(q.grandTotal) }, after: { grandTotal: t.grandTotal } });
  res.json(await quoteWithVersions(id));
}

/** Marks the quotation as sent. Nothing is sent from here: the person shares it themselves. */
export async function shareQuotation(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  if (!['Draft', ...OPEN_STATUSES].includes(q.status)) throw new HttpError(409, `This quotation is already ${effectiveStatus(q)}`);
  if (!(q.items as Item[]).some((i) => i.rate > 0)) return res.status(422).json({ error: 'Please add rates before sharing', missing: ['Rates for the line items'] });
  await prisma.$transaction(async (tx) => {
    await tx.codeQuotation.update({ where: { id }, data: { status: q.status === 'Draft' ? 'Sent' : q.status, sharedAt: new Date(), ...(q.nextFollowUpAt ? {} : { nextFollowUpAt: new Date(Date.now() + 2 * 24 * 3600 * 1000) }) } });
    await advanceStage(req, q.leadId, 'follow_up', tx);
    await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: 'shared', summary: `Quotation ${q.number} v${q.version} marked as sent` }, tx);
  });
  res.json(await quoteWithVersions(id));
}

/** A revision copies the version into a new draft; the earlier version is kept as it was. */
export async function reviseQuotation(req: Request, res: Response) {
  const id = param(req, 'id');
  const q = await getQuote(id);
  const latest = await prisma.codeQuotation.findFirst({ where: { number: q.number }, orderBy: { version: 'desc' } });
  if (latest && latest.id !== id) throw new HttpError(409, `Version ${latest.version} is newer. Revise that one.`);
  if (q.status === 'Draft') throw new HttpError(409, 'This version is still a draft, so you can edit it directly');
  const { id: _id, createdAt: _c, updatedAt: _u, designCode: _d, sharedAt: _s, viewedAt: _v, approvedAt: _a, ...copy } = q;
  const made = await prisma.codeQuotation.create({ data: { ...copy, items: json(copy.items), milestones: json(copy.milestones), materials: json(copy.materials), packages: json(copy.packages), version: q.version + 1, status: 'Draft', createdBy: actor(req) } });
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: made.id, action: 'revised', summary: `Quotation ${q.number} revised to v${made.version} (v${q.version} kept)` });
  res.status(201).json(await quoteWithVersions(made.id));
}

/** A copy under a new number, for another customer or a fresh start. */
export async function duplicateQuotation(req: Request, res: Response) {
  const q = await getQuote(param(req, 'id'));
  const { id: _id, createdAt: _c, updatedAt: _u, designCode: _d, sharedAt: _s, viewedAt: _v, approvedAt: _a, lastFollowUpAt: _l, nextFollowUpAt: _n, number: _no, version: _ve, status: _st, ...copy } = q;
  const made = await withUniqueRetry(async () =>
    prisma.codeQuotation.create({ data: { ...copy, number: await nextQuotationNumber(), version: 1, status: 'Draft', followUpNote: '', items: json(copy.items), milestones: json(copy.milestones), materials: json(copy.materials), packages: json(copy.packages), validUntil: new Date(Date.now() + 15 * 24 * 3600 * 1000), createdBy: actor(req) } }),
  );
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: made.id, action: 'created', summary: `Quotation ${made.number} copied from ${q.number} v${q.version}` });
  res.status(201).json(await quoteWithVersions(made.id));
}

/** Hides the quotation and its versions. An approved quotation stays on record. */
export async function deleteQuotation(req: Request, res: Response) {
  const q = await getQuote(param(req, 'id'));
  const versions = await prisma.codeQuotation.findMany({ where: { number: q.number }, select: { status: true } });
  if (versions.some((v) => v.status === 'Approved')) throw new HttpError(409, 'An approved quotation is kept on record. Create a revision instead.');
  await prisma.codeQuotation.updateMany({ where: { number: q.number }, data: { deletedAt: new Date() } });
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: q.id, action: 'deleted', summary: `Quotation ${q.number} deleted` });
  res.status(204).end();
}

export async function setQuotationStatus(req: Request, res: Response) {
  const id = param(req, 'id');
  const { status } = z.object({ status: z.enum(['Sent', 'Viewed', 'Negotiation', 'Approved', 'Rejected', 'Expired']) }).parse(req.body);
  const q = await getQuote(id);
  if (q.status === 'Draft') throw new HttpError(409, 'Mark the quotation as sent first');
  if (q.status === 'Approved') throw new HttpError(409, 'This quotation is approved. Create a revision to change it.');
  await prisma.codeQuotation.update({ where: { id }, data: { status, ...(status === 'Viewed' && !q.viewedAt ? { viewedAt: new Date() } : {}), ...(status === 'Approved' ? { approvedAt: new Date(), nextFollowUpAt: null } : {}), ...(status === 'Rejected' ? { nextFollowUpAt: null } : {}) } });
  await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: status.toLowerCase(), summary: `Quotation ${q.number} v${q.version} marked ${status}` });
  res.json(await quoteWithVersions(id));
}

/** Records a follow-up the person made and when the next one is due. Nothing is sent or called from here. */
export async function quotationFollowUp(req: Request, res: Response) {
  const id = param(req, 'id');
  const b = z.object({ done: z.boolean().default(true), next: optDate, note: z.string().max(1000).optional() }).parse(req.body);
  const q = await getQuote(id);
  await prisma.codeQuotation.update({ where: { id }, data: { ...(b.done ? { lastFollowUpAt: new Date() } : {}), ...(b.next !== undefined ? { nextFollowUpAt: toDate(b.next) } : {}), ...(b.note !== undefined ? { followUpNote: b.note } : {}) } });
  if (b.done) await logActivity(req, { leadId: q.leadId, entity: 'quotation', entityId: id, action: 'follow_up', summary: `Followed up on ${q.number}${b.note ? `: ${b.note.slice(0, 120)}` : ''}` });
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
/* Quotation templates, saved items and customer search                */
/* ------------------------------------------------------------------ */

type TItem = { room: string; name: string; unit: string };
const t = (room: string, ...rows: [string, string][]): TItem[] => rows.map(([name, unit]) => ({ room, name, unit }));
const KITCHEN = t('Kitchen', ['Base cabinets', 'rft'], ['Wall cabinets', 'rft'], ['Loft cabinets', 'rft'], ['Countertop', 'rft'], ['Accessories', 'ls']);
const bedroom = (room: string) => t(room, ['Wardrobe', 'sqft'], ['Wardrobe loft', 'sqft'], ['Bed with storage', 'nos'], ['Side tables', 'nos']);
const LIVING = t('Living Room', ['TV unit', 'sqft'], ['Shoe rack', 'sqft'], ['False ceiling', 'sqft']);

/** Built-in layouts. They carry rooms and items only, never prices. */
const BUILTIN_TEMPLATES = [
  { id: 'builtin-2bhk', name: '2BHK', projectType: 'full_home', bhk: '2BHK', items: [...LIVING, ...bedroom('Master Bedroom'), ...bedroom('Guest Bedroom'), ...KITCHEN, ...t('Pooja', ['Pooja unit', 'sqft'])] },
  { id: 'builtin-3bhk', name: '3BHK', projectType: 'full_home', bhk: '3BHK', items: [...LIVING, ...bedroom('Master Bedroom'), ...bedroom("Children's Bedroom"), ...t("Children's Bedroom", ['Study table', 'nos']), ...bedroom('Guest Bedroom'), ...KITCHEN, ...t('Pooja', ['Pooja unit', 'sqft'])] },
  { id: 'builtin-4bhk', name: '4BHK', projectType: 'full_home', bhk: '4BHK', items: [...LIVING, ...t('Dining', ['Crockery unit', 'sqft']), ...bedroom('Master Bedroom'), ...t('Master Bedroom', ['Dresser', 'nos']), ...bedroom("Children's Bedroom"), ...t("Children's Bedroom", ['Study table', 'nos']), ...bedroom('Guest Bedroom'), ...bedroom('Bedroom 4'), ...KITCHEN, ...t('Pooja', ['Pooja unit', 'sqft'])] },
  { id: 'builtin-villa', name: 'Villa', projectType: 'full_home', bhk: 'Villa', items: [...LIVING, ...t('Dining', ['Crockery unit', 'sqft']), ...bedroom('Master Bedroom'), ...t('Master Bedroom', ['Walk-in wardrobe', 'sqft'], ['Dresser', 'nos']), ...bedroom("Children's Bedroom"), ...bedroom('Guest Bedroom'), ...bedroom('Bedroom 4'), ...KITCHEN, ...t('Kitchen', ['Tall pantry unit', 'nos']), ...t('Pooja', ['Pooja unit', 'sqft']), ...t('Other', ['Staircase storage', 'sqft'], ['Home office unit', 'sqft'])] },
  { id: 'builtin-kitchen', name: 'Kitchen Only', projectType: 'kitchen', bhk: '', items: [...KITCHEN, ...t('Kitchen', ['Tall unit', 'nos'], ['Backsplash', 'sqft'], ['Hob and chimney fitting', 'ls'])] },
  { id: 'builtin-wardrobe', name: 'Wardrobe Only', projectType: 'wardrobe', bhk: '', items: t('Wardrobe', ['Wardrobe', 'sqft'], ['Wardrobe loft', 'sqft'], ['Internal accessories', 'nos']) },
  { id: 'builtin-custom', name: 'Custom', projectType: 'custom', bhk: '', items: [] as TItem[] },
];

const templateBody = z.object({
  name: z.string().trim().min(1, 'Please name the template').max(80),
  projectType: z.enum(PROJECT_TYPES).default('custom'),
  bhk: z.string().trim().max(20).default(''),
  items: z.array(itemBody).max(300).default([]),
});

export async function listQuoteTemplates(_req: Request, res: Response) {
  const saved = await prisma.quoteTemplate.findMany({ orderBy: { updatedAt: 'desc' } });
  res.json([
    ...BUILTIN_TEMPLATES.map((x) => ({ ...x, builtin: true, items: x.items.map((i) => ({ ...i, description: '', quantity: 1, rate: 0 })) })),
    ...saved.map((x) => ({ ...x, builtin: false })),
  ]);
}

export async function createQuoteTemplate(req: Request, res: Response) {
  const b = templateBody.parse(req.body);
  const made = await prisma.quoteTemplate.create({ data: { ...b, items: json(b.items), createdBy: actor(req) } });
  res.status(201).json({ ...made, builtin: false });
}

export async function updateQuoteTemplate(req: Request, res: Response) {
  const id = param(req, 'id');
  if (id.startsWith('builtin-')) throw new HttpError(409, 'Built-in templates stay as they are. Duplicate it to change it.');
  const b = templateBody.partial().parse(req.body);
  const made = await prisma.quoteTemplate.update({ where: { id }, data: { ...(defined({ name: b.name, projectType: b.projectType, bhk: b.bhk }) as object), ...(b.items ? { items: json(b.items) } : {}) } });
  res.json({ ...made, builtin: false });
}

export async function deleteQuoteTemplate(req: Request, res: Response) {
  const id = param(req, 'id');
  if (id.startsWith('builtin-')) throw new HttpError(409, 'Built-in templates cannot be deleted');
  await prisma.quoteTemplate.delete({ where: { id } });
  res.status(204).end();
}

const presetBody = z.object({ name: z.string().trim().min(1, 'Please name the item').max(160), description: z.string().max(500).default(''), unit: z.string().max(20).default('sqft'), rate: z.number().min(0).max(100000000).default(0) });

export async function listQuotePresets(_req: Request, res: Response) {
  const list = await prisma.quotePreset.findMany({ orderBy: { name: 'asc' } });
  res.json(list.map((p) => ({ ...p, rate: num(p.rate) })));
}

export async function createQuotePreset(req: Request, res: Response) {
  const b = presetBody.parse(req.body);
  const p = await prisma.quotePreset.create({ data: b });
  res.status(201).json({ ...p, rate: num(p.rate) });
}

/** Changing a saved item's rate never changes quotations already made with it. */
export async function updateQuotePreset(req: Request, res: Response) {
  const b = presetBody.partial().parse(req.body);
  const p = await prisma.quotePreset.update({ where: { id: param(req, 'id') }, data: defined(b) });
  res.json({ ...p, rate: num(p.rate) });
}

export async function deleteQuotePreset(req: Request, res: Response) {
  await prisma.quotePreset.delete({ where: { id: param(req, 'id') } });
  res.status(204).end();
}

/** Customers to pick from when starting a quotation: leads and customers, most recent first. */
export async function quoteCustomers(req: Request, res: Response) {
  const q = String(req.query.q ?? '').trim().slice(0, 80);
  const digits = q.replace(/\D/g, '');
  const leads = await prisma.lead.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, ...(digits ? [{ phone: { contains: digits } }] : []), { leadCode: { contains: q, mode: 'insensitive' } }] } : {},
    orderBy: { updatedAt: 'desc' },
    take: 8,
    select: { id: true, name: true, phone: true, email: true, location: true, bhk: true, customerId: true, leadCode: true },
  });
  const customers = await prisma.customer.findMany({
    where: { ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, ...(digits ? [{ phone: { contains: digits } }] : [])] } : {}), id: { notIn: leads.map((l) => l.customerId).filter((x): x is string => !!x) } },
    orderBy: { updatedAt: 'desc' },
    take: 6,
    select: { id: true, name: true, phone: true, email: true, city: true },
  });
  res.json([
    ...leads.map((l) => ({ leadId: l.id, customerId: l.customerId, name: l.name, phone: l.phone, email: l.email ?? '', location: l.location ?? '', bhk: l.bhk ?? '', code: l.leadCode ?? '' })),
    ...customers.map((c) => ({ leadId: null, customerId: c.id, name: c.name, phone: c.phone, email: c.email ?? '', location: c.city ?? '', bhk: '', code: '' })),
  ]);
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
    prisma.codeQuotation.count({ where: { sharedAt: { not: null }, deletedAt: null } }),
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
    prisma.codeQuotation.findMany({ where: { number: { contains: q, mode: 'insensitive' }, deletedAt: null }, select: { id: true, number: true, version: true, status: true }, orderBy: { version: 'desc' }, take: 5 }),
  ]);
  res.json({ leads, codes, quotations });
}
