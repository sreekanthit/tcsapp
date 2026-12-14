/** Billing API: orders, payments (invoices), reminders and the client agreement. Needs the Node server. */
import { req } from '../calling/api';
import type { Lang } from '../calling/types';

export type Channel = 'whatsapp' | 'email';
export type PayMethod = 'upi' | 'bank' | 'cash' | 'cheque' | 'card' | 'other';

export interface SendResult {
  channel: Channel;
  status: 'sent' | 'test' | 'blocked' | 'failed';
  reason?: string | null;
  at: string;
}

export interface Instalment {
  id: string;
  position: number;
  label: string;
  amount: number;
  dueDate: string | null;
  paid: number;
  remaining: number;
  status: 'paid' | 'part' | 'pending';
  overdue: boolean;
  overdueReminders: number;
  beforeReminderAt: string | null;
  lastReminderAt: string | null;
}

export interface Summary {
  total: number;
  received: number;
  pending: number;
  fullyPaid: boolean;
  scheduleTotal: number;
  scheduleMismatch: boolean;
  instalments: Instalment[];
  next: Instalment | null;
  overdueAmount: number;
  lastPaymentAt: string | null;
}

export interface PaymentRow {
  id: string;
  invoiceNumber: string;
  amount: number;
  receivedAt: string;
  method: PayMethod;
  reference: string | null;
  note: string;
  receivedToDate: number;
  balanceAfter: number;
  messages: SendResult[];
  createdBy: string | null;
  createdAt: string;
  docUrl: string;
  publicUrl: string | null;
}

export interface Section {
  title: string;
  body: string;
}

export interface AgreementRow {
  id: string;
  number: string;
  status: 'draft' | 'shared' | 'signed' | 'cancelled';
  sections: Section[];
  sharedAt: string | null;
  signedAt: string | null;
  signedNote: string | null;
  createdAt: string;
  docUrl: string;
  publicUrl: string | null;
}

export interface Order {
  id: string;
  number: string;
  title: string;
  total: number;
  gstIncluded: boolean;
  status: 'active' | 'completed' | 'cancelled';
  startDate: string | null;
  siteAddress: string | null;
  notes: string;
  remindersOn: boolean;
  createdAt: string;
  customer: { id: string; name: string; phone: string; email: string | null; city: string | null; address: string | null };
  quotation: { id: string; number: string; total: number; createdAt: string } | null;
  summary: Summary;
  payments: PaymentRow[];
  agreement: AgreementRow | null;
}

export interface OrderDetail extends Order {
  client: { leadId: string; email: string | null; language: Lang | null; consentWhatsapp: boolean; consentEmail: boolean; optedOut: boolean; dnd: boolean } | null;
  messages: { id: string; channel: string; kind: string; status: string; mode: string; blockedReason: string | null; summary: string | null; messageText: string | null; createdAt: string; triggeredBy: string | null }[];
}

export interface DueReminder {
  orderId: string;
  orderNumber: string;
  title: string;
  customerName: string;
  instalmentId: string;
  label: string;
  amount: number;
  dueDate: string;
  type: 'before' | 'overdue';
  daysLate: number;
}

export interface StepInput {
  id?: string;
  label: string;
  amount: number;
  dueDate: string | null;
}

export interface NewOrder {
  customerId: string;
  quotationId?: string | null;
  title?: string;
  total?: number;
  startDate?: string | null;
  siteAddress?: string | null;
  notes?: string;
  instalments?: StepInput[];
}

type ReminderResult = { label: string; customerName: string; amount: number; results: SendResult[]; testMode: boolean };

const body = (b: unknown) => JSON.stringify(b);

export const billingApi = {
  orders: (status?: string) => req<{ orders: Order[]; totals: { total: number; received: number; pending: number; overdue: number } }>(`/billing/orders${status ? `?status=${status}` : ''}`),
  order: (id: string) => req<OrderDetail>(`/billing/orders/${id}`),
  createOrder: (o: NewOrder) => req<Order>('/billing/orders', { method: 'POST', body: body(o) }),
  updateOrder: (id: string, o: Partial<Pick<Order, 'title' | 'total' | 'gstIncluded' | 'status' | 'startDate' | 'siteAddress' | 'notes' | 'remindersOn'>> & { instalments?: StepInput[] }) =>
    req<Order>(`/billing/orders/${id}`, { method: 'PATCH', body: body(o) }),
  deleteOrder: (id: string) => req<void>(`/billing/orders/${id}`, { method: 'DELETE' }),
  consent: (id: string, c: { whatsapp?: boolean; email?: boolean; emailAddress?: string | null }) =>
    req<{ consentWhatsapp: boolean; consentEmail: boolean; email: string | null; optedOut: boolean }>(`/billing/orders/${id}/consent`, { method: 'PATCH', body: body(c) }),
  recordPayment: (id: string, p: { amount: number; receivedAt: string; method: PayMethod; reference?: string; note?: string; send: Channel[]; language?: Lang }) =>
    req<{ payment: PaymentRow; sent: SendResult[]; order: Order }>(`/billing/orders/${id}/payments`, { method: 'POST', body: body(p) }),
  resendInvoice: (paymentId: string, channels: Channel[], language?: Lang) => req<{ sent: SendResult[] }>(`/billing/payments/${paymentId}/send`, { method: 'POST', body: body({ channels, language }) }),
  deletePayment: (paymentId: string) => req<void>(`/billing/payments/${paymentId}`, { method: 'DELETE' }),
  dueReminders: () => req<{ testMode: boolean; auto: boolean; rules: { daysBefore: number; overdueEveryDays: number; maxOverdue: number }; due: DueReminder[] }>('/billing/reminders'),
  sendDueReminders: () => req<{ testMode: boolean; count: number; reminders: ReminderResult[] }>('/billing/reminders/send', { method: 'POST' }),
  remind: (instalmentId: string, channels: Channel[]) => req<ReminderResult>(`/billing/instalments/${instalmentId}/remind`, { method: 'POST', body: body({ channels }) }),
  createAgreement: (orderId: string) => req<AgreementRow>(`/billing/orders/${orderId}/agreement`, { method: 'POST' }),
  saveAgreement: (id: string, sections: Section[]) => req<AgreementRow>(`/billing/agreements/${id}`, { method: 'PATCH', body: body({ sections }) }),
  shareAgreement: (id: string, channels: Channel[], language?: Lang) => req<{ agreement: AgreementRow; sent: SendResult[] }>(`/billing/agreements/${id}/share`, { method: 'POST', body: body({ channels, language }) }),
  agreementSigned: (id: string, signedOn: string, note?: string) => req<AgreementRow>(`/billing/agreements/${id}/signed`, { method: 'POST', body: body({ signedOn, note }) }),
  cancelAgreement: (id: string) => req<AgreementRow>(`/billing/agreements/${id}/cancel`, { method: 'POST' }),
};

/* ---------------- Display helpers ---------------- */

export const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export const fmtDay = (d?: string | null) => (d ? new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${d.slice(0, 10)}T00:00:00Z`)) : '—');

export const METHOD_LABEL: Record<PayMethod, string> = { upi: 'UPI', bank: 'Bank transfer', cash: 'Cash', cheque: 'Cheque', card: 'Card', other: 'Other' };

export const CHANNEL_NAME: Record<Channel, string> = { whatsapp: 'WhatsApp', email: 'Email' };

export const AGREEMENT_STATUS: Record<AgreementRow['status'], { label: string; color: 'default' | 'info' | 'success' | 'warning' }> = {
  draft: { label: 'Draft', color: 'warning' },
  shared: { label: 'Shared with client', color: 'info' },
  signed: { label: 'Signed', color: 'success' },
  cancelled: { label: 'Cancelled', color: 'default' },
};

/** "WhatsApp: test mode, not sent" etc. */
export function sendText(r: SendResult) {
  const ch = CHANNEL_NAME[r.channel];
  if (r.status === 'sent') return `${ch}: sent`;
  if (r.status === 'test') return `${ch}: saved only (${r.reason?.replace(/^Test mode: message not sent \((.*)\)\.?$/, '$1') || 'test mode'})`;
  if (r.status === 'blocked') return `${ch}: not sent – ${r.reason ?? 'blocked'}`;
  return `${ch}: failed – ${r.reason ?? 'error'}`;
}
export const sendColor = (r: SendResult): 'success' | 'default' | 'warning' | 'error' => (r.status === 'sent' ? 'success' : r.status === 'test' ? 'default' : r.status === 'blocked' ? 'warning' : 'error');

/** The company's usual 50 / 40 / 10 schedule. */
export function defaultSteps(total: number): StepInput[] {
  const a = Math.round(total * 0.5);
  const b = Math.round(total * 0.4);
  return [
    { label: 'Advance (on confirming the order)', amount: a, dueDate: null },
    { label: 'Before dispatch of materials', amount: b, dueDate: null },
    { label: 'After installation', amount: Math.round((total - a - b) * 100) / 100, dueDate: null },
  ];
}
