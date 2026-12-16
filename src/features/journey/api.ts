/**
 * Customer journey API (server only). In the offline demo these calls stop
 * with a clear message, like AI calling.
 */
import { req, CallingError } from '../calling/api';
import { getMode } from '../../services/api';
import type { Activity, CodeListItem, CodeQuotation, NewQuoteInput, QuoteCustomer, QuoteOverview, QuotePreset, QuoteStatus, QuoteTemplate, Consultation, Design, DesignRoom, FollowUp, JLeadFull, JLeadRow, JourneySummary, LeadList, RoomMeasurement, SiteVisit, Stage } from './types';

export { CallingError as JourneyError };

const qs = (o: Record<string, string | undefined>) => {
  const p = Object.entries(o).filter(([, v]) => v);
  return p.length ? '?' + new URLSearchParams(p as [string, string][]).toString() : '';
};
const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

async function upload<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  if (getMode() !== 'server') throw new CallingError('Uploads need the server.');
  const fd = new FormData();
  fd.append('file', file);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  let token: string | null = null;
  try {
    token = localStorage.getItem('cubik.token');
  } catch {
    /* ignore */
  }
  const res = await fetch(`./api/journey${path}`, { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new CallingError(json?.error ?? `Upload failed (${res.status})`, res.status, json);
  return json as T;
}

const j = <T>(path: string, init?: RequestInit) => req<T>(`/journey${path}`, init);

export const journeyApi = {
  createLead: (body: Partial<JLeadRow>) => req<JLeadRow>('/leads', send('POST', body)),
  leads: (f: { filter?: string; q?: string; source?: string; stage?: string } = {}) => j<LeadList>(`/leads${qs(f)}`),
  lead: (id: string) => j<JLeadFull>(`/leads/${id}`),
  updateLead: (id: string, body: Partial<JLeadRow>) => j<JLeadRow>(`/leads/${id}`, send('PATCH', body)),
  moveStage: (id: string, stage: Stage, reason?: string) => j<JLeadRow>(`/leads/${id}/stage`, send('POST', { stage, reason })),
  stageCheck: (id: string, stage: Stage) => j<{ missing: string[] }>(`/leads/${id}/stage-check?stage=${stage}`),
  setOutcome: (id: string, outcome: 'won' | 'lost' | 'on_hold' | 'open', reason?: string, feedback?: string) => j<JLeadRow>(`/leads/${id}/outcome`, send('POST', { outcome, reason, feedback })),

  consultations: (status?: string) => j<Consultation[]>(`/consultations${qs({ status })}`),
  createConsultation: (leadId: string, body: Partial<Consultation> = {}) => j<Consultation>(`/leads/${leadId}/consultations`, send('POST', body)),
  updateConsultation: (id: string, body: Partial<Consultation>) => j<Consultation>(`/consultations/${id}`, send('PATCH', body)),
  scheduleVisit: (id: string, body: { scheduledAt?: string | null; engineer?: string | null; address?: string; customerAvailability?: string }) => j<SiteVisit>(`/consultations/${id}/schedule-visit`, send('POST', body)),
  requestDetails: (id: string, missingInfo: string, dueAt?: string) => j<{ ok: true }>(`/consultations/${id}/request-details`, send('POST', { missingInfo, dueAt })),

  siteVisits: (status?: string) => j<SiteVisit[]>(`/site-visits${qs({ status })}`),
  siteVisit: (id: string) => j<SiteVisit>(`/site-visits/${id}`),
  createSiteVisit: (leadId: string, body: Partial<SiteVisit> = {}) => j<SiteVisit>(`/leads/${leadId}/site-visits`, send('POST', body)),
  updateSiteVisit: (id: string, body: Partial<Omit<SiteVisit, 'rooms'>> & { rooms?: RoomMeasurement[] }) => j<SiteVisit>(`/site-visits/${id}`, send('PATCH', body)),
  startVisit: (id: string) => j<SiteVisit>(`/site-visits/${id}/start`, send('POST')),
  submitVisit: (id: string) => j<SiteVisit>(`/site-visits/${id}/submit`, send('POST')),
  uploadVisitFile: (id: string, file: File, kind: string, room = '') => upload<SiteVisit>(`/site-visits/${id}/photos`, file, { kind, room }),

  designs: (leadId?: string) => j<Design[]>(`/designs${qs({ leadId })}`),
  design: (id: string) => j<Design>(`/designs/${id}`),
  createDesign: (leadId: string, body: { copyFrom?: string; name?: string } = {}) => j<Design>(`/leads/${leadId}/designs`, send('POST', body)),
  updateDesign: (id: string, body: Partial<Design>) => j<Design>(`/designs/${id}`, send('PATCH', body)),
  saveRoom: (id: string, room: Partial<DesignRoom> & { roomType: string; name: string }) => j<Design>(`/designs/${id}/rooms`, send('POST', room)),
  removeRoom: (id: string, roomId: string) => j<Design>(`/designs/${id}/rooms/${roomId}`, send('DELETE')),
  uploadRender: (id: string, roomId: string, file: File) => upload<Design>(`/designs/${id}/renders`, file, { roomId }),
  checkDesign: (id: string) => j<{ checks: { key: string; label: string; ok: boolean }[]; ready: boolean; code: { code: string } | null }>(`/designs/${id}/check`),
  generateCode: (id: string) => j<{ id: string; code: string; generatedAt: string; generatedBy: string; designVersion: number; status: string }>(`/designs/${id}/generate-code`, send('POST', {})),

  codes: (f: { q?: string; leadId?: string } = {}) => j<CodeListItem[]>(`/codes${qs(f)}`),

  quotations: (f: { q?: string; status?: string; from?: string; to?: string; projectType?: string; leadId?: string } | string = {}) => j<CodeQuotation[]>(`/quotations${qs(typeof f === 'string' ? { q: f } : f)}`),
  quotationOverview: () => j<QuoteOverview>('/quotations/overview'),
  quotation: (id: string) => j<CodeQuotation>(`/quotations/${id}`),
  createQuotation: (code: string) => j<CodeQuotation>('/quotations', send('POST', { code })),
  createManualQuotation: (body: NewQuoteInput) => j<CodeQuotation>('/quotations', send('POST', body)),
  updateQuotation: (id: string, body: Partial<CodeQuotation>) => j<CodeQuotation>(`/quotations/${id}`, send('PATCH', body)),
  shareQuotation: (id: string) => j<CodeQuotation>(`/quotations/${id}/share`, send('POST')),
  reviseQuotation: (id: string) => j<CodeQuotation>(`/quotations/${id}/revise`, send('POST')),
  duplicateQuotation: (id: string) => j<CodeQuotation>(`/quotations/${id}/duplicate`, send('POST')),
  deleteQuotation: (id: string) => j<void>(`/quotations/${id}`, send('DELETE')),
  setQuotationStatus: (id: string, status: Exclude<QuoteStatus, 'Draft'>) => j<CodeQuotation>(`/quotations/${id}/status`, send('POST', { status })),
  quotationFollowUp: (id: string, body: { done?: boolean; next?: string | null; note?: string }) => j<CodeQuotation>(`/quotations/${id}/follow-up`, send('POST', body)),
  quoteTemplates: () => j<QuoteTemplate[]>('/quote-templates'),
  createQuoteTemplate: (body: Omit<QuoteTemplate, 'id' | 'builtin'>) => j<QuoteTemplate>('/quote-templates', send('POST', body)),
  updateQuoteTemplate: (id: string, body: Partial<QuoteTemplate>) => j<QuoteTemplate>(`/quote-templates/${id}`, send('PATCH', body)),
  deleteQuoteTemplate: (id: string) => j<void>(`/quote-templates/${id}`, send('DELETE')),
  quotePresets: () => j<QuotePreset[]>('/quote-presets'),
  createQuotePreset: (body: Omit<QuotePreset, 'id'>) => j<QuotePreset>('/quote-presets', send('POST', body)),
  updateQuotePreset: (id: string, body: Partial<QuotePreset>) => j<QuotePreset>(`/quote-presets/${id}`, send('PATCH', body)),
  deleteQuotePreset: (id: string) => j<void>(`/quote-presets/${id}`, send('DELETE')),
  quoteCustomers: (q?: string) => j<QuoteCustomer[]>(`/quote-customers${qs({ q })}`),
  uploadQuotationPdf: (id: string, file: File) => upload<{ url: string }>(`/quotations/${id}/pdf`, file),

  followUps: (view: 'open' | 'done' | 'all' = 'open') => j<FollowUp[]>(`/follow-ups?view=${view}`),
  createFollowUp: (leadId: string, body: Partial<FollowUp>) => j<FollowUp>(`/leads/${leadId}/follow-ups`, send('POST', body)),
  updateFollowUp: (id: string, body: Partial<FollowUp> & { next?: Partial<FollowUp> }) => j<FollowUp>(`/follow-ups/${id}`, send('PATCH', body)),

  activity: (leadId?: string) => j<Activity[]>(`/activity${qs({ leadId })}`),
  summary: () => j<JourneySummary>('/summary'),
  search: (q: string) => j<{ leads: Partial<JLeadRow>[]; codes: { id: string; code: string; leadId: string; status: string }[]; quotations: { id: string; number: string; version: number; status: string }[] }>(`/search?q=${encodeURIComponent(q)}`),
};
