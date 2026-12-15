/**
 * Customer journey helpers (desktop app spec, Dec 2026):
 * lead codes, design codes, quotation numbers, the audit history and the
 * checks that stop a lead moving on while mandatory details are missing.
 */
import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { HttpError } from '../middleware/errors.js';

export const STAGES = ['lead_source', 'consultation', 'site_visit', 'office_discussion', 'design_code', 'quotation', 'follow_up'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  lead_source: 'Lead Source',
  consultation: 'Consultation',
  site_visit: 'Site Visit',
  office_discussion: 'Office Discussion',
  design_code: 'Generate Code',
  quotation: 'Quotation',
  follow_up: 'Follow Up',
};

export const stageIndex = (s: string) => STAGES.indexOf(s as Stage);

type Tx = Prisma.TransactionClient | typeof prisma;

/** Next number in a yearly series such as LD-2026-0007, read from the highest one in use. */
async function nextInSeries(prefix: string, width: number, latest: (startsWith: string) => Promise<string | null | undefined>) {
  const year = new Date().getFullYear();
  const start = `${prefix}-${year}-`;
  const last = await latest(start);
  const n = last ? Number(last.slice(start.length)) || 0 : 0;
  return `${start}${String(n + 1).padStart(width, '0')}`;
}

export async function nextLeadCode(tx: Tx = prisma) {
  return nextInSeries('LD', 4, async (s) => (await tx.lead.findFirst({ where: { leadCode: { startsWith: s } }, orderBy: { leadCode: 'desc' }, select: { leadCode: true } }))?.leadCode);
}

export async function nextDesignCode(tx: Tx = prisma) {
  return nextInSeries('CUB', 6, async (s) => (await tx.designCode.findFirst({ where: { code: { startsWith: s } }, orderBy: { code: 'desc' }, select: { code: true } }))?.code);
}

export async function nextQuotationNumber(tx: Tx = prisma) {
  return nextInSeries('QT', 4, async (s) => (await tx.codeQuotation.findFirst({ where: { number: { startsWith: s } }, orderBy: { number: 'desc' }, select: { number: true } }))?.number);
}

/** Gives a lead code to leads made elsewhere (calls, billing, imports) that do not have one yet. */
export async function fillMissingLeadCodes() {
  const missing = await prisma.lead.findMany({ where: { leadCode: null }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  for (const m of missing) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await prisma.lead.update({ where: { id: m.id }, data: { leadCode: await nextLeadCode() } });
        break;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
  }
}

/** Retries a create when two people get the same new number at the same moment. */
export async function withUniqueRetry<T>(fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i < tries - 1 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

export interface ActivityInput {
  leadId?: string | null;
  entity: string;
  entityId?: string | null;
  action: string;
  summary: string;
  before?: unknown;
  after?: unknown;
}

const asJson = (v: unknown) => (v === undefined ? undefined : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue));

/** Records who did what, for the history panel and the audit trail. */
export async function logActivity(req: Request, a: ActivityInput, tx: Tx = prisma) {
  await tx.activityLog.create({
    data: {
      leadId: a.leadId ?? null,
      userId: req.user?.id ?? null,
      userName: req.user?.name ?? 'System',
      entity: a.entity,
      entityId: a.entityId ?? null,
      action: a.action,
      summary: a.summary.slice(0, 500),
      before: asJson(a.before),
      after: asJson(a.after),
    },
  });
}

const blank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

/**
 * What is still missing before a lead may move into `target`.
 * Returns plain labels the screen can show, e.g. ["Phone", "Consultation outcome"].
 */
export async function missingForStage(leadId: string, target: Stage): Promise<string[]> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: {
      consultations: { orderBy: { createdAt: 'desc' } },
      siteVisits: { orderBy: { createdAt: 'desc' }, include: { rooms: true } },
      designs: { include: { rooms: true, codes: true } },
    },
  });
  if (!lead) throw new HttpError(404, 'Lead not found');
  const missing: string[] = [];
  const t = stageIndex(target);
  if (t >= stageIndex('consultation')) {
    if (blank(lead.name)) missing.push('Customer name');
    if (blank(lead.phone)) missing.push('Phone');
    if (blank(lead.source)) missing.push('Lead source');
  }
  if (t >= stageIndex('site_visit')) {
    const c = lead.consultations[0];
    if (!c) missing.push('A consultation');
    else {
      if (!c.rooms.length) missing.push('Rooms needed (consultation)');
      if (blank(c.outcome) && c.status !== 'Completed') missing.push('Consultation outcome');
    }
  }
  if (t >= stageIndex('office_discussion')) {
    const v = lead.siteVisits.find((s) => s.status === 'Submitted');
    if (!v) missing.push('Submitted site measurements');
  }
  if (t >= stageIndex('design_code')) {
    if (!lead.designs.some((d) => d.rooms.length > 0)) missing.push('A saved design with at least one room');
  }
  if (t >= stageIndex('quotation')) {
    if (!lead.designs.some((d) => d.codes.length > 0)) missing.push('A generated design code');
  }
  return missing;
}

/** Moves a lead forward when an action naturally completes a stage (never moves it back). */
export async function advanceStage(req: Request, leadId: string, to: Stage, tx: Tx = prisma) {
  const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { stage: true } });
  if (!lead || stageIndex(lead.stage) >= stageIndex(to)) return;
  await tx.lead.update({ where: { id: leadId }, data: { stage: to, ...(lead.stage === 'lead_source' ? { status: 'Contacted' } : {}) } });
  await logActivity(req, { leadId, entity: 'lead', entityId: leadId, action: 'stage', summary: `Moved to ${STAGE_LABEL[to]}`, before: { stage: lead.stage }, after: { stage: to } }, tx);
}
