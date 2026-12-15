/**
 * FLOOR PLAN helpers: room sizes from the plan's scale, which designs suit
 * which room, and turning the walls picked on the plan into a kitchen,
 * wardrobe, TV unit … with the right lengths.
 *
 * Rooms are kept in the drawing's own pixels, so setting (or fixing) the
 * scale later updates every size at once.
 */
import type { FloorPlan, KitchenConfig, KitchenShape, PlanItem, PlanRoom, PlanRoomKind, PlanSide, UnitKind, WardrobeConfig, WardrobeSection } from '../../types';
import { designForWalls, KIND_INFO, KITCHEN_LIMITS } from '../kitchen/models';
import { configFromModel, getModel, LIMITS, STD_BODY, STD_LOFT } from '../wardrobe/models';
import { fitSectionsToWidth } from '../wardrobe/layout';
import { uid } from '../../utils/id';

export const ROOM_KINDS: { id: PlanRoomKind; label: string; tint: string }[] = [
  { id: 'kitchen', label: 'Kitchen', tint: '#f4e3c8' },
  { id: 'utility', label: 'Utility', tint: '#e5ebe3' },
  { id: 'master', label: 'Master bedroom', tint: '#e8e1f0' },
  { id: 'bedroom', label: 'Bedroom', tint: '#e3e8f2' },
  { id: 'kids', label: 'Kids room', tint: '#f3e3e6' },
  { id: 'guest', label: 'Guest room', tint: '#e6eef0' },
  { id: 'living', label: 'Living', tint: '#efe9dc' },
  { id: 'dining', label: 'Dining', tint: '#f1e7da' },
  { id: 'puja', label: 'Puja', tint: '#f8e6c4' },
  { id: 'toilet', label: 'Toilet', tint: '#e6edf0' },
  { id: 'balcony', label: 'Balcony / sit out', tint: '#e4eee2' },
  { id: 'other', label: 'Other', tint: '#eeebe6' },
];

export const roomKindInfo = (k: PlanRoomKind) => ROOM_KINDS.find((r) => r.id === k) ?? ROOM_KINDS[ROOM_KINDS.length - 1];

/** Guesses the kind of room from its name on the drawing. */
export function guessKind(name: string): PlanRoomKind {
  const n = name.toLowerCase();
  if (/kitchen/.test(n)) return 'kitchen';
  if (/utility|wash/.test(n)) return 'utility';
  if (/master|m\.?\s*bed/.test(n)) return 'master';
  if (/kid|child/.test(n)) return 'kids';
  if (/guest/.test(n)) return 'guest';
  if (/bed/.test(n)) return 'bedroom';
  if (/puja|pooja|mandir/.test(n)) return 'puja';
  if (/dining/.test(n) && !/drawing|living|hall/.test(n)) return 'dining';
  if (/drawing|living|hall|lounge|family/.test(n)) return 'living';
  if (/toilet|bath|wc|powder/.test(n)) return 'toilet';
  if (/balcony|sit\s*out|deck|terrace|court|garden/.test(n)) return 'balcony';
  return 'other';
}

/* ---------------- Sizes ---------------- */

export const hasScale = (plan: Pick<FloorPlan, 'pxPerInch'>) => plan.pxPerInch > 0;

/** Room size in inches (rounded to ½"). */
export function roomInches(plan: Pick<FloorPlan, 'pxPerInch'>, room: Pick<PlanRoom, 'w' | 'h'>): { w: number; h: number } {
  if (!hasScale(plan)) return { w: 0, h: 0 };
  const r = (v: number) => Math.round((v / plan.pxPerInch) * 2) / 2;
  return { w: r(room.w), h: r(room.h) };
}

export function sideInches(plan: Pick<FloorPlan, 'pxPerInch'>, room: Pick<PlanRoom, 'w' | 'h'>, side: PlanSide): number {
  const s = roomInches(plan, room);
  return side === 'top' || side === 'bottom' ? s.w : s.h;
}

export function areaSqft(plan: Pick<FloorPlan, 'pxPerInch'>, room: Pick<PlanRoom, 'w' | 'h'>): number {
  const s = roomInches(plan, room);
  return Math.round((s.w * s.h) / 144);
}

/** Total carpet area of the rooms marked on the plan. */
export function planAreaSqft(plan: FloorPlan): number {
  return plan.rooms.reduce((a, r) => a + areaSqft(plan, r), 0);
}

/* ---------------- Designs a room can have ---------------- */

export type DesignKind = 'wardrobe' | UnitKind;

export interface DesignOption {
  kind: DesignKind;
  label: string;
  hint: string;
  /** How many walls it can use. */
  walls: [number, number];
}

const OPT: Record<DesignKind, DesignOption> = {
  kitchen: { kind: 'kitchen', label: 'Modular kitchen', hint: 'Pick 1 wall (straight), 2 (L or parallel) or 3 (U)', walls: [1, 3] },
  utility: { kind: 'utility', label: 'Utility unit', hint: 'Washing machine, sink and storage on one wall', walls: [1, 2] },
  wardrobe: { kind: 'wardrobe', label: 'Wardrobe', hint: 'Full wall wardrobe with loft', walls: [1, 1] },
  'tv-unit': { kind: 'tv-unit', label: 'TV unit', hint: 'Console, TV panel and showcases', walls: [1, 1] },
  crockery: { kind: 'crockery', label: 'Crockery unit', hint: 'Drawers below, glass display above', walls: [1, 1] },
  'puja-unit': { kind: 'puja-unit', label: 'Puja unit', hint: 'Lit mandir niche with drawers', walls: [1, 1] },
};

export function designOptions(kind: PlanRoomKind): DesignOption[] {
  switch (kind) {
    case 'kitchen':
      return [OPT.kitchen, OPT.utility, OPT.crockery];
    case 'utility':
      return [OPT.utility];
    case 'master':
    case 'bedroom':
    case 'kids':
    case 'guest':
      return [OPT.wardrobe, OPT['tv-unit']];
    case 'living':
      return [OPT['tv-unit'], OPT.crockery, OPT['puja-unit']];
    case 'dining':
      return [OPT.crockery, OPT['tv-unit']];
    case 'puja':
      return [OPT['puja-unit']];
    case 'toilet':
    case 'balcony':
      return [];
    default:
      return Object.values(OPT);
  }
}

export const designLabel = (k: DesignKind) => OPT[k].label;

/** How deep each design is drawn on the plan (inches) and its colour. */
export const DESIGN_DEPTH_IN: Record<DesignKind, number> = { kitchen: 24, utility: 24, wardrobe: 24, 'tv-unit': 16, crockery: 16, 'puja-unit': 16 };
export const DESIGN_COLOR: Record<DesignKind, string> = { kitchen: '#c9a878', utility: '#9fb39a', wardrobe: '#a99bc4', 'tv-unit': '#8f8a84', crockery: '#c7a27a', 'puja-unit': '#d9a441' };

/* ---------------- Walls → design ---------------- */

const ORDER: PlanSide[] = ['top', 'right', 'bottom', 'left'];
const opposite = (a: PlanSide, b: PlanSide) => (ORDER.indexOf(a) + 2) % 4 === ORDER.indexOf(b);

/**
 * Turns the picked walls into a kitchen shape and wall lengths:
 *   1 wall → straight · 2 next to each other → L (longer wall is A) ·
 *   2 facing each other → parallel · 3 → U (the middle wall is A).
 */
export function shapeForSides(plan: FloorPlan, room: PlanRoom, sides: PlanSide[]): { shape: KitchenShape; walls: number[]; aisle?: number; order: PlanSide[] } | { error: string } {
  const len = (s: PlanSide) => sideInches(plan, room, s);
  const picked = ORDER.filter((s) => sides.includes(s));
  if (!picked.length) return { error: 'Pick at least one wall of the room.' };
  if (picked.length === 1) return { shape: 'straight', walls: [len(picked[0])], order: picked };
  if (picked.length === 2) {
    const [a, b] = picked;
    if (opposite(a, b)) {
      const across = a === 'top' || a === 'bottom' ? roomInches(plan, room).h : roomInches(plan, room).w;
      return { shape: 'parallel', walls: [len(a), len(b)], aisle: Math.round(across - 48), order: [a, b] };
    }
    const [first, second] = len(a) >= len(b) ? [a, b] : [b, a];
    return { shape: 'l-shape', walls: [len(first), len(second)], order: [first, second] };
  }
  if (picked.length === 3) {
    const middle = picked.find((s) => !picked.includes(ORDER[(ORDER.indexOf(s) + 2) % 4]))!;
    const others = picked.filter((s) => s !== middle);
    return { shape: 'u-shape', walls: [len(middle), len(others[0]), len(others[1])], order: [middle, ...others] };
  }
  return { error: 'A design can use at most three walls.' };
}

/** A new kitchen / utility / TV / crockery / puja design for the picked walls. */
export function unitForRoom(kind: UnitKind, plan: FloorPlan, room: PlanRoom, sides: PlanSide[], name: string): KitchenConfig | { error: string } {
  const s = shapeForSides(plan, room, sides);
  if ('error' in s) return s;
  if (kind !== 'kitchen' && kind !== 'utility' && s.shape !== 'straight') return { error: `A ${KIND_INFO[kind].label.toLowerCase()} uses one wall.` };
  const short = s.walls.find((w) => w < KITCHEN_LIMITS.wall.min);
  if (short !== undefined) return { error: 'One of the walls is shorter than 3 ft. Pick a longer wall or check the scale.' };
  const cfg = designForWalls(kind, s.shape, s.walls, name);
  if (s.shape === 'parallel' && s.aisle) cfg.aisle = Math.min(KITCHEN_LIMITS.aisle.max, Math.max(KITCHEN_LIMITS.aisle.min, s.aisle));
  return cfg;
}

/** A wardrobe filling the picked wall (with a loft), bays about 2 ft wide. */
export function wardrobeForWall(plan: FloorPlan, room: PlanRoom, side: PlanSide, name: string): WardrobeConfig | { error: string } {
  const inches = sideInches(plan, room, side);
  const mm = Math.round(inches * 25.4);
  if (mm < LIMITS.width.min) return { error: 'This wall is too short for a wardrobe (less than 2 ft).' };
  const width = Math.min(LIMITS.width.max, Math.floor(mm / 10) * 10);
  const big = room.kind === 'master';
  const base = configFromModel(getModel(big ? 'walkin-4bay' : 'hinged-3door'));
  const bays = Math.max(2, Math.min(6, Math.round(width / 600)));
  const pattern: Omit<WardrobeSection, 'id' | 'width'>[] = [
    { drawers: 0, shelves: 5, hanging: false },
    { drawers: 0, shelves: 1, hanging: true },
    { drawers: 3, shelves: 1, hanging: true },
    { drawers: 0, shelves: 1, hanging: true },
    { drawers: 2, shelves: 4, hanging: false },
    { drawers: 0, shelves: 1, hanging: true },
  ];
  const sections: WardrobeSection[] = Array.from({ length: bays }, (_, i) => ({ id: uid('sec'), width: 500, ...pattern[i % pattern.length] }));
  return {
    ...base,
    name,
    width,
    height: STD_BODY + STD_LOFT,
    loftHeight: STD_LOFT,
    sections: fitSectionsToWidth(sections, width),
  };
}

/**
 * A detailed wardrobe design from a wardrobe placed on the plan: same width,
 * depth, height, loft and doors, standing where it stands on its wall.
 */
export function wardrobeForItem(plan: FloorPlan, room: PlanRoom, item: PlanItem, name: string): WardrobeConfig | { error: string } {
  const base = wardrobeForWall(plan, room, item.side, name);
  if ('error' in base) return base;
  const clamp = (v: number, l: { min: number; max: number }) => Math.max(l.min, Math.min(l.max, v));
  const width = clamp(Math.floor((item.width * 25.4) / 10) * 10, LIMITS.width);
  const loft = clamp(Math.round(item.loft * 25.4), LIMITS.loftHeight);
  const height = clamp(Math.round((item.height + item.loft) * 25.4), LIMITS.height);
  const wall = sideInches(plan, room, item.side);
  return {
    ...base,
    width,
    height,
    loftHeight: loft,
    depth: clamp(Math.round(item.depth * 25.4), LIMITS.depth),
    shutterType: item.type === 'sliding' ? 'sliding' : 'hinged',
    sections: fitSectionsToWidth(base.sections, width),
    // Seen from inside the room, "right" runs along the top and right walls, and back along the others.
    room: { ...base.room, width: Math.round(wall), x: Math.round((item.offset + item.width / 2 - wall / 2) * (item.side === 'top' || item.side === 'right' ? 1 : -1)) },
  };
}

/** A new, empty plan for a customer. */
export function emptyPlan(customerId: string, name: string): FloorPlan {
  const now = new Date().toISOString();
  return { id: uid('plan'), customerId, name, imageW: 1600, imageH: 1100, pxPerInch: 0, rooms: [], items: [], openings: [], createdAt: now, updatedAt: now };
}
