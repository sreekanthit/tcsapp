/**
 * Billing: orders with a payment schedule, payments (each with its invoice),
 * payment reminders and the client agreement.
 * Messages to the client follow the AI Calling Setup rules: test mode, consent, opt-out.
 */
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { getActivePricing } from './pricingController.js';
import { getSettings, indiaDay } from '../calling/util.js';
import {
  agreementDetail, dateToDay, dayToDate, defaultSchedule, docPath, docPublicUrl, dueReminders, ensureClientLead, num,
  orderSummary, receiptDetail, remindInstalment, runReminders, sendBilling, withNextNumber, type SendResult,
} from '../calling/billing.js';
import { defaultAgreementSections, type Section } from '../calling/billingDocs.js';
import { recordConsentChanges } from '../calling/consent.js';
import type { MessageChannel } from '../calling/providers/messaging.js';

const param = (req: Request, k: string) => String(req.params[k] ?? '');
const actor = (req: Request) => req.user?.name ?? req.user?.id ?? 'user';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-20');
const money = z.coerce.number().finite().min(0).max(100_000_000);
const channels = z.array(z.enum(['whatsapp', 'email'])).max(2).default([]);
const BILLING_KINDS = ['payment_reminder', 'payment_receipt', 'agreement'];

const instalmentSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1, 'Each payment step needs a name').max(120),
  amount: money,
  dueDate: day.optional().nullable(),
});

const orderInclude = { customer: true, instalments: { orderBy: { position: 'asc' } }, payments: { orderBy: { receivedAt: 'asc' } }, quotation: { select: { id: true, number: true, total: true, createdAt: true } }, agreements: { orderBy: { createdAt: 'desc' } } } satisfies Prisma.BillingOrderInclude;
type OrderRow = Prisma.BillingOrderGetPayload<{ include: typeof orderInclude }>;

const round = (n: number) => Math.round(n * 100) / 100;

function paymentOut(p: OrderRow['payments'][number]) {
  return {
    id: p.id, invoiceNumber: p.invoiceNumber, amount: num(p.amount), receivedAt: dateToDay(p.receivedAt), method: p.method, reference: p.reference, note: p.note,
    receivedToDate: num(p.receivedToDate), balanceAfter: num(p.balanceAfter), messages: (p.messages ?? []) as unknown as SendResult[], createdBy: p.createdBy, createdAt: p.createdAt,
    docUrl: docPath('invoice', p.id), publicUrl: docPublicUrl('invoice', p.id),
  };
}

function agreementOut(a: OrderRow['agreements'][number]) {
  return { ...a, sections: (a.sections ?? []) as unknown as Section[], docUrl: docPath('agreement', a.id), publicUrl: docPublicUrl('agreement', a.id) };
}

function orderOut(o: OrderRow) {
  const s = orderSummary(o);
  const agreement = o.agreements.find((a) => a.status !== 'cancelled') ?? null;
  return {
    id: o.id, number: o.number, title: o.title, total: num(o.total), gstIncluded: o.gstIncluded, status: o.status,
    startDate: o.startDate ? dateToDay(o.startDate) : null, siteAddress: o.siteAddress, notes: o.notes, remindersOn: o.remindersOn,
    createdBy: o.createdBy, createdAt: o.createdAt, updatedAt: o.updatedAt,
    customer: { id: o.customer.id, name: o.customer.name, phone: o.customer.phone, email: o.customer.email, city: o.customer.city, address: o.customer.address },
    quotation: o.quotation ? { id: o.quotation.id, number: o.quotation.number, total: num(o.quotation.total), createdAt: o.quotation.createdAt } : null,
    summary: { ...s, instalments: s.instalments.map(({ beforeReminderAt, lastReminderAt, ...i }) => ({ ...i, beforeReminderAt, lastReminderAt })) },
    payments: o.payments.map(paymentOut),
    agreement: agreement ? agreementOut(agreement) : null,
  };
}

async function loadOrder(id: string) {
  const o = await prisma.billingOrder.findUnique({ where: { id }, include: orderInclude });
  if (!o) throw new HttpError(404, 'Order not found');
  return o;
}

async function company() {
  return (await getActivePricing()).rules.company;
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export async function listOrders(req: Request, res: Response) {
  const status = typeof req.query.status === 'string' && ['active', 'completed', 'cancelled'].includes(req.query.status) ? req.query.status : undefined;
  const customerId = typeof req.query.customerId === 'string' ? req.query.customerId : undefined;
  const rows = await prisma.billingOrder.findMany({ where: { status, customerId }, include: orderInclude, orderBy: { createdAt: 'desc' }, take: 500 });
  const orders = rows.map(orderOut);
  const totals = orders.filter((o) => o.status !== 'cancelled').reduce((t, o) => ({ total: t.total + o.summary.total, received: t.received + o.summary.received, pending: t.pending + o.summary.pending, overdue: t.overdue + o.summary.overdueAmount }), { total: 0, received: 0, pending: 0, overdue: 0 });
  res.json({ orders, totals: { total: round(totals.total), received: round(totals.received), pending: round(totals.pending), overdue: round(totals.overdue) } });
}

const createSchema = z.object({
  customerId: z.string().min(1, 'Pick a customer'),
  quotationId: z.string().optional().nullable(),
  title: z.string().trim().max(160).optional(),
  total: money.optional(),
  gstIncluded: z.boolean().default(true),
  startDate: day.optional().nullable(),
  siteAddress: z.string().trim().max(400).optional().nullable(),
  notes: z.string().max(4000).default(''),
  remindersOn: z.boolean().default(true),
  instalments: z.array(instalmentSchema).max(20).optional(),
});

function checkSchedule(instalments: { amount: number }[], total: number) {
  const sum = round(instalments.reduce((s, i) => s + i.amount, 0));
  if (instalments.length && Math.abs(sum - total) > 0.5) throw new HttpError(400, `The payment steps add up to ₹${sum.toLocaleString('en-IN')}, but the total is ₹${total.toLocaleString('en-IN')}. Make them match.`);
}

export async function createOrder(req: Request, res: Response) {
  const input = createSchema.parse(req.body);
  const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
  if (!customer) throw new HttpError(404, 'Customer not found');
  const quotation = input.quotationId ? await prisma.quotation.findUnique({ where: { id: input.quotationId }, include: { project: { select: { name: true } } } }) : null;
  if (input.quotationId && !quotation) throw new HttpError(404, 'Quotation not found');
  if (quotation && quotation.customerId !== customer.id) throw new HttpError(400, 'That quotation is for another customer');
  const total = round(input.total ?? (quotation ? num(quotation.total) : 0));
  if (!(total > 0)) throw new HttpError(400, 'Enter the total contract value (or pick a quotation)');
  const instalments = input.instalments?.length ? input.instalments : defaultSchedule(total);
  checkSchedule(instalments, total);
  const title = input.title?.trim() || quotation?.project.name || `Interiors for ${customer.name}`;
  const order = await withNextNumber('ORD', (number) =>
    prisma.billingOrder.create({
      data: {
        number, title, total, gstIncluded: input.gstIncluded, startDate: input.startDate ? dayToDate(input.startDate) : null,
        siteAddress: input.siteAddress || customer.address || null, notes: input.notes, remindersOn: input.remindersOn, createdBy: actor(req),
        customerId: customer.id, quotationId: quotation?.id ?? null,
        instalments: { create: instalments.map((i, position) => ({ position, label: i.label, amount: round(i.amount), dueDate: i.dueDate ? dayToDate(i.dueDate) : null })) },
      },
    }),
  );
  res.status(201).json(orderOut(await loadOrder(order.id)));
}

export async function getOrder(req: Request, res: Response) {
  const o = await loadOrder(param(req, 'id'));
  const lead = await prisma.lead.findUnique({ where: { customerId: o.customerId } });
  const messages = lead
    ? await prisma.callLog.findMany({ where: { leadId: lead.id, kind: { in: BILLING_KINDS } }, orderBy: { createdAt: 'desc' }, take: 40, select: { id: true, channel: true, kind: true, status: true, mode: true, blockedReason: true, summary: true, messageText: true, createdAt: true, triggeredBy: true } })
    : [];
  res.json({
    ...orderOut(o),
    client: lead ? { leadId: lead.id, email: lead.email, language: lead.language, consentWhatsapp: lead.consentWhatsapp, consentEmail: lead.consentEmail, optedOut: lead.optedOut, dnd: lead.dnd } : null,
    messages,
  });
}

const updateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  total: money,
  gstIncluded: z.boolean(),
  status: z.enum(['active', 'completed', 'cancelled']),
  startDate: day.nullable(),
  siteAddress: z.string().trim().max(400).nullable(),
  notes: z.string().max(4000),
  remindersOn: z.boolean(),
  instalments: z.array(instalmentSchema).max(20),
}).partial();

export async function updateOrder(req: Request, res: Response) {
  const o = await loadOrder(param(req, 'id'));
  const input = updateSchema.parse(req.body);
  const total = input.total != null ? round(input.total) : num(o.total);
  const received = round(o.payments.reduce((s, p) => s + num(p.amount), 0));
  if (total + 0.005 < received) throw new HttpError(400, `The total cannot be less than the ₹${received.toLocaleString('en-IN')} already received.`);
  const steps = input.instalments ?? o.instalments.map((i) => ({ id: i.id, label: i.label, amount: num(i.amount), dueDate: i.dueDate ? dateToDay(i.dueDate) : null }));
  checkSchedule(steps, total);
  await prisma.$transaction(async (tx) => {
    await tx.billingOrder.update({
      where: { id: o.id },
      data: {
        title: input.title, total: input.total != null ? total : undefined, gstIncluded: input.gstIncluded, status: input.status,
        startDate: input.startDate === undefined ? undefined : input.startDate ? dayToDate(input.startDate) : null,
        siteAddress: input.siteAddress === undefined ? undefined : input.siteAddress || null, notes: input.notes, remindersOn: input.remindersOn,
      },
    });
    if (input.instalments) {
      const keep = new Set(input.instalments.map((i) => i.id).filter(Boolean) as string[]);
      await tx.paymentInstalment.deleteMany({ where: { orderId: o.id, id: { notIn: [...keep] } } });
      for (const [position, i] of input.instalments.entries()) {
        const old = i.id ? o.instalments.find((x) => x.id === i.id) : undefined;
        const due = i.dueDate ? dayToDate(i.dueDate) : null;
        if (old) {
          // A new due date starts the reminders for that step again.
          const moved = (old.dueDate?.getTime() ?? null) !== (due?.getTime() ?? null);
          await tx.paymentInstalment.update({ where: { id: old.id }, data: { position: position + 1000, label: i.label, amount: round(i.amount), dueDate: due, ...(moved ? { beforeReminderAt: null, overdueReminders: 0 } : {}) } });
        } else {
          await tx.paymentInstalment.create({ data: { orderId: o.id, position: position + 1000, label: i.label, amount: round(i.amount), dueDate: due } });
        }
      }
      const rows = await tx.paymentInstalment.findMany({ where: { orderId: o.id }, orderBy: { position: 'asc' } });
      for (const [position, r] of rows.entries()) await tx.paymentInstalment.update({ where: { id: r.id }, data: { position } });
    }
  });
  res.json(orderOut(await loadOrder(o.id)));
}

export async function removeOrder(req: Request, res: Response) {
  const o = await loadOrder(param(req, 'id'));
  if (o.payments.length) throw new HttpError(400, 'This order has payments. Mark it as cancelled instead of deleting it, so its invoices stay on record.');
  await prisma.billingOrder.delete({ where: { id: o.id } });
  res.status(204).end();
}

/** Ticks "client agreed to payment messages on WhatsApp / email" (and their email address). */
const consentSchema = z.object({ whatsapp: z.boolean().optional(), email: z.boolean().optional(), emailAddress: z.string().trim().email('Enter a valid email address').max(160).optional().nullable() });

export async function updateClientConsent(req: Request, res: Response) {
  const o = await loadOrder(param(req, 'id'));
  const input = consentSchema.parse(req.body);
  const lead = await ensureClientLead(o.customer);
  if (lead.optedOut && (input.whatsapp || input.email)) throw new HttpError(400, 'This client asked to stop messages (STOP or the email link). Only they can start them again, by messaging you.');
  const note = `Agreed to payment messages (${[input.whatsapp && 'WhatsApp', input.email && 'email'].filter(Boolean).join(' and ') || 'changed'}), recorded by ${actor(req)} on ${indiaDay()}`;
  const updated = await prisma.lead.update({
    where: { id: lead.id },
    data: {
      consentWhatsapp: input.whatsapp, consentEmail: input.email, email: input.emailAddress === undefined ? undefined : input.emailAddress || null,
      consentAt: input.whatsapp || input.email ? new Date() : undefined, consentNote: input.whatsapp || input.email ? note : undefined,
    },
  });
  await recordConsentChanges(updated.id, lead, updated, { source: 'staff', wording: note, recordedBy: actor(req) });
  res.json({ leadId: updated.id, email: updated.email, consentWhatsapp: updated.consentWhatsapp, consentEmail: updated.consentEmail, optedOut: updated.optedOut });
}

/* ------------------------------------------------------------------ */
/* Payments and invoices                                               */
/* ------------------------------------------------------------------ */

const paymentSchema = z.object({
  amount: money.refine((n) => n > 0, 'Enter the amount received'),
  receivedAt: day.default(() => indiaDay()),
  method: z.enum(['upi', 'bank', 'cash', 'cheque', 'card', 'other']).default('upi'),
  reference: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(1000).default(''),
  /** Send the invoice to the client right away. */
  send: channels,
  language: z.enum(['en', 'te', 'hi']).optional(),
});

async function sendInvoice(paymentId: string, sendOn: MessageChannel[], by: string, language?: 'en' | 'te' | 'hi') {
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, include: { order: { include: { customer: true } } } });
  if (!p) throw new HttpError(404, 'Payment not found');
  const results = await sendBilling({ customer: p.order.customer, kind: 'payment_receipt', channels: sendOn, title: p.invoiceNumber, by, language, detail: (lang) => receiptDetail(p.order, p, lang) });
  const all = [...((p.messages ?? []) as unknown as SendResult[]), ...results].slice(-20);
  await prisma.payment.update({ where: { id: p.id }, data: { messages: all as unknown as Prisma.InputJsonValue } });
  return results;
}

export async function recordPayment(req: Request, res: Response) {
  const o = await loadOrder(param(req, 'id'));
  if (o.status === 'cancelled') throw new HttpError(400, 'This order is cancelled');
  const input = paymentSchema.parse(req.body);
  if (input.receivedAt > indiaDay()) throw new HttpError(400, 'The date received cannot be in the future');
  const amount = round(input.amount);
  const total = num(o.total);
  const before = round(o.payments.reduce((s, p) => s + num(p.amount), 0));
  if (before + amount > total + 0.5) throw new HttpError(400, `That is more than the pending balance of ₹${round(total - before).toLocaleString('en-IN')}. Check the amount, or raise the order total first.`);
  // Payments recorded out of date order: the invoice still shows the totals as of the moment it is recorded.
  const receivedToDate = round(before + amount);
  const payment = await withNextNumber('INV', (invoiceNumber) =>
    prisma.payment.create({
      data: {
        orderId: o.id, invoiceNumber, amount, receivedAt: dayToDate(input.receivedAt), method: input.method, reference: input.reference || null, note: input.note,
        receivedToDate, balanceAfter: Math.max(0, round(total - receivedToDate)), createdBy: actor(req),
      },
    }),
  );
  const sent = input.send.length ? await sendInvoice(payment.id, input.send, actor(req), input.language) : [];
  const fresh = await loadOrder(o.id);
  res.status(201).json({ payment: paymentOut(fresh.payments.find((p) => p.id === payment.id)!), sent, order: orderOut(fresh) });
}

const resendSchema = z.object({ channels: channels.refine((c) => c.length > 0, 'Pick WhatsApp or email'), language: z.enum(['en', 'te', 'hi']).optional() });

export async function resendInvoice(req: Request, res: Response) {
  const input = resendSchema.parse(req.body);
  const results = await sendInvoice(param(req, 'id'), input.channels, actor(req), input.language);
  res.json({ sent: results });
}

/** Only the latest payment of an order can be deleted, so the other invoices stay correct. */
export async function removePayment(req: Request, res: Response) {
  const p = await prisma.payment.findUnique({ where: { id: param(req, 'id') } });
  if (!p) throw new HttpError(404, 'Payment not found');
  const latest = await prisma.payment.findFirst({ where: { orderId: p.orderId }, orderBy: { createdAt: 'desc' } });
  if (latest?.id !== p.id) throw new HttpError(400, 'Only the most recent payment of an order can be deleted, so the other invoices stay correct.');
  await prisma.payment.delete({ where: { id: p.id } });
  res.status(204).end();
}

/* ------------------------------------------------------------------ */
/* Reminders                                                           */
/* ------------------------------------------------------------------ */

export async function listDueReminders(_req: Request, res: Response) {
  const settings = await getSettings();
  res.json({
    testMode: settings.testMode,
    auto: settings.autoBillReminders,
    rules: { daysBefore: settings.billReminderDaysBefore, overdueEveryDays: settings.billOverdueEveryDays, maxOverdue: settings.billMaxOverdueReminders },
    due: await dueReminders(settings),
  });
}

export async function sendDueReminders(req: Request, res: Response) {
  res.json(await runReminders(actor(req)));
}

const remindSchema = z.object({ channels: channels.refine((c) => c.length > 0, 'Pick WhatsApp or email').optional() });

export async function remindNow(req: Request, res: Response) {
  const input = remindSchema.parse(req.body ?? {});
  res.json(await remindInstalment(param(req, 'id'), actor(req), { channels: input.channels }));
}

/* ------------------------------------------------------------------ */
/* Agreement                                                           */
/* ------------------------------------------------------------------ */

export async function createAgreement(req: Request, res: Response) {
  const o = await prisma.billingOrder.findUnique({ where: { id: param(req, 'id') }, include: { customer: true, instalments: { orderBy: { position: 'asc' } }, quotation: true, agreements: true } });
  if (!o) throw new HttpError(404, 'Order not found');
  if (o.agreements.some((a) => a.status !== 'cancelled')) throw new HttpError(409, 'This order already has an agreement. Edit it, or cancel it to start a new one.');
  const settings = await getSettings();
  const sections = defaultAgreementSections({ company: await company(), order: o, kb: settings.knowledgeBase });
  const a = await withNextNumber('AGR', (number) => prisma.agreement.create({ data: { number, orderId: o.id, sections: sections as unknown as Prisma.InputJsonValue, createdBy: actor(req) } }));
  res.status(201).json(agreementOut(a));
}

async function loadAgreement(id: string) {
  const a = await prisma.agreement.findUnique({ where: { id }, include: { order: { include: { customer: true } } } });
  if (!a) throw new HttpError(404, 'Agreement not found');
  return a;
}

const sectionsSchema = z.object({ sections: z.array(z.object({ title: z.string().trim().min(1).max(160), body: z.string().max(8000) })).min(1).max(40) });

export async function updateAgreement(req: Request, res: Response) {
  const a = await loadAgreement(param(req, 'id'));
  if (a.status === 'signed' || a.status === 'cancelled') throw new HttpError(400, `A ${a.status} agreement cannot be changed. Cancel it and make a new one.`);
  const input = sectionsSchema.parse(req.body);
  const updated = await prisma.agreement.update({ where: { id: a.id }, data: { sections: input.sections as unknown as Prisma.InputJsonValue } });
  res.json(agreementOut(updated));
}

const shareSchema = z.object({ channels: channels.refine((c) => c.length > 0, 'Pick WhatsApp or email'), language: z.enum(['en', 'te', 'hi']).optional() });

/** Sends the client a message that the draft is ready to read (with the link when PUBLIC_URL is set). */
export async function shareAgreement(req: Request, res: Response) {
  const a = await loadAgreement(param(req, 'id'));
  if (a.status === 'signed' || a.status === 'cancelled') throw new HttpError(400, `This agreement is ${a.status}`);
  const input = shareSchema.parse(req.body);
  const results = await sendBilling({ customer: a.order.customer, kind: 'agreement', channels: input.channels, title: a.number, by: actor(req), language: input.language, detail: (lang) => agreementDetail(a.order, a, lang) });
  const reached = results.some((r) => r.status === 'sent');
  const updated = reached ? await prisma.agreement.update({ where: { id: a.id }, data: { status: 'shared', sharedAt: new Date() } }) : a;
  res.json({ agreement: agreementOut(updated), sent: results });
}

const signedSchema = z.object({ signedOn: day, note: z.string().trim().max(500).optional().nullable() });

/** Records that the company and the client signed it themselves (on paper or by e-sign). */
export async function markAgreementSigned(req: Request, res: Response) {
  const a = await loadAgreement(param(req, 'id'));
  if (a.status === 'cancelled') throw new HttpError(400, 'This agreement is cancelled');
  const input = signedSchema.parse(req.body);
  if (input.signedOn > indiaDay()) throw new HttpError(400, 'The signing date cannot be in the future');
  const updated = await prisma.agreement.update({ where: { id: a.id }, data: { status: 'signed', signedAt: dayToDate(input.signedOn), signedNote: input.note ? `${input.note} (recorded by ${actor(req)})` : `Recorded by ${actor(req)}` } });
  res.json(agreementOut(updated));
}

export async function cancelAgreement(req: Request, res: Response) {
  const a = await loadAgreement(param(req, 'id'));
  if (a.status === 'signed' && req.user?.role !== 'admin') throw new HttpError(403, 'Only an admin can cancel a signed agreement');
  const updated = await prisma.agreement.update({ where: { id: a.id }, data: { status: 'cancelled' } });
  res.json(agreementOut(updated));
}
