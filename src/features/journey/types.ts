/** Customer journey types (desktop app spec, Dec 2026). */

export type Stage = 'lead_source' | 'consultation' | 'site_visit' | 'office_discussion' | 'design_code' | 'quotation' | 'follow_up';
export type Outcome = 'open' | 'won' | 'lost' | 'on_hold';

export interface JLeadRow {
  id: string;
  leadCode: string | null;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  campaign: string | null;
  sourceDetail: string | null;
  receivedAt: string;
  priority: 'High' | 'Medium' | 'Low';
  stage: Stage;
  outcome: Outcome;
  status: string;
  assignedTo: string | null;
  location: string | null;
  community: string | null;
  propertyType: string | null;
  bhk: string | null;
  budgetRange: string | null;
  requirement: string;
  language: string | null;
  preferredCallTime: string | null;
  consentCall: boolean;
  consentWhatsapp: boolean;
  consentEmail: boolean;
  lostReason: string | null;
  lostFeedback: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  pill: string;
  statuses: Record<Stage, string>;
  codes?: string[];
  nextFollowUpDue?: string | null;
  /** Newest quotation total, or the customer's budget until a quotation exists. */
  value?: number | null;
  valueFrom?: 'quote' | 'budget' | null;
}

export interface Consultation {
  id: string;
  leadId: string;
  scheduledAt: string | null;
  mode: 'phone' | 'video' | 'in_person';
  participants: string;
  consultant: string | null;
  status: 'Pending' | 'Scheduled' | 'Completed' | 'NeedsInfo';
  propertyType: string | null;
  bedrooms: number | null;
  builtUpArea: number | null;
  possession: string | null;
  rooms: string[];
  style: string;
  storage: string;
  materials: string;
  referenceUrls: { url: string; name?: string }[];
  budgetRange: string | null;
  expectedStart: string | null;
  decisionMakers: string;
  competitors: string;
  objections: string;
  outcome: string;
  missingInfo: string;
  nextStep: string;
  notes: string;
  createdAt: string;
  lead?: Partial<JLeadRow>;
}

export interface RoomMeasurement {
  id?: string;
  roomType: string;
  name: string;
  width: number | null;
  height: number | null;
  depth: number | null;
  ceiling: number | null;
  unit: 'ft' | 'in' | 'mm';
  wallLengths: string;
  offsets: string;
  doors: string;
  windows: string;
  obstructions: string;
  notes: string;
  /** Overhead cabinets, loft and extra boxes measured in this room. */
  boxes?: RoomBox[];
}

export interface RoomBox {
  id: string;
  kind: 'overhead' | 'loft' | 'extra';
  label: string;
  width: number | null;
  height: number | null;
  depth: number | null;
  notes: string;
}

export interface VisitFile {
  url: string;
  name: string;
  kind: 'photo' | 'sketch' | 'floor_plan' | 'video';
  room?: string;
  at: string;
  by: string;
}

export interface SiteVisit {
  id: string;
  leadId: string;
  scheduledAt: string | null;
  address: string;
  engineer: string | null;
  customerAvailability: string;
  status: 'NotScheduled' | 'Scheduled' | 'InProgress' | 'Submitted';
  startedAt: string | null;
  submittedAt: string | null;
  services: Record<string, string>;
  photos: VisitFile[];
  verification: 'Pending' | 'Verified' | 'NeedsRevisit';
  customerSignoff: string | null;
  engineerSignoff: string | null;
  revisitNeeded: boolean;
  notes: string;
  rooms: RoomMeasurement[];
  createdAt: string;
  lead?: Partial<JLeadRow>;
}

export interface RoomConfig {
  type?: string;
  layout?: string;
  partitions?: string;
  shutters?: string;
  material?: string;
  finish?: string;
  laminate?: string;
  hardware?: string;
  handle?: string;
  accessories?: string[];
  [k: string]: unknown;
}

export interface DesignRoom {
  id: string;
  roomType: string;
  name: string;
  configuration: RoomConfig;
  dimensions: { width?: number | null; height?: number | null; depth?: number | null; unit?: string; measurementId?: string | null };
  renderUrls: { url: string; name?: string }[];
  projectId: string | null;
  notes: string;
}

export interface CodeRef {
  id: string;
  code: string;
  status: 'Generated' | 'Superseded';
  generatedAt: string;
  generatedBy: string;
  designVersion: number;
  quotationCount?: number;
}

export interface Design {
  id: string;
  leadId: string;
  siteVisitId: string | null;
  version: number;
  name: string;
  status: string;
  meetingAt: string | null;
  meetingRoom: string;
  attendees: string;
  designer: string | null;
  discussionStatus: 'Pending' | 'Scheduled' | 'InProgress' | 'Reviewed' | 'ApprovalPending';
  customerPreference: string;
  requestedChanges: string;
  approvalStatus: 'Pending' | 'Approved' | 'ChangesRequested';
  nextAction: string;
  discussionNotes: string;
  customerFeedback: string;
  rooms: DesignRoom[];
  codes: CodeRef[];
  locked?: boolean;
  siteVisit?: SiteVisit | null;
  lead?: Partial<JLeadRow>;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteItem {
  room: string;
  /** Short item name, such as "Wardrobe" */
  name?: string;
  description: string;
  size: string;
  material: string;
  hardware: string;
  finish: string;
  scope: string;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  quantity: number;
  unit: string;
  rate: number;
  amount?: number;
}

export type QuoteStatus = 'Draft' | 'Sent' | 'Viewed' | 'Negotiation' | 'Approved' | 'Rejected' | 'Expired';
export type ProjectType = 'full_home' | 'kitchen' | 'wardrobe' | 'custom';
export interface QuotePackage { name: string; materials: string; work: string; services: string; price: number }
export interface QuoteMaterials { include?: boolean; plywood?: string; laminateBrand?: string; laminateThickness?: string; hardwareBrand?: string; finish?: string; accessories?: string; labourNote?: string; installationNote?: string }

export interface CodeQuotation {
  id: string;
  number: string;
  version: number;
  designCodeId: string | null;
  leadId: string;
  status: QuoteStatus;
  storedStatus?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  projectName: string;
  projectLocation: string;
  projectType: ProjectType;
  bhk: string;
  gstMode: 'exclusive' | 'inclusive';
  materials: QuoteMaterials;
  packages: QuotePackage[];
  viewedAt: string | null;
  approvedAt: string | null;
  lastFollowUpAt: string | null;
  nextFollowUpAt: string | null;
  followUpNote: string;
  items: QuoteItem[];
  labour: number;
  installation: number;
  transport: number;
  discount: number;
  taxPercent: number;
  subtotal: number;
  tax: number;
  grandTotal: number;
  inclusions: string;
  exclusions: string;
  assumptions: string;
  milestones: { label: string; percent: number }[];
  validUntil: string | null;
  deliveryTimeline: string;
  sharedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  code?: string;
  designCode?: { id: string; code: string; designVersion: number; status: string; design: { id: string; name: string; version: number; lead: Partial<JLeadRow> } } | null;
  versions?: { id: string; version: number; status: string; grandTotal: number; createdAt: string; sharedAt: string | null; approvedAt?: string | null; createdBy: string | null }[];
}

export type QuoteLite = Pick<CodeQuotation, 'id' | 'number' | 'version' | 'status' | 'customerName' | 'customerPhone' | 'projectName' | 'projectType' | 'grandTotal' | 'createdAt' | 'updatedAt' | 'sharedAt' | 'approvedAt' | 'nextFollowUpAt' | 'lastFollowUpAt'>;
export interface QuoteOverview {
  counts: Record<'total' | 'Draft' | 'Sent' | 'Viewed' | 'Negotiation' | 'Approved' | 'Rejected' | 'Expired', number>;
  values: { open: number; approved: number; total: number };
  recent: QuoteLite[];
  pending: QuoteLite[];
  approved: QuoteLite[];
  followUps: QuoteLite[];
  months: { month: string; created: number; createdValue: number; approved: number; approvedValue: number }[];
}
export interface QuoteTemplate { id: string; name: string; projectType: ProjectType; bhk: string; items: QuoteItem[]; builtin: boolean }
export interface QuotePreset { id: string; name: string; description: string; unit: string; rate: number }
export interface QuoteCustomer { leadId: string | null; customerId: string | null; name: string; phone: string; email: string; location: string; bhk: string; code: string }
export interface NewQuoteInput {
  customer: { leadId?: string; customerId?: string; name: string; phone: string; email: string };
  projectName: string;
  projectLocation: string;
  projectType: ProjectType;
  bhk: string;
  gstMode?: 'exclusive' | 'inclusive';
  taxPercent?: number;
  items?: QuoteItem[];
}

export interface FollowUp {
  id: string;
  leadId: string;
  owner: string | null;
  dueAt: string;
  channel: 'phone' | 'whatsapp' | 'email' | 'meeting';
  status: 'Due' | 'Completed' | 'Reschedule';
  outcome: string | null;
  notes: string;
  objections: string;
  competitor: string;
  requestedChanges: string;
  decisionTimeline: string;
  priority: 'High' | 'Medium' | 'Low';
  escalationOwner: string | null;
  completedAt: string | null;
  createdAt: string;
  lead?: Partial<JLeadRow>;
}

export interface Activity {
  id: string;
  leadId: string | null;
  userName: string;
  entity: string;
  entityId: string | null;
  action: string;
  summary: string;
  createdAt: string;
  lead?: { id: string; name: string; leadCode: string | null } | null;
}

export interface JLeadFull extends JLeadRow {
  consultations: Consultation[];
  siteVisits: SiteVisit[];
  designs: Design[];
  quotations: CodeQuotation[];
  followUps: FollowUp[];
  activity: Activity[];
  calls: { id: string; channel: string; direction: string; status: string; outcome: string | null; startedAt: string | null; createdAt: string; durationSec: number | null }[];
}

export interface LeadList {
  leads: JLeadRow[];
  counts: Record<string, number>;
  sources: Record<string, number>;
}

export interface CodeListItem {
  id: string;
  code: string;
  status: string;
  designVersion: number;
  generatedAt: string;
  generatedBy: string;
  leadId: string;
  design: { id: string; name: string; version: number; lead: Partial<JLeadRow> };
  _count: { quotations: number };
}

export interface JourneySummary {
  funnel: { stage: Stage; label: string; count: number }[];
  total: number;
  open: number;
  won: number;
  lost: number;
  onHold: number;
  conversion: number;
  sources: Record<string, number>;
  codesMade: number;
  quotesShared: number;
  dueToday: FollowUp[];
  overdue: FollowUp[];
  consultsToday: Consultation[];
  visitsToday: SiteVisit[];
  recent: Activity[];
}
