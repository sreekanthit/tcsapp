/**
 * Leads insight dashboard: totals, sales owner performance, dormant leads,
 * leads by stage (count and project value) and leads by source.
 *
 * GET /leads/insights?from=YYYY-MM-DD&to=YYYY-MM-DD&owner=<name>&dormantDays=30
 *  - from / to filter on the day the lead came in (India time). Both empty = all time.
 *  - owner filters the stage and source charts to one sales owner ("Unassigned" = none).
 *  - by=converted filters on the day the lead was converted instead (used by monthly goals).
 */
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { indiaDate, addDays } from '../calling/util.js';

const UNASSIGNED = 'Unassigned';
const DAY = 24 * 60 * 60 * 1000;
/** A conversion within this many days of the lead coming in counts as "fresh"; later is "nurtured". */
const FRESH_DAYS = 30;

const CLOSED = ['Converted', 'NotInterested', 'DoNotCall'];
const STAGES: { id: string; label: string }[] = [
  { id: 'New', label: 'New' },
  { id: 'Contacted', label: 'Contacted' },
  { id: 'Qualified', label: 'Qualified' },
  { id: 'Appointment', label: 'Site visit / meeting' },
  { id: 'Converted', label: 'Converted' },
  { id: 'NotInterested', label: 'Lost (not interested)' },
  { id: 'DoNotCall', label: 'Junk / do not call' },
];

/** Rough project value from the budget the client gave, used only when there is no quotation yet. */
const BUDGET_VALUE: Record<string, number> = {
  below_5L: 300000,
  '5_10L': 750000,
  '10_15L': 1250000,
  '15_20L': 1750000,
  above_20L: 2500000,
};

const str = (q: Request['query'], k: string) => (typeof q[k] === 'string' && q[k] ? String(q[k]) : '');
const ownerOf = (l: { assignedTo: string | null }) => l.assignedTo?.trim() || UNASSIGNED;
const isJunk = (l: { status: string; optedOut: boolean }) => l.status === 'DoNotCall' || (l.optedOut && l.status !== 'Converted');
const isLost = (l: { status: string }) => l.status === 'NotInterested';
const isContacted = (l: { lastContactedAt: Date | null; totalCalls: number; status: string }) =>
  !!l.lastContactedAt || l.totalCalls > 0 || l.status !== 'New';

export async function insights(req: Request, res: Response) {
  const q = req.query;
  const from = str(q, 'from');
  const to = str(q, 'to');
  const ownerFilter = str(q, 'owner');
  const byConverted = str(q, 'by') === 'converted';
  const dormantDays = Math.min(365, Math.max(7, Number(str(q, 'dormantDays')) || 30));

  const created: Prisma.DateTimeFilter | undefined =
    from || to ? { ...(from ? { gte: indiaDate(from, 0) } : {}), ...(to ? { lt: addDays(indiaDate(to, 0), 1) } : {}) } : undefined;

  const select = {
    id: true, name: true, source: true, status: true, assignedTo: true, optedOut: true, customerId: true, budgetRange: true,
    totalCalls: true, lastContactedAt: true, convertedAt: true, createdAt: true, nextFollowUpAt: true, score: true,
  } satisfies Prisma.LeadSelect;

  const [leads, allTime] = await Promise.all([
    prisma.lead.findMany({ where: !created ? {} : byConverted ? { convertedAt: created } : { createdAt: created }, select, orderBy: { createdAt: 'desc' } }),
    prisma.lead.groupBy({ by: ['assignedTo'], _count: { _all: true } }),
  ]);

  // Project value: the latest quotation of the lead's customer, else an estimate from the budget.
  const customerIds = leads.map((l) => l.customerId).filter((x): x is string => !!x);
  const quotes = customerIds.length
    ? await prisma.quotation.findMany({ where: { customerId: { in: customerIds } }, select: { customerId: true, total: true, createdAt: true }, orderBy: { createdAt: 'desc' } })
    : [];
  const quoteBy = new Map<string, number>();
  for (const qt of quotes) if (!quoteBy.has(qt.customerId)) quoteBy.set(qt.customerId, Number(qt.total));
  const valueOf = (l: (typeof leads)[number]) => {
    const quoted = l.customerId ? quoteBy.get(l.customerId) : undefined;
    if (quoted !== undefined) return { value: quoted, estimated: false };
    return { value: BUDGET_VALUE[l.budgetRange ?? ''] ?? 0, estimated: true };
  };

  const now = Date.now();
  const lastTouch = (l: (typeof leads)[number]) => (l.lastContactedAt ?? l.createdAt).getTime();
  const isDormant = (l: (typeof leads)[number]) => !CLOSED.includes(l.status) && !l.optedOut && now - lastTouch(l) > dormantDays * DAY;

  // ----- totals -----
  const converted = leads.filter((l) => l.status === 'Converted');
  const dormant = leads.filter(isDormant);
  const totals = {
    totalLeads: leads.length,
    converted: converted.length,
    conversionRate: leads.length ? Math.round((converted.length / leads.length) * 1000) / 10 : 0,
    dormant: dormant.length,
  };

  // ----- sales owners -----
  const allTimeBy = new Map(allTime.map((g) => [g.assignedTo?.trim() || UNASSIGNED, g._count._all]));
  const owners = new Map<string, { owner: string; assigned: number; fresh: number; nurtured: number; lost: number; junk: number; contacted: number; dormant: number }>();
  for (const l of leads) {
    const o = ownerOf(l);
    const row = owners.get(o) ?? { owner: o, assigned: 0, fresh: 0, nurtured: 0, lost: 0, junk: 0, contacted: 0, dormant: 0 };
    row.assigned++;
    if (l.status === 'Converted') {
      const days = ((l.convertedAt ?? l.createdAt).getTime() - l.createdAt.getTime()) / DAY;
      if (days <= FRESH_DAYS) row.fresh++;
      else row.nurtured++;
    } else if (isJunk(l)) row.junk++;
    else if (isLost(l)) row.lost++;
    if (isContacted(l)) row.contacted++;
    if (isDormant(l)) row.dormant++;
    owners.set(o, row);
  }
  const ownerRows = [...owners.values()]
    .map((r) => ({
      ...r,
      converted: r.fresh + r.nurtured,
      conversionRate: r.assigned ? Math.round(((r.fresh + r.nurtured) / r.assigned) * 1000) / 10 : 0,
      totalAllTime: allTimeBy.get(r.owner) ?? r.assigned,
    }))
    .sort((a, b) => Number(a.owner === UNASSIGNED) - Number(b.owner === UNASSIGNED) || b.converted - a.converted || b.assigned - a.assigned || a.owner.localeCompare(b.owner));

  // ----- dormant list -----
  const dormantRows = dormant
    .sort((a, b) => lastTouch(a) - lastTouch(b))
    .slice(0, 300)
    .map((l) => ({
      id: l.id,
      name: l.name,
      owner: ownerOf(l),
      status: l.status,
      source: l.source,
      score: l.score,
      lastContactedAt: l.lastContactedAt,
      createdAt: l.createdAt,
      daysIdle: Math.floor((now - lastTouch(l)) / DAY),
      nextFollowUpAt: l.nextFollowUpAt,
    }));

  // ----- charts (optionally for one owner) -----
  const scoped = ownerFilter ? leads.filter((l) => ownerOf(l) === ownerFilter) : leads;
  const stages = STAGES.map((s) => {
    const inStage = scoped.filter((l) => (s.id === 'DoNotCall' ? isJunk(l) : s.id === 'NotInterested' ? isLost(l) && !isJunk(l) : l.status === s.id && !isJunk(l)));
    let value = 0;
    let estimated = 0;
    for (const l of inStage) {
      const v = valueOf(l);
      value += v.value;
      if (v.estimated && v.value) estimated++;
    }
    return { stage: s.id, label: s.label, count: inStage.length, value: Math.round(value), estimatedCount: estimated };
  });
  const sourceMap = new Map<string, number>();
  for (const l of scoped) sourceMap.set(l.source || 'manual', (sourceMap.get(l.source || 'manual') ?? 0) + 1);
  const sources = [...sourceMap.entries()]
    .map(([source, count]) => ({ source, count, percent: scoped.length ? Math.round((count / scoped.length) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count);

  res.json({
    range: { from: from || null, to: to || null },
    dormantDays,
    freshDays: FRESH_DAYS,
    owners: [...new Set([...owners.keys(), ...allTimeBy.keys()])].sort((a, b) => (a === UNASSIGNED ? 1 : b === UNASSIGNED ? -1 : a.localeCompare(b))),
    totals,
    ownerRows,
    dormant: dormantRows,
    chartOwner: ownerFilter || null,
    chartTotal: scoped.length,
    stages,
    sources,
  });
}
