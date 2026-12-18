/**
 * Shared TypeScript types for The Cubik Spaces designer.
 *
 * All dimensions are stored in MILLIMETRES (mm), which is what carpenters
 * and factories in India work with. We convert to feet / sq.ft only for pricing
 * and to metres only for the 3D scene.
 */

/* ------------------------------------------------------------------ */
/* Wardrobe design                                                     */
/* ------------------------------------------------------------------ */

export type ShutterType = 'hinged' | 'sliding';

/** Style of the shutter (door) face. */
export type ShutterStyle = 'flat' | 'grooved' | 'framed' | 'glass';

export type HandleType = 'none' | 'bar' | 'knob' | 'profile' | 'gola' | 'concealed';

/** Which surface of the wardrobe a material is applied to. */
export type MaterialSlot = 'external' | 'internal' | 'handle';

/**
 * One vertical bay (column) of the wardrobe.
 * The inside of a section is laid out bottom-to-top:
 *   drawers  →  shelves  →  hanging space (if any)
 */
export interface WardrobeSection {
  id: string;
  /** Clear width of this bay in mm. */
  width: number;
  /** Number of drawers stacked at the bottom (0–4). */
  drawers: number;
  /** Number of loose shelves (0–8). */
  shelves: number;
  /** Adds a hanging rod (clothes rail) at the top of the bay. */
  hanging: boolean;
}

export interface WardrobeConfig {
  /** Which preset design this configuration started from. */
  modelId: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  /** Optional loft (top storage box) height in mm. 0 = no loft. */
  loftHeight: number;
  sections: WardrobeSection[];
  shutterType: ShutterType;
  shutterStyle: ShutterStyle;
  handleType: HandleType;
  /** Handle size in mm (0 = full height). Unset: the usual size for the style. */
  handleLength?: number;
  /** Material ids from the catalogue. */
  externalMaterialId: string;
  internalMaterialId: string;
  handleFinishId: string;
  /** Selected accessory ids (soft-close, LED, mirror …). */
  accessories: string[];
  /** Ceiling and wall lights of the room around the wardrobe. */
  lights?: import('./kitchen').RoomLight[];
  /** The room the wardrobe stands in and where it is on the back wall. */
  room?: WardrobeRoom;
}

/** Room of a wardrobe design (inches). Unset values use the defaults. */
export interface WardrobeRoom {
  /** Width of the back wall, inches. */
  width?: number;
  /** Centre of the wardrobe from the middle of the back wall, inches (+ = right). */
  x?: number;
  /** A false ceiling 5" below the 9' 6" slab. */
  falseCeiling?: boolean;
}

/** A preset design a customer can start from. */
export interface WardrobeModel {
  id: string;
  name: string;
  description: string;
  /** Optional path/URL to a real GLB file. When set it is loaded instead of the parametric model. */
  glbUrl?: string;
  config: Omit<WardrobeConfig, 'modelId' | 'name'>;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

export type MaterialCategory =
  | 'wooden'
  | 'matte'
  | 'glossy'
  | 'acrylic'
  | 'textured'
  | 'premium'
  | 'pastel'
  | 'digital'
  | 'internal';

export type FinishType = 'Matte' | 'Gloss' | 'High Gloss' | 'Suede' | 'Textured' | 'Super Matte';

/** How the texture image is produced when no uploaded image exists. */
export type TexturePattern =
  | 'wood'
  | 'plain'
  | 'linen'
  | 'stone'
  | 'fluted'
  | 'metal'
  | 'terrazzo'
  | 'geometric'
  | 'floral'
  | 'marble'
  | 'cane'
  | 'concrete'
  | 'stripes'
  | 'leather';

export interface Material {
  id: string;
  name: string;
  brand: string;
  code: string;
  category: MaterialCategory;
  finish: FinishType;
  /** Extra price in ₹ per sq.ft of shutter / visible area, on top of the base rate. */
  pricePerSqft: number;
  available: boolean;
  /** Base colour (hex). */
  color: string;
  /** Secondary colour used for the procedural texture (grain lines etc). */
  accent?: string;
  pattern: TexturePattern;
  /** 0 (mirror) … 1 (very matte). */
  roughness: number;
  /** 0 … 1, used for metal handle finishes. */
  metalness?: number;
  /** Clear-coat strength for gloss / acrylic surfaces. */
  clearcoat?: number;
  /** Uploaded texture image (URL or data-URL). Overrides the procedural pattern. */
  textureUrl?: string;
}

/* ------------------------------------------------------------------ */
/* Hardware & accessories                                              */
/* ------------------------------------------------------------------ */

export interface HardwareItem {
  id: string;
  name: string;
  brand: string;
  /** What the price is charged per. */
  unit: 'per piece' | 'per set' | 'per shutter' | 'per drawer' | 'per running ft';
  price: number;
  kind: 'hinge' | 'channel' | 'handle' | 'sliding-system' | 'accessory';
}

/* ------------------------------------------------------------------ */
/* Pricing                                                             */
/* ------------------------------------------------------------------ */

export interface PricingRules {
  /** Base carcass rate in ₹ / sq.ft of front area (BWP 303 plywood). */
  baseRatePerSqft: number;
  /** Description of the base material shown on quotes. */
  baseMaterialLabel: string;
  /** Extra charge per drawer (box + channels), ₹. */
  drawerPrice: number;
  /** Extra charge per loose shelf, ₹. */
  shelfPrice: number;
  /** Extra charge per hanging rod, ₹. */
  hangingRodPrice: number;
  /** Extra charge per additional partition / section, ₹. */
  partitionPrice: number;
  /** Price per hinged shutter for hinges (2–4 hinges), ₹. */
  hingeSetPrice: number;
  /** Sliding track system, ₹ per running ft of width. */
  slidingSystemPerFt: number;
  /** Loft rate in ₹ / sq.ft of loft front area. */
  loftRatePerSqft: number;
  /** Handle price per piece by handle type. */
  handlePrices: Record<HandleType, number>;
  /** Shutter style surcharge in ₹ / sq.ft of shutter area. */
  shutterStyleSurcharge: Record<ShutterStyle, number>;
  /** Accessories catalogue (id → price). */
  accessories: AccessoryItem[];
  /** Installation & transport as a % of subtotal. */
  installationPercent: number;
  /** GST % (furniture is usually 18% in India). */
  gstPercent: number;
  /** Max discount a designer can give without approval, %. */
  maxDiscountPercent: number;
  /** Company details printed on quotations. */
  company: CompanyDetails;
  /** Terms & conditions printed on quotations (one per line). */
  quotationTerms: string[];
  /** Days a quotation stays valid. */
  quotationValidityDays: number;
  /** Modular kitchen rates. */
  kitchen: import('./kitchen').KitchenPricingRules;
}

export interface CompanyDetails {
  name: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  /** State used to decide CGST+SGST (same state) vs IGST. */
  state: string;
}

export interface AccessoryItem {
  id: string;
  name: string;
  price: number;
  /** Charged once, or per section / per shutter. */
  per: 'unit' | 'section' | 'shutter';
}

export interface PriceLine {
  label: string;
  detail: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
  /** Shown with its quantity only; the cost is already inside another line (e.g. hinges). */
  included?: boolean;
  /** Lines with group 'accessories' or 'lights' are listed under their own heading on the quotation. */
  group?: 'accessories' | 'lights';
}

export interface PriceBreakdown {
  lines: PriceLine[];
  frontAreaSqft: number;
  shutterCount: number;
  subtotal: number;
  installation: number;
  discount: number;
  taxable: number;
  gst: number;
  total: number;
}

/* ------------------------------------------------------------------ */
/* Customers, projects, quotations                                     */
/* ------------------------------------------------------------------ */

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  createdAt: string;
}

export type RoomType = 'Wardrobe' | 'Kitchen' | 'Bedroom' | 'TV Unit' | 'Pooja Unit' | 'Crockery Unit' | 'Utility';

export type ProjectStatus = 'Draft' | 'In Discussion' | 'Quoted' | 'Approved' | 'In Production' | 'Completed';

export interface Project {
  id: string;
  name: string;
  customerId: string;
  roomType: RoomType;
  status: ProjectStatus;
  config: WardrobeConfig;
  /** Set for kitchen projects (roomType 'Kitchen'). `config` then holds a placeholder. */
  kitchen?: import('./kitchen').KitchenConfig;
  /** Small JPEG data-URL of the 3D view for thumbnails. */
  thumbnail?: string;
  discountPercent: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type QuotationStatus = 'Estimated' | 'Approved' | 'Rejected';

/** One room inside a full-house quotation. */
export interface QuotationRoom {
  projectId: string;
  name: string;
  roomType: string;
  breakdown: PriceBreakdown;
  image?: string;
  configSnapshot?: WardrobeConfig;
  kitchenSnapshot?: import('./kitchen').KitchenConfig;
}

export interface Quotation {
  id: string;
  number: string;
  projectId: string;
  customerId: string;
  status: QuotationStatus;
  breakdown: PriceBreakdown;
  configSnapshot: WardrobeConfig;
  /** Kitchen design at the time of quoting (kitchen projects only). */
  kitchenSnapshot?: import('./kitchen').KitchenConfig;
  snapshotImage?: string;
  /** Full-house quotation: every room with its own price. `breakdown` is then the house total. */
  rooms?: QuotationRoom[];
  /** Extra discount (%) on the whole house, on top of each room's own discount. */
  houseDiscountPercent?: number;
  /** Sent to the server when creating a full-house quotation (the server prices each room again). */
  projectIds?: string[];
  /** Where the PDF is stored (S3 URL or local /uploads URL) when the server is used. */
  pdfUrl?: string;
  validUntil: string;
  createdAt: string;
  approvedAt?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'designer';
  /** The company this person works for (server mode). */
  companyId?: string;
  /** The Cubik Spaces team: can see and manage every company. */
  platformAdmin?: boolean;
  isActive?: boolean;
  createdAt?: string;
}

/* ------------------------------------------------------------------ */
/* Companies using the app as a service                                */
/* ------------------------------------------------------------------ */

export type CompanyAccessState = 'owner' | 'paused' | 'trial' | 'expired' | 'active' | 'grace';

export interface CompanyAccess {
  state: CompanyAccessState;
  canWrite: boolean;
  daysLeft: number | null;
  message: string;
}

export interface Company {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string;
  city: string;
  logo: string | null;
  primaryColor: string;
  accentColor: string;
  tagline: string;
  status: 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';
  planId: string;
  trialEndsAt: string | null;
  paidUntil: string | null;
  billingCycle: string;
  onboarding: Record<string, boolean>;
  isOwner: boolean;
  access: CompanyAccess;
  createdAt: string;
}

export interface SaasPlan {
  id: string;
  name: string;
  priceMonthly: number;
  priceYearly: number;
  /** 0 means no limit */
  maxUsers: number;
  maxLeads: number;
  features: string[];
  sortOrder: number;
  isActive: boolean;
}

export interface SaasInvoice {
  id: string;
  number: string;
  planId: string;
  cycle: string;
  amount: number;
  gst: number;
  total: number;
  periodStart: string;
  periodEnd: string;
  status: string;
  gateway: string;
  createdAt: string;
}

export interface CompanyUsage {
  users: number;
  leads: number;
  quotations: number;
}

export interface SubscriptionInfo {
  company: Company;
  plans: SaasPlan[];
  invoices: SaasInvoice[];
  usage: CompanyUsage;
  paymentsMode: 'test' | 'live';
  gstPercent: number;
  trialDays: number;
}

export interface PlatformCompany extends Omit<Company, 'logo'> {
  notes: string;
  users: number;
  leads: number;
  quotations: number;
  billed: number;
  owner: { name: string; email: string } | null;
}

/* ------------------------------------------------------------------ */
/* Floor plans                                                         */
/* ------------------------------------------------------------------ */

/** What a room on the plan is, which decides the designs offered for it. */
export type PlanRoomKind = 'kitchen' | 'utility' | 'bedroom' | 'master' | 'kids' | 'guest' | 'living' | 'dining' | 'puja' | 'toilet' | 'balcony' | 'other';

/** A side of a room rectangle (top = the side at the top of the drawing). */
export type PlanSide = 'top' | 'right' | 'bottom' | 'left';

/** A design started from a room: which project, what it is and which walls it uses. */
export interface PlanDesign {
  projectId: string;
  kind: 'wardrobe' | import('./kitchen').UnitKind;
  walls: PlanSide[];
}

export interface PlanRoom {
  id: string;
  name: string;
  kind: PlanRoomKind;
  /** Rectangle in plan pixels (the uploaded drawing's own pixels). */
  x: number;
  y: number;
  w: number;
  h: number;
  designs: PlanDesign[];
}

/** Something built against a wall on the plan: a wardrobe or a tall storage unit. */
export type PlanItemKind = 'wardrobe' | 'storage';
export type PlanWardrobeType = 'hinged' | 'sliding' | 'open' | 'walk-in';
export type PlanStorageType = 'pantry' | 'utility' | 'broom' | 'tall' | 'wardrobe-style';

/**
 * A wardrobe (or storage unit) placed on the plan. It is fixed to one wall of
 * a room: offset is measured along that wall from its start (the left end of a
 * top or bottom wall, the top end of a left or right wall). Sizes in inches.
 */
export interface PlanItem {
  id: string;
  kind: PlanItemKind;
  name: string;
  roomId: string;
  side: PlanSide;
  offset: number;
  width: number;
  depth: number;
  /** Main body height, without the loft. */
  height: number;
  /** Loft on top (0 = none). */
  loft: number;
  type: PlanWardrobeType | PlanStorageType;
  /** Mirrored: hinges, drawers and the open bay on the other side. */
  flip?: boolean;
  /** suggested = found on the drawing and waiting for the designer to confirm it. */
  status: 'suggested' | 'confirmed';
  source: 'detected' | 'ai' | 'manual';
  /** 0 to 1, how sure the finder was. */
  confidence?: number;
  /** Why it was flagged (what the finder was unsure about). */
  note?: string;
  /** The wardrobe design made from it, if any. */
  projectId?: string;
}

/** A door or window in a wall of a room (sizes in inches, offset as for PlanItem). */
export interface PlanOpening {
  id: string;
  kind: 'door' | 'window';
  roomId: string;
  side: PlanSide;
  offset: number;
  width: number;
  /** Doors: which way the leaf opens (into the room by default). */
  swing?: 'in' | 'out';
  /** Doors: the hinge end (start or end of the opening, along the wall). */
  hinge?: 'start' | 'end';
  status?: 'suggested' | 'confirmed';
}

/** What the finder read from the drawing (kept apart from the drawing itself). */
export interface PlanExtracted {
  /** Words on a PDF drawing, in plan pixels. */
  labels: { text: string; x: number; y: number; w: number; h: number }[];
  /** A scale read from the room sizes written on the plan. */
  scale?: { pxPerInch: number; confidence: number; from: string };
  at?: string;
  method?: string;
  notes?: string[];
}

/** One floor plan per customer (their house). Sizes come from the scale. */
export interface FloorPlan {
  id: string;
  customerId: string;
  name: string;
  /** The drawing (data-URL in demo mode, stored URL on the server). Empty when drawn without one. */
  image?: string;
  imageW: number;
  imageH: number;
  /** Plan pixels per inch, from the measured line. 0 = scale not set yet. */
  pxPerInch: number;
  /** The line used to set the scale and its real length. */
  calibration?: { ax: number; ay: number; bx: number; by: number; inches: number };
  rooms: PlanRoom[];
  /** Wardrobes and storage placed on the plan. */
  items?: PlanItem[];
  /** Doors and windows marked on the plan. */
  openings?: PlanOpening[];
  /** Ceiling height for the checks, inches (9' 6" slab). */
  ceiling?: number;
  extracted?: PlanExtracted;
  createdAt: string;
  updatedAt: string;
}

export * from './kitchen';
