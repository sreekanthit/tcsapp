/**
 * The signed-in company: its profile and branding, getting started steps,
 * and its subscription (plans, test-mode checkout, plan bills).
 * Plus the super admin screens for The Cubik Spaces team.
 */
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prismaAll } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { OWNER_COMPANY_ID } from '../services/tenant.js';
import { PAYMENTS_MODE, PLAN_GST_PERCENT, TRIAL_DAYS, companyAccess, companyOut, companyUsage, invoiceOut, planOut, startCheckout } from '../services/saas.js';

const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #C6A77B');
// Logos are kept as small data URLs (about 300 KB at most) so they work in PDFs and offline.
const logo = z.string().max(420_000).regex(/^data:image\/(png|jpe?g|webp);base64,/, 'Use a PNG or JPG logo').nullable();

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(20).optional(),
  city: z.string().trim().max(80).optional(),
  tagline: z.string().trim().max(60).optional(),
  logo: logo.optional(),
  primaryColor: hex.optional(),
  accentColor: hex.optional(),
  onboarding: z.record(z.boolean()).optional(),
});

const cid = (req: Request) => req.user!.companyId;

export async function getCompany(req: Request, res: Response) {
  const c = await prismaAll.company.findUnique({ where: { id: cid(req) } });
  if (!c) throw new HttpError(404, 'Company not found');
  const plan = await prismaAll.saasPlan.findUnique({ where: { id: c.planId } });
  res.json({ company: companyOut(c), plan: plan ? planOut(plan) : null, usage: await companyUsage(c.id) });
}

/** Admins change the name, logo, colours and contact details shown on screens and PDFs. */
export async function updateCompany(req: Request, res: Response) {
  const b = profileSchema.parse(req.body);
  if (req.user!.role !== 'admin' && Object.keys(b).some((k) => k !== 'onboarding')) throw new HttpError(403, 'Only administrators can change the company details');
  const cur = await prismaAll.company.findUnique({ where: { id: cid(req) } });
  if (!cur) throw new HttpError(404, 'Company not found');
  const { onboarding, ...rest } = b;
  const c = await prismaAll.company.update({
    where: { id: cur.id },
    data: { ...rest, ...(onboarding ? { onboarding: { ...((cur.onboarding ?? {}) as Record<string, boolean>), ...onboarding } } : {}) },
  });
  res.json({ company: companyOut(c) });
}

/* ---------------- Subscription ---------------- */

export async function subscription(req: Request, res: Response) {
  const c = await prismaAll.company.findUnique({ where: { id: cid(req) } });
  if (!c) throw new HttpError(404, 'Company not found');
  const [plans, invoices, usage] = await Promise.all([
    prismaAll.saasPlan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    prismaAll.saasInvoice.findMany({ where: { companyId: c.id }, orderBy: { createdAt: 'desc' }, take: 24 }),
    companyUsage(c.id),
  ]);
  res.json({
    company: companyOut(c),
    plans: plans.map(planOut),
    invoices: invoices.map(invoiceOut),
    usage,
    paymentsMode: PAYMENTS_MODE,
    gstPercent: PLAN_GST_PERCENT,
    trialDays: TRIAL_DAYS,
  });
}

const checkoutSchema = z.object({ planId: z.string().min(1), cycle: z.enum(['monthly', 'yearly']).default('monthly') });

/** Test mode only: no card is asked for and no money moves. */
export async function checkout(req: Request, res: Response) {
  if (req.user!.role !== 'admin') throw new HttpError(403, 'Only administrators can change the plan');
  const b = checkoutSchema.parse(req.body);
  const r = await startCheckout(cid(req), b.planId, b.cycle);
  res.json({ company: companyOut(r.company), invoice: invoiceOut(r.invoice), paymentsMode: PAYMENTS_MODE });
}

/* ---------------- Super admin (The Cubik Spaces team) ---------------- */

export async function platformCompanies(_req: Request, res: Response) {
  const companies = await prismaAll.company.findMany({ orderBy: { createdAt: 'desc' } });
  const ids = companies.map((c) => c.id);
  const [users, leads, quotes, revenue, lastLogins] = await Promise.all([
    prismaAll.user.groupBy({ by: ['companyId'], where: { companyId: { in: ids }, isActive: true }, _count: { _all: true } }),
    prismaAll.lead.groupBy({ by: ['companyId'], where: { companyId: { in: ids } }, _count: { _all: true } }),
    prismaAll.codeQuotation.groupBy({ by: ['companyId'], where: { companyId: { in: ids }, deletedAt: null }, _count: { _all: true } }),
    prismaAll.saasInvoice.groupBy({ by: ['companyId'], where: { companyId: { in: ids } }, _sum: { total: true } }),
    prismaAll.user.findMany({ where: { companyId: { in: ids }, role: 'admin' }, orderBy: { createdAt: 'asc' }, select: { companyId: true, name: true, email: true } }),
  ]);
  const count = (rows: { companyId: string; _count: { _all: number } }[], id: string) => rows.find((r) => r.companyId === id)?._count._all ?? 0;
  res.json(
    companies.map((c) => ({
      ...companyOut(c),
      logo: undefined,
      notes: c.notes,
      users: count(users, c.id),
      leads: count(leads, c.id),
      quotations: count(quotes, c.id),
      billed: Number(revenue.find((r) => r.companyId === c.id)?._sum.total ?? 0),
      owner: lastLogins.find((u) => u.companyId === c.id) ?? null,
    })),
  );
}

const companyAdminSchema = z.object({
  status: z.enum(['trial', 'active', 'past_due', 'suspended', 'cancelled']).optional(),
  planId: z.string().optional(),
  extendTrialDays: z.number().int().min(1).max(90).optional(),
  paidUntil: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).optional(),
});

/** Pause, restart, move to another plan or give more trial days. */
export async function platformUpdateCompany(req: Request, res: Response) {
  const id = String(req.params.id);
  if (id === OWNER_COMPANY_ID) throw new HttpError(400, 'The Cubik Spaces owns the app and cannot be changed here.');
  const b = companyAdminSchema.parse(req.body);
  const c = await prismaAll.company.findUnique({ where: { id } });
  if (!c) throw new HttpError(404, 'Company not found');
  if (b.planId && !(await prismaAll.saasPlan.findUnique({ where: { id: b.planId } }))) throw new HttpError(400, 'No such plan');
  const data: Record<string, unknown> = {};
  if (b.status) data.status = b.status;
  if (b.planId) data.planId = b.planId;
  if (b.notes !== undefined) data.notes = b.notes;
  if (b.paidUntil !== undefined) data.paidUntil = b.paidUntil ? new Date(b.paidUntil) : null;
  if (b.extendTrialDays) {
    const from = c.trialEndsAt && c.trialEndsAt > new Date() ? c.trialEndsAt : new Date();
    data.trialEndsAt = new Date(from.getTime() + b.extendTrialDays * 24 * 60 * 60 * 1000);
    data.status = 'trial';
  }
  const saved = await prismaAll.company.update({ where: { id }, data });
  res.json({ ...companyOut(saved), access: companyAccess(saved) });
}

export async function platformPlans(_req: Request, res: Response) {
  res.json((await prismaAll.saasPlan.findMany({ orderBy: { sortOrder: 'asc' } })).map(planOut));
}

const planSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  priceMonthly: z.number().min(0).max(10_000_000).optional(),
  priceYearly: z.number().min(0).max(100_000_000).optional(),
  maxUsers: z.number().int().min(0).max(100_000).optional(),
  maxLeads: z.number().int().min(0).max(10_000_000).optional(),
  features: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
  isActive: z.boolean().optional(),
});

/** Change a plan's price, limits or feature list. Bills already made keep their amounts. */
export async function platformUpdatePlan(req: Request, res: Response) {
  const b = planSchema.parse(req.body);
  const p = await prismaAll.saasPlan.update({ where: { id: String(req.params.id) }, data: b });
  res.json(planOut(p));
}
