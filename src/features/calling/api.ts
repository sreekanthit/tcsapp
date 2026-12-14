/**
 * AI calling API. Needs the Node server: in the offline demo these calls
 * stop with a clear message instead of pretending.
 */
import { getMode } from '../../services/api';
import type { Appointment, CallLog, CallingSettings, CheckResult, ConsentRecord, Lang, Lead, LeadInsights, Offer, OfferPreview, Providers, SiteUpdate, Stats, TurnReply } from './types';

export class CallingError extends Error {
  constructor(message: string, public status = 0, public body?: unknown) {
    super(message);
  }
}

export const needsServerMessage = 'AI calling needs the server. Start the backend (see docs/AI-CALLING.md); it does not run in the offline demo.';

export async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (getMode() !== 'server') throw new CallingError(needsServerMessage);
  let token: string | null = null;
  try {
    token = localStorage.getItem('cubik.token');
  } catch {
    /* ignore */
  }
  const res = await fetch(`./api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } }).catch(() => {
    throw new CallingError('Cannot reach the server. Check that the backend is running.');
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new CallingError(json?.error ?? `Request failed (${res.status})`, res.status, json);
  return json as T;
}

const qs = (o: Record<string, string | undefined>) => {
  const p = Object.entries(o).filter(([, v]) => v);
  return p.length ? '?' + new URLSearchParams(p as [string, string][]).toString() : '';
};

export const callingApi = {
  leads: (f: Record<string, string | undefined> = {}) => req<Lead[]>(`/leads${qs(f)}`),
  insights: (f: Record<string, string | undefined> = {}) => req<LeadInsights>(`/leads/insights${qs(f)}`),
  lead: (id: string) => req<Lead>(`/leads/${id}`),
  createLead: (l: Partial<Lead>) => req<Lead>('/leads', { method: 'POST', body: JSON.stringify(l) }),
  updateLead: (id: string, l: Partial<Lead>) => req<Lead>(`/leads/${id}`, { method: 'PUT', body: JSON.stringify(l) }),
  deleteLead: (id: string) => req<void>(`/leads/${id}`, { method: 'DELETE' }),
  leadForCustomer: (customerId: string) => req<Lead>(`/leads/from-customer/${customerId}`, { method: 'POST' }),
  check: (id: string, channel: 'voice' | 'whatsapp' | 'email') => req<CheckResult>(`/leads/${id}/check?channel=${channel}`),
  consents: (id: string) => req<ConsentRecord[]>(`/leads/${id}/consents`),
  optOut: (id: string, wording: string) => req<Lead>(`/leads/${id}/opt-out`, { method: 'POST', body: JSON.stringify({ wording }) }),
  startTestCall: (id: string, language: Lang | null, practice: boolean) =>
    req<{ allowed: boolean; reason?: string; checks: CheckResult['checks']; callId?: string; reply?: string; language?: Lang; brain?: string }>(`/leads/${id}/call`, { method: 'POST', body: JSON.stringify({ mode: 'test', language, practice }) }),
  startLiveCall: (id: string) => req<{ call: CallLog; allowed: boolean; reason?: string; error?: string }>(`/leads/${id}/call`, { method: 'POST', body: JSON.stringify({ mode: 'live' }) }),
  turn: (callId: string, text: string) => req<TurnReply>(`/calls/${callId}/turn`, { method: 'POST', body: JSON.stringify({ text }) }),
  endCall: (callId: string) => req<CallLog>(`/calls/${callId}/end`, { method: 'POST' }),
  message: (id: string, body: { kind: 'follow_up' | 'appointment'; language: Lang; text?: string; channel?: 'auto' | 'whatsapp' | 'email' }) =>
    req<{ call: CallLog; sent: boolean; allowed: boolean; reason?: string }>(`/leads/${id}/message`, { method: 'POST', body: JSON.stringify(body) }),
  siteUpdates: (id: string) => req<SiteUpdate[]>(`/leads/${id}/site-updates`),
  addSiteUpdate: (id: string, body: { day?: string; text: string; stage?: string | null; notify: boolean; channel: 'auto' | 'whatsapp' | 'email'; language?: Lang }) =>
    req<{ update: SiteUpdate; message: { status: string; channel?: string; reason?: string; text?: string } | null }>(`/leads/${id}/site-updates`, { method: 'POST', body: JSON.stringify(body) }),
  deleteSiteUpdate: (id: string, updateId: string) => req<void>(`/leads/${id}/site-updates/${updateId}`, { method: 'DELETE' }),
  offers: () => req<Offer[]>('/offers'),
  createOffer: (o: Pick<Offer, 'title' | 'text' | 'channel' | 'audience'>) => req<Offer>('/offers', { method: 'POST', body: JSON.stringify(o) }),
  updateOffer: (id: string, o: Pick<Offer, 'title' | 'text' | 'channel' | 'audience'>) => req<Offer>(`/offers/${id}`, { method: 'PUT', body: JSON.stringify(o) }),
  deleteOffer: (id: string) => req<void>(`/offers/${id}`, { method: 'DELETE' }),
  previewOffer: (id: string) => req<OfferPreview>(`/offers/${id}/preview`, { method: 'POST' }),
  sendOffer: (id: string) => req<Offer>(`/offers/${id}/send`, { method: 'POST' }),
  calls: (f: Record<string, string | undefined> = {}) => req<CallLog[]>(`/calls${qs(f)}`),
  call: (id: string) => req<CallLog & { lead: Lead }>(`/calls/${id}`),
  appointments: () => req<Appointment[]>('/appointments'),
  updateAppointment: (id: string, a: Partial<Appointment>) => req<Appointment>(`/appointments/${id}`, { method: 'PUT', body: JSON.stringify(a) }),
  stats: (f: Record<string, string | undefined> = {}) => req<Stats>(`/calling/stats${qs(f)}`),
  settings: () => req<{ settings: CallingSettings; providers: Providers }>('/calling/settings'),
  saveSettings: (s: Partial<CallingSettings>) => req<{ settings: CallingSettings; providers: Providers }>('/calling/settings', { method: 'PUT', body: JSON.stringify(s) }),
};
