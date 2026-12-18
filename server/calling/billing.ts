/**
 * Billing: payment schedules, payments with their invoices, and payment reminders
 * to the client by WhatsApp and email.
 *
 * - Every payment gets its own invoice number (TCS-INV-2026-0001) and a snapshot
 *   of the totals at that moment: contract value, received so far, pending balance.
 * - Reminders: one "due soon" reminder a few days before an instalment is due, then
 *   an "overdue" reminder every few days (up to a limit) until it is paid.
 * - Test mode (AI Calling Setup): nothing is sent, messages are only saved on the
 *   client's history. The automatic reminders only run when test mode is off.
 */
import { createHmac } from 'node:crypto';
import type { Agreement, BillingOrder, Customer, Lead, Payment, PaymentInstalment, Prisma } from '@prisma/client';
import { prisma, prismaAll } from '../services/prisma.js';
import { config } from '../services/config.js';
import { HttpError } from '../middleware/errors.js';
import { callingEnv } from './env.js';
import { sendLeadMessage } from './messages.js';
import { getSettings, indiaClock, indiaDay, normalizePhone, type Settings } from './util.js';
import type { MessageChannel, MessageKind } from './providers/messaging.js';
import type { Lang } from './prompts.js';
import { currentCompanyId } from '../services/tenant.js';

export type OrderFull = BillingOrder & { customer: Customer; instalments: PaymentInstalment[]; payments: Payment[] };

/* ---------------- Money and dates ---------------- */

export const num = (d: Prisma.Decimal | number | string | null | undefined) => Math.round(Number(d ?? 0) * 100) / 100;

/** ₹15,00,000 (Indian grouping). Paise only when there are any. */
export function inr(n: number) {
  const r = Math.round(n * 100) / 100;
  const whole = Number.isInteger(r);
  return `₹${r.toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** 'YYYY-MM-DD' → the stored date (midnight UTC of that India calendar day). */
export const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`);
/** Stored date → 'YYYY-MM-DD'. */
export const dateToDay = (d: Date) => d.toISOString().slice(0, 10);

/** "20 Dec 2026" in the client's language. */
export function dayLabel(d: Date | string, lang: Lang = 'en') {
  const date = typeof d === 'string' ? dayToDate(d) : d;
  const locale = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

const daysBetween = (a: string, b: string) => Math.round((dayToDate(b).getTime() - dayToDate(a).getTime()) / 86_400_000);

/** Indian amount in words: "Fifteen Lakh Rupees Only". */
export function amountInWords(n: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? ' ' + a[x % 10] : ''}`);
  const three = (x: number) => (x >= 100 ? `${a[Math.floor(x / 100)]} Hundred${x % 100 ? ' ' + two(x % 100) : ''}` : two(x));
  let rupees = Math.floor(n);
  const paise = Math.round((n - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';
  const parts: string[] = [];
  const crore = Math.floor(rupees / 1e7);
  rupees %= 1e7;
  const lakh = Math.floor(rupees / 1e5);
  rupees %= 1e5;
  const thousand = Math.floor(rupees / 1e3);
  rupees %= 1e3;
  if (crore) parts.push(`${crore >= 1000 ? amountInWords(crore).replace(' Rupees Only', '') : three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (rupees) parts.push(three(rupees));
  return `${parts.join(' ') || 'Zero'} Rupees${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}

/* ---------------- Numbers (TCS-INV-2026-0001) ---------------- */

/** The company's letters at the start of its numbers (TCS for The Cubik Spaces). */
export async function companyCode() {
  const c = await prismaAll.company.findUnique({ where: { id: currentCompanyId() }, select: { code: true } });
  return c?.code ?? 'TCS';
}

export type NumberKind = 'ORD' | 'INV' | 'AGR' | 'PO';

async function lastNumber(kind: NumberKind, prefix: string) {
  const where = { number: { startsWith: prefix } };
  if (kind === 'ORD') return (await prisma.billingOrder.findFirst({ where, orderBy: { number: 'desc' }, select: { number: true } }))?.number;
  if (kind === 'PO') return (await prisma.purchaseOrder.findFirst({ where, orderBy: { number: 'desc' }, select: { number: true } }))?.number;
  if (kind === 'AGR') return (await prisma.agreement.findFirst({ where, orderBy: { number: 'desc' }, select: { number: true } }))?.number;
  return (await prisma.payment.findFirst({ where: { invoiceNumber: { startsWith: prefix } }, orderBy: { invoiceNumber: 'desc' }, select: { invoiceNumber: true } }))?.invoiceNumber;
}

/** Runs `create` with the next free number; retries if two people save at the same moment. */
export async function withNextNumber<T>(kind: NumberKind, create: (number: string) => Promise<T>): Promise<T> {
  const prefix = `${await companyCode()}-${kind}-${indiaDay().slice(0, 4)}-`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const last = await lastNumber(kind, prefix);
    const next = (last ? Number(last.slice(prefix.length)) || 0 : 0) + 1 + attempt;
    try {
      return await create(`${prefix}${String(next).padStart(4, '0')}`);
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e;
    }
  }
  throw new Error('Could not get a new number, please try again.');
}

/* ---------------- Order summary ---------------- */

export interface InstalmentState {
  id: string;
  position: number;
  label: string;
  amount: number;
  dueDate: string | null;
  paid: number;
  remaining: number;
  /** paid | part | pending */
  status: 'paid' | 'part' | 'pending';
  overdue: boolean;
  overdueReminders: number;
  beforeReminderAt: Date | null;
  lastReminderAt: Date | null;
}

export interface OrderSummary {
  total: number;
  received: number;
  pending: number;
  fullyPaid: boolean;
  scheduleTotal: number;
  /** Schedule does not add up to the contract value. */
  scheduleMismatch: boolean;
  instalments: InstalmentState[];
  next: InstalmentState | null;
  overdueAmount: number;
  lastPaymentAt: string | null;
}

/** Money received is counted against the schedule in order: advance first, then the next step… */
export function allocate(instalments: PaymentInstalment[], received: number, today = indiaDay()): InstalmentState[] {
  let left = received;
  return [...instalments].sort((x, y) => x.position - y.position).map((i) => {
    const amount = num(i.amount);
    const paid = Math.max(0, Math.min(amount, Math.round(left * 100) / 100));
    left = Math.round((left - paid) * 100) / 100;
    const remaining = Math.round((amount - paid) * 100) / 100;
    const status = remaining <= 0.005 ? 'paid' : paid > 0 ? 'part' : 'pending';
    const dueDate = i.dueDate ? dateToDay(i.dueDate) : null;
    return {
      id: i.id, position: i.position, label: i.label, amount, dueDate, paid, remaining, status,
      overdue: status !== 'paid' && !!dueDate && dueDate < today,
      overdueReminders: i.overdueReminders, beforeReminderAt: i.beforeReminderAt, lastReminderAt: i.lastReminderAt,
    };
  });
}

export function orderSummary(order: Pick<OrderFull, 'total' | 'instalments' | 'payments'>, today = indiaDay()): OrderSummary {
  const total = num(order.total);
  const received = num(order.payments.reduce((s, p) => s + num(p.amount), 0));
  const pending = Math.max(0, num(total - received));
  const instalments = allocate(order.instalments, received, today);
  const scheduleTotal = num(instalments.reduce((s, i) => s + i.amount, 0));
  const last = [...order.payments].sort((x, y) => y.receivedAt.getTime() - x.receivedAt.getTime())[0];
  return {
    total, received, pending, fullyPaid: pending <= 0.005, scheduleTotal,
    scheduleMismatch: instalments.length > 0 && Math.abs(scheduleTotal - total) > 0.5,
    instalments,
    next: instalments.find((i) => i.status !== 'paid') ?? null,
    overdueAmount: num(instalments.filter((i) => i.overdue).reduce((s, i) => s + i.remaining, 0)),
    lastPaymentAt: last ? dateToDay(last.receivedAt) : null,
  };
}

/** Default schedule: the company's usual 50% advance, 40% before dispatch, 10% after installation. */
export function defaultSchedule(total: number) {
  const steps = [
    { label: 'Advance (on confirming the order)', percent: 50 },
    { label: 'Before dispatch of materials', percent: 40 },
    { label: 'After installation', percent: 10 },
  ];
  let left = total;
  return steps.map((s, i) => {
    const amount = i === steps.length - 1 ? Math.round(left * 100) / 100 : Math.round((total * s.percent) / 100);
    left -= amount;
    return { label: s.label, amount, dueDate: null as string | null };
  });
}

/* ---------------- Signed document links ---------------- */

const docSecret = () => callingEnv.webhookSecret || config.jwtSecret;

/** Signed token for an invoice or agreement page (no sign-in needed to open it). */
export function docToken(kind: 'invoice' | 'agreement', id: string) {
  return createHmac('sha256', docSecret()).update(`${kind}:${id}`).digest('hex').slice(0, 32);
}
/** Link the app opens (relative, same server). */
export const docPath = (kind: 'invoice' | 'agreement', id: string) => `/api/hooks/${kind}/${encodeURIComponent(id)}?t=${docToken(kind, id)}`;
/** Link that can go to the client; only when PUBLIC_URL is set. */
export const docPublicUrl = (kind: 'invoice' | 'agreement', id: string) => (callingEnv.publicUrl ? `${callingEnv.publicUrl}${docPath(kind, id)}` : null);

/* ---------------- The client (lead) for messages ---------------- */

export async function ensureClientLead(customer: Customer): Promise<Lead> {
  let lead = await prisma.lead.findUnique({ where: { customerId: customer.id } });
  if (lead) return lead;
  const phone = normalizePhone(customer.phone);
  if (!phone) throw new HttpError(400, "This customer's phone number is not a valid Indian mobile number. Edit the customer first.");
  const byPhone = await prisma.lead.findFirst({ where: { phone } });
  lead = byPhone
    ? await prisma.lead.update({ where: { id: byPhone.id }, data: { customerId: byPhone.customerId ?? customer.id, email: byPhone.email ?? customer.email } })
    : await prisma.lead.create({ data: { name: customer.name, phone, email: customer.email, location: customer.city, source: 'customer', customerId: customer.id, status: 'Converted', convertedAt: new Date() } });
  return lead;
}

export interface SendResult {
  channel: MessageChannel;
  /** sent | test | blocked | failed */
  status: 'sent' | 'test' | 'blocked' | 'failed';
  reason?: string | null;
  logId?: string;
  at: string;
}

/** Sends one billing message on each channel asked for. Each channel is checked on its own (consent, opt-out). */
export async function sendBilling(opts: { customer: Customer; kind: MessageKind; channels: MessageChannel[]; detail: (lang: Lang) => string; title?: string; by: string; language?: Lang; settings?: Settings }): Promise<SendResult[]> {
  const settings = opts.settings ?? (await getSettings());
  const out: SendResult[] = [];
  let lead: Lead;
  try {
    lead = await ensureClientLead(opts.customer);
  } catch (e) {
    return opts.channels.map((channel) => ({ channel, status: 'failed' as const, reason: (e as Error).message, at: new Date().toISOString() }));
  }
  const language = opts.language ?? ((lead.language as Lang | null) || 'en');
  for (const channel of opts.channels) {
    try {
      const fresh = (await prisma.lead.findUnique({ where: { id: lead.id } })) ?? lead;
      const r = await sendLeadMessage(fresh, settings, { kind: opts.kind, language, channel, detail: opts.detail(language), title: opts.title, triggeredBy: opts.by });
      out.push({ channel, status: r.log.status === 'blocked' ? 'blocked' : r.sent ? 'sent' : 'test', reason: r.log.blockedReason ?? (r.sent ? null : r.log.summary), logId: r.log.id, at: new Date().toISOString() });
    } catch (e) {
      out.push({ channel, status: 'failed', reason: (e as Error).message, at: new Date().toISOString() });
    }
  }
  return out;
}

/* ---------------- Message texts ---------------- */

export function receiptDetail(order: BillingOrder, p: Payment, lang: Lang) {
  const amt = inr(num(p.amount));
  const date = dayLabel(p.receivedAt, lang);
  const total = inr(num(order.total));
  const got = inr(num(p.receivedToDate));
  const bal = inr(num(p.balanceAfter));
  const link = docPublicUrl('invoice', p.id);
  const done = num(p.balanceAfter) <= 0.005;
  const text = {
    en: `We received ${amt} on ${date}. Invoice ${p.invoiceNumber}. Total ${total} · received so far ${got} · ${done ? 'fully paid, no balance pending' : `pending balance ${bal}`}.${link ? ` Invoice: ${link}` : ''}`,
    te: `${date} న ${amt} అందింది. ఇన్‌వాయిస్ ${p.invoiceNumber}. మొత్తం ${total} · ఇప్పటివరకు అందింది ${got} · ${done ? 'పూర్తిగా చెల్లించారు, బ్యాలెన్స్ లేదు' : `బ్యాలెన్స్ ${bal}`}.${link ? ` ఇన్‌వాయిస్: ${link}` : ''}`,
    hi: `${date} को ${amt} प्राप्त हुए। इनवॉइस ${p.invoiceNumber}। कुल ${total} · अब तक प्राप्त ${got} · ${done ? 'पूरा भुगतान हो गया, कोई बकाया नहीं' : `बकाया राशि ${bal}`}।${link ? ` इनवॉइस: ${link}` : ''}`,
  };
  return text[lang];
}

export function reminderDetail(order: BillingOrder, s: OrderSummary, i: InstalmentState, lang: Lang, today = indiaDay()) {
  const amt = inr(i.remaining);
  const due = i.dueDate ? dayLabel(i.dueDate, lang) : null;
  const late = !!i.dueDate && i.dueDate < today;
  const totals = {
    en: `Total ${inr(s.total)} · received ${inr(s.received)} · pending ${inr(s.pending)}.`,
    te: `మొత్తం ${inr(s.total)} · అందింది ${inr(s.received)} · బ్యాలెన్స్ ${inr(s.pending)}.`,
    hi: `कुल ${inr(s.total)} · प्राप्त ${inr(s.received)} · बकाया ${inr(s.pending)}।`,
  }[lang];
  const head = {
    en: `${amt} (${i.label}) for "${order.title}" ${due ? (late ? `was due on ${due}` : `is due on ${due}`) : 'is due now'}.`,
    te: `"${order.title}" కోసం ${amt} (${i.label}) ${due ? (late ? `${due} న చెల్లించాల్సి ఉంది` : `${due} లోపు చెల్లించాలి`) : 'ఇప్పుడు చెల్లించాలి'}.`,
    hi: `"${order.title}" के लिए ${amt} (${i.label}) ${due ? (late ? `${due} को देय था` : `${due} तक देय है`) : 'अभी देय है'}।`,
  }[lang];
  const ignore = { en: 'If you have already paid, please ignore this message.', te: 'మీరు ఇప్పటికే చెల్లించి ఉంటే, ఈ మెసేజ్‌ని పట్టించుకోకండి.', hi: 'अगर आप भुगतान कर चुके हैं, तो कृपया इस संदेश को अनदेखा करें।' }[lang];
  return `${head} ${totals} ${ignore}`;
}

export function agreementDetail(order: BillingOrder, a: Agreement, lang: Lang) {
  const link = docPublicUrl('agreement', a.id);
  return {
    en: `Agreement ${a.number} for "${order.title}". Please read it and tell us any changes before we both sign.${link ? ` Read it here: ${link}` : ' We will share a copy with you.'}`,
    te: `"${order.title}" కోసం అగ్రిమెంట్ ${a.number}. దయచేసి చదివి, మనం సంతకం చేసే ముందు ఏమైనా మార్పులు ఉంటే చెప్పండి.${link ? ` ఇక్కడ చదవండి: ${link}` : ' మేము మీకు ఒక కాపీ పంపుతాము.'}`,
    hi: `"${order.title}" के लिए एग्रीमेंट ${a.number}। कृपया इसे पढ़ें और हस्ताक्षर से पहले कोई बदलाव हो तो बताएं।${link ? ` यहाँ पढ़ें: ${link}` : ' हम आपको एक कॉपी भेजेंगे।'}`,
  }[lang];
}

/* ---------------- Reminders ---------------- */

export interface DueReminder {
  orderId: string;
  orderNumber: string;
  title: string;
  customerName: string;
  instalmentId: string;
  label: string;
  amount: number;
  dueDate: string;
  /** before = due soon, overdue = past the due date */
  type: 'before' | 'overdue';
  daysLate: number;
}

/** Which reminders are due today, following the rules on the AI Calling Setup page. */
export async function dueReminders(settings: Settings, today = indiaDay(), now = new Date()): Promise<DueReminder[]> {
  const orders = await prisma.billingOrder.findMany({ where: { status: 'active', remindersOn: true }, include: { customer: true, instalments: true, payments: true } });
  const out: DueReminder[] = [];
  for (const o of orders) {
    const s = orderSummary(o, today);
    for (const i of s.instalments) {
      if (i.status === 'paid' || !i.dueDate) continue;
      const until = daysBetween(today, i.dueDate);
      const base = { orderId: o.id, orderNumber: o.number, title: o.title, customerName: o.customer.name, instalmentId: i.id, label: i.label, amount: i.remaining, dueDate: i.dueDate };
      if (until >= 0) {
        if (settings.billReminderDaysBefore > 0 && until <= settings.billReminderDaysBefore && !i.beforeReminderAt) out.push({ ...base, type: 'before', daysLate: 0 });
      } else if (i.overdueReminders < settings.billMaxOverdueReminders) {
        const since = i.lastReminderAt ? (now.getTime() - i.lastReminderAt.getTime()) / 86_400_000 : Infinity;
        if (i.overdueReminders === 0 ? since >= 0.5 : since >= settings.billOverdueEveryDays - 0.05) out.push({ ...base, type: 'overdue', daysLate: -until });
      }
    }
  }
  return out;
}

/** Sends one reminder for one instalment. Marks it as reminded only when test mode is off. */
export async function remindInstalment(instalmentId: string, by: string, opts: { channels?: MessageChannel[]; type?: 'before' | 'overdue' | 'manual'; settings?: Settings } = {}) {
  const settings = opts.settings ?? (await getSettings());
  const inst = await prisma.paymentInstalment.findUnique({ where: { id: instalmentId }, include: { order: { include: { customer: true, instalments: true, payments: true } } } });
  if (!inst) throw new HttpError(404, 'Payment step not found');
  const order = inst.order;
  const s = orderSummary(order);
  const state = s.instalments.find((x) => x.id === inst.id)!;
  if (state.status === 'paid') throw new HttpError(400, 'This payment step is already paid.');
  const results = await sendBilling({
    customer: order.customer, kind: 'payment_reminder', channels: opts.channels ?? ['whatsapp', 'email'], title: order.title, by, settings,
    detail: (lang) => reminderDetail(order, s, state, lang),
  });
  if (!settings.testMode) {
    const now = new Date();
    const type = opts.type ?? 'manual';
    await prisma.paymentInstalment.update({
      where: { id: inst.id },
      data: { lastReminderAt: now, beforeReminderAt: type === 'before' ? now : undefined, overdueReminders: type === 'overdue' ? { increment: 1 } : undefined },
    });
  }
  return { instalmentId: inst.id, orderNumber: order.number, customerName: order.customer.name, label: inst.label, amount: state.remaining, results, testMode: settings.testMode };
}

/** One pass over all due reminders (the hourly engine, or "Send due reminders now"). */
export async function runReminders(by: string, settings?: Settings) {
  const st = settings ?? (await getSettings());
  const due = await dueReminders(st);
  const done = [];
  for (const d of due) done.push({ ...d, ...(await remindInstalment(d.instalmentId, by, { type: d.type, settings: st })) });
  return { testMode: st.testMode, count: done.length, reminders: done };
}

/** Automatic payment reminders: once an hour, only with test mode off, only in the calling hours (India time). */
export function startBillingReminders() {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const settings = await getSettings();
      if (settings.testMode || !settings.autoBillReminders) return;
      const { hour, weekday } = indiaClock();
      if (hour < settings.callStartHour || hour >= settings.callEndHour || !settings.callDays.includes(weekday)) return;
      const r = await runReminders('auto', settings);
      if (r.count) console.log(`[billing] sent ${r.count} payment reminder(s)`);
    } catch (e) {
      console.error('[billing] reminders failed:', (e as Error).message);
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 30_000);
  return setInterval(tick, 60 * 60_000);
}
