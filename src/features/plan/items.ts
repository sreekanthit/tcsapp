/**
 * FLOOR PLAN OBJECTS: wardrobes, storage units, doors and windows fixed to the
 * walls of the rooms on the plan.
 *
 * Each object belongs to one wall of one room. Its place is the distance along
 * that wall (inches) from the wall's start: the left end of a top or bottom
 * wall, the top end of a left or right wall. Because rooms are kept in the
 * drawing's pixels and objects in inches, fixing the scale or the room later
 * keeps every wardrobe on its wall.
 */
import type { FloorPlan, PlanItem, PlanOpening, PlanRoom, PlanSide, PlanStorageType, PlanWardrobeType } from '../../types';
import { SLAB_CEILING } from '../ceiling';
import { inchesText } from '../../utils/format';
import { uid } from '../../utils/id';
import { sideInches } from './plan';

export const SIDES: PlanSide[] = ['top', 'right', 'bottom', 'left'];
export const SIDE_LABEL: Record<PlanSide, string> = { top: 'Top wall', right: 'Right wall', bottom: 'Bottom wall', left: 'Left wall' };

/** Standard sizes (inches): wardrobe 7 ft + 2 ft loft, 2 ft deep. */
export const STD = { wardrobeHeight: 84, loft: 24, depth: 24, storageHeight: 84 };

export const WARDROBE_TYPES: { id: PlanWardrobeType; label: string }[] = [
  { id: 'hinged', label: 'Hinged doors' },
  { id: 'sliding', label: 'Sliding doors' },
  { id: 'open', label: 'Open (no doors)' },
  { id: 'walk-in', label: 'Walk-in' },
];

export const STORAGE_TYPES: { id: PlanStorageType; label: string; depth: number; width: number }[] = [
  { id: 'pantry', label: 'Pantry unit', depth: 24, width: 24 },
  { id: 'tall', label: 'Full-height storage', depth: 24, width: 36 },
  { id: 'utility', label: 'Utility cabinet', depth: 24, width: 30 },
  { id: 'broom', label: 'Broom storage', depth: 18, width: 18 },
  { id: 'wardrobe-style', label: 'Wardrobe-style cabinet', depth: 24, width: 48 },
];

export const typeLabel = (t: PlanItem['type']) =>
  WARDROBE_TYPES.find((x) => x.id === t)?.label ?? STORAGE_TYPES.find((x) => x.id === t)?.label ?? t;

export const ceilingOf = (plan: Pick<FloorPlan, 'ceiling'>) => plan.ceiling ?? SLAB_CEILING;

/* ---------------- Geometry ---------------- */

export interface Rect { x: number; y: number; w: number; h: number }

/** Wall length in inches. */
export const wallLength = (plan: FloorPlan, room: PlanRoom, side: PlanSide) => sideInches(plan, room, side);

/** Room depth across from a wall (the distance to the facing wall), inches. */
export function acrossInches(plan: FloorPlan, room: PlanRoom, side: PlanSide): number {
  return sideInches(plan, room, side === 'top' || side === 'bottom' ? 'left' : 'top');
}

/** The footprint of an object on the plan, in plan pixels. */
export function footprint(plan: FloorPlan, room: PlanRoom, o: { side: PlanSide; offset: number; width: number; depth?: number }): Rect {
  const k = plan.pxPerInch;
  const a = o.offset * k;
  const l = o.width * k;
  const d = (o.depth ?? 0) * k;
  switch (o.side) {
    case 'top':
      return { x: room.x + a, y: room.y, w: l, h: d };
    case 'bottom':
      return { x: room.x + a, y: room.y + room.h - d, w: l, h: d };
    case 'left':
      return { x: room.x, y: room.y + a, w: d, h: l };
    default:
      return { x: room.x + room.w - d, y: room.y + a, w: d, h: l };
  }
}

/** The wall line of a room side, in plan pixels. */
export function wallLine(room: PlanRoom, side: PlanSide) {
  switch (side) {
    case 'top':
      return { x1: room.x, y1: room.y, x2: room.x + room.w, y2: room.y };
    case 'bottom':
      return { x1: room.x, y1: room.y + room.h, x2: room.x + room.w, y2: room.y + room.h };
    case 'left':
      return { x1: room.x, y1: room.y, x2: room.x, y2: room.y + room.h };
    default:
      return { x1: room.x + room.w, y1: room.y, x2: room.x + room.w, y2: room.y + room.h };
  }
}

/** Unit vector pointing into the room from a wall. */
export const inward = (side: PlanSide): [number, number] => (side === 'top' ? [0, 1] : side === 'bottom' ? [0, -1] : side === 'left' ? [1, 0] : [-1, 0]);

/**
 * The nearest wall to a point (plan pixels): which room, which side and how far
 * along it (inches). Rooms that hold the point come first.
 */
export function nearestWall(plan: FloorPlan, p: { x: number; y: number }, prefer?: string): { room: PlanRoom; side: PlanSide; along: number; dist: number } | null {
  let best: { room: PlanRoom; side: PlanSide; along: number; dist: number } | null = null;
  for (const room of plan.rooms) {
    const inside = p.x >= room.x && p.x <= room.x + room.w && p.y >= room.y && p.y <= room.y + room.h;
    for (const side of SIDES) {
      const l = wallLine(room, side);
      const horizontal = l.y1 === l.y2;
      const t = horizontal ? (p.x - l.x1) / (l.x2 - l.x1 || 1) : (p.y - l.y1) / (l.y2 - l.y1 || 1);
      const tc = Math.max(0, Math.min(1, t));
      const qx = l.x1 + (l.x2 - l.x1) * tc;
      const qy = l.y1 + (l.y2 - l.y1) * tc;
      let dist = Math.hypot(p.x - qx, p.y - qy);
      if (!inside) dist += 1e6; // a wall of the room you are in always wins
      if (prefer && room.id !== prefer) dist += 2; // stay in the same room on a tie
      const along = (horizontal ? qx - room.x : qy - room.y) / (plan.pxPerInch || 1);
      if (!best || dist < best.dist) best = { room, side, along, dist };
    }
  }
  return best;
}

/** Keeps an object on its wall: no wider than the wall, not past either end. */
export function clampToWall<T extends { side: PlanSide; offset: number; width: number }>(plan: FloorPlan, room: PlanRoom, o: T): T {
  const len = wallLength(plan, room, o.side);
  const width = Math.max(6, Math.min(o.width, len || o.width));
  const offset = Math.max(0, Math.min(o.offset, Math.max(0, len - width)));
  return { ...o, width: round(width), offset: round(offset) };
}

const round = (v: number) => Math.round(v * 2) / 2;

/** Snaps a position along a wall to the wall ends and to other objects' ends. */
export function snapAlong(plan: FloorPlan, item: PlanItem, offset: number, tol: number): number {
  const room = plan.rooms.find((r) => r.id === item.roomId);
  if (!room) return offset;
  const len = wallLength(plan, room, item.side);
  const targets = [0, len - item.width];
  for (const o of [...(plan.items ?? []), ...(plan.openings ?? [])]) {
    if (o.id === item.id || o.roomId !== item.roomId || o.side !== item.side) continue;
    targets.push(o.offset + o.width, o.offset - item.width);
  }
  let best = offset;
  let bestD = tol;
  for (const t of targets) {
    const d = Math.abs(t - offset);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return round(best);
}

/** Next wall, turning clockwise (for Rotate). */
export const nextSide = (s: PlanSide): PlanSide => SIDES[(SIDES.indexOf(s) + 1) % 4];

/** Moves an object to another wall of its room, keeping it centred where it can. */
export function onSide<T extends PlanItem | PlanOpening>(plan: FloorPlan, o: T, side: PlanSide): T {
  const room = plan.rooms.find((r) => r.id === o.roomId);
  if (!room) return o;
  const len = wallLength(plan, room, side);
  return clampToWall(plan, room, { ...o, side, offset: (len - o.width) / 2 });
}

/* ---------------- New objects ---------------- */

export function newWardrobe(plan: FloorPlan, room: PlanRoom, side: PlanSide, at?: number, extra: Partial<PlanItem> = {}): PlanItem {
  const len = wallLength(plan, room, side);
  const width = Math.min(len, extra.width ?? Math.min(96, Math.max(36, len - 12)));
  const offset = at !== undefined ? at - width / 2 : (len - width) / 2;
  const n = (plan.items ?? []).filter((i) => i.roomId === room.id && i.kind === 'wardrobe').length;
  return clampToWall(plan, room, {
    id: uid('itm'),
    kind: 'wardrobe',
    name: `${room.name} wardrobe${n ? ` ${n + 1}` : ''}`,
    roomId: room.id,
    side,
    offset,
    width,
    depth: STD.depth,
    height: STD.wardrobeHeight,
    loft: STD.loft,
    type: 'hinged',
    status: 'confirmed',
    source: 'manual',
    ...extra,
  } as PlanItem);
}

export function newStorage(plan: FloorPlan, room: PlanRoom, side: PlanSide, type: PlanStorageType = 'pantry'): PlanItem {
  const spec = STORAGE_TYPES.find((t) => t.id === type) ?? STORAGE_TYPES[0];
  const len = wallLength(plan, room, side);
  return clampToWall(plan, room, {
    id: uid('itm'),
    kind: 'storage',
    name: `${room.name} ${spec.label.toLowerCase()}`,
    roomId: room.id,
    side,
    offset: (len - spec.width) / 2,
    width: spec.width,
    depth: spec.depth,
    height: STD.storageHeight,
    loft: STD.loft,
    type,
    status: 'confirmed',
    source: 'manual',
  });
}

export function newOpening(plan: FloorPlan, room: PlanRoom, side: PlanSide, kind: 'door' | 'window'): PlanOpening {
  const len = wallLength(plan, room, side);
  const width = Math.min(len, kind === 'door' ? 36 : 48);
  return clampToWall(plan, room, { id: uid('opn'), kind, roomId: room.id, side, offset: (len - width) / 2, width, swing: 'in', hinge: 'start', status: 'confirmed' });
}

/* ---------------- Checks ---------------- */

export interface Conflict {
  level: 'error' | 'warning';
  text: string;
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

/**
 * What is wrong with an object where it stands: past the wall, over a door or
 * window, on top of another unit, above the ceiling, or leaving too little
 * room to walk or to open a door.
 */
export function conflictsFor(plan: FloorPlan, item: PlanItem): Conflict[] {
  const out: Conflict[] = [];
  const room = plan.rooms.find((r) => r.id === item.roomId);
  if (!room) return [{ level: 'error', text: 'Its room is no longer on the plan.' }];
  if (!plan.pxPerInch) return [{ level: 'warning', text: 'Set the scale to check the sizes.' }];
  const len = wallLength(plan, room, item.side);
  if (item.offset + item.width > len + 0.5) out.push({ level: 'error', text: `It is ${inchesText(item.offset + item.width - len)} longer than the free wall (${inchesText(len)}).` });

  const total = item.height + item.loft;
  const ceil = ceilingOf(plan);
  if (total > ceil) out.push({ level: 'error', text: `Wardrobe and loft (${inchesText(total)}) are taller than the ${inchesText(ceil)} ceiling.` });
  else if (item.loft > 0 && ceil - total > 12) out.push({ level: 'warning', text: `${inchesText(ceil - total)} gap left above the loft. A taller loft can use it.` });

  const across = acrossInches(plan, room, item.side);
  const free = across - item.depth;
  if (free < 30) out.push({ level: 'error', text: `Only ${inchesText(Math.max(0, free))} left to walk in front. Keep at least 2' 6".` });

  for (const o of plan.items ?? []) {
    if (o.id === item.id || o.roomId !== item.roomId) continue;
    if (o.side === item.side) {
      if (overlap(item.offset, item.offset + item.width, o.offset, o.offset + o.width) > 0.5) out.push({ level: 'error', text: `It overlaps ${o.name}.` });
    } else if (frontClash(plan, room, item, o)) out.push({ level: 'warning', text: `It meets ${o.name} at the corner. Leave a filler so both open.` });
  }

  for (const op of plan.openings ?? []) {
    if (op.roomId !== item.roomId) continue;
    if (op.side === item.side) {
      if (overlap(item.offset, item.offset + item.width, op.offset, op.offset + op.width) > 0.5) {
        out.push({ level: 'error', text: op.kind === 'door' ? 'It blocks a door on this wall.' : `It covers a window on this wall.` });
      }
      continue;
    }
    // A door on the wall next to it swings into the wardrobe's front.
    if (op.kind === 'door' && (op.swing ?? 'in') === 'in' && doorSwingHits(plan, room, item, op)) out.push({ level: 'warning', text: 'A door on the next wall swings into it. Check the door clearance.' });
  }

  if (item.depth < 18 && item.kind === 'wardrobe' && item.type !== 'open') out.push({ level: 'warning', text: 'Less than 1\' 6" deep: hangers need about 1\' 10".' });
  if (item.type === 'hinged' && free < item.width / Math.max(1, Math.round(item.width / 18)) + 24) out.push({ level: 'warning', text: 'Hinged doors need space to swing open. Sliding doors may suit better.' });
  return out;
}

/** True when two units on walls that meet would block each other at the corner. */
function frontClash(plan: FloorPlan, room: PlanRoom, a: PlanItem, b: PlanItem): boolean {
  const ra = footprint(plan, room, a);
  const rb = footprint(plan, room, b);
  return ra.x < rb.x + rb.w && rb.x < ra.x + ra.w && ra.y < rb.y + rb.h && rb.y < ra.y + ra.h;
}

function doorSwingHits(plan: FloorPlan, room: PlanRoom, item: PlanItem, door: PlanOpening): boolean {
  // The swing is a square as deep as the door is wide, inside the room.
  const swing = footprint(plan, room, { side: door.side, offset: door.offset, width: door.width, depth: door.width });
  const r = footprint(plan, room, item);
  return swing.x < r.x + r.w && r.x < swing.x + swing.w && swing.y < r.y + r.h && r.y < swing.y + swing.h;
}

/** Problems on an opening (it should stay on its wall). */
export function openingFits(plan: FloorPlan, op: PlanOpening): boolean {
  const room = plan.rooms.find((r) => r.id === op.roomId);
  return !!room && op.offset + op.width <= wallLength(plan, room, op.side) + 0.5;
}

/** Everything on the plan with a problem, for the side panel. */
export function allConflicts(plan: FloorPlan): { item: PlanItem; list: Conflict[] }[] {
  return (plan.items ?? []).map((item) => ({ item, list: conflictsFor(plan, item) })).filter((x) => x.list.some((c) => c.level === 'error'));
}

/** Drops objects whose room was removed. */
export function pruneObjects(plan: FloorPlan): FloorPlan {
  const ids = new Set(plan.rooms.map((r) => r.id));
  return { ...plan, items: (plan.items ?? []).filter((i) => ids.has(i.roomId)), openings: (plan.openings ?? []).filter((o) => ids.has(o.roomId)) };
}
