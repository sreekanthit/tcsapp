/**
 * Input validation (zod). Every request body is checked here before it
 * reaches the database, with the same limits the designer UI uses.
 */
import { z } from 'zod';

const id = z.string().min(1).max(64);
const money = z.number().finite().min(0).max(10_000_000);
const percent = z.number().finite().min(0).max(100);

export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email('Please enter a valid email').max(200), password: z.string().min(1).max(200) });

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
  role: z.enum(['admin', 'designer']),
});

export const customerSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => /^[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '').replace(/^(\+91|0)/, '')), 'Enter a valid 10-digit mobile number'),
  email: z.union([z.literal(''), z.string().trim().email().max(200)]).optional(),
  city: z.string().trim().max(80).optional(),
  address: z.string().trim().max(500).optional(),
});

export const sectionSchema = z.object({
  id: z.string().optional(),
  width: z.number().int().min(300).max(1200),
  drawers: z.number().int().min(0).max(4),
  shelves: z.number().int().min(0).max(8),
  hanging: z.boolean(),
});

/* ---------------- Room lights (kitchen and wardrobe; lengths in inches) ---------------- */
const lightKind = z.enum(['downlight', 'cob-spot', 'panel', 'pendant', 'track', 'cove', 'under-cabinet', 'wall-light', 'wall-washer', 'profile-strip']);
export const lightsSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(40),
      kind: lightKind,
      qty: z.number().int().min(0).max(50),
      tone: z.enum(['warm', 'neutral', 'cool']),
      length: z.number().finite().min(0).max(1200).optional(),
      wall: z.number().int().min(0).max(2).optional(),
      watts: z.number().int().min(1).max(15).optional(),
    }),
  )
  .max(40)
  .optional();

export const configSchema = z.object({
  modelId: z.string().max(64),
  name: z.string().max(120),
  width: z.number().int().min(600).max(4800),
  height: z.number().int().min(900).max(2896),
  depth: z.number().int().min(350).max(750),
  loftHeight: z.number().int().min(0).max(900),
  sections: z.array(sectionSchema).min(1).max(8),
  shutterType: z.enum(['hinged', 'sliding']),
  shutterStyle: z.enum(['flat', 'grooved', 'framed', 'glass']),
  handleType: z.enum(['none', 'bar', 'knob', 'profile', 'gola', 'concealed']),
  handleLength: z.number().int().min(0).max(2400).optional(),
  externalMaterialId: z.string().max(64),
  internalMaterialId: z.string().max(64),
  handleFinishId: z.string().max(64),
  accessories: z.array(z.string().max(64)).max(30),
  lights: lightsSchema,
  room: z
    .object({
      width: z.number().finite().min(24).max(300).optional(),
      x: z.number().finite().min(-150).max(150).optional(),
      falseCeiling: z.boolean().optional(),
    })
    .optional(),
});


/* ---------------- Modular kitchen (sizes in inches) ---------------- */
const inch = (min: number, max: number) => z.number().finite().min(min).max(max);
const matId = z.string().max(64);

export const kitchenDrawerSchema = z.object({
  id: z.string().min(1).max(64),
  height: inch(3, 18),
  kind: z.enum(['tandem', 'basket']),
  insert: z.enum(['none', 'cutlery', 'plate-6', 'plate-8', 'cup-saucer', 'thali']),
});

export const kitchenCabinetSchema = z.object({
  id: z.string().min(1).max(64),
  wall: z.number().int().min(0).max(2),
  tier: z.enum(['base', 'wall', 'loft']),
  width: inch(6, 48),
  type: z.enum(['shutter', 'drawers', 'open', 'sink', 'hob', 'corner', 'tall', 'gap']),
  gapUse: z.enum(['space', 'fridge', 'dishwasher', 'chimney', 'window', 'tv', 'washer', 'cooker']).optional(),
  shelves: z.number().int().min(0).max(4),
  drawers: z.array(kitchenDrawerSchema).max(5),
  accessories: z
    .array(z.enum(['bottle-pullout', 'pantry', 'rolling-shutter', 'profile-door', 'lift-up', 'magic-corner', 'corner-carousel', 'blind-corner', 'waste-bin', 'dish-rack']))
    .max(10),
  height: inch(6, 96).optional(),
  depth: inch(6, 30).optional(),
  materialId: matId.optional(),
  doorOnly: z.boolean().optional(),
  hinge: z.enum(['left', 'right']).optional(),
  doorRows: z.union([z.literal(1), z.literal(2)]).optional(),
});


export const kitchenSchema = z.object({
  kind: z.enum(['kitchen', 'utility', 'tv-unit', 'crockery', 'puja-unit']),
  name: z.string().max(120),
  presetId: z.string().max(64),
  shape: z.enum(['straight', 'l-shape', 'u-shape', 'parallel']),
  walls: z.array(inch(36, 300)).min(1).max(3),
  ceiling: inch(84, 160),
  falseCeiling: z.boolean().optional(),
  base: z.object({ height: inch(10, 40), depth: inch(10, 32), legs: inch(0, 10), counter: inch(0, 3) }),
  wall: z.object({ height: inch(10, 64), depth: inch(6, 20), bottom: inch(20, 80) }),
  loft: z.object({ height: inch(0, 40), depth: inch(8, 26) }),
  aisle: inch(30, 96),
  cabinets: z.array(kitchenCabinetSchema).max(150),
  lights: lightsSchema,
  baseMaterialId: matId,
  wallMaterialId: matId,
  loftMaterialId: matId,
  internalMaterialId: matId,
  handleFinishId: matId,
  handleType: z.enum(['none', 'bar', 'knob', 'profile', 'gola', 'concealed']),
  handleLength: z.number().int().min(0).max(2400).optional(),
  shutterStyle: z.enum(['flat', 'grooved', 'framed', 'glass']),
  countertopId: z.string().max(64),
  includeCountertop: z.boolean(),
  loftHandle: z.enum(['knob', 'none']).optional(),
  backside: z
    .object({
      gap: inch(18, 120),
      start: inch(0, 600),
      facing: z.enum(['kitchen', 'away']),
      units: z
        .array(z.object({ id, use: z.enum(['pantry', 'utility', 'broom', 'tall', 'wardrobe']), width: inch(12, 96), height: inch(24, 120), depth: inch(12, 30) }))
        .max(12),
    })
    .optional(),
});

export const projectSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(120),
  customerId: id,
  roomType: z.enum(['Wardrobe', 'Kitchen', 'Bedroom', 'TV Unit', 'Pooja Unit', 'Crockery Unit', 'Utility']),
  status: z.enum(['Draft', 'In Discussion', 'Quoted', 'Approved', 'In Production', 'Completed']),
  config: configSchema,
  /** Present for Kitchen projects (the wardrobe `config` is then only a placeholder). */
  kitchen: kitchenSchema.optional(),
  thumbnail: z.string().max(6_000_000).optional(),
  discountPercent: percent,
  notes: z.string().max(5000).default(''),
});

export const materialSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2).max(120),
  brand: z.string().trim().min(1).max(80),
  code: z.string().trim().min(1).max(60),
  category: z.enum(['wooden', 'matte', 'glossy', 'acrylic', 'textured', 'premium', 'pastel', 'digital', 'internal']),
  finish: z.string().max(40),
  pricePerSqft: z.number().finite().min(0).max(5000),
  available: z.boolean(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  pattern: z.enum(['wood', 'plain', 'linen', 'stone', 'fluted', 'metal', 'terrazzo', 'geometric', 'floral', 'marble', 'cane', 'concrete', 'stripes', 'leather']),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1).optional(),
  clearcoat: z.number().min(0).max(1).optional(),
  textureUrl: z.string().max(2000).optional(),
});

const handlePrices = z.object({ none: money, bar: money, knob: money, profile: money, gola: money, concealed: money.optional() });
const styles = z.object({ flat: money, grooved: money, framed: money, glass: money });

export const pricingSchema = z.object({
  baseRatePerSqft: z.number().min(100).max(20000),
  baseMaterialLabel: z.string().trim().min(1).max(200),
  loftRatePerSqft: money,
  drawerPrice: money,
  shelfPrice: money,
  hangingRodPrice: money,
  partitionPrice: money,
  hingeSetPrice: money,
  slidingSystemPerFt: money,
  handlePrices,
  shutterStyleSurcharge: styles,
  accessories: z.array(z.object({ id: id, name: z.string().trim().min(1).max(120), price: money, per: z.enum(['unit', 'section', 'shutter']) })).max(50),
  installationPercent: z.number().min(0).max(50),
  gstPercent: z.number().min(0).max(40),
  maxDiscountPercent: percent,
  quotationValidityDays: z.number().int().min(1).max(365),
  company: z.object({ name: z.string().max(120), address: z.string().max(400), phone: z.string().max(60), email: z.string().max(200), gstin: z.string().max(30), state: z.string().max(60) }),
  quotationTerms: z.array(z.string().max(1000)).max(40),
  kitchen: z
    .object({
      baseRatePerSqft: money,
      wallRatePerSqft: money,
      loftRatePerSqft: money,
      tallRatePerSqft: money,
      openUnitPercent: percent,
      doorOnlyRatePerSqft: money.optional(),
      tandemDrawerPrice: money,
      basketDrawerPrice: money,
      insertPrices: z.object({ cutlery: money, 'plate-6': money, 'plate-8': money, 'cup-saucer': money, thali: money }),
      shelfPrice: money,
      hingePrice: money,
      sinkUnitExtra: money,
      countertopPerRft: money,
      accessories: z
        .array(z.object({ id: z.string().min(1).max(40), name: z.string().trim().min(1).max(120), basePrice: money, perInch: money, perSqft: money }))
        .max(30),
      lights: z.array(z.object({ id: lightKind, name: z.string().trim().min(1).max(120), price: money })).max(30).optional(),
    })
    .optional(),
});

export const quotationCreateSchema = z.object({
  id: id.optional(),
  projectId: id,
  snapshotImage: z.string().max(8_000_000).optional(),
  /** Full-house quotation: the rooms (projects) of one customer, priced together. */
  projectIds: z.array(id).min(2).max(20).optional(),
  houseDiscountPercent: z.number().min(0).max(100).optional(),
});

export const quotationUpdateSchema = z.object({
  status: z.enum(['Estimated', 'Approved', 'Rejected']),
});

/* ---------------- Floor plans ---------------- */

const planSide = z.enum(['top', 'right', 'bottom', 'left']);
const px = z.number().finite().min(-100_000).max(100_000);

export const floorPlanSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(160),
  /** A new drawing as a data-URL, or the stored drawing's URL, or nothing (blank sheet). */
  image: z.string().max(12_000_000).optional(),
  imageW: z.number().int().min(50).max(10_000),
  imageH: z.number().int().min(50).max(10_000),
  pxPerInch: z.number().finite().min(0).max(1_000),
  calibration: z.object({ ax: px, ay: px, bx: px, by: px, inches: z.number().positive().max(10_000) }).optional(),
  rooms: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        name: z.string().trim().min(1).max(80),
        kind: z.enum(['kitchen', 'utility', 'bedroom', 'master', 'kids', 'guest', 'living', 'dining', 'puja', 'toilet', 'balcony', 'other']),
        x: px,
        y: px,
        w: z.number().finite().positive().max(100_000),
        h: z.number().finite().positive().max(100_000),
        designs: z
          .array(
            z.object({
              projectId: id,
              kind: z.enum(['wardrobe', 'kitchen', 'utility', 'tv-unit', 'crockery', 'puja-unit']),
              walls: z.array(planSide).min(1).max(4),
            }),
          )
          .max(10),
      }),
    )
    .max(60),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        kind: z.enum(['wardrobe', 'storage']),
        name: z.string().trim().min(1).max(80),
        roomId: z.string().min(1).max(60),
        side: planSide,
        offset: z.number().finite().min(0).max(10_000),
        width: z.number().finite().min(6).max(10_000),
        depth: z.number().finite().min(6).max(240),
        height: z.number().finite().min(12).max(240),
        loft: z.number().finite().min(0).max(96),
        type: z.enum(['hinged', 'sliding', 'open', 'walk-in', 'pantry', 'utility', 'broom', 'tall', 'wardrobe-style']),
        flip: z.boolean().optional(),
        status: z.enum(['suggested', 'confirmed']),
        source: z.enum(['detected', 'ai', 'manual']),
        confidence: z.number().min(0).max(1).optional(),
        note: z.string().max(300).optional(),
        projectId: id.optional(),
      }),
    )
    .max(120)
    .optional(),
  openings: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        kind: z.enum(['door', 'window']),
        roomId: z.string().min(1).max(60),
        side: planSide,
        offset: z.number().finite().min(0).max(10_000),
        width: z.number().finite().min(6).max(600),
        swing: z.enum(['in', 'out']).optional(),
        hinge: z.enum(['start', 'end']).optional(),
        status: z.enum(['suggested', 'confirmed']).optional(),
      }),
    )
    .max(200)
    .optional(),
  ceiling: z.number().finite().min(72).max(240).optional(),
  extracted: z
    .object({
      labels: z.array(z.object({ text: z.string().max(120), x: px, y: px, w: px, h: px })).max(2000),
      scale: z.object({ pxPerInch: z.number().positive().max(1_000), confidence: z.number().min(0).max(1), from: z.string().max(200) }).optional(),
      at: z.string().max(40).optional(),
      method: z.string().max(40).optional(),
      notes: z.array(z.string().max(300)).max(40).optional(),
    })
    .optional(),
});
