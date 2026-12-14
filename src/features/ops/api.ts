/**
 * Operations API: site projects, finance, procurement, team chat, WhatsApp inbox, attendance.
 * Everything here needs the server (the offline demo shows a short note instead).
 */
import { req, CallingError, needsServerMessage } from '../calling/api';

export { CallingError };

export const opsError = (e: unknown, fallback = 'Something went wrong. Please try again.') =>
  e instanceof CallingError
    ? e.message === needsServerMessage
      ? 'This page works with the server, so it does not run in the offline demo. Start the backend and sign in to use it.'
      : e.message
    : fallback;

export type Stage = 'design' | 'production' | 'installation' | 'handover' | 'completed';
export const STAGE_LABEL: Record<Stage, string> = { design: 'Design', production: 'Production', installation: 'Installation', handover: 'Handover', completed: 'Completed' };
export const STAGES = Object.keys(STAGE_LABEL) as Stage[];

export type PoState = 'requested' | 'approved' | 'ordered' | 'accepted' | 'processing' | 'delivered' | 'cancelled';
export const PO_STATE_LABEL: Record<PoState, string> = {
  requested: 'Waiting approval', approved: 'Approved', ordered: 'Ordered', accepted: 'Order accepted', processing: 'Processing', delivered: 'Delivered', cancelled: 'Cancelled',
};
export const PO_STATES = Object.keys(PO_STATE_LABEL) as PoState[];

export interface Money {
  projectValue: number; fundsReceived: number; totalReceivables: number; receivableDues: number; balance: number;
  estExpenses: number; disbursed: number; totalPayables: number; payableDues: number; tds: number; cash: number; expectedPL: number;
}
export interface Progress {
  estimated: number; actual: number;
  milestones: { total: number; completed: number; inProgress: number; atRisk: number; delayed: number; delayDays: number };
}
export interface ProjectBasics {
  id: string; number: string; title: string; status: string; stage: Stage; owner: string | null;
  startDate: string | null; endDate: string | null; siteAddress: string | null; createdAt: string;
  customer: { id: string; name: string; phone: string; city: string | null; address: string | null };
}
export interface ProjectListItem extends ProjectBasics { money: Money; progress: Progress; unread: number }

export interface Vendor { id: string; name: string; category: string | null; phone: string | null; email: string | null; gstin: string | null; notes: string; orders?: number; ordered?: number; paid?: number }
export interface PoItem { name: string; qty: number; unit?: string; rate: number }
export interface PurchaseOrder {
  id: string; number: string; title: string; items: PoItem[]; amount: number; paidAmount: number; tdsAmount: number;
  paymentState: 'not_initiated' | 'partial' | 'completed'; state: PoState; deliveryDate: string | null; deliveredAt: string | null; overdueDays: number;
  approvedBy: string | null; notes: string; createdBy: string | null; createdAt: string;
  vendor: { id: string; name: string }; orderId: string | null; order: { id: string; title: string; number: string } | null;
}
export interface Expense {
  id: string; title: string; category: string; amount: number; paidAmount: number; tdsAmount: number; dueDate: string | null; paidAt: string | null;
  createdBy: string | null; createdAt: string; vendor: { id: string; name: string } | null; orderId: string;
}
export interface Milestone { id?: string; title: string; plannedStart: string | null; plannedEnd: string | null; weight: number; status: 'pending' | 'in_progress' | 'done'; doneAt?: string | null }

export interface ProjectDetail extends ProjectBasics {
  leadId: string | null; money: Money; progress: Progress; milestones: Milestone[];
  cashflow: { month: string; inflow: number; outflow: number; cash: number }[];
  procurement: { deliveryPending: number; delivered: number; atRisk: number; openValue: number };
  purchases: PurchaseOrder[]; expenses: Expense[];
  siteUpdates: { id: string; day: string; text: string; stage: string | null; createdBy: string | null }[];
  documents: {
    quotations: { id: string; number: string; total: number; status: string; createdAt: string }[];
    designs: { id: string; name: string; status: string; room: string; updatedAt: string }[];
    agreements: { id: string; number: string; status: string; createdAt: string }[];
  };
}

export interface Finance {
  totals: { projects: number; projectValue: number; expectedPL: number; totalReceivables: number; fundsReceived: number; receivableDues: number; estExpenses: number; disbursed: number; totalPayables: number; payableDues: number; cash: number; tds: number };
  rows: (ProjectBasics & { money: Money })[];
  receivables: { orderId: string; project: string; client: string; label: string; amount: number; received: number; pending: number; dueDate: string | null; overdue: boolean }[];
  payables: { kind: 'purchase' | 'expense'; id: string; ref: string; title: string; vendor: string; project: string; orderId: string | null; amount: number; paid: number; due: number; dueDate: string | null }[];
  tds: { vendor: string; tds: number; paid: number; entries: number }[];
  approvals: PurchaseOrder[];
}

export interface TeamMember { id: string; name: string; role: string; email?: string }
export interface ChatThread { id: string; number: string; title: string; stage: Stage; client: string; city: string; last: { body: string; userName: string; createdAt: string } | null; unread: number }
export interface ChatMessage { id: string; orderId: string; userId: string | null; userName: string; body: string; mentions: string[]; createdAt: string }
export interface WhatsAppThread {
  lead: { id: string; name: string; status: string }; inbound: number; count: number;
  messages: { id: string; direction: string; kind: string | null; status: string; summary: string | null; messageText: string | null; createdAt: string }[];
}

export interface AttendanceRecord {
  id: string; userId: string; day: string; status: 'present' | 'absent' | 'leave' | 'wfh'; checkInAt: string | null; checkOutAt: string | null;
  place: 'office' | 'site' | 'visit' | 'home' | null; placeNote: string | null; visits: number; visitMinutes: number; note: string | null; workedMin: number;
}
export interface AttendanceDay {
  day: string; isToday: boolean; standardMin: number;
  totals: { total: number; present: number; absent: number; leave: number; wfh: number; notIn: number };
  rows: { user: TeamMember; status: 'present' | 'absent' | 'leave' | 'wfh' | 'not_in'; record: AttendanceRecord | null; workedMin: number; overtimeMin: number; score: number }[];
}

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const opsApi = {
  team: () => req<TeamMember[]>('/team'),
  projects: () => req<ProjectListItem[]>('/ops/projects'),
  project: (id: string) => req<ProjectDetail>(`/ops/projects/${id}`),
  updateProject: (id: string, body: Partial<{ stage: Stage; owner: string | null; startDate: string | null; endDate: string | null }>) =>
    req<ProjectDetail>(`/ops/projects/${id}`, { method: 'PATCH', ...json(body) }),
  saveMilestones: (id: string, milestones: Milestone[], useDefault = false) =>
    req<ProjectDetail>(`/ops/projects/${id}/milestones${useDefault ? '?default=1' : ''}`, { method: 'PUT', ...json({ milestones }) }),
  addExpense: (orderId: string, body: Partial<Expense> & { vendorId?: string | null }) => req<Expense>(`/ops/projects/${orderId}/expenses`, { method: 'POST', ...json(body) }),
  updateExpense: (id: string, body: Partial<Expense>) => req<Expense>(`/ops/expenses/${id}`, { method: 'PATCH', ...json(body) }),
  removeExpense: (id: string) => req<void>(`/ops/expenses/${id}`, { method: 'DELETE' }),
  finance: () => req<Finance>('/ops/finance'),
  vendors: () => req<Vendor[]>('/ops/vendors'),
  createVendor: (body: Partial<Vendor>) => req<Vendor>('/ops/vendors', { method: 'POST', ...json(body) }),
  updateVendor: (id: string, body: Partial<Vendor>) => req<Vendor>(`/ops/vendors/${id}`, { method: 'PATCH', ...json(body) }),
  removeVendor: (id: string) => req<void>(`/ops/vendors/${id}`, { method: 'DELETE' }),
  purchases: (orderId?: string) => req<PurchaseOrder[]>(`/ops/purchases${orderId ? `?orderId=${encodeURIComponent(orderId)}` : ''}`),
  createPurchase: (body: { title: string; vendorId: string; orderId?: string | null; items: PoItem[]; amount?: number; deliveryDate?: string | null; notes?: string }) =>
    req<PurchaseOrder>('/ops/purchases', { method: 'POST', ...json(body) }),
  updatePurchase: (id: string, body: Partial<{ title: string; vendorId: string; orderId: string | null; items: PoItem[]; amount: number; deliveryDate: string | null; notes: string; state: PoState }>) =>
    req<PurchaseOrder>(`/ops/purchases/${id}`, { method: 'PATCH', ...json(body) }),
  payPurchase: (id: string, amount: number, tdsAmount = 0) => req<PurchaseOrder>(`/ops/purchases/${id}/pay`, { method: 'POST', ...json({ amount, tdsAmount }) }),
  removePurchase: (id: string) => req<void>(`/ops/purchases/${id}`, { method: 'DELETE' }),
  chatThreads: () => req<ChatThread[]>('/ops/chat'),
  chatMessages: (id: string, after?: string) => req<ChatMessage[]>(`/ops/chat/${id}${after ? `?after=${encodeURIComponent(after)}` : ''}`),
  postChat: (id: string, body: string) => req<ChatMessage>(`/ops/chat/${id}`, { method: 'POST', ...json({ body }) }),
  whatsapp: () => req<WhatsAppThread[]>('/ops/whatsapp'),
  attendance: (day?: string) => req<AttendanceDay>(`/ops/attendance${day ? `?day=${day}` : ''}`),
  myAttendance: () => req<AttendanceRecord | null>('/ops/attendance/me'),
  checkIn: (place: string, placeNote?: string) => req<AttendanceRecord>('/ops/attendance/check-in', { method: 'POST', ...json({ place, placeNote }) }),
  checkOut: () => req<AttendanceRecord>('/ops/attendance/check-out', { method: 'POST', ...json({}) }),
  addVisit: (minutes: number, placeNote?: string) => req<AttendanceRecord>('/ops/attendance/visit', { method: 'POST', ...json({ minutes, placeNote }) }),
  setAttendance: (userId: string, day: string, body: { status: string; checkIn?: string | null; checkOut?: string | null; place?: string | null; placeNote?: string | null; note?: string | null }) =>
    req<AttendanceRecord>(`/ops/attendance/${userId}/${day}`, { method: 'PUT', ...json(body) }),
};

/** ₹12.5 L / ₹1.2 Cr / ₹45,000 */
export function short(v: number) {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2).replace(/\.?0+$/, '')} L`;
  return `${sign}₹${Math.round(a).toLocaleString('en-IN')}`;
}
export const rupees = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
export const fmtDay = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '—');
export const fmtTime = (d: string | null | undefined) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—');
export const hm = (min: number) => `${Math.floor(Math.abs(min) / 60)}h ${String(Math.abs(min) % 60).padStart(2, '0')}m`;
export const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
