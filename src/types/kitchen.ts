/**
 * MODULAR KITCHEN data model.
 *
 * Kitchen sizes are stored in INCHES (carpenters in India talk in feet and
 * inches for kitchens: "10 ft wall, 2 ft box, 2.5 ft box"). The 3D view
 * converts to mm. Everything is plain JSON, so it saves as-is.
 */
import type { HandleType, ShutterStyle } from './index';

export type KitchenShape = 'straight' | 'l-shape' | 'u-shape' | 'parallel';

/** base = floor boxes under the counter, wall = overhead units, loft = top storage. */
export type KitchenTier = 'base' | 'wall' | 'loft';

export type CabinetType =
  | 'shutter' // hinged door(s) with internal shelves (optionally drawers on top)
  | 'drawers' // tandem drawers / baskets only
  | 'open' // open shelves, no door
  | 'sink' // sink unit (doors, sink on the counter above)
  | 'hob' // hob unit (drawers, hob on the counter above)
  | 'corner' // corner unit (blind corner, with an optional corner mechanism)
  | 'tall' // tall unit from floor to the top of the overhead units (pantry, oven, fridge housing)
  | 'gap'; // empty space (fridge, chimney, window, dishwasher …)

export type GapUse = 'space' | 'fridge' | 'dishwasher' | 'chimney' | 'window' | 'tv' | 'washer' | 'cooker';

/**
 * What the run of boxes is. The same box engine draws kitchens and the other
 * carpentry in a house: utility, TV unit, crockery unit and puja unit.
 * Only kitchen and utility get a stone counter, sink and hob.
 */
export type UnitKind = 'kitchen' | 'utility' | 'tv-unit' | 'crockery' | 'puja-unit';

export type DrawerKind = 'tandem' | 'basket';

export type DrawerInsert = 'none' | 'cutlery' | 'plate-6' | 'plate-8' | 'cup-saucer' | 'thali';

export interface KitchenDrawer {
  id: string;
  /** Front height in inches. */
  height: number;
  /** tandem = solid tandem box, basket = SS wire tandem basket. */
  kind: DrawerKind;
  insert: DrawerInsert;
}

export type KitchenAccessoryId =
  | 'bottle-pullout'
  | 'pantry'
  | 'rolling-shutter'
  | 'profile-door'
  | 'lift-up'
  | 'magic-corner'
  | 'corner-carousel'
  | 'blind-corner'
  | 'waste-bin'
  | 'dish-rack';

export interface KitchenCabinet {
  id: string;
  /** Which wall run it sits on (0 = wall A, 1 = wall B, 2 = wall C). */
  wall: number;
  tier: KitchenTier;
  /** Box width in inches. */
  width: number;
  type: CabinetType;
  gapUse?: GapUse;
  /** Internal shelves (doors and open units). */
  shelves: number;
  /** Drawers, top to bottom. */
  drawers: KitchenDrawer[];
  accessories: KitchenAccessoryId[];
  /** Optional height override in inches (overhead and loft boxes only). */
  height?: number;
  /** Optional depth override in inches (overhead and loft boxes only). */
  depth?: number;
  /** Optional shutter laminate just for this box (two-tone kitchens). */
  materialId?: string;
  /**
   * Door only: a shutter panel with no box behind it (to close a niche, cover a
   * chimney or finish a gap). On a chimney space it puts a door over the hood.
   */
  doorOnly?: boolean;
  /** Single door: the side its hinges are on (seen from the front). Unset: left. */
  hinge?: 'left' | 'right';
  /** Doors split into two rows, one above the other (like a fridge column top box). */
  doorRows?: 1 | 2;
}

/** What a storage unit on the wall behind the cook is for. */
export type BacksideUse = 'pantry' | 'utility' | 'broom' | 'tall' | 'wardrobe';

export interface BacksideUnit {
  id: string;
  use: BacksideUse;
  /** Inches. */
  width: number;
  height: number;
  depth: number;
}

/**
 * Optional storage on the wall behind the cook (facing wall A): pantry,
 * utility, broom, full-height or wardrobe-style units, side by side.
 */
export interface KitchenBackside {
  /** Walking space between the base units and the backside units, inches. */
  gap: number;
  /** Where the first unit starts, from the left end of wall A, inches. */
  start: number;
  /** Doors towards the kitchen, or turned to open away (into the room behind). */
  facing: 'kitchen' | 'away';
  units: BacksideUnit[];
}

export interface KitchenTierSize {
  height: number;
  depth: number;
}

export interface KitchenConfig {
  kind: UnitKind;
  name: string;
  presetId: string;
  shape: KitchenShape;
  /** Wall lengths in inches. straight: [A]; L / parallel: [A, B]; U: [A, B, C]. */
  walls: number[];
  /** Slab ceiling height, inches (fixed at 9' 6"). */
  ceiling: number;
  /** A false ceiling 5" below the slab (a cove strip adds one by itself). */
  falseCeiling?: boolean;
  /** Floor boxes. height = carcass height without legs and counter. */
  base: KitchenTierSize & { legs: number; counter: number };
  /** Overhead (wall) units. bottom = height of the box bottom from the floor. */
  wall: KitchenTierSize & { bottom: number };
  /** Loft above the overhead units. height 0 = no loft. */
  loft: KitchenTierSize;
  /** Aisle between the two runs of a parallel kitchen, inches. */
  aisle: number;
  cabinets: KitchenCabinet[];
  baseMaterialId: string;
  wallMaterialId: string;
  loftMaterialId: string;
  internalMaterialId: string;
  handleFinishId: string;
  handleType: HandleType;
  /** Handle size in mm (0 = full height). Unset: the usual size for the style. */
  handleLength?: number;
  shutterStyle: ShutterStyle;
  countertopId: string;
  /** Add the counter top (granite / quartz) to the quotation. */
  includeCountertop: boolean;
  /** Loft doors when the main handle is a gola profile: a knob, or plain (push to open). */
  loftHandle?: 'knob' | 'none';
  /** Ceiling and wall lights in the room (priced under "Lighting"). */
  lights?: RoomLight[];
  /** Optional storage on the wall behind the cook. */
  backside?: KitchenBackside;
  /**
   * L and U kitchens: the side of the room the run starts from, seen facing wall A.
   * left (default): wall B on the left wall. right: the whole layout mirrored, wall B on the right.
   */
  corner?: 'left' | 'right';
  /** The room's inside size in inches: length along wall A, width from wall A to the front. */
  room?: { length: number; width: number };
  /** Doors, windows, switchboards, gas and water points on the room's walls. */
  marks?: WallMark[];
}

/* ------------------------------------------------------------------ */
/* Things on the room's walls                                          */
/* ------------------------------------------------------------------ */

export type WallMarkKind = 'door' | 'window' | 'switch' | 'gas' | 'water';
/** Physical side of the room, seen facing the back wall (wall A). */
export type RoomSide = 'back' | 'left' | 'right';

export interface WallMark {
  id: string;
  kind: WallMarkKind;
  side: RoomSide;
  /** Distance of its left edge from the wall's start (back wall: the left corner; side walls: the back corner), inches. */
  from: number;
  /** Width, inches. */
  width: number;
  /** Height of the opening or plate, inches. */
  height: number;
  /** Bottom edge above the floor, inches. */
  bottom: number;
}

/* ------------------------------------------------------------------ */
/* Room lights                                                         */
/* ------------------------------------------------------------------ */

/** Ceiling lights first, then wall lights. */
export type LightKind =
  | 'downlight' // recessed round LED in the false ceiling
  | 'cob-spot' // narrow beam COB spot
  | 'panel' // surface panel, no false ceiling needed
  | 'pendant' // hanging light
  | 'track' // track with spots (qty = spots)
  | 'cove' // hidden LED strip in the false ceiling edge (running ft)
  | 'under-cabinet' // LED profile under the overhead units (running ft)
  | 'wall-light' // decorative wall light
  | 'wall-washer' // spot near the ceiling that washes the wall
  | 'profile-strip'; // LED profile in shelves, glass units and niches (running ft)

/** Colour of the light: warm white 3000K, neutral 4000K, cool daylight 6000K. */
export type LightTone = 'warm' | 'neutral' | 'cool';

export interface RoomLight {
  id: string;
  kind: LightKind;
  /** Number of fittings (1 for strips). */
  qty: number;
  tone: LightTone;
  /** Strips only: length in inches. Left out = worked out from the design. */
  length?: number;
  /** Wall lights only: which wall (0 = wall A). */
  wall?: number;
  /** Power per fitting (per metre for strips), 15 W at most. Left out = the kind's default. */
  watts?: number;
}

export interface LightRate {
  id: LightKind;
  name: string;
  /** ₹ per fitting, or per running ft for strips. */
  price: number;
}

export interface KitchenAccessoryRate {
  id: KitchenAccessoryId;
  name: string;
  /** Fixed part of the price, ₹. */
  basePrice: number;
  /** Extra ₹ per inch of accessory size (wider = costlier). */
  perInch: number;
  /** Extra ₹ per sq.ft of door area (profile doors, rolling shutters). */
  perSqft: number;
}

export interface KitchenPricingRules {
  baseRatePerSqft: number;
  wallRatePerSqft: number;
  loftRatePerSqft: number;
  tallRatePerSqft: number;
  /** Open boxes are cheaper (no door), % of the normal rate. */
  openUnitPercent: number;
  /** Door-only shutter panels (no box behind), per sq.ft of door. */
  doorOnlyRatePerSqft: number;
  tandemDrawerPrice: number;
  basketDrawerPrice: number;
  insertPrices: Record<Exclude<DrawerInsert, 'none'>, number>;
  shelfPrice: number;
  /** One soft-close hinge, ₹. The quotation shows only how many hinges are used;
   *  their cost is added inside the unit price of the boxes. */
  hingePrice: number;
  sinkUnitExtra: number;
  countertopPerRft: number;
  accessories: KitchenAccessoryRate[];
  /** Ceiling and wall light rates, with driver and fitting. */
  lights: LightRate[];
}
