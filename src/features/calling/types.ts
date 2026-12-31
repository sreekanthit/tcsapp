/** AI calling – shapes returned by the server. */
export type Lang = 'en' | 'te' | 'hi';
export type Score = 'HOT' | 'WARM' | 'COLD';
export type MessageKind = 'first_message' | 'follow_up' | 'appointment' | 'call_summary' | 'site_update' | 'offer';
export type MessageChannel = 'whatsapp' | 'email';

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  customerId: string | null;
  status: string;
  score: Score;
  scoreValue: number;
  language: Lang | null;
  propertyType: string | null;
  isNewPurchase: boolean | null;
  sizeSqft: number | null;
  bhk: string | null;
  location: string | null;
  community: string | null;
  siteAvailable: boolean | null;
  startTimeline: string | null;
  budgetRange: string | null;
  services: string[];
  comparing: boolean | null;
  wantsConsultation: boolean | null;
  assignedTo: string | null;
  consentCall: boolean;
  consentWhatsapp: boolean;
  consentEmail: boolean;
  consentOffers: boolean;
  offersConsentAt: string | null;
  lastOfferAt: string | null;
  consentNote: string | null;
  consentAt: string | null;
  dnd: boolean;
  optedOut: boolean;
  preferredCallTime: string | null;
  nextFollowUpAt: string | null;
  followUpReason: string | null;
  unansweredCalls: number;
  totalCalls: number;
  lastContactedAt: string | null;
  summary: string;
  nextAction: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  calls?: CallLog[];
  appointments?: Appointment[];
  _count?: { calls: number };
}

export interface TranscriptEntry {
  role: 'ai' | 'customer' | 'system';
  text: string;
  at: string;
  lang?: string;
}

export interface CallLog {
  id: string;
  leadId: string;
  direction: string;
  channel: 'voice' | 'whatsapp' | 'sms' | 'email';
  kind: MessageKind | null;
  offerId: string | null;
  mode: 'test' | 'live';
  provider: string;
  status: string;
  outcome: string | null;
  language: Lang | null;
  startedAt: string | null;
  endedAt: string | null;
  durationSec: number | null;
  recordingUrl: string | null;
  recordingConsent: boolean | null;
  transcript: TranscriptEntry[];
  summary: string | null;
  sentiment: string | null;
  nextAction: string | null;
  handoverReason: string | null;
  blockedReason: string | null;
  messageText: string | null;
  triggeredBy: string | null;
  createdAt: string;
  lead?: Pick<Lead, 'id' | 'name' | 'phone' | 'score' | 'source' | 'status'>;
}

export interface Appointment {
  id: string;
  leadId: string;
  startsAt: string;
  durationMin: number;
  location: string | null;
  status: string;
  assignedTo: string | null;
  notes: string;
  createdVia: string;
  confirmationSent: boolean;
  lead?: Pick<Lead, 'id' | 'name' | 'phone' | 'location' | 'score'>;
}

export interface Check {
  id: string;
  ok: boolean;
  message: string;
}

export interface Providers {
  llm: { provider: string; ready: boolean; model: string };
  speech: { provider: string; ready: boolean };
  telephony: { provider: string; ready: boolean };
  messaging: { provider: string; ready: boolean; firstMessage?: boolean; updates: boolean; offers: boolean; billing?: boolean };
  email: { provider: string; ready: boolean };
  metaLeads: { ready: boolean };
  publicUrl: string;
  webhookSecretSet: boolean;
  liveCallsReady: boolean;
}

export interface CheckResult {
  allowed: boolean;
  checks: Check[];
  reason?: string;
  nextWindow?: string;
  testMode: boolean;
  providers: Providers;
}

export interface KnowledgeBase {
  companyProfile: string;
  officePhone: string;
  services: string[];
  startingPricePerSqft: number;
  /** The AI says the starting price only when this is on. */
  priceApproved?: boolean;
  pricingNote: string;
  plywood: string;
  laminates: string;
  hardware: string;
  warranty: string;
  paymentSchedule: string;
  executionTimeline: string;
  designProcess: string;
  visualization: string;
  portfolio: string;
  officeAddress: string;
  [k: string]: unknown;
}

export interface CallingSettings {
  testMode: boolean;
  autoCallNewLeads: boolean;
  autoFollowUps: boolean;
  callStartHour: number;
  callEndHour: number;
  callDays: number[];
  maxUnansweredCalls: number;
  retryAfterHours: number;
  warmFollowUpDays: number;
  coldFollowUpDays: number;
  afterConsultationDays: number;
  maxCallsPerLeadPerDay: number;
  /** At most this many live AI calls at the same time. */
  maxConcurrentCalls: number;
  recordCalls: boolean;
  retentionDays: number;
  appointmentDays: number[];
  appointmentStartHour: number;
  appointmentEndHour: number;
  appointmentSlotMin: number;
  appointmentsPerSlot: number;
  salesTeam: { name: string; phone: string }[];
  sendCallSummary: boolean;
  offerMinGapDays: number;
  /** Payment reminders to clients (Billing page). */
  autoBillReminders: boolean;
  billReminderDaysBefore: number;
  billOverdueEveryDays: number;
  billMaxOverdueReminders: number;
  knowledgeBase: KnowledgeBase;
}

/** One entry of a lead's consent history. */
export interface ConsentRecord {
  id: string;
  channel: 'call' | 'whatsapp' | 'email' | 'offers';
  granted: boolean;
  source: string;
  wording: string | null;
  purpose: string | null;
  recordedBy: string | null;
  createdAt: string;
}

export interface LiveCallingStats {
  /** Leads whose automatic call is due now (consent given, not opted out, not DND). */
  eligibleNow: number;
  /** Live calls being placed, ringing or talking. */
  activeNow: number;
  completedToday: number;
  failedToday: number;
  blockedToday: number;
  maxConcurrentCalls: number;
  autoNewLeads: boolean;
  autoFollowUps: boolean;
}

export interface Stats {
  live?: LiveCallingStats;
  /** Wanted a visit or consultation, but no time is booked yet. */
  visitRequests?: number;
  totalLeads: number;
  callsAttempted: number;
  callsConnected: number;
  missedCalls: number;
  qualifiedLeads: number;
  hotLeads: number;
  warmLeads: number;
  coldLeads: number;
  appointmentsBooked: number;
  followUpPending: number;
  followUpDue: number;
  converted: number;
  messagesSent: number;
  conversionRate: number;
  bySource: { key: string; count: number }[];
  byLanguage: { key: string; count: number }[];
  byOutcome: { key: string; count: number }[];
  testMode: boolean;
  salesTeam: string[];
}

export interface TurnReply {
  reply: string;
  language: Lang;
  action: string;
  events: string[];
  ended: boolean;
  call: CallLog | null;
}

export interface OfferAudience {
  statuses?: string[];
  sources?: string[];
  languages?: Lang[];
  scores?: Score[];
  createdFrom?: string | null;
  createdTo?: string | null;
}

export interface OfferResult {
  matched: number;
  sent: number;
  test: number;
  failed: number;
  leftOut: Record<string, number>;
  testMode?: boolean;
  at?: string;
}

export interface Offer {
  id: string;
  title: string;
  text: { en: string; te?: string; hi?: string };
  channel: 'whatsapp' | 'email' | 'both';
  audience: OfferAudience;
  status: 'draft' | 'sending' | 'sent';
  result: OfferResult | null;
  createdBy: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OfferPreview {
  matched: number;
  eligible: number;
  whatsapp: number;
  email: number;
  leftOut: { reason: string; count: number }[];
  sample: { id: string; name: string; channel: MessageChannel; language: Lang }[];
  testMode: boolean;
}

export interface SiteUpdate {
  id: string;
  leadId: string;
  day: string;
  text: string;
  stage: string | null;
  createdBy: string | null;
  messageId: string | null;
  messageStatus: 'sent' | 'test' | 'blocked' | 'not_sent' | 'failed' | null;
  createdAt: string;
}

export interface MessageResult {
  call: CallLog;
  sent: boolean;
  allowed: boolean;
  reason?: string;
}

/** Dashboard "Leads insight" (GET /leads/insights). */
export interface LeadInsights {
  range: { from: string | null; to: string | null };
  dormantDays: number;
  freshDays: number;
  owners: string[];
  totals: { totalLeads: number; converted: number; conversionRate: number; dormant: number };
  ownerRows: {
    owner: string;
    assigned: number;
    fresh: number;
    nurtured: number;
    converted: number;
    lost: number;
    junk: number;
    contacted: number;
    dormant: number;
    conversionRate: number;
    totalAllTime: number;
  }[];
  dormant: {
    id: string;
    name: string;
    owner: string;
    status: string;
    source: string;
    score: Score;
    lastContactedAt: string | null;
    createdAt: string;
    daysIdle: number;
    nextFollowUpAt: string | null;
  }[];
  chartOwner: string | null;
  chartTotal: number;
  stages: { stage: string; label: string; count: number; value: number; estimatedCount: number }[];
  sources: { source: string; count: number; percent: number }[];
}
