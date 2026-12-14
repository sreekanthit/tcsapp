/**
 * Converts database rows (Prisma) to the JSON shapes the frontend uses, and back.
 * Keeping this in one file means the database can evolve without touching the UI.
 */
import { Prisma, type ProjectStatus as DbProjectStatus } from '@prisma/client';
import type { AccessoryItem, KitchenConfig, KitchenPricingRules, Material, PricingRules, Project, ProjectStatus, Quotation, WardrobeConfig } from './shared.js';
import { withKitchenDefaults } from './shared.js';

const num = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));

/* ---------------- Project status (DB enum names ↔ labels) ---------------- */
const STATUS_TO_DB: Record<ProjectStatus, DbProjectStatus> = {
  Draft: 'Draft',
  'In Discussion': 'InDiscussion',
  Quoted: 'Quoted',
  Approved: 'Approved',
  'In Production': 'InProduction',
  Completed: 'Completed',
};
const STATUS_FROM_DB = Object.fromEntries(Object.entries(STATUS_TO_DB).map(([k, v]) => [v, k])) as Record<DbProjectStatus, ProjectStatus>;
export const statusToDb = (s: ProjectStatus) => STATUS_TO_DB[s];

/* ---------------- Materials ---------------- */
export const materialInclude = { textures: { where: { isPrimary: true }, take: 1, orderBy: { createdAt: 'desc' } } } satisfies Prisma.MaterialInclude;
type DbMaterial = Prisma.MaterialGetPayload<{ include: typeof materialInclude }>;

export function toApiMaterial(m: DbMaterial): Material {
  return {
    id: m.id,
    name: m.name,
    brand: m.brand,
    code: m.code,
    category: m.category as Material['category'],
    finish: m.finish as Material['finish'],
    pricePerSqft: num(m.pricePerSqft),
    available: m.available,
    color: m.color,
    accent: m.accent ?? undefined,
    pattern: m.pattern as Material['pattern'],
    roughness: m.roughness,
    metalness: m.metalness ?? undefined,
    clearcoat: m.clearcoat ?? undefined,
    textureUrl: m.textures[0]?.url,
  };
}

/* ---------------- Projects ---------------- */
export const projectInclude = {
  roomType: true,
  configuration: { include: { sections: { orderBy: { position: 'asc' } } } },
  kitchen: true,
  snapshots: { where: { kind: 'thumbnail' }, orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.ProjectInclude;
type DbProject = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

export function toApiProject(p: DbProject): Project {
  const c = p.configuration;
  const config: WardrobeConfig = c
    ? {
        modelId: c.modelId ?? 'hinged-3door',
        name: c.name,
        width: c.width,
        height: c.height,
        depth: c.depth,
        loftHeight: c.loftHeight,
        shutterType: c.shutterType as WardrobeConfig['shutterType'],
        shutterStyle: c.shutterStyle as WardrobeConfig['shutterStyle'],
        handleType: c.handleType as WardrobeConfig['handleType'],
        ...(c.handleLength !== null && c.handleLength !== undefined ? { handleLength: c.handleLength } : {}),
        externalMaterialId: c.externalMaterialId ?? '',
        internalMaterialId: c.internalMaterialId ?? '',
        handleFinishId: c.handleFinishId ?? '',
        accessories: c.accessories,
        ...(Array.isArray(c.lights) && c.lights.length ? { lights: c.lights as unknown as WardrobeConfig['lights'] } : {}),
        ...(c.room && typeof c.room === 'object' && !Array.isArray(c.room) ? { room: c.room as unknown as WardrobeConfig['room'] } : {}),
        sections: c.sections.map((s) => ({ id: s.id, width: s.width, drawers: s.drawers, shelves: s.shelves, hanging: s.hanging })),
      }
    : (undefined as unknown as WardrobeConfig);
  return {
    id: p.id,
    name: p.name,
    customerId: p.customerId,
    roomType: p.roomType.name as Project['roomType'],
    status: STATUS_FROM_DB[p.status],
    config,
    kitchen: p.kitchen ? (p.kitchen.data as unknown as KitchenConfig) : undefined,
    thumbnail: p.snapshots[0]?.imageUrl,
    discountPercent: num(p.discountPercent),
    notes: p.notes,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

/* ---------------- Pricing rules ---------------- */
type DbRule = Prisma.PricingRuleGetPayload<object>;
type DbHardware = Prisma.HardwareGetPayload<object>;

export function toApiPricing(r: DbRule, accessories: DbHardware[]): PricingRules {
  return {
    baseRatePerSqft: num(r.baseRatePerSqft),
    baseMaterialLabel: r.baseMaterialLabel,
    loftRatePerSqft: num(r.loftRatePerSqft),
    drawerPrice: num(r.drawerPrice),
    shelfPrice: num(r.shelfPrice),
    hangingRodPrice: num(r.hangingRodPrice),
    partitionPrice: num(r.partitionPrice),
    hingeSetPrice: num(r.hingeSetPrice),
    slidingSystemPerFt: num(r.slidingSystemPerFt),
    handlePrices: r.handlePrices as PricingRules['handlePrices'],
    shutterStyleSurcharge: r.shutterStyleSurcharge as PricingRules['shutterStyleSurcharge'],
    installationPercent: num(r.installationPercent),
    gstPercent: num(r.gstPercent),
    maxDiscountPercent: num(r.maxDiscountPercent),
    quotationValidityDays: r.quotationValidityDays,
    company: r.company as unknown as PricingRules['company'],
    quotationTerms: r.quotationTerms,
    accessories: accessories.map((a): AccessoryItem => ({ id: a.id, name: a.name, price: num(a.price), per: a.per as AccessoryItem['per'] })),
    kitchen: withKitchenDefaults(r.kitchen as unknown as Partial<KitchenPricingRules> | null),
  };
}

/** Columns of a PricingRule row built from the API shape. */
export function pricingToDb(r: PricingRules) {
  return {
    baseRatePerSqft: r.baseRatePerSqft,
    baseMaterialLabel: r.baseMaterialLabel,
    loftRatePerSqft: r.loftRatePerSqft,
    drawerPrice: r.drawerPrice,
    shelfPrice: r.shelfPrice,
    hangingRodPrice: r.hangingRodPrice,
    partitionPrice: r.partitionPrice,
    hingeSetPrice: r.hingeSetPrice,
    slidingSystemPerFt: r.slidingSystemPerFt,
    handlePrices: r.handlePrices,
    shutterStyleSurcharge: r.shutterStyleSurcharge,
    installationPercent: r.installationPercent,
    gstPercent: r.gstPercent,
    maxDiscountPercent: r.maxDiscountPercent,
    quotationValidityDays: r.quotationValidityDays,
    company: r.company as unknown as Prisma.InputJsonValue,
    quotationTerms: r.quotationTerms,
    kitchen: withKitchenDefaults(r.kitchen) as unknown as Prisma.InputJsonValue,
  };
}

/* ---------------- Quotations ---------------- */
export const quotationInclude = { snapshot: true } satisfies Prisma.QuotationInclude;
type DbQuotation = Prisma.QuotationGetPayload<{ include: typeof quotationInclude }>;

export function toApiQuotation(q: DbQuotation): Quotation {
  return {
    id: q.id,
    number: q.number,
    projectId: q.projectId,
    customerId: q.customerId,
    status: q.status,
    breakdown: q.breakdown as unknown as Quotation['breakdown'],
    configSnapshot: q.configSnapshot as unknown as WardrobeConfig,
    kitchenSnapshot: q.kitchenSnapshot ? (q.kitchenSnapshot as unknown as KitchenConfig) : undefined,
    rooms: q.rooms ? (q.rooms as unknown as Quotation['rooms']) : undefined,
    houseDiscountPercent: q.houseDiscountPercent != null ? Number(q.houseDiscountPercent) : undefined,
    snapshotImage: q.snapshot?.imageUrl,
    pdfUrl: q.pdfUrl ?? undefined,
    validUntil: q.validUntil.toISOString(),
    createdAt: q.createdAt.toISOString(),
    approvedAt: q.approvedAt?.toISOString(),
  };
}
