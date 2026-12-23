/**
 * Modular kitchen standards (Indian, in INCHES), presets and the rules for
 * which accessory fits which box.
 */
import { SLAB_CEILING } from '../ceiling';
import type {
  RoomType,
  UnitKind,
  CabinetType,
  DrawerInsert,
  DrawerKind,
  GapUse,
  KitchenAccessoryId,
  KitchenCabinet,
  KitchenConfig,
  KitchenDrawer,
  KitchenShape,
  KitchenTier,
} from '../../types';
import { uid } from '../../utils/id';
import { inchesText } from '../../utils/format';

/** Board thickness, inches (18 mm ply ≈ ¾"). */
export const BOARD_IN = 0.75;

export const KITCHEN_LIMITS = {
  wall: { min: 36, max: 300 }, // 3 ft to 25 ft
  boxWidth: { min: 6, max: 48 }, // 6" to 4 ft
  baseHeight: { min: 12, max: 36 },
  baseDepth: { min: 12, max: 30 },
  wallHeight: { min: 12, max: 60 },
  wallDepth: { min: 8, max: 18 },
  wallBottom: { min: 24, max: 72 },
  loftHeight: { min: 0, max: 36 },
  loftDepth: { min: 10, max: 24 },
  ceiling: { min: 96, max: 144 },
  aisle: { min: 36, max: 84 },
  shelves: { min: 0, max: 4 },
  drawers: { max: 5 },
  drawerHeight: { min: 4, max: 16 },
};

export const SHAPE_LABELS: Record<KitchenShape, string> = {
  straight: 'Straight (one wall)',
  'l-shape': 'L-shape',
  'u-shape': 'U-shape',
  parallel: 'Parallel (two walls)',
};

export const WALL_NAMES = ['Wall A', 'Wall B', 'Wall C'];

export const TIER_LABELS: Record<KitchenTier, string> = {
  base: 'Base units (below counter)',
  wall: 'Overhead units',
  loft: 'Loft',
};

export const TYPE_LABELS: Record<CabinetType, string> = {
  shutter: 'Door (hinged)',
  drawers: 'Tandem drawers',
  open: 'Open shelf (no door)',
  sink: 'Sink unit',
  hob: 'Hob unit (drawers)',
  corner: 'Corner unit',
  tall: 'Tall unit',
  gap: 'Empty space',
};

/** Which box types make sense on each tier. */
export const TYPES_BY_TIER: Record<KitchenTier, CabinetType[]> = {
  base: ['shutter', 'drawers', 'sink', 'hob', 'corner', 'open', 'tall', 'gap'],
  wall: ['shutter', 'open', 'corner', 'gap'],
  loft: ['shutter', 'open', 'gap'],
};

export const GAP_LABELS: Record<GapUse, string> = {
  space: 'Empty',
  fridge: 'Fridge',
  dishwasher: 'Dishwasher',
  chimney: 'Chimney',
  window: 'Window',
  tv: 'TV panel',
  washer: 'Washing machine',
  cooker: 'Cooking range (stove with oven)',
};

export const GAP_BY_TIER: Record<KitchenTier, GapUse[]> = {
  base: ['space', 'fridge', 'dishwasher', 'washer', 'cooker'],
  wall: ['space', 'chimney', 'window', 'tv'],
  loft: ['space', 'window'],
};

/* ------------------------------------------------------------------ */
/* Drawers and inserts                                                 */
/* ------------------------------------------------------------------ */

export const DRAWER_KIND_LABELS: Record<DrawerKind, string> = {
  tandem: 'Tandem box (solid)',
  basket: 'Tandem basket (SS wire)',
};

export const INSERTS: Record<DrawerInsert, { label: string; minHeight: number }> = {
  none: { label: 'Plain drawer', minHeight: 4 },
  cutlery: { label: 'Cutlery tray', minHeight: 4 },
  'plate-6': { label: '6 inch plate tray', minHeight: 8 },
  'plate-8': { label: '8 inch plate tray', minHeight: 10 },
  'cup-saucer': { label: 'Cup & saucer tray', minHeight: 6 },
  thali: { label: 'Thali basket', minHeight: 8 },
};

/** Standard tandem basket widths (inches). */
export const BASKET_WIDTHS = [15, 17, 19, 21, 24, 27, 30, 33];

/** Biggest standard basket that fits a box (needs about 3" for side panels and channels). */
export function basketWidthFor(boxWidth: number): number | null {
  const fits = BASKET_WIDTHS.filter((b) => b <= boxWidth - 3);
  return fits.length ? fits[fits.length - 1] : null;
}

/** Basket / drawer depth for the base depth (about 4" less than the box). */
export function drawerDepthFor(baseDepth: number): number {
  return Math.max(14, Math.min(22, Math.floor(baseDepth - 4)));
}

/* ------------------------------------------------------------------ */
/* Accessories: what fits where, and in which size                    */
/* ------------------------------------------------------------------ */

export interface AccessorySpec {
  id: KitchenAccessoryId;
  name: string;
  /** inner = mechanism inside the box, front = replaces the door. One of each per box. */
  group: 'inner' | 'front';
  tiers: KitchenTier[];
  types: CabinetType[];
  /** Standard sizes (inches). Empty = sized to the box. */
  sizes: number[];
  /** Allowed box width range (inches). */
  minWidth: number;
  maxWidth: number;
  hint: string;
}

export const ACCESSORY_SPECS: AccessorySpec[] = [
  { id: 'bottle-pullout', name: 'Bottle pull-out', group: 'inner', tiers: ['base'], types: ['shutter'], sizes: [6, 8, 9, 12], minWidth: 6, maxWidth: 15, hint: 'Needs a narrow box, 6" to 15" wide' },
  { id: 'waste-bin', name: 'Waste bin pull-out', group: 'inner', tiers: ['base'], types: ['shutter', 'sink'], sizes: [12, 15, 18], minWidth: 12, maxWidth: 24, hint: 'Needs a door box 1\' to 2\' wide' },
  { id: 'pantry', name: 'Pantry pull-out unit', group: 'inner', tiers: ['base'], types: ['tall'], sizes: [12, 15, 18, 21, 24], minWidth: 12, maxWidth: 27, hint: 'Needs a tall unit 1\' to 2\' 3" wide' },
  { id: 'magic-corner', name: 'Magic corner', group: 'inner', tiers: ['base'], types: ['corner'], sizes: [36, 39, 42], minWidth: 36, maxWidth: 48, hint: 'Needs a corner box of 3\' or more' },
  { id: 'corner-carousel', name: 'Corner carousel (lazy susan)', group: 'inner', tiers: ['base'], types: ['corner'], sizes: [33, 36], minWidth: 33, maxWidth: 48, hint: 'Needs a corner box of 2\' 9" or more' },
  { id: 'blind-corner', name: 'Corner space unit (blind corner pull-out)', group: 'inner', tiers: ['base'], types: ['corner'], sizes: [33, 36, 39, 42], minWidth: 33, maxWidth: 48, hint: 'Needs a corner box of 2\' 9" or more' },
  { id: 'rolling-shutter', name: 'Rolling shutter', group: 'front', tiers: ['wall', 'base'], types: ['shutter', 'open'], sizes: [], minWidth: 18, maxWidth: 48, hint: 'Needs a box 1\' 6" to 4\' wide' },
  { id: 'profile-door', name: 'Aluminium profile glass door', group: 'front', tiers: ['wall', 'base', 'loft'], types: ['shutter', 'corner'], sizes: [], minWidth: 9, maxWidth: 48, hint: 'Needs a door box' },
  { id: 'dish-rack', name: 'Dish drainer rack', group: 'inner', tiers: ['wall'], types: ['shutter'], sizes: [18, 21, 24, 27, 30, 33], minWidth: 18, maxWidth: 36, hint: 'Needs an overhead door box 1\' 6" to 3\' wide' },
  { id: 'lift-up', name: 'Lift-up door mechanism', group: 'front', tiers: ['wall'], types: ['shutter'], sizes: [], minWidth: 18, maxWidth: 48, hint: 'Needs an overhead door box 1\' 6" or wider' },
];

export function getAccessorySpec(id: KitchenAccessoryId): AccessorySpec {
  return ACCESSORY_SPECS.find((a) => a.id === id)!;
}

/** Size (inches) the accessory will have in this box, or null when it does not fit. */
export function accessorySize(id: KitchenAccessoryId, cab: KitchenCabinet): number | null {
  const spec = getAccessorySpec(id);
  if (!spec.tiers.includes(cab.tier) || !spec.types.includes(cab.type)) return null;
  if (cab.width < spec.minWidth || cab.width > spec.maxWidth) return null;
  if (!spec.sizes.length) return cab.width;
  const fits = spec.sizes.filter((s) => s <= cab.width);
  return fits.length ? fits[fits.length - 1] : null;
}

/** Why an accessory can't go in this box (null = it fits). */
export function accessoryBlocker(id: KitchenAccessoryId, cab: KitchenCabinet): string | null {
  const spec = getAccessorySpec(id);
  if (!spec.tiers.includes(cab.tier) || !spec.types.includes(cab.type)) {
    return `Only for ${spec.types.map((t) => TYPE_LABELS[t].toLowerCase()).join(' / ')} boxes (${spec.tiers.join(' / ')})`;
  }
  if (accessorySize(id, cab) === null) return spec.hint;
  return null;
}

/* ------------------------------------------------------------------ */
/* Counter tops                                                        */
/* ------------------------------------------------------------------ */

export const COUNTERTOPS = [
  { id: 'steel-grey', name: 'Steel grey granite', color: '#5b5d60', accent: '#a4a6a9', roughness: 0.18 },
  { id: 'black-galaxy', name: 'Black Galaxy granite', color: '#1d1c1f', accent: '#8b8578', roughness: 0.18 },
  { id: 'white-quartz', name: 'White quartz', color: '#efede8', accent: '#cfcac0', roughness: 0.22 },
  { id: 'grey-quartz', name: 'Grey sparkle quartz', color: '#8d8b87', accent: '#c9c6c0', roughness: 0.25 },
  { id: 'tan-brown', name: 'Tan brown granite', color: '#4a2f25', accent: '#9a6a4c', roughness: 0.2 },
  { id: 'oak-worktop', name: 'Oak laminate worktop', color: '#b98a55', accent: '#8a5f33', roughness: 0.45 },
  { id: 'walnut-worktop', name: 'Walnut laminate worktop', color: '#6e4a2f', accent: '#4a2f1c', roughness: 0.45 },
  { id: 'beige-marble', name: 'Beige marble look', color: '#e3d6c2', accent: '#b89f80', roughness: 0.3 },
];

/* ------------------------------------------------------------------ */
/* Builders                                                            */
/* ------------------------------------------------------------------ */

export function newDrawer(height: number, insert: DrawerInsert = 'none', kind: DrawerKind = 'tandem'): KitchenDrawer {
  return { id: uid('drw'), height, kind, insert };
}

/** A new box with sensible defaults for its type. */
export function newCabinet(wall: number, tier: KitchenTier, width: number, type: CabinetType = tier === 'base' ? 'shutter' : 'shutter'): KitchenCabinet {
  const cab: KitchenCabinet = { id: uid('cab'), wall, tier, width, type, shelves: 0, drawers: [], accessories: [] };
  return applyTypeDefaults(cab, type);
}

/** Resets drawers / shelves to what a new box of that type usually has. */
export function applyTypeDefaults(cab: KitchenCabinet, type: CabinetType): KitchenCabinet {
  cab.type = type;
  cab.accessories = [];
  cab.gapUse = type === 'gap' ? (cab.tier === 'wall' ? 'chimney' : cab.tier === 'base' ? 'fridge' : 'space') : undefined;
  cab.drawers = [];
  cab.shelves = 0;
  cab.doorOnly = undefined;
  if (type === 'drawers') cab.drawers = [newDrawer(6, 'cutlery'), newDrawer(10, 'plate-8', 'basket'), newDrawer(12, 'none', 'basket')];
  if (type === 'hob') cab.drawers = [newDrawer(6, 'cutlery'), newDrawer(10, 'thali', 'basket'), newDrawer(12, 'none', 'basket')];
  if (type === 'shutter' || type === 'open' || type === 'corner') cab.shelves = 1;
  if (type === 'tall') cab.shelves = 4;
  if (cab.tier !== 'base' && (type === 'shutter' || type === 'open' || type === 'corner')) cab.shelves = cab.tier === 'loft' ? 0 : 1;
  return cab;
}

/** Splits a run length into standard box widths (24", then 18" / 15" / 12" / 9"). */
export function splitIntoBoxes(length: number): number[] {
  const out: number[] = [];
  let left = Math.round(length * 1000) / 1000;
  while (left >= 24 + 9) {
    out.push(24);
    left -= 24;
  }
  if (left >= 6) out.push(Math.min(48, left));
  return out;
}

/** Number of walls used by a shape. */
export function wallCount(shape: KitchenShape): number {
  return shape === 'straight' ? 1 : shape === 'u-shape' ? 3 : 2;
}

/* ------------------------------------------------------------------ */
/* Presets                                                             */
/* ------------------------------------------------------------------ */

export interface KitchenPreset {
  id: string;
  kind: UnitKind;
  name: string;
  description: string;
  build: () => KitchenConfig;
}

/** What each kind of unit is called and how it is built. */
export const KIND_INFO: Record<
  UnitKind,
  { label: string; short: string; roomType: RoomType; counter: boolean; tiers: Record<KitchenTier, string>; defaultPreset: string }
> = {
  kitchen: { label: 'Modular kitchen', short: 'Kitchen', roomType: 'Kitchen', counter: true, tiers: { base: 'Bottom', wall: 'Overhead', loft: 'Loft' }, defaultPreset: 'l-10x4' },
  utility: { label: 'Utility unit', short: 'Utility', roomType: 'Utility', counter: true, tiers: { base: 'Bottom', wall: 'Overhead', loft: 'Loft' }, defaultPreset: 'utility-6' },
  'tv-unit': { label: 'TV unit', short: 'TV unit', roomType: 'TV Unit', counter: false, tiers: { base: 'Console', wall: 'Wall', loft: 'Top' }, defaultPreset: 'tv-10' },
  crockery: { label: 'Crockery unit', short: 'Crockery', roomType: 'Crockery Unit', counter: false, tiers: { base: 'Bottom', wall: 'Glass top', loft: 'Loft' }, defaultPreset: 'crockery-5' },
  'puja-unit': { label: 'Puja unit', short: 'Puja unit', roomType: 'Pooja Unit', counter: false, tiers: { base: 'Bottom', wall: 'Mandir', loft: 'Top' }, defaultPreset: 'puja-4' },
};

export const UNIT_KINDS = Object.keys(KIND_INFO) as UnitKind[];

/** "Modular kitchen", "TV unit" … for a saved design (older designs have no kind). */
export function kindLabel(cfg: { kind?: string } | undefined | null): string {
  return KIND_INFO[(cfg?.kind as UnitKind) ?? 'kitchen']?.label ?? 'Modular kitchen';
}

const base = (kind: UnitKind = 'kitchen'): Omit<KitchenConfig, 'presetId' | 'name' | 'shape' | 'walls' | 'cabinets'> => ({
  kind,
  ceiling: SLAB_CEILING,
  base: { height: 30, depth: 24, legs: 4, counter: 1 },
  wall: { height: 28, depth: 12, bottom: 55 },
  loft: { height: 24, depth: 12 },
  aisle: 48,
  baseMaterialId: 'pa-sage',
  wallMaterialId: 'pa-ivory',
  loftMaterialId: 'pa-ivory',
  internalMaterialId: 'in-frost',
  handleFinishId: 'hf-steel',
  handleType: 'profile',
  shutterStyle: 'flat',
  countertopId: 'black-galaxy',
  includeCountertop: false,
});

function cab(wall: number, tier: KitchenTier, width: number, type: CabinetType, patch: Partial<KitchenCabinet> = {}): KitchenCabinet {
  return { ...newCabinet(wall, tier, width, type), ...patch };
}

/** The L-shape example from the brief: 10 ft + 4 ft. */
function lShape10x4(): KitchenConfig {
  return {
    ...base(),
    // The look of the reference photo: sage high-gloss, gola profiles, black glass frames, grey granite.
    baseMaterialId: 'gl-sage',
    wallMaterialId: 'gl-sage',
    loftMaterialId: 'gl-sage',
    handleType: 'gola',
    loftHandle: 'knob',
    handleFinishId: 'hf-black',
    countertopId: 'steel-grey',
    presetId: 'l-10x4',
    name: 'L-shape kitchen 10 ft + 4 ft',
    shape: 'l-shape',
    walls: [120, 48],
    cabinets: [
      // Wall A (10 ft): corner, sink, bottle, drawers, hob, door
      cab(0, 'base', 36, 'corner', { accessories: ['magic-corner'] }),
      cab(0, 'base', 30, 'sink'),
      cab(0, 'base', 9, 'shutter', { accessories: ['bottle-pullout'], shelves: 0 }),
      cab(0, 'base', 30, 'hob'),
      cab(0, 'base', 15, 'drawers', { drawers: [newDrawer(6, 'cutlery'), newDrawer(10, 'plate-6', 'basket'), newDrawer(12, 'none', 'basket')] }),
      // Wall B (4 ft, the first 2 ft is taken by wall A's corner)
      cab(1, 'base', 24, 'shutter', { accessories: ['waste-bin'] }),
      // Overheads
      cab(0, 'wall', 36, 'corner'),
      cab(0, 'wall', 30, 'shutter', { accessories: ['profile-door'] }),
      cab(0, 'wall', 9, 'shutter'),
      cab(0, 'wall', 30, 'gap', { gapUse: 'chimney' }),
      cab(0, 'wall', 15, 'shutter', { accessories: ['lift-up'] }),
      cab(1, 'wall', 36, 'shutter', { accessories: ['profile-door'] }),
      // Loft
      cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'),
      cab(1, 'loft', 36, 'shutter'),
    ],
  };
}

function straight10(): KitchenConfig {
  return {
    ...base(),
    presetId: 'straight-10',
    name: 'Straight kitchen 10 ft',
    shape: 'straight',
    walls: [120],
    baseMaterialId: 'pa-powder-blue',
    wallMaterialId: 'pa-ivory',
    loftMaterialId: 'pa-ivory',
    cabinets: [
      cab(0, 'base', 24, 'tall', { accessories: ['pantry'] }),
      cab(0, 'base', 30, 'sink'),
      cab(0, 'base', 12, 'shutter', { accessories: ['bottle-pullout'], shelves: 0 }),
      cab(0, 'base', 30, 'hob'),
      cab(0, 'base', 24, 'drawers'),
      cab(0, 'wall', 24, 'gap', { gapUse: 'space' }),
      cab(0, 'wall', 30, 'shutter'),
      cab(0, 'wall', 12, 'shutter'),
      cab(0, 'wall', 30, 'gap', { gapUse: 'chimney' }),
      cab(0, 'wall', 24, 'shutter', { accessories: ['rolling-shutter'] }),
      cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'), cab(0, 'loft', 24, 'shutter'),
    ],
  };
}

/** Millimetres to inches, for designs drawn in mm. */
const mm = (v: number) => v / 25.4;

/**
 * Straight kitchen in mm, as a furniture CAD designer draws it: glass doors with a
 * dish rack, a drawer stack, a freestanding cooking range, a fridge column with a
 * two-door box above it, and an oak worktop. Base 700 + 600 + 600 + 810 + 810 + 650.
 */
function straightReel(): KitchenConfig {
  return {
    ...base(),
    presetId: 'straight-reel',
    name: 'Straight kitchen 4170 mm',
    shape: 'straight',
    walls: [mm(4170)],
    base: { height: mm(720), depth: mm(560), legs: mm(100), counter: mm(38) },
    wall: { height: mm(732), depth: mm(300), bottom: mm(1650) },
    loft: { height: 0, depth: mm(300) },
    baseMaterialId: 'tx-stone',
    wallMaterialId: 'tx-stone',
    loftMaterialId: 'tx-stone',
    internalMaterialId: 'in-frost',
    handleType: 'none',
    countertopId: 'oak-worktop',
    cabinets: [
      cab(0, 'base', mm(700), 'shutter'),
      cab(0, 'base', mm(600), 'drawers'),
      cab(0, 'base', mm(600), 'gap', { gapUse: 'cooker' }),
      cab(0, 'base', mm(810), 'shutter'),
      cab(0, 'base', mm(810), 'shutter'),
      cab(0, 'base', mm(650), 'gap', { gapUse: 'fridge' }),
      cab(0, 'wall', mm(700), 'shutter', { accessories: ['dish-rack', 'profile-door'], shelves: 1 }),
      cab(0, 'wall', mm(600), 'shutter', { doorRows: 2, shelves: 1 }),
      cab(0, 'wall', mm(600), 'shutter', { height: mm(400), shelves: 0 }),
      cab(0, 'wall', mm(810), 'shutter', { shelves: 2 }),
      cab(0, 'wall', mm(810), 'shutter', { accessories: ['profile-door'], shelves: 2 }),
      cab(0, 'wall', mm(650), 'shutter', { doorRows: 2, shelves: 1, hinge: 'right' }),
    ],
  };
}

function uShape(): KitchenConfig {
  return {
    ...base(),
    presetId: 'u-8x7x7',
    name: 'U-shape kitchen 8 + 7 + 7 ft',
    shape: 'u-shape',
    walls: [96, 84, 84],
    baseMaterialId: 'pa-blush',
    wallMaterialId: 'pa-cream',
    loftMaterialId: 'pa-cream',
    countertopId: 'white-quartz',
    cabinets: [
      cab(0, 'base', 39, 'corner', { accessories: ['blind-corner'] }),
      cab(0, 'base', 18, 'drawers'),
      cab(0, 'base', 39, 'corner', { accessories: ['corner-carousel'] }),
      cab(1, 'base', 30, 'hob'), cab(1, 'base', 30, 'drawers'),
      cab(2, 'base', 30, 'sink'), cab(2, 'base', 30, 'shutter'),
      cab(0, 'wall', 36, 'corner'), cab(0, 'wall', 24, 'gap', { gapUse: 'window' }), cab(0, 'wall', 36, 'corner'),
      cab(1, 'wall', 30, 'gap', { gapUse: 'chimney' }), cab(1, 'wall', 30, 'shutter'),
      cab(2, 'wall', 30, 'shutter', { accessories: ['profile-door'] }), cab(2, 'wall', 30, 'shutter'),
    ],
  };
}

function parallel(): KitchenConfig {
  return {
    ...base(),
    presetId: 'parallel-8',
    name: 'Parallel kitchen 8 ft',
    shape: 'parallel',
    walls: [96, 96],
    baseMaterialId: 'pa-mint',
    wallMaterialId: 'pa-ivory',
    loftMaterialId: 'pa-ivory',
    cabinets: [
      cab(0, 'base', 30, 'sink'), cab(0, 'base', 18, 'drawers'), cab(0, 'base', 30, 'hob'), cab(0, 'base', 18, 'shutter', { accessories: ['waste-bin'] }),
      cab(1, 'base', 30, 'gap', { gapUse: 'fridge' }), cab(1, 'base', 24, 'tall', { accessories: ['pantry'] }), cab(1, 'base', 24, 'drawers'), cab(1, 'base', 18, 'shutter'),
      cab(0, 'wall', 30, 'shutter'), cab(0, 'wall', 18, 'shutter'), cab(0, 'wall', 30, 'gap', { gapUse: 'chimney' }), cab(0, 'wall', 18, 'shutter'),
      cab(1, 'wall', 30, 'gap'), cab(1, 'wall', 24, 'gap'), cab(1, 'wall', 24, 'shutter'), cab(1, 'wall', 18, 'shutter'),
    ],
  };
}

function blank(): KitchenConfig {
  return { ...base(), presetId: 'blank', name: 'New kitchen', shape: 'l-shape', walls: [120, 48], cabinets: [] };
}

/* ---------------- Other carpentry in the house ---------------- */

/** Utility: sink, washing machine space, storage above. */
function utility6(): KitchenConfig {
  return {
    ...base('utility'),
    presetId: 'utility-6',
    name: 'Utility 6 ft',
    shape: 'straight',
    walls: [72],
    baseMaterialId: 'pa-ivory',
    wallMaterialId: 'pa-ivory',
    loftMaterialId: 'pa-ivory',
    countertopId: 'black-galaxy',
    loft: { height: 0, depth: 12 },
    cabinets: [
      cab(0, 'base', 24, 'gap', { gapUse: 'washer' }),
      cab(0, 'base', 30, 'sink'),
      cab(0, 'base', 18, 'shutter', { accessories: ['waste-bin'] }),
      cab(0, 'wall', 24, 'shutter'),
      cab(0, 'wall', 30, 'shutter'),
      cab(0, 'wall', 18, 'open', { shelves: 2 }),
    ],
  };
}

/** TV unit: floating console with drawers, glass showcases on both sides of the TV. */
function tvUnit(length = 120): KitchenConfig {
  const cfg: KitchenConfig = {
    ...base('tv-unit'),
    presetId: 'tv-10',
    name: `TV unit ${inchesText(length)}`,
    shape: 'straight',
    walls: [length],
    ceiling: SLAB_CEILING,
    base: { height: 16, depth: 16, legs: 8, counter: 0 },
    wall: { height: 48, depth: 12, bottom: 30 },
    loft: { height: 0, depth: 12 },
    baseMaterialId: 'wd-walnut',
    wallMaterialId: 'pa-greige',
    loftMaterialId: 'pa-greige',
    handleType: 'none',
    shutterStyle: 'grooved',
    includeCountertop: false,
    cabinets: [],
  };
  return fillKind(cfg);
}

/** Crockery unit: drawers and doors below, glass display above. */
function crockery(length = 60): KitchenConfig {
  const cfg: KitchenConfig = {
    ...base('crockery'),
    presetId: 'crockery-5',
    name: `Crockery unit ${inchesText(length)}`,
    shape: 'straight',
    walls: [length],
    base: { height: 30, depth: 16, legs: 4, counter: 0 },
    wall: { height: 40, depth: 12, bottom: 46 },
    loft: { height: 0, depth: 12 },
    baseMaterialId: 'wd-oak',
    wallMaterialId: 'wd-oak',
    loftMaterialId: 'wd-oak',
    handleType: 'bar',
    handleFinishId: 'hf-gold',
    shutterStyle: 'framed',
    includeCountertop: false,
    cabinets: [],
  };
  return fillKind(cfg);
}

/** Puja unit: bell drawers below, a lit mandir niche with glass doors on the sides. */
function puja(length = 48): KitchenConfig {
  const cfg: KitchenConfig = {
    ...base('puja-unit'),
    presetId: 'puja-4',
    name: `Puja unit ${inchesText(length)}`,
    shape: 'straight',
    walls: [length],
    base: { height: 26, depth: 16, legs: 4, counter: 0 },
    wall: { height: 42, depth: 12, bottom: 36 },
    loft: { height: 0, depth: 12 },
    baseMaterialId: 'wd-teak',
    wallMaterialId: 'wd-teak',
    loftMaterialId: 'wd-teak',
    handleType: 'knob',
    handleFinishId: 'hf-gold',
    shutterStyle: 'framed',
    includeCountertop: false,
    cabinets: [],
  };
  return fillKind(cfg);
}

export const KITCHEN_PRESETS: KitchenPreset[] = [
  { id: 'l-10x4', kind: 'kitchen', name: 'L-shape 10 ft + 4 ft', description: 'Corner magic unit, sink, bottle pull-out, hob drawers', build: lShape10x4 },
  { id: 'straight-10', kind: 'kitchen', name: 'Straight 10 ft', description: 'Pantry tall unit, sink, hob, drawers, rolling shutter', build: straight10 },
  { id: 'straight-reel', kind: 'kitchen', name: 'Straight 4170 mm (CAD style)', description: 'Glass doors with dish rack, drawers, cooking range, fridge column, oak top', build: straightReel },
  { id: 'u-8x7x7', kind: 'kitchen', name: 'U-shape 8 + 7 + 7 ft', description: 'Two corners, carousel and blind corner pull-out', build: uShape },
  { id: 'parallel-8', kind: 'kitchen', name: 'Parallel 8 ft', description: 'Cooking side and storage side with fridge space', build: parallel },
  { id: 'blank', kind: 'kitchen', name: 'Start empty', description: 'Enter wall sizes, then add boxes one by one', build: blank },
  { id: 'utility-6', kind: 'utility', name: 'Utility 6 ft', description: 'Washing machine space, sink, storage above', build: utility6 },
  { id: 'tv-10', kind: 'tv-unit', name: 'TV unit 10 ft', description: 'Floating console, TV panel, glass showcases', build: () => tvUnit(120) },
  { id: 'tv-8', kind: 'tv-unit', name: 'TV unit 8 ft', description: 'Floating console with drawers and open shelves', build: () => ({ ...tvUnit(96), presetId: 'tv-8' }) },
  { id: 'crockery-5', kind: 'crockery', name: 'Crockery unit 5 ft', description: 'Drawers and doors below, glass display above', build: () => crockery(60) },
  { id: 'puja-4', kind: 'puja-unit', name: 'Puja unit 4 ft', description: 'Lit mandir niche, glass side doors, bell drawers', build: () => puja(48) },
];

export function presetsFor(kind: UnitKind): KitchenPreset[] {
  return KITCHEN_PRESETS.filter((p) => p.kind === kind);
}

export function buildPreset(id: string): KitchenConfig {
  return (KITCHEN_PRESETS.find((p) => p.id === id) ?? KITCHEN_PRESETS[0]).build();
}

/* ------------------------------------------------------------------ */
/* Automatic box layout (used by ready designs and the floor plan)     */
/* ------------------------------------------------------------------ */

/** Free length of a run (walls B and C start after wall A's boxes). */
function freeLength(cfg: KitchenConfig, wall: number, tier: KitchenTier): number {
  const start = wall === 0 || cfg.shape === 'parallel' || cfg.shape === 'straight' ? 0 : tier === 'base' ? cfg.base.depth : tier === 'wall' ? cfg.wall.depth : cfg.loft.depth;
  return Math.max(0, (cfg.walls[wall] ?? 0) - start);
}

/** Splits a length into equal boxes no wider than `max` (and at least 6"). */
function evenSplit(length: number, max: number): number[] {
  if (length < 6) return [];
  const n = Math.max(1, Math.ceil(length / max));
  const w = Math.floor((length / n) * 2) / 2;
  const out = Array.from({ length: n }, () => w);
  out[n - 1] = Math.round((length - w * (n - 1)) * 2) / 2;
  return out;
}

/**
 * Fills the walls of a design with sensible boxes for its kind. The walls,
 * shape and heights must be set already. Used for the ready TV, crockery and
 * puja designs and when a design is started from a floor plan.
 */
export function fillKind(cfg: KitchenConfig): KitchenConfig {
  const n = wallCount(cfg.shape);
  const cabs: KitchenCabinet[] = [];
  const add = (c: KitchenCabinet) => cabs.push(c);

  if (cfg.kind === 'tv-unit') {
    const L = freeLength(cfg, 0, 'base');
    const side = L >= 96 ? 24 : L >= 72 ? 18 : 12;
    // Console: drawers at both ends, open shelves in the middle.
    add(cab(0, 'base', side, 'drawers', { drawers: [newDrawer(7, 'none'), newDrawer(7, 'none')] }));
    for (const w of evenSplit(L - 2 * side, 36)) add(cab(0, 'base', w, 'open', { shelves: 0 }));
    add(cab(0, 'base', side, 'drawers', { drawers: [newDrawer(7, 'none'), newDrawer(7, 'none')] }));
    // Wall: TV panel in the middle, glass showcase and open shelves at the sides.
    const tv = Math.min(48, Math.max(24, L - 2 * Math.min(side, 24)));
    const rest = (L - tv) / 2;
    const sideBoxes = evenSplit(rest, 24);
    sideBoxes.forEach((w) => add(cab(0, 'wall', w, 'shutter', { accessories: ['profile-door'], shelves: 3 })));
    add(cab(0, 'wall', tv, 'gap', { gapUse: 'tv' }));
    [...sideBoxes].reverse().forEach((w) => add(cab(0, 'wall', w, 'open', { shelves: 3 })));
  } else if (cfg.kind === 'crockery') {
    for (let wall = 0; wall < n; wall++) {
      const parts = evenSplit(freeLength(cfg, wall, 'base'), 24);
      parts.forEach((w, i) => add(i === Math.floor(parts.length / 2) ? cab(wall, 'base', w, 'drawers', { drawers: [newDrawer(6, 'cutlery'), newDrawer(8, 'none'), newDrawer(10, 'none')] }) : cab(wall, 'base', w, 'shutter')));
      for (const w of evenSplit(freeLength(cfg, wall, 'wall'), 24)) add(cab(wall, 'wall', w, 'shutter', { accessories: ['profile-door'], shelves: 2 }));
    }
  } else if (cfg.kind === 'puja-unit') {
    const L = freeLength(cfg, 0, 'base');
    const niche = Math.min(36, Math.max(18, L - 24));
    const sides = evenSplit((L - niche) / 2, 18);
    sides.forEach((w) => add(cab(0, 'base', w, 'shutter')));
    add(cab(0, 'base', niche, 'drawers', { drawers: [newDrawer(6, 'none'), newDrawer(8, 'none'), newDrawer(10, 'none')] }));
    sides.forEach((w) => add(cab(0, 'base', w, 'shutter')));
    sides.forEach((w) => add(cab(0, 'wall', w, 'shutter', { accessories: ['profile-door'], shelves: 2 })));
    add(cab(0, 'wall', niche, 'open', { shelves: 1 }));
    sides.forEach((w) => add(cab(0, 'wall', w, 'shutter', { accessories: ['profile-door'], shelves: 2 })));
  } else {
    // Kitchen and utility.
    const utility = cfg.kind === 'utility';
    const queue: KitchenCabinet[] = utility
      ? [cab(0, 'base', 24, 'gap', { gapUse: 'washer' }), cab(0, 'base', 30, 'sink')]
      : [cab(0, 'base', 30, 'sink'), cab(0, 'base', 9, 'shutter', { accessories: ['bottle-pullout'], shelves: 0 }), cab(0, 'base', 30, 'hob'), cab(0, 'base', 18, 'drawers')];
    const cornered = cfg.shape === 'l-shape' || cfg.shape === 'u-shape';
    for (let wall = 0; wall < n; wall++) {
      let free = freeLength(cfg, wall, 'base');
      if (wall === 0 && cornered && !utility) {
        add(cab(0, 'base', 36, 'corner', { accessories: ['magic-corner'] }));
        free -= 36;
      }
      const endCorner = wall === 0 && cfg.shape === 'u-shape' && !utility && free >= 36 + 30;
      if (endCorner) free -= 36;
      const lastWall = wall === n - 1;
      const fridge = !utility && lastWall && free >= 33 + 24 + queue.reduce((a, c) => a + c.width, 0);
      if (fridge) free -= 33;
      while (queue.length && queue[0].width <= free) {
        const c = queue.shift()!;
        c.wall = wall;
        add(c);
        free -= c.width;
      }
      splitIntoBoxes(free).forEach((w, i) => add(cab(wall, 'base', w, i % 2 === 1 && w >= 15 ? 'drawers' : 'shutter', i === 0 && wall > 0 && !utility ? { accessories: ['waste-bin'] } : {})));
      if (fridge) add(cab(wall, 'base', 33, 'gap', { gapUse: 'fridge' }));
      if (endCorner) add(cab(0, 'base', 36, 'corner', { accessories: ['corner-carousel'] }));
      copyTier(cfg, cabs, wall, 'base', 'wall');
      if (cfg.loft.height > 0) copyTier(cfg, cabs, wall, 'wall', 'loft');
    }
  }
  cfg.cabinets = cabs;
  return cfg;
}

/**
 * Makes the run of one level from the level below (overhead units over the
 * base units, loft over the overhead units). Mutates `cabs`.
 */
export function copyTier(cfg: KitchenConfig, cabs: KitchenCabinet[], wall: number, from: KitchenTier, to: KitchenTier): KitchenCabinet[] {
  const src = cabs.filter((c) => c.wall === wall && c.tier === from);
  if (!src.length) return cabs;
  const depth = (t: KitchenTier) => (wall === 0 || cfg.shape === 'parallel' || cfg.shape === 'straight' ? 0 : t === 'base' ? cfg.base.depth : t === 'wall' ? cfg.wall.depth : cfg.loft.depth);
  const shift = depth(from) - depth(to);
  const made: KitchenCabinet[] = src.map((c, i) => {
    let type: CabinetType = 'shutter';
    let gapUse: GapUse | undefined;
    if (to === 'wall') {
      if (c.type === 'tall' || (c.type === 'gap' && c.gapUse === 'fridge')) {
        type = 'gap';
        gapUse = 'space';
      } else if (c.type === 'hob') {
        type = 'gap';
        gapUse = 'chimney';
      } else if (c.type === 'corner') type = 'corner';
      else if (c.type === 'open') type = 'open';
    } else {
      if (c.type === 'gap' && c.gapUse === 'window') {
        type = 'gap';
        gapUse = 'window';
      } else if (c.type === 'open') type = 'open';
    }
    const box = newCabinet(wall, to, Math.max(KITCHEN_LIMITS.boxWidth.min, Math.min(KITCHEN_LIMITS.boxWidth.max, c.width + (i === 0 ? shift : 0))), type);
    if (gapUse) box.gapUse = gapUse;
    return box;
  });
  const keep = cabs.filter((c) => !(c.wall === wall && c.tier === to));
  cabs.length = 0;
  cabs.push(...keep, ...made);
  return cabs;
}

/**
 * A new design of the given kind on the given walls (inches), e.g. from a
 * room on the floor plan. Heights, finishes and boxes come from the kind's
 * ready design; the boxes are laid out again for the new walls.
 */
export function designForWalls(kind: UnitKind, shape: KitchenShape, walls: number[], name?: string): KitchenConfig {
  const cfg = buildPreset(KIND_INFO[kind].defaultPreset);
  cfg.kind = kind;
  cfg.shape = shape;
  cfg.walls = walls.slice(0, wallCount(shape)).map((w) => Math.min(KITCHEN_LIMITS.wall.max, Math.max(KITCHEN_LIMITS.wall.min, Math.round(w * 2) / 2)));
  cfg.presetId = 'floor-plan';
  if (name) cfg.name = name;
  return fillKind(cfg);
}

/** Usual sizes (inches) of things marked on the walls. */
export const MARK_DEFAULTS: Record<import('../../types').WallMarkKind, { width: number; height: number; bottom: number; label: string }> = {
  door: { width: 36, height: 84, bottom: 0, label: 'Door' },
  window: { width: 48, height: 42, bottom: 42, label: 'Window' },
  switch: { width: 8, height: 5, bottom: 42, label: 'Switchboard' },
  gas: { width: 3, height: 6, bottom: 24, label: 'Gas point' },
  water: { width: 3, height: 4, bottom: 18, label: 'Water point' },
};

