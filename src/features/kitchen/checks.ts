/**
 * PROJECT CHECK for the kitchen designer: everything that would go wrong on site,
 * as a list the designer can click through. Each item says what is wrong in plain
 * words and, when it is about one box, which box (so a click selects it). Some
 * items come with a one-click fix (move the box clear of a door or switchboard).
 *
 * Things marked on the walls (doors, windows, switchboards, gas and water points)
 * are in room coordinates: the back wall runs from the left corner (x = 0) to the
 * right, the side walls run from the back corner (z = 0) to the front.
 */
import type { KitchenConfig, RoomSide, WallMark } from '../../types';
import { inchesText } from '../../utils/format';
import { boxName } from './modules';
import { MARK_DEFAULTS } from './models';
import { BACKSIDE_WALL, computeKitchenLayout, roomWalls, runStart, wallFrame, type KitchenLayout, type PlacedBox } from './layout';

export type CheckLevel = 'problem' | 'warning' | 'tip';

export interface CheckItem {
  level: CheckLevel;
  text: string;
  /** The box this is about: a click selects it. */
  boxId?: string;
  /** One-click fix: put an empty space of this width before the box. */
  fix?: { label: string; boxId: string; width: number };
}

/** The side of the room a placed box stands against, or null (parallel kitchen's far run, backside storage). */
export function boxSide(b: PlacedBox): RoomSide | null {
  if (b.cab.wall === BACKSIDE_WALL) return null;
  const r = Math.round((b.rotationY / Math.PI) * 2);
  if (r === 0) return 'back';
  if (r === 1) return 'left';
  if (r === -1) return 'right';
  return null;
}

/** A box's span along its wall, in that wall's room coordinate (x for the back wall, z for the sides). */
function boxSpan(b: PlacedBox, side: RoomSide): [number, number] {
  const c = side === 'back' ? b.position[0] : b.position[2];
  return [c - b.width / 2, c + b.width / 2];
}

const overlap = (a: [number, number], b: [number, number], margin = 0) => a[0] < b[1] + margin - 0.01 && b[0] < a[1] + margin - 0.01;

/** Where a mark is in the plan (inches): its middle, and the direction of its wall. */
export function markPlacement(cfg: KitchenConfig, m: WallMark): { x: number; z: number; rotationY: number; wallLength: number } {
  const walls = roomWalls(cfg);
  const len = walls[0]?.length ?? cfg.walls[0] ?? 0;
  const depth = Math.max(...walls.slice(1).map((w) => w.length), 0);
  const mid = m.from + m.width / 2;
  if (m.side === 'back') return { x: mid, z: 0, rotationY: 0, wallLength: len };
  if (m.side === 'left') return { x: 0, z: mid, rotationY: Math.PI / 2, wallLength: depth };
  return { x: len, z: mid, rotationY: -Math.PI / 2, wallLength: depth };
}

const SIDE_NAME: Record<RoomSide, string> = { back: 'back wall', left: 'left wall', right: 'right wall' };

export function kitchenChecks(cfg: KitchenConfig, layoutIn?: KitchenLayout): CheckItem[] {
  const layout = layoutIn ?? computeKitchenLayout(cfg);
  const items: CheckItem[] = [];
  const named = new Map(layout.boxes.map((b) => [b.cab.id, b]));
  const label = (b: PlacedBox) => {
    const run = layout.boxes.filter((o) => o.cab.wall === b.cab.wall && o.cab.tier === b.cab.tier);
    const tierName = b.cab.tier === 'base' ? 'bottom' : b.cab.tier === 'wall' ? 'overhead' : 'loft';
    return `${boxName(b.cab)} (wall ${'ABC'[b.cab.wall] ?? '?'}, ${tierName} box ${run.indexOf(b) + 1})`;
  };

  // What the layout already knows (boxes that don't fit, drawers too tall ...).
  for (const w of layout.warnings) items.push({ level: /longer than the room|only .* is free|above the ceiling/i.test(w) ? 'problem' : 'warning', text: w });

  // Boxes sticking out past their wall.
  for (const b of layout.boxes) if (b.overflow && b.cab.type !== 'gap') items.push({ level: 'problem', text: `${label(b)} runs past the end of its wall.`, boxId: b.cab.id });

  // Doors, windows and switchboards covered by boxes.
  const solid = layout.boxes.filter((b) => !(b.cab.type === 'gap' && (b.cab.gapUse ?? 'space') !== 'fridge'));
  for (const m of cfg.marks ?? []) {
    const name = MARK_DEFAULTS[m.kind].label;
    const span: [number, number] = [m.from, m.from + m.width];
    const vert: [number, number] = [m.bottom, m.bottom + m.height];
    for (const b of solid) {
      const side = boxSide(b);
      if (side !== m.side) continue;
      // A door's frame takes about 3" on each side of the opening.
      const margin = m.kind === 'door' ? 3 : m.kind === 'switch' ? 1 : 0;
      if (!overlap(boxSpan(b, side), span, margin)) continue;
      const top = b.bottom + b.height + (b.cab.tier === 'base' && b.cab.type !== 'tall' ? cfg.base.counter : 0);
      const bottom = b.cab.tier === 'base' ? 0 : b.bottom;
      if (!overlap([bottom, top], vert)) continue;
      const fix = fixFor(cfg, b, m, margin);
      if (m.kind === 'door') items.push({ level: 'problem', text: `${label(b)} stands in front of the door on the ${SIDE_NAME[side]}.`, boxId: b.cab.id, fix });
      else if (m.kind === 'window') items.push({ level: 'problem', text: `${label(b)} covers the window on the ${SIDE_NAME[side]}.`, boxId: b.cab.id, fix });
      else if (m.kind === 'switch') items.push({ level: 'problem', text: `${label(b)} covers the ${name.toLowerCase()} at ${inchesText(m.bottom)} from the floor. Move the box or shift the board.`, boxId: b.cab.id, fix });
    }
  }

  // Sink near water, hob near gas.
  const point = (kind: WallMark['kind']) => (cfg.marks ?? []).filter((m) => m.kind === kind).map((m) => ({ m, p: markPlacement(cfg, m) }));
  const distTo = (b: PlacedBox, p: { x: number; z: number }) => Math.hypot(b.position[0] - p.x, b.position[2] - p.z);
  const water = point('water');
  const gas = point('gas');
  for (const b of layout.boxes) {
    if (b.cab.type === 'sink' && water.length) {
      const d = Math.min(...water.map((w) => distTo(b, w.p)));
      if (d > 36) items.push({ level: 'warning', text: `The sink is ${inchesText(Math.round(d))} from the water point. The plumber will need a long pipe; keep it within 3'.`, boxId: b.cab.id });
    }
    if (b.cab.type === 'hob' && gas.length) {
      const d = Math.min(...gas.map((g) => distTo(b, g.p)));
      if (d > 60) items.push({ level: 'warning', text: `The hob is ${inchesText(Math.round(d))} from the gas point. Keep the gas pipe short (within 5').`, boxId: b.cab.id });
    }
  }

  // Tips that make a better kitchen.
  const kitchen = (cfg.kind ?? 'kitchen') === 'kitchen';
  if (kitchen) {
    const sink = layout.boxes.find((b) => b.cab.type === 'sink');
    const hob = layout.boxes.find((b) => b.cab.type === 'hob');
    if (!sink) items.push({ level: 'tip', text: 'There is no sink unit yet.' });
    if (!hob) items.push({ level: 'tip', text: 'There is no hob unit yet.' });
    if (sink && hob && sink.cab.wall === hob.cab.wall && Math.abs(sink.offset - hob.offset) < (sink.width + hob.width) / 2 + 12) {
      items.push({ level: 'tip', text: 'The sink and the hob are almost side by side. Leave at least 1\' of counter between them so water does not splash on the flame.', boxId: hob.cab.id });
    }
    if (!(cfg.marks ?? []).length) items.push({ level: 'tip', text: 'Mark the door, window, switchboards, gas and water points in Room, so the check can find boxes that cover them.' });
  }
  if (!cfg.room) items.push({ level: 'tip', text: 'Enter the room size in Room, so the room is drawn to size and long runs are caught.' });

  // Sort: problems first.
  const order: Record<CheckLevel, number> = { problem: 0, warning: 1, tip: 2 };
  void named;
  return items.sort((a, b) => order[a.level] - order[b.level]);
}

/** An empty space before the box that moves it (and the boxes after it) clear of the mark, when that is a sensible size. */
function fixFor(cfg: KitchenConfig, b: PlacedBox, m: WallMark, margin: number): CheckItem['fix'] {
  const f = wallFrame(cfg, b.cab.wall);
  const t = (x: number, z: number) => (x - f.origin[0]) * f.dir[0] + (z - f.origin[1]) * f.dir[1];
  const p = markPlacement(cfg, m);
  const along = m.side === 'back' ? [1, 0] : [0, 1];
  const e1 = t(p.x - (along[0] * m.width) / 2, p.z - (along[1] * m.width) / 2);
  const e2 = t(p.x + (along[0] * m.width) / 2, p.z + (along[1] * m.width) / 2);
  const far = Math.max(e1, e2) + margin;
  const start = runStart(cfg, b.cab.wall, b.cab.tier) + b.offset;
  const width = Math.ceil((far - start) * 2) / 2;
  if (width < 1 || width > 72) return undefined;
  return { label: `Move it ${inchesText(width)} clear`, boxId: b.cab.id, width };
}
