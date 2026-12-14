/**
 * Operations: site projects (a billing order is one site project), finance
 * (payments, receivables, payables, TDS, approvals), procurement (vendors and
 * purchase orders), site expenses, the project plan (milestones), team chat
 * per project, the WhatsApp inbox and attendance.
 */
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { indiaDay } from '../calling/util.js';
import { dateToDay, dayToDate, num, orderSummary, withNextNumber } from '../calling/billing.js';

const param = (req: Request, k: string) => String(req.params[k] ?? '');
const actor = (req: Request) => req.user?.name ?? req.user?.id ?? 'user';
const isAdmin = (req: Request) => req.user?.role === 'admin';
const round = (n: number) => Math.round(n * 100) / 100;
const DAY_MS = 86_400_000;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-20');
const money = z.coerce.number().finite().min(0).max(100_000_000);

export const STAGES = ['design', 'production', 'installation', 'handover', 'completed'] as const;
export const PO_STATES = ['requested', 'approved', 'ordered', 'accepted', 'processing', 'delivered', 'cancelled'] as const;
/** Purchase orders that are a real commitment to pay the vendor. */
const COMMITTED = new Set(['ordered', 'accepted', 'processing', 'delivered']);

/* ------------------------------------------------------------------ */
/* Team                                                                */
/* ------------------------------------------------------------------ */

export async function team(_req: Request, res: Response) {
  const users = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, role: true, email: true }, orderBy: { name: 'asc' } });
  res.json(users);
}

/* ------------------------------------------------------------------ */
/* Money per project                                                   */
/* ------------------------------------------------------------------ */

const projectInclude = {
  customer: { select: { id: true, name: true, phone: true, city: true, address: true } },
  instalments: { orderBy: { position: 'asc' } },
  payments: { orderBy: { receivedAt: 'asc' } },
  purchases: { include: { vendor: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
  expenses: { include: { vendor: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
  milestones: { orderBy: { position: 'asc' } },
} satisfies Prisma.BillingOrderInclude;
type ProjectRow = Prisma.BillingOrderGetPayload<{ include: typeof projectInclude }>;

function money4(o: ProjectRow, today = indiaDay()) {
  const s = orderSummary(o, today);
  const projectValue = num(o.total);
  const fundsReceived = s.received;
  // Receivables: payment steps that are due by today (steps with no date count once the order exists).
  const totalReceivables = round(o.instalments.filter((i) => !i.dueDate || dateToDay(i.dueDate) <= today).reduce((a, i) => a + num(i.amount), 0));
  const receivableDues = round(Math.max(0, totalReceivables - fundsReceived));
  const pos = o.purchases.filter((p) => p.state !== 'cancelled');
  const estExpenses = round(pos.reduce((a, p) => a + num(p.amount), 0) + o.expenses.reduce((a, e) => a + num(e.amount), 0));
  const disbursed = round(pos.reduce((a, p) => a + num(p.paidAmount), 0) + o.expenses.reduce((a, e) => a + num(e.paidAmount), 0));
  const totalPayables = round(pos.filter((p) => COMMITTED.has(p.state)).reduce((a, p) => a + num(p.amount), 0) + o.expenses.reduce((a, e) => a + num(e.amount), 0));
  const payableDues = round(Math.max(0, totalPayables - disbursed));
  const tds = round(pos.reduce((a, p) => a + num(p.tdsAmount), 0) + o.expenses.reduce((a, e) => a + num(e.tdsAmount), 0));
  return {
    projectValue, fundsReceived, totalReceivables, receivableDues, balance: s.pending,
    estExpenses, disbursed, totalPayables, payableDues, tds,
    cash: round(fundsReceived - disbursed), expectedPL: round(projectValue - estExpenses),
  };
}

function progress(o: ProjectRow, now = new Date()) {
  const ms = o.milestones;
  const weight = ms.reduce((a, m) => a + Math.max(1, m.weight), 0);
  const doneW = ms.filter((m) => m.status === 'done').reduce((a, m) => a + Math.max(1, m.weight), 0);
  const halfW = ms.filter((m) => m.status === 'in_progress').reduce((a, m) => a + Math.max(1, m.weight) / 2, 0);
  const actual = weight ? Math.round(((doneW + halfW) / weight) * 100) : o.stage === 'completed' ? 100 : 0;
  let estimated = 0;
  if (o.startDate && o.endDate && o.endDate > o.startDate) {
    estimated = Math.round(Math.min(1, Math.max(0, (now.getTime() - o.startDate.getTime()) / (o.endDate.getTime() - o.startDate.getTime()))) * 100);
  } else if (weight) {
    // No dates on the project: what the plan says should be done by now.
    const dueW = ms.filter((m) => m.plannedEnd && m.plannedEnd.getTime() <= now.getTime()).reduce((a, m) => a + Math.max(1, m.weight), 0);
    estimated = Math.round((dueW / weight) * 100);
  }
  const today = indiaDay(now);
  const soon = dateToDay(new Date(now.getTime() + 3 * DAY_MS));
  const open = ms.filter((m) => m.status !== 'done');
  const delayed = open.filter((m) => m.plannedEnd && dateToDay(m.plannedEnd) < today);
  const atRisk = open.filter((m) => m.plannedEnd && dateToDay(m.plannedEnd) >= today && dateToDay(m.plannedEnd) <= soon);
  const delayDays = delayed.reduce((a, m) => Math.max(a, Math.round((dayToDate(today).getTime() - m.plannedEnd!.getTime()) / DAY_MS)), 0);
  return {
    estimated, actual,
    milestones: { total: ms.length, completed: ms.filter((m) => m.status === 'done').length, inProgress: ms.filter((m) => m.status === 'in_progress').length, atRisk: atRisk.length, delayed: delayed.length, delayDays },
  };
}

function poOut(p: ProjectRow['purchases'][number] & { order?: { id: string; title: string; number: string } | null }, today = indiaDay()) {
  const amount = num(p.amount);
  const paid = num(p.paidAmount);
  const overdueDays = p.deliveryDate && !p.deliveredAt && p.state !== 'cancelled' && dateToDay(p.deliveryDate) < today
    ? Math.round((dayToDate(today).getTime() - p.deliveryDate.getTime()) / DAY_MS) : 0;
  return {
    id: p.id, number: p.number, title: p.title, items: (p.items ?? []) as unknown as PoItem[], amount, paidAmount: paid, tdsAmount: num(p.tdsAmount),
    paymentState: paid <= 0 ? 'not_initiated' : paid + 0.5 >= amount ? 'completed' : 'partial',
    state: p.state, deliveryDate: p.deliveryDate ? dateToDay(p.deliveryDate) : null, deliveredAt: p.deliveredAt, overdueDays,
    approvedBy: p.approvedBy, notes: p.notes, createdBy: p.createdBy, createdAt: p.createdAt,
    vendor: p.vendor, orderId: p.orderId, order: p.order ?? null,
  };
}

function expenseOut(e: ProjectRow['expenses'][number]) {
  return {
    id: e.id, title: e.title, category: e.category, amount: num(e.amount), paidAmount: num(e.paidAmount), tdsAmount: num(e.tdsAmount),
    dueDate: e.dueDate ? dateToDay(e.dueDate) : null, paidAt: e.paidAt, createdBy: e.createdBy, createdAt: e.createdAt, vendor: e.vendor, orderId: e.orderId,
  };
}

function projectBasics(o: ProjectRow) {
  return {
    id: o.id, number: o.number, title: o.title, status: o.status, stage: o.stage, owner: o.owner,
    startDate: o.startDate ? dateToDay(o.startDate) : null, endDate: o.endDate ? dateToDay(o.endDate) : null,
    siteAddress: o.siteAddress, customer: o.customer, createdAt: o.createdAt,
  };
}

async function unreadFor(userId: string | undefined, orderIds: string[]) {
  if (!userId || !orderIds.length) return new Map<string, number>();
  const reads = await prisma.chatRead.findMany({ where: { userId, orderId: { in: orderIds } } });
  const readAt = new Map(reads.map((r) => [r.orderId, r.lastReadAt]));
  const out = new Map<string, number>();
  await Promise.all(orderIds.map(async (id) => {
    const n = await prisma.chatMessage.count({ where: { orderId: id, createdAt: { gt: readAt.get(id) ?? new Date(0) }, NOT: { userId } } });
    out.set(id, n);
  }));
  return out;
}

/* ------------------------------------------------------------------ */
/* Site projects                                                       */
/* ------------------------------------------------------------------ */

export async function listProjects(req: Request, res: Response) {
  const orders = await prisma.billingOrder.findMany({ where: { status: { not: 'cancelled' } }, include: projectInclude, orderBy: { createdAt: 'desc' } });
  const unread = await unreadFor(req.user?.id, orders.map((o) => o.id));
  const today = indiaDay();
  res.json(orders.map((o) => ({ ...projectBasics(o), money: money4(o, today), progress: progress(o), unread: unread.get(o.id) ?? 0 })));
}

export async function getProject(req: Request, res: Response) {
  const o = await prisma.billingOrder.findUnique({ where: { id: param(req, 'id') }, include: projectInclude });
  if (!o) throw new HttpError(404, 'Project not found');
  const today = indiaDay();
  const m = money4(o, today);

  // Cash flow by month: money in (payments) and out (paid to vendors / expenses, by when it was recorded).
  const months = new Map<string, { month: string; inflow: number; outflow: number }>();
  const add = (d: Date, k: 'inflow' | 'outflow', v: number) => {
    const key = dateToDay(d).slice(0, 7);
    const row = months.get(key) ?? { month: key, inflow: 0, outflow: 0 };
    row[k] = round(row[k] + v);
    months.set(key, row);
  };
  o.payments.forEach((p) => add(p.receivedAt, 'inflow', num(p.amount)));
  o.purchases.forEach((p) => num(p.paidAmount) > 0 && add(p.deliveredAt ?? p.updatedAt, 'outflow', num(p.paidAmount)));
  o.expenses.forEach((e) => num(e.paidAmount) > 0 && add(e.paidAt ?? e.createdAt, 'outflow', num(e.paidAmount)));
  let running = 0;
  const cashflow = [...months.values()].sort((a, b) => a.month.localeCompare(b.month)).map((r) => ({ ...r, cash: (running = round(running + r.inflow - r.outflow)) }));

  const pos = o.purchases.filter((p) => p.state !== 'cancelled').map((p) => poOut(p, today));
  const procurement = {
    deliveryPending: pos.filter((p) => p.state !== 'delivered').length,
    delivered: pos.filter((p) => p.state === 'delivered').length,
    atRisk: pos.filter((p) => p.overdueDays > 0 || (p.deliveryDate && p.state !== 'delivered' && p.deliveryDate <= dateToDay(new Date(Date.now() + 3 * DAY_MS)))).length,
    openValue: round(pos.filter((p) => p.state !== 'delivered').reduce((a, p) => a + p.amount, 0)),
  };

  const lead = await prisma.lead.findUnique({ where: { customerId: o.customerId }, select: { id: true } });
  const [siteUpdates, quotations, designs, agreements] = await Promise.all([
    lead ? prisma.siteUpdate.findMany({ where: { leadId: lead.id }, orderBy: { createdAt: 'desc' }, take: 12 }) : Promise.resolve([]),
    prisma.quotation.findMany({ where: { customerId: o.customerId }, select: { id: true, number: true, total: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
    prisma.project.findMany({ where: { customerId: o.customerId }, select: { id: true, name: true, status: true, updatedAt: true, roomType: { select: { name: true } } }, orderBy: { updatedAt: 'desc' } }),
    prisma.agreement.findMany({ where: { orderId: o.id, status: { not: 'cancelled' } }, select: { id: true, number: true, status: true, createdAt: true } }),
  ]);

  res.json({
    ...projectBasics(o),
    leadId: lead?.id ?? null,
    money: m,
    progress: progress(o),
    milestones: o.milestones.map((x) => ({ id: x.id, title: x.title, plannedStart: x.plannedStart ? dateToDay(x.plannedStart) : null, plannedEnd: x.plannedEnd ? dateToDay(x.plannedEnd) : null, weight: x.weight, status: x.status, doneAt: x.doneAt })),
    cashflow,
    procurement,
    purchases: pos,
    expenses: o.expenses.map(expenseOut),
    siteUpdates: siteUpdates.map((s) => ({ id: s.id, day: s.day, text: s.text, stage: s.stage, createdBy: s.createdBy })),
    documents: {
      quotations: quotations.map((q) => ({ ...q, total: num(q.total) })),
      designs: designs.map((d) => ({ id: d.id, name: d.name, status: d.status, room: d.roomType.name, updatedAt: d.updatedAt })),
      agreements,
    },
  });
}

const projectPatch = z.object({
  stage: z.enum(STAGES).optional(),
  owner: z.string().trim().max(80).nullable().optional(),
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
});

export async function updateProject(req: Request, res: Response) {
  const input = projectPatch.parse(req.body);
  const data: Prisma.BillingOrderUpdateInput = {};
  if (input.stage) data.stage = input.stage;
  if (input.owner !== undefined) data.owner = input.owner || null;
  if (input.startDate !== undefined) data.startDate = input.startDate ? dayToDate(input.startDate) : null;
  if (input.endDate !== undefined) data.endDate = input.endDate ? dayToDate(input.endDate) : null;
  await prisma.billingOrder.update({ where: { id: param(req, 'id') }, data });
  return getProject(req, res);
}

const milestonesInput = z.object({
  milestones: z.array(z.object({
    title: z.string().trim().min(1, 'Each step needs a name').max(120),
    plannedStart: day.nullable().optional(),
    plannedEnd: day.nullable().optional(),
    weight: z.coerce.number().int().min(1).max(20).default(1),
    status: z.enum(['pending', 'in_progress', 'done']).default('pending'),
  })).max(60),
});

export const DEFAULT_PLAN = [
  { title: 'Design sign-off', weight: 1, share: 0.15 },
  { title: 'Material order', weight: 1, share: 0.25 },
  { title: 'Factory production', weight: 3, share: 0.6 },
  { title: 'Delivery to site', weight: 1, share: 0.7 },
  { title: 'Installation', weight: 3, share: 0.92 },
  { title: 'Handover', weight: 1, share: 1 },
];

export async function saveMilestones(req: Request, res: Response) {
  const id = param(req, 'id');
  const order = await prisma.billingOrder.findUnique({ where: { id }, include: { milestones: true } });
  if (!order) throw new HttpError(404, 'Project not found');
  let list = milestonesInput.parse(req.body).milestones;
  if (req.query.default === '1') {
    const start = order.startDate ?? dayToDate(indiaDay());
    const end = order.endDate ?? new Date(start.getTime() + 45 * DAY_MS);
    const span = Math.max(DAY_MS, end.getTime() - start.getTime());
    let prev = start;
    list = DEFAULT_PLAN.map((p) => {
      const to = dayToDate(dateToDay(new Date(start.getTime() + span * p.share)));
      const row = { title: p.title, weight: p.weight, plannedStart: dateToDay(prev), plannedEnd: dateToDay(to), status: 'pending' as const };
      prev = to;
      return row;
    });
  }
  const before = new Map(order.milestones.map((m) => [m.title, m]));
  await prisma.$transaction([
    prisma.milestone.deleteMany({ where: { orderId: id } }),
    prisma.milestone.createMany({
      data: list.map((m, i) => ({
        orderId: id, position: i, title: m.title, weight: m.weight, status: m.status,
        plannedStart: m.plannedStart ? dayToDate(m.plannedStart) : null, plannedEnd: m.plannedEnd ? dayToDate(m.plannedEnd) : null,
        doneAt: m.status === 'done' ? (before.get(m.title)?.doneAt ?? new Date()) : null,
      })),
    }),
  ]);
  return getProject(req, res);
}

/* ------------------------------------------------------------------ */
/* Finance                                                             */
/* ------------------------------------------------------------------ */

export async function finance(_req: Request, res: Response) {
  const orders = await prisma.billingOrder.findMany({ where: { status: { not: 'cancelled' } }, include: projectInclude, orderBy: { createdAt: 'desc' } });
  const today = indiaDay();
  const rows = orders.map((o) => ({ ...projectBasics(o), money: money4(o, today) }));
  const sum = (k: keyof ReturnType<typeof money4>) => round(rows.reduce((a, r) => a + r.money[k], 0));
  const totals = {
    projects: rows.length,
    projectValue: sum('projectValue'), expectedPL: sum('expectedPL'),
    totalReceivables: sum('totalReceivables'), fundsReceived: sum('fundsReceived'), receivableDues: sum('receivableDues'),
    estExpenses: sum('estExpenses'), disbursed: sum('disbursed'), totalPayables: sum('totalPayables'), payableDues: sum('payableDues'),
    cash: sum('cash'), tds: sum('tds'),
  };

  // Receivables: every payment step with what is still to come in.
  const receivables = orders.flatMap((o) => orderSummary(o, today).instalments
    .filter((i) => i.remaining > 0)
    .map((i) => ({ orderId: o.id, project: o.title, client: o.customer.name, label: i.label, amount: i.amount, received: i.paid, pending: i.remaining, dueDate: i.dueDate, overdue: i.overdue })))
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

  // Payables: vendor orders and expenses with money still to pay.
  const allPos = await prisma.purchaseOrder.findMany({ include: { vendor: { select: { id: true, name: true } }, order: { select: { id: true, title: true, number: true } } }, orderBy: { createdAt: 'desc' } });
  const payables = [
    ...allPos.filter((p) => COMMITTED.has(p.state) && num(p.amount) - num(p.paidAmount) > 0.5).map((p) => ({
      kind: 'purchase' as const, id: p.id, ref: p.number, title: p.title, vendor: p.vendor.name, project: p.order?.title ?? 'Workshop', orderId: p.orderId,
      amount: num(p.amount), paid: num(p.paidAmount), due: round(num(p.amount) - num(p.paidAmount)), dueDate: p.deliveryDate ? dateToDay(p.deliveryDate) : null,
    })),
    ...orders.flatMap((o) => o.expenses.filter((e) => num(e.amount) - num(e.paidAmount) > 0.5).map((e) => ({
      kind: 'expense' as const, id: e.id, ref: e.category, title: e.title, vendor: e.vendor?.name ?? '', project: o.title, orderId: o.id,
      amount: num(e.amount), paid: num(e.paidAmount), due: round(num(e.amount) - num(e.paidAmount)), dueDate: e.dueDate ? dateToDay(e.dueDate) : null,
    }))),
  ].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

  // TDS deducted, by vendor.
  const tdsBy = new Map<string, { vendor: string; tds: number; paid: number; entries: number }>();
  const addTds = (vendor: string, tds: number, paid: number) => {
    if (tds <= 0) return;
    const r = tdsBy.get(vendor) ?? { vendor, tds: 0, paid: 0, entries: 0 };
    r.tds = round(r.tds + tds); r.paid = round(r.paid + paid); r.entries += 1;
    tdsBy.set(vendor, r);
  };
  allPos.forEach((p) => addTds(p.vendor.name, num(p.tdsAmount), num(p.paidAmount)));
  orders.forEach((o) => o.expenses.forEach((e) => addTds(e.vendor?.name ?? e.title, num(e.tdsAmount), num(e.paidAmount))));

  const approvals = allPos.filter((p) => p.state === 'requested').map((p) => poOut(p, today));

  res.json({ totals, rows, receivables, payables, tds: [...tdsBy.values()].sort((a, b) => b.tds - a.tds), approvals });
}

/* ------------------------------------------------------------------ */
/* Expenses                                                            */
/* ------------------------------------------------------------------ */

const expenseInput = z.object({
  title: z.string().trim().min(1, 'What was it for?').max(160),
  category: z.enum(['labour', 'transport', 'site', 'design', 'other']).default('other'),
  amount: money,
  paidAmount: money.default(0),
  tdsAmount: money.default(0),
  dueDate: day.nullable().optional(),
  vendorId: z.string().nullable().optional(),
});

export async function createExpense(req: Request, res: Response) {
  const input = expenseInput.parse(req.body);
  if (input.paidAmount > input.amount) throw new HttpError(400, 'Paid is more than the amount');
  const e = await prisma.expense.create({
    data: {
      orderId: param(req, 'id'), title: input.title, category: input.category, amount: input.amount, paidAmount: input.paidAmount, tdsAmount: input.tdsAmount,
      dueDate: input.dueDate ? dayToDate(input.dueDate) : null, paidAt: input.paidAmount > 0 ? new Date() : null, vendorId: input.vendorId || null, createdBy: actor(req),
    },
    include: { vendor: { select: { id: true, name: true } } },
  });
  res.status(201).json(expenseOut(e));
}

export async function updateExpense(req: Request, res: Response) {
  const input = expenseInput.partial().parse(req.body);
  const cur = await prisma.expense.findUnique({ where: { id: param(req, 'id') } });
  if (!cur) throw new HttpError(404, 'Expense not found');
  const amount = input.amount ?? num(cur.amount);
  const paid = input.paidAmount ?? num(cur.paidAmount);
  if (paid > amount) throw new HttpError(400, 'Paid is more than the amount');
  const e = await prisma.expense.update({
    where: { id: cur.id },
    data: {
      ...(input.title ? { title: input.title } : {}), ...(input.category ? { category: input.category } : {}),
      amount, paidAmount: paid, ...(input.tdsAmount !== undefined ? { tdsAmount: input.tdsAmount } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate ? dayToDate(input.dueDate) : null } : {}),
      ...(input.vendorId !== undefined ? { vendorId: input.vendorId || null } : {}),
      paidAt: paid > num(cur.paidAmount) ? new Date() : cur.paidAt,
    },
    include: { vendor: { select: { id: true, name: true } } },
  });
  res.json(expenseOut(e));
}

export async function removeExpense(req: Request, res: Response) {
  await prisma.expense.delete({ where: { id: param(req, 'id') } });
  res.status(204).end();
}

/* ------------------------------------------------------------------ */
/* Procurement                                                         */
/* ------------------------------------------------------------------ */

const vendorInput = z.object({
  name: z.string().trim().min(1, 'Vendor name is needed').max(120),
  category: z.string().trim().max(60).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  email: z.string().trim().email('Check the email').max(120).nullable().optional().or(z.literal('')),
  gstin: z.string().trim().max(20).nullable().optional(),
  notes: z.string().max(1000).optional(),
});

export async function listVendors(_req: Request, res: Response) {
  const vendors = await prisma.vendor.findMany({ orderBy: { name: 'asc' }, include: { orders: { select: { amount: true, paidAmount: true, state: true } } } });
  res.json(vendors.map(({ orders, ...v }) => {
    const live = orders.filter((o) => o.state !== 'cancelled');
    return { ...v, orders: live.length, ordered: round(live.reduce((a, o) => a + num(o.amount), 0)), paid: round(live.reduce((a, o) => a + num(o.paidAmount), 0)) };
  }));
}

export async function createVendor(req: Request, res: Response) {
  const input = vendorInput.parse(req.body);
  const v = await prisma.vendor.create({ data: { ...input, email: input.email || null, notes: input.notes ?? '' } });
  res.status(201).json(v);
}

export async function updateVendor(req: Request, res: Response) {
  const input = vendorInput.partial().parse(req.body);
  const v = await prisma.vendor.update({ where: { id: param(req, 'id') }, data: { ...input, ...(input.email !== undefined ? { email: input.email || null } : {}) } });
  res.json(v);
}

export async function removeVendor(req: Request, res: Response) {
  const id = param(req, 'id');
  if (await prisma.purchaseOrder.count({ where: { vendorId: id } })) throw new HttpError(400, 'This vendor has purchase orders, so it cannot be removed.');
  await prisma.vendor.delete({ where: { id } });
  res.status(204).end();
}

interface PoItem { name: string; qty: number; unit?: string; rate: number }
const poItem = z.object({ name: z.string().trim().min(1).max(120), qty: z.coerce.number().min(0).max(1_000_000), unit: z.string().trim().max(20).optional(), rate: money });
const poInput = z.object({
  title: z.string().trim().min(1, 'Name the order').max(160),
  vendorId: z.string().min(1, 'Pick a vendor'),
  orderId: z.string().nullable().optional(),
  items: z.array(poItem).max(100).default([]),
  amount: money.optional(),
  deliveryDate: day.nullable().optional(),
  notes: z.string().max(2000).optional(),
});

const poInclude = { vendor: { select: { id: true, name: true } }, order: { select: { id: true, title: true, number: true } } } satisfies Prisma.PurchaseOrderInclude;
const itemsTotal = (items: PoItem[]) => round(items.reduce((a, i) => a + i.qty * i.rate, 0));

export async function listPurchases(req: Request, res: Response) {
  const orderId = typeof req.query.orderId === 'string' ? req.query.orderId : undefined;
  const list = await prisma.purchaseOrder.findMany({ where: orderId ? { orderId } : {}, include: poInclude, orderBy: { createdAt: 'desc' } });
  const today = indiaDay();
  res.json(list.map((p) => poOut(p, today)));
}

export async function createPurchase(req: Request, res: Response) {
  const input = poInput.parse(req.body);
  const amount = input.items.length ? itemsTotal(input.items) : input.amount ?? 0;
  if (amount <= 0) throw new HttpError(400, 'Add the items or the order amount');
  const po = await withNextNumber('PO', (number) => prisma.purchaseOrder.create({
    data: {
      number, title: input.title, vendorId: input.vendorId, orderId: input.orderId || null, items: input.items as unknown as Prisma.InputJsonValue, amount,
      deliveryDate: input.deliveryDate ? dayToDate(input.deliveryDate) : null, notes: input.notes ?? '', createdBy: actor(req),
      // A purchase raised by an admin needs no second approval.
      state: isAdmin(req) ? 'approved' : 'requested', approvedBy: isAdmin(req) ? actor(req) : null,
    },
    include: poInclude,
  }));
  res.status(201).json(poOut(po));
}

const poPatch = poInput.partial().extend({ state: z.enum(PO_STATES).optional() });

export async function updatePurchase(req: Request, res: Response) {
  const input = poPatch.parse(req.body);
  const cur = await prisma.purchaseOrder.findUnique({ where: { id: param(req, 'id') } });
  if (!cur) throw new HttpError(404, 'Purchase order not found');
  if (input.state && input.state !== cur.state && cur.state === 'requested' && input.state !== 'cancelled' && !isAdmin(req)) {
    throw new HttpError(403, 'An admin approves purchase requests.');
  }
  const amount = input.items?.length ? itemsTotal(input.items) : input.amount;
  const po = await prisma.purchaseOrder.update({
    where: { id: cur.id },
    data: {
      ...(input.title ? { title: input.title } : {}), ...(input.vendorId ? { vendorId: input.vendorId } : {}),
      ...(input.orderId !== undefined ? { orderId: input.orderId || null } : {}),
      ...(input.items ? { items: input.items as unknown as Prisma.InputJsonValue } : {}),
      ...(amount !== undefined && amount > 0 ? { amount } : {}),
      ...(input.deliveryDate !== undefined ? { deliveryDate: input.deliveryDate ? dayToDate(input.deliveryDate) : null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.state ? {
        state: input.state,
        ...(cur.state === 'requested' && input.state !== 'cancelled' && input.state !== 'requested' ? { approvedBy: actor(req) } : {}),
        deliveredAt: input.state === 'delivered' ? cur.deliveredAt ?? new Date() : null,
      } : {}),
    },
    include: poInclude,
  });
  res.json(poOut(po));
}

const payInput = z.object({ amount: money, tdsAmount: money.default(0) });

/** Record money paid to the vendor (TDS deducted is kept with it). */
export async function payPurchase(req: Request, res: Response) {
  const input = payInput.parse(req.body);
  const cur = await prisma.purchaseOrder.findUnique({ where: { id: param(req, 'id') } });
  if (!cur) throw new HttpError(404, 'Purchase order not found');
  if (cur.state === 'requested' || cur.state === 'cancelled') throw new HttpError(400, 'Approve the order before paying the vendor');
  const paid = round(num(cur.paidAmount) + input.amount + input.tdsAmount);
  if (paid > num(cur.amount) + 0.5) throw new HttpError(400, 'That is more than the order amount');
  const po = await prisma.purchaseOrder.update({
    where: { id: cur.id },
    data: { paidAmount: paid, tdsAmount: round(num(cur.tdsAmount) + input.tdsAmount) },
    include: poInclude,
  });
  res.json(poOut(po));
}

export async function removePurchase(req: Request, res: Response) {
  await prisma.purchaseOrder.delete({ where: { id: param(req, 'id') } });
  res.status(204).end();
}

/* ------------------------------------------------------------------ */
/* Team chat                                                           */
/* ------------------------------------------------------------------ */

export async function chatThreads(req: Request, res: Response) {
  const orders = await prisma.billingOrder.findMany({
    where: { status: { not: 'cancelled' } },
    select: { id: true, number: true, title: true, stage: true, siteAddress: true, customer: { select: { name: true, city: true } }, chat: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  const unread = await unreadFor(req.user?.id, orders.map((o) => o.id));
  res.json(orders
    .map((o) => ({ id: o.id, number: o.number, title: o.title, stage: o.stage, client: o.customer.name, city: o.customer.city ?? o.siteAddress ?? '', last: o.chat[0] ? { body: o.chat[0].body, userName: o.chat[0].userName, createdAt: o.chat[0].createdAt } : null, unread: unread.get(o.id) ?? 0 }))
    .sort((a, b) => (b.last?.createdAt.getTime() ?? 0) - (a.last?.createdAt.getTime() ?? 0)));
}

export async function chatMessages(req: Request, res: Response) {
  const orderId = param(req, 'id');
  const after = typeof req.query.after === 'string' ? new Date(req.query.after) : null;
  const msgs = await prisma.chatMessage.findMany({
    where: { orderId, ...(after && !Number.isNaN(after.getTime()) ? { createdAt: { gt: after } } : {}) },
    orderBy: { createdAt: 'asc' }, take: 500,
  });
  if (req.user?.id) {
    await prisma.chatRead.upsert({ where: { userId_orderId: { userId: req.user.id, orderId } }, create: { userId: req.user.id, orderId, lastReadAt: new Date() }, update: { lastReadAt: new Date() } });
  }
  res.json(msgs);
}

export async function postChat(req: Request, res: Response) {
  const { body } = z.object({ body: z.string().trim().min(1).max(4000) }).parse(req.body);
  const orderId = param(req, 'id');
  if (!(await prisma.billingOrder.findUnique({ where: { id: orderId }, select: { id: true } }))) throw new HttpError(404, 'Project not found');
  const users = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true } });
  const lower = body.toLowerCase();
  const mentions = users.filter((u) => lower.includes(`@${u.name.toLowerCase()}`)).map((u) => u.id);
  const msg = await prisma.chatMessage.create({ data: { orderId, body, mentions, userId: req.user?.id ?? null, userName: req.user?.name ?? 'Team' } });
  if (req.user?.id) {
    await prisma.chatRead.upsert({ where: { userId_orderId: { userId: req.user.id, orderId } }, create: { userId: req.user.id, orderId, lastReadAt: new Date() }, update: { lastReadAt: new Date() } });
  }
  res.status(201).json(msg);
}

/** WhatsApp messages with leads and clients (from the calling module's message log), newest conversation first. */
export async function whatsappInbox(_req: Request, res: Response) {
  const logs = await prisma.callLog.findMany({
    where: { channel: 'whatsapp' }, orderBy: { createdAt: 'desc' }, take: 400,
    select: { id: true, direction: true, kind: true, status: true, summary: true, messageText: true, createdAt: true, lead: { select: { id: true, name: true, status: true } } },
  });
  const by = new Map<string, { lead: { id: string; name: string; status: string }; messages: typeof logs; inbound: number }>();
  for (const l of logs) {
    const row = by.get(l.lead.id) ?? { lead: l.lead, messages: [], inbound: 0 };
    row.messages.push(l);
    if (l.direction === 'inbound') row.inbound += 1;
    by.set(l.lead.id, row);
  }
  res.json([...by.values()].map((r) => ({ lead: r.lead, inbound: r.inbound, count: r.messages.length, messages: r.messages.slice(0, 30).reverse().map(({ lead: _l, ...m }) => m) })));
}

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

const STANDARD_MIN = 9 * 60;

function workedMinutes(a: { checkInAt: Date | null; checkOutAt: Date | null }, now = new Date()) {
  if (!a.checkInAt) return 0;
  return Math.max(0, Math.round(((a.checkOutAt ?? now).getTime() - a.checkInAt.getTime()) / 60000));
}

/** Working days (Monday to Saturday) from the 1st of the month to `today`. */
function workingDays(today: string) {
  const out: string[] = [];
  for (let d = dayToDate(`${today.slice(0, 8)}01`); dateToDay(d) <= today; d = new Date(d.getTime() + DAY_MS)) {
    if (d.getUTCDay() !== 0) out.push(dateToDay(d));
  }
  return out;
}

export async function attendanceDay(req: Request, res: Response) {
  const dayStr = typeof req.query.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.day) ? req.query.day : indiaDay();
  const days = workingDays(dayStr);
  const [users, records, month] = await Promise.all([
    prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }),
    prisma.attendance.findMany({ where: { day: dayStr } }),
    prisma.attendance.findMany({ where: { day: { in: days } }, select: { userId: true, day: true, status: true } }),
  ]);
  const byUser = new Map(records.map((r) => [r.userId, r]));
  const now = new Date();
  const isToday = dayStr === indiaDay();
  const rows = users.map((u) => {
    const r = byUser.get(u.id) ?? null;
    const mine = month.filter((m) => m.userId === u.id);
    const leave = mine.filter((m) => m.status === 'leave').length;
    const present = mine.filter((m) => m.status === 'present' || m.status === 'wfh').length;
    const counted = Math.max(1, days.length - leave - (isToday && !r ? 1 : 0));
    const worked = r ? workedMinutes(r, now) : 0;
    const status = r?.status ?? (isToday ? 'not_in' : 'absent');
    return {
      user: u,
      status,
      record: r && { ...r, workedMin: worked },
      workedMin: worked,
      overtimeMin: r?.checkOutAt ? worked - STANDARD_MIN : 0,
      score: Math.min(100, Math.round((present / counted) * 100)),
    };
  });
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  res.json({
    day: dayStr, isToday, standardMin: STANDARD_MIN,
    totals: { total: rows.length, present: count('present'), absent: count('absent'), leave: count('leave'), wfh: count('wfh'), notIn: count('not_in') },
    rows,
  });
}

export async function myAttendance(req: Request, res: Response) {
  if (!req.user) throw new HttpError(401, 'Sign in');
  const r = await prisma.attendance.findUnique({ where: { userId_day: { userId: req.user.id, day: indiaDay() } } });
  res.json(r ? { ...r, workedMin: workedMinutes(r) } : null);
}

const checkInInput = z.object({
  place: z.enum(['office', 'site', 'visit', 'home']).default('office'),
  placeNote: z.string().trim().max(200).optional(),
});

export async function checkIn(req: Request, res: Response) {
  if (!req.user) throw new HttpError(401, 'Sign in');
  const input = checkInInput.parse(req.body);
  const today = indiaDay();
  const userId = req.user.id;
  const cur = await prisma.attendance.findUnique({ where: { userId_day: { userId, day: today } } });
  const status = input.place === 'home' ? 'wfh' : 'present';
  const r = cur
    ? await prisma.attendance.update({ where: { id: cur.id }, data: { status, place: input.place, placeNote: input.placeNote ?? cur.placeNote, checkInAt: cur.checkInAt ?? new Date(), checkOutAt: null, updatedBy: actor(req) } })
    : await prisma.attendance.create({ data: { userId, day: today, status, place: input.place, placeNote: input.placeNote ?? null, checkInAt: new Date(), updatedBy: actor(req) } });
  res.json({ ...r, workedMin: workedMinutes(r) });
}

export async function checkOut(req: Request, res: Response) {
  if (!req.user) throw new HttpError(401, 'Sign in');
  const cur = await prisma.attendance.findUnique({ where: { userId_day: { userId: req.user.id, day: indiaDay() } } });
  if (!cur?.checkInAt) throw new HttpError(400, 'Check in first');
  const r = await prisma.attendance.update({ where: { id: cur.id }, data: { checkOutAt: new Date(), updatedBy: actor(req) } });
  res.json({ ...r, workedMin: workedMinutes(r) });
}

const visitInput = z.object({ minutes: z.coerce.number().int().min(5).max(720), placeNote: z.string().trim().max(200).optional() });

/** Add a client or site visit to today (minutes spent). */
export async function addVisit(req: Request, res: Response) {
  if (!req.user) throw new HttpError(401, 'Sign in');
  const input = visitInput.parse(req.body);
  const cur = await prisma.attendance.findUnique({ where: { userId_day: { userId: req.user.id, day: indiaDay() } } });
  if (!cur?.checkInAt) throw new HttpError(400, 'Check in first');
  const r = await prisma.attendance.update({
    where: { id: cur.id },
    data: { visits: cur.visits + 1, visitMinutes: cur.visitMinutes + input.minutes, ...(input.placeNote ? { placeNote: input.placeNote, place: 'visit' } : {}), updatedBy: actor(req) },
  });
  res.json({ ...r, workedMin: workedMinutes(r) });
}

const setInput = z.object({
  status: z.enum(['present', 'absent', 'leave', 'wfh']),
  checkIn: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  checkOut: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  place: z.enum(['office', 'site', 'visit', 'home']).nullable().optional(),
  placeNote: z.string().trim().max(200).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

/** Admin: set or correct someone's day (leave, absent, times). */
export async function setAttendance(req: Request, res: Response) {
  const input = setInput.parse(req.body);
  const userId = param(req, 'userId');
  const d = day.parse(param(req, 'day'));
  const at = (hhmm: string | null | undefined) => (hhmm ? new Date(`${d}T${hhmm}:00+05:30`) : null);
  const working = input.status === 'present' || input.status === 'wfh';
  const data = {
    status: input.status,
    checkInAt: working ? at(input.checkIn) : null,
    checkOutAt: working ? at(input.checkOut) : null,
    place: working ? input.place ?? (input.status === 'wfh' ? 'home' : 'office') : null,
    placeNote: input.placeNote ?? null, note: input.note ?? null, updatedBy: actor(req),
  };
  if (data.checkInAt && data.checkOutAt && data.checkOutAt <= data.checkInAt) throw new HttpError(400, 'Check-out must be after check-in');
  const r = await prisma.attendance.upsert({ where: { userId_day: { userId, day: d } }, create: { userId, day: d, ...data }, update: data });
  res.json({ ...r, workedMin: workedMinutes(r) });
}
