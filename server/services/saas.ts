/**
 * The app as a service: companies, plans, trials and what a company may do today.
 *
 * Payments are in test mode: choosing a plan records a bill marked "test" and moves
 * the paid-until date, but no money is taken and nothing is sent to anyone.
 * A real payment gateway can be added later behind `startCheckout`.
 */
import bcrypt from 'bcryptjs';
import type { Company, Prisma } from '@prisma/client';
import { prisma, prismaAll } from './prisma.js';
import { OWNER_COMPANY_ID, rememberCompanyName, runAsCompany } from './tenant.js';
import { DEFAULT_PRICING } from './shared.js';
import { pricingToDb } from './mappers.js';
import { HttpError } from '../middleware/errors.js';

export const TRIAL_DAYS = 14;
export const PAYMENTS_MODE = 'test' as const;
export const PLAN_GST_PERCENT = 18;

const DAY = 24 * 60 * 60 * 1000;
const num = (d: Prisma.Decimal | number | null | undefined) => Number(d ?? 0);

/** What the company can do right now. */
export function companyAccess(c: Pick<Company, 'id' | 'status' | 'trialEndsAt' | 'paidUntil'>, now = new Date()) {
  if (c.id === OWNER_COMPANY_ID) return { state: 'owner' as const, canWrite: true, daysLeft: null as number | null, message: '' };
  if (c.status === 'suspended' || c.status === 'cancelled') return { state: 'paused' as const, canWrite: false, daysLeft: 0, message: 'This company account is paused. Please contact The Cubik Spaces.' };
  if (c.status === 'trial') {
    const end = c.trialEndsAt ?? now;
    const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY));
    return end > now
      ? { state: 'trial' as const, canWrite: true, daysLeft, message: '' }
      : { state: 'expired' as const, canWrite: false, daysLeft: 0, message: 'Your free trial has ended. Choose a plan under Subscription to keep adding work. Your data is safe.' };
  }
  const until = c.paidUntil;
  if (until && until > now) return { state: 'active' as const, canWrite: true, daysLeft: Math.ceil((until.getTime() - now.getTime()) / DAY), message: '' };
  // A few days of grace after the paid period ends.
  if (until && until.getTime() + 5 * DAY > now.getTime()) return { state: 'grace' as const, canWrite: true, daysLeft: 0, message: 'Your plan period has ended. Renew under Subscription to avoid a pause.' };
  return { state: 'expired' as const, canWrite: false, daysLeft: 0, message: 'Your plan has ended. Renew it under Subscription to keep adding work. Your data is safe.' };
}

export function planOut(p: { id: string; name: string; priceMonthly: Prisma.Decimal; priceYearly: Prisma.Decimal; maxUsers: number; maxLeads: number; features: Prisma.JsonValue; sortOrder: number; isActive: boolean }) {
  return { id: p.id, name: p.name, priceMonthly: num(p.priceMonthly), priceYearly: num(p.priceYearly), maxUsers: p.maxUsers, maxLeads: p.maxLeads, features: Array.isArray(p.features) ? (p.features as string[]) : [], sortOrder: p.sortOrder, isActive: p.isActive };
}

export async function planFor(planId: string) {
  return prismaAll.saasPlan.findUnique({ where: { id: planId } });
}

/** Usage numbers shown on the subscription page and checked against the plan. */
export async function companyUsage(companyId: string) {
  const [users, leads, quotations] = await Promise.all([
    prismaAll.user.count({ where: { companyId, isActive: true } }),
    prismaAll.lead.count({ where: { companyId } }),
    prismaAll.codeQuotation.count({ where: { companyId, deletedAt: null } }),
  ]);
  return { users, leads, quotations };
}

/** Throws when adding one more team member would go past the plan. */
export async function checkSeat(companyId: string) {
  if (companyId === OWNER_COMPANY_ID) return;
  const c = await prismaAll.company.findUnique({ where: { id: companyId } });
  if (!c) throw new HttpError(404, 'Company not found');
  const plan = await planFor(c.planId);
  if (!plan || !plan.maxUsers) return;
  const used = await prismaAll.user.count({ where: { companyId, isActive: true } });
  if (used >= plan.maxUsers) throw new HttpError(402, `Your ${plan.name} plan has room for ${plan.maxUsers} team members. Choose a bigger plan under Subscription to add more.`);
}

/** Throws when adding one more lead would go past the plan. */
export async function checkLeadLimit(companyId: string) {
  if (companyId === OWNER_COMPANY_ID) return;
  const c = await prismaAll.company.findUnique({ where: { id: companyId }, select: { planId: true } });
  const plan = c ? await planFor(c.planId) : null;
  if (!plan || !plan.maxLeads) return;
  const used = await prismaAll.lead.count({ where: { companyId } });
  if (used >= plan.maxLeads) throw new HttpError(402, `Your ${plan.name} plan has room for ${plan.maxLeads} leads. Choose a bigger plan under Subscription to add more.`);
}

/** Letters for a company's numbers: "Sri Sai Interiors" -> "SSI" (made unique with a digit if needed). */
async function makeCode(name: string) {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  let base = words.length >= 2 ? words.slice(0, 3).map((w) => w[0]).join('') : (words[0] ?? 'CO').slice(0, 3);
  if (base.length < 2) base = (base + 'CO').slice(0, 3);
  for (let i = 0; i < 50; i++) {
    const code = i ? `${base}${i + 1}` : base;
    if (code === 'TCS' && i === 0) continue;
    if (!(await prismaAll.company.findUnique({ where: { code } }))) return code;
  }
  return `${base}${Date.now().toString().slice(-4)}`;
}

export interface SignupInput {
  companyName: string;
  city?: string;
  phone?: string;
  name: string;
  email: string;
  password: string;
}

/**
 * Creates a company on a free trial with its first administrator, starting prices
 * (the app's defaults, never another company's) and AI calling settings with test
 * mode on, so nothing is ever sent for it until it is set up.
 */
export async function createCompany(input: SignupInput) {
  const email = input.email.trim().toLowerCase();
  if (await prismaAll.user.findUnique({ where: { email } })) throw new HttpError(409, 'This email already has an account. Please sign in instead.');
  const code = await makeCode(input.companyName);
  const company = await prismaAll.company.create({
    data: {
      name: input.companyName.trim(),
      code,
      email,
      phone: input.phone?.trim() ?? '',
      city: input.city?.trim() ?? '',
      status: 'trial',
      planId: 'trial',
      trialEndsAt: new Date(Date.now() + TRIAL_DAYS * DAY),
      onboarding: {},
    },
  });
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await runAsCompany(company.id, async () => {
    const u = await prisma.user.create({ data: { name: input.name.trim(), email, role: 'admin', passwordHash } });
    const rules = {
      ...DEFAULT_PRICING,
      company: { name: company.name, address: company.city, phone: company.phone, email, gstin: '', state: 'Telangana' },
    };
    await prisma.pricingRule.create({ data: { ...pricingToDb(rules), accessories: rules.accessories as unknown as Prisma.InputJsonValue, isActive: true, createdById: u.id } });
    await prismaAll.callingSettings.upsert({ where: { id: company.id }, update: {}, create: { id: company.id, testMode: true, autoCallNewLeads: false, autoFollowUps: false, autoBillReminders: false } });
    return u;
  });
  return { company, user };
}

/** Test-mode checkout: records a bill marked "test" and extends the plan. No money moves. */
export async function startCheckout(companyId: string, planId: string, cycle: 'monthly' | 'yearly') {
  if (companyId === OWNER_COMPANY_ID) throw new HttpError(400, 'The Cubik Spaces owns the app and needs no plan.');
  const plan = await planFor(planId);
  if (!plan || !plan.isActive || plan.id === 'trial') throw new HttpError(400, 'Please choose a plan.');
  const c = await prismaAll.company.findUnique({ where: { id: companyId } });
  if (!c) throw new HttpError(404, 'Company not found');
  const amount = cycle === 'yearly' ? num(plan.priceYearly) : num(plan.priceMonthly);
  const gst = Math.round(amount * PLAN_GST_PERCENT) / 100;
  const now = new Date();
  const from = c.paidUntil && c.paidUntil > now && c.planId === plan.id ? c.paidUntil : now;
  const to = new Date(from);
  to.setMonth(to.getMonth() + (cycle === 'yearly' ? 12 : 1));
  const year = now.getFullYear();
  const count = await prismaAll.saasInvoice.count({ where: { number: { startsWith: `CS-SUB-${year}-` } } });
  return prismaAll.$transaction(async (tx) => {
    const invoice = await tx.saasInvoice.create({
      data: {
        companyId,
        number: `CS-SUB-${year}-${String(count + 1).padStart(4, '0')}`,
        planId: plan.id,
        cycle,
        amount,
        gst,
        total: amount + gst,
        periodStart: from,
        periodEnd: to,
        status: 'test_paid',
        gateway: PAYMENTS_MODE,
        gatewayRef: `test_${Date.now().toString(36)}`,
      },
    });
    const company = await tx.company.update({ where: { id: companyId }, data: { planId: plan.id, status: 'active', billingCycle: cycle, paidUntil: to } });
    return { invoice, company };
  });
}

export function invoiceOut(i: { id: string; number: string; planId: string; cycle: string; amount: Prisma.Decimal; gst: Prisma.Decimal; total: Prisma.Decimal; periodStart: Date; periodEnd: Date; status: string; gateway: string; createdAt: Date }) {
  return { id: i.id, number: i.number, planId: i.planId, cycle: i.cycle, amount: num(i.amount), gst: num(i.gst), total: num(i.total), periodStart: i.periodStart.toISOString(), periodEnd: i.periodEnd.toISOString(), status: i.status, gateway: i.gateway, createdAt: i.createdAt.toISOString() };
}

/** Load a company's name for customer-facing text (pages opened from a link). */
export async function ensureCompanyName(companyId: string) {
  if (companyId === OWNER_COMPANY_ID) return;
  const c = await prismaAll.company.findUnique({ where: { id: companyId }, select: { name: true } });
  if (c) rememberCompanyName(companyId, c.name);
}

export function companyOut(c: Company) {
  rememberCompanyName(c.id, c.name);
  return {
    id: c.id,
    name: c.name,
    code: c.code,
    email: c.email,
    phone: c.phone,
    city: c.city,
    logo: c.logo,
    primaryColor: c.primaryColor,
    accentColor: c.accentColor,
    tagline: c.tagline,
    status: c.status,
    planId: c.planId,
    trialEndsAt: c.trialEndsAt?.toISOString() ?? null,
    paidUntil: c.paidUntil?.toISOString() ?? null,
    billingCycle: c.billingCycle,
    onboarding: (c.onboarding ?? {}) as Record<string, boolean>,
    isOwner: c.id === OWNER_COMPANY_ID,
    access: companyAccess(c),
    createdAt: c.createdAt.toISOString(),
  };
}
