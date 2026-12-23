/**
 * Kitchen layout: turns the list of boxes into positions on the walls.
 *
 * Plan view (inches). Wall A runs along the back wall from the left corner
 * (x = 0 → x = A). In an L-shape, wall B runs along the LEFT wall from the
 * back corner towards the front (z = 0 → z = B). In a U-shape, wall C runs
 * along the RIGHT wall. In a parallel kitchen, wall B is the opposite wall.
 *
 * CORNERS: wall A's first box owns the corner square. Wall B / C boxes start
 * after the depth of wall A's boxes, exactly like a carpenter fits them.
 * A "corner" box on wall A is a blind corner: the part behind wall B's run is
 * closed, and only the rest gets a door.
 *
 * Boxes on each wall and tier are placed side by side in the order added.
 */
import { finishedCeiling, hasFalseCeiling } from '../ceiling';
import type { KitchenCabinet, KitchenConfig, KitchenTier } from '../../types';
import { inchesText } from '../../utils/format';
import { INSERTS, KIND_INFO, WALL_NAMES, wallCount } from './models';

/** The wall number given to backside storage boxes (not one of the kitchen's walls). */
export const BACKSIDE_WALL = 9;

export const BACKSIDE_USES: { id: import('../../types').BacksideUse; label: string; width: number; depth: number; height: number }[] = [
  { id: 'pantry', label: 'Pantry unit', width: 24, depth: 22, height: 84 },
  { id: 'tall', label: 'Full-height storage', width: 30, depth: 22, height: 84 },
  { id: 'utility', label: 'Utility cabinet', width: 30, depth: 22, height: 84 },
  { id: 'broom', label: 'Broom storage', width: 18, depth: 18, height: 84 },
  { id: 'wardrobe', label: 'Wardrobe-style unit', width: 36, depth: 24, height: 84 },
];

export const backsideLabel = (use: string) => BACKSIDE_USES.find((u) => u.id === use)?.label ?? 'Storage unit';

export interface RunInfo {
  wall: number;
  tier: KitchenTier;
  /** Where the run starts along the wall (after the corner), inches. */
  start: number;
  /** Space available for boxes, inches. */
  length: number;
  used: number;
  remaining: number;
}

export interface PlacedBox {
  cab: KitchenCabinet;
  /** Position of this box in its run, from the corner side, inches. */
  offset: number;
  width: number;
  height: number;
  depth: number;
  /** y of the box bottom from the floor, inches. */
  bottom: number;
  /** World position of the middle of the box's back edge (x, y = bottom, z), inches. */
  position: [number, number, number];
  rotationY: number;
  /** Which side (in the box's own left / right) is the blind corner part. */
  cornerSide: 'left' | 'right' | null;
  /** Width of the blind (closed) part of a corner box. */
  blind: number;
  /** True when the box sticks out past the end of the wall. */
  overflow: boolean;
  /** Front layout. */
  drawerFronts: { id: string; y: number; h: number }[];
  /** Door area below / instead of drawers: y and height (local, from the box bottom). */
  door: { y: number; h: number; x0: number; x1: number; count: number; rows?: 1 | 2 } | null;
  /** Fridge space: top of the fridge from the floor, inches (it stops under the box above it). */
  applianceTop?: number;
}

export interface KitchenLayout {
  boxes: PlacedBox[];
  runs: RunInfo[];
  warnings: string[];
  /** Plan bounds in inches, for the camera. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; height: number };
  wallTop: number;
  counterTop: number;
}

interface WallFrame {
  origin: [number, number];
  dir: [number, number];
  rotationY: number;
}

/** True when an L or U kitchen starts from the right corner (the layout is mirrored). */
export function isMirrored(cfg: Pick<KitchenConfig, 'shape' | 'corner'>): boolean {
  return cfg.corner === 'right' && (cfg.shape === 'l-shape' || cfg.shape === 'u-shape');
}

/** Room length along wall A, inches: the room size when set, else just wall A. */
export function roomLength(cfg: KitchenConfig): number {
  const a = cfg.walls[0] ?? 0;
  const len = cfg.room?.length ?? 0;
  return cfg.shape === 'parallel' ? Math.max(len, a, cfg.walls[1] ?? 0) : Math.max(len, a);
}

/** Where wall A starts from the room's left corner: a mirrored kitchen stands against the right wall. */
export function wallAStart(cfg: KitchenConfig): number {
  return isMirrored(cfg) ? Math.max(0, roomLength(cfg) - (cfg.walls[0] ?? 0)) : 0;
}

export function wallFrame(cfg: KitchenConfig, wall: number): WallFrame {
  const [a] = cfg.walls;
  if (cfg.shape === 'parallel') {
    if (wall === 0) return { origin: [0, 0], dir: [1, 0], rotationY: 0 };
    const zp = cfg.base.depth * 2 + cfg.aisle;
    // Faces the other wall (towards -z); its own left is at the far x end.
    return { origin: [0, zp], dir: [1, 0], rotationY: Math.PI };
  }
  const x0 = wallAStart(cfg);
  const left: WallFrame = { origin: [x0, 0], dir: [0, 1], rotationY: Math.PI / 2 };
  const right: WallFrame = { origin: [x0 + a, 0], dir: [0, 1], rotationY: -Math.PI / 2 };
  if (isMirrored(cfg)) {
    // Mirrored: wall A runs from the right corner towards the left, wall B is the right wall.
    if (wall === 0) return { origin: [x0 + a, 0], dir: [-1, 0], rotationY: 0 };
    return wall === 1 ? right : left;
  }
  if (wall === 0) return { origin: [x0, 0], dir: [1, 0], rotationY: 0 };
  return wall === 1 ? left : right;
}

/** Height of the finished ceiling of a kitchen room, inches (5" lower with a false ceiling). */
export function kitchenCeiling(cfg: Pick<KitchenConfig, 'falseCeiling' | 'lights'>): number {
  return finishedCeiling(cfg.falseCeiling, cfg.lights);
}

export function tierDepth(cfg: KitchenConfig, tier: KitchenTier): number {
  return tier === 'base' ? cfg.base.depth : tier === 'wall' ? cfg.wall.depth : cfg.loft.depth;
}

/** Where a run starts on a wall: walls B / C start after wall A's boxes. */
export function runStart(cfg: KitchenConfig, wall: number, tier: KitchenTier): number {
  if (wall === 0 || cfg.shape === 'parallel' || cfg.shape === 'straight') return 0;
  return tierDepth(cfg, tier);
}

export function tiersInUse(cfg: KitchenConfig): KitchenTier[] {
  return cfg.loft.height > 0 ? ['base', 'wall', 'loft'] : ['base', 'wall'];
}

/**
 * Parts of the overhead run taken by tall units standing below (they reach the top of the
 * overhead units), as [from, to] along the overhead run, in inches.
 */
export function tallSpans(cfg: KitchenConfig, wall: number): [number, number][] {
  const baseStart = runStart(cfg, wall, 'base');
  const wallStart = runStart(cfg, wall, 'wall');
  const spans: [number, number][] = [];
  let x = 0;
  for (const c of cfg.cabinets) {
    if (c.wall !== wall || c.tier !== 'base') continue;
    if (c.type === 'tall') spans.push([baseStart + x - wallStart, baseStart + x + c.width - wallStart]);
    x += c.width;
  }
  return spans;
}

/**
 * Where each box of a run goes (offset from the run start, inches). Boxes stand side by side;
 * an overhead box never goes over a tall unit: it moves on to just after it. An "empty" space
 * may still be put over a tall unit (older designs did that to keep the place free).
 */
export function placeRun(cfg: KitchenConfig, wall: number, tier: KitchenTier): { cabs: KitchenCabinet[]; offsets: number[]; end: number } {
  const cabs = cfg.cabinets.filter((c) => c.wall === wall && c.tier === tier);
  const spans = tier === 'wall' ? tallSpans(cfg, wall) : [];
  const offsets: number[] = [];
  let x = 0;
  for (const c of cabs) {
    if (!(c.type === 'gap' && (c.gapUse ?? 'space') === 'space')) {
      // Move past every tall unit this box would overlap.
      let moved = true;
      while (moved) {
        moved = false;
        for (const [a, b] of spans) {
          if (x < b - 0.01 && x + c.width > a + 0.01) {
            x = b;
            moved = true;
          }
        }
      }
    }
    offsets.push(x);
    x += c.width;
  }
  // Tall units after the last box still take their place in the run.
  return { cabs, offsets, end: x };
}

export function runInfo(cfg: KitchenConfig, wall: number, tier: KitchenTier): RunInfo {
  const start = runStart(cfg, wall, tier);
  const length = Math.max(0, (cfg.walls[wall] ?? 0) - start);
  const { end } = placeRun(cfg, wall, tier);
  // Free space left: the run length minus what boxes and the tall units below them take.
  let used = end;
  if (tier === 'wall') for (const [a, b] of tallSpans(cfg, wall)) if (a >= end - 0.01) used += Math.max(0, Math.min(b, length) - Math.max(a, end));
  return { wall, tier, start, length, used, remaining: Math.round((length - used) * 1000) / 1000 };
}

export function computeKitchenLayout(cfg: KitchenConfig): KitchenLayout {
  const warnings: string[] = [];
  const boxes: PlacedBox[] = [];
  const runs: RunInfo[] = [];
  const nWalls = wallCount(cfg.shape);
  const counterTop = cfg.base.legs + cfg.base.height + cfg.base.counter;
  const wallTop = cfg.wall.bottom + cfg.wall.height;
  const tiers = tiersInUse(cfg);

  if ((KIND_INFO[cfg.kind] ?? KIND_INFO.kitchen).counter && cfg.wall.bottom < counterTop + 16) warnings.push(`Overhead units start only ${inchesText(cfg.wall.bottom - counterTop)} above the counter. 1' 6" to 2' is usual.`);
  const ceil = kitchenCeiling(cfg);
  if (cfg.loft.height > 0 && wallTop + cfg.loft.height > ceil) {
    warnings.push(`Loft top (${inchesText(wallTop + cfg.loft.height)}) is above the ${hasFalseCeiling(cfg.falseCeiling, cfg.lights) ? 'false ceiling' : 'ceiling'} (${inchesText(ceil)}). Reduce the loft height.`);
  }

  for (let w = 0; w < nWalls; w++) {
    const frame = wallFrame(cfg, w);
    for (const tier of tiers) {
      const info = runInfo(cfg, w, tier);
      runs.push(info);
      if (info.used > info.length + 0.01) {
        warnings.push(`${WALL_NAMES[w]} ${tier === 'base' ? 'base' : tier === 'wall' ? 'overhead' : 'loft'}: boxes add up to ${inchesText(info.used)} but only ${inchesText(info.length)} is free. Make a box smaller by ${inchesText(info.used - info.length)}.`);
      }
      const placed = placeRun(cfg, w, tier);
      const list = placed.cabs;
      list.forEach((cab, i) => {
        const offset = placed.offsets[i];
        const tDepth = tierDepth(cfg, tier);
        let height: number;
        let bottom: number;
        let depth = tDepth;
        if (tier === 'base') {
          bottom = cfg.base.legs;
          height = cab.type === 'tall' ? wallTop - cfg.base.legs : cfg.base.height;
        } else if (tier === 'wall') {
          height = Math.min(cab.height ?? cfg.wall.height, cfg.wall.height + 12);
          bottom = wallTop - height;
          depth = cab.depth ?? cfg.wall.depth;
        } else {
          height = cab.height ?? cfg.loft.height;
          bottom = wallTop;
          depth = cab.depth ?? cfg.loft.depth;
        }

        // Corner handling (wall A only, at either end that touches another wall).
        let cornerSide: PlacedBox['cornerSide'] = null;
        let blind = 0;
        if (cab.type === 'corner') {
          // touchesStart: the corner where the run starts; touchesEnd: the far corner of a U.
          const touchesStart = w === 0 && i === 0 && (cfg.shape === 'l-shape' || cfg.shape === 'u-shape');
          const touchesEnd = w === 0 && cfg.shape === 'u-shape' && Math.abs(offset + cab.width - info.length) < 0.6;
          const otherDepth = runStart(cfg, 1, tier) || tDepth;
          // Seen from the front, a mirrored kitchen has its start corner on the right.
          const mir = isMirrored(cfg);
          if (touchesStart) {
            cornerSide = mir ? 'right' : 'left';
            blind = otherDepth;
          } else if (touchesEnd) {
            cornerSide = mir ? 'left' : 'right';
            blind = otherDepth;
          } else {
            warnings.push(`${WALL_NAMES[w]}: a corner unit only works as the first box of wall A${cfg.shape === 'u-shape' ? ' (or the last one, ending at the corner)' : ''}. It is drawn as a normal box.`);
          }
          if (cornerSide && cab.width - blind < 9) warnings.push(`${WALL_NAMES[w]}: the corner unit needs at least ${inchesText(blind + 9)} so its door opens.`);
        }

        // Overhead boxes now move past tall units by themselves (see placeRun).

        // Front layout: drawers from the top, the door below.
        const usable = height;
        const drawerFronts: PlacedBox['drawerFronts'] = [];
        let door: PlacedBox['door'] = null;
        const hasDrawers = (cab.type === 'drawers' || cab.type === 'hob' || cab.type === 'shutter') && tier === 'base' && cab.drawers.length > 0;
        let top = usable;
        if (hasDrawers) {
          const sum = cab.drawers.reduce((a, d) => a + d.height, 0);
          if (sum > usable + 0.01) warnings.push(`${WALL_NAMES[w]}, box ${i + 1}: drawers add up to ${inchesText(sum)}, the box is only ${inchesText(usable)} high.`);
          cab.drawers.forEach((d, di) => {
            const last = di === cab.drawers.length - 1;
            const fill = last && cab.type !== 'shutter' ? Math.max(d.height, top) : d.height;
            const h = Math.max(2, Math.min(fill, top));
            drawerFronts.push({ id: d.id, y: top - h, h });
            top -= h;
            if (d.insert !== 'none' && d.height < INSERTS[d.insert].minHeight) {
              warnings.push(`${WALL_NAMES[w]}, box ${i + 1}: ${INSERTS[d.insert].label} needs a drawer at least ${inchesText(INSERTS[d.insert].minHeight)} high.`);
            }
          });
        }
        const doorType = cab.type === 'shutter' || cab.type === 'sink' || cab.type === 'corner' || cab.type === 'tall';
        if (doorType && top > 3) {
          const x0 = cornerSide === 'left' ? -cab.width / 2 + blind + 3 : -cab.width / 2;
          const x1 = cornerSide === 'right' ? cab.width / 2 - blind - 3 : cab.width / 2;
          const doorW = x1 - x0;
          const single = cab.accessories.includes('bottle-pullout') || cab.accessories.includes('pantry') || cab.accessories.includes('lift-up') || cab.accessories.includes('rolling-shutter');
          door = { y: 0, h: top, x0, x1, count: single || doorW <= 21 ? 1 : 2, rows: cab.doorRows === 2 && top >= 16 && !single ? 2 : 1 };
        }
        // A door over the chimney: a shutter on the space above the hood.
        if (cab.type === 'gap' && cab.gapUse === 'chimney' && cab.doorOnly && height > 12) {
          door = { y: 8, h: height - 8, x0: -cab.width / 2, x1: cab.width / 2, count: cab.width <= 21 ? 1 : 2, rows: cab.doorRows === 2 && height - 8 >= 16 ? 2 : 1 };
        }

        const along = info.start + offset + cab.width / 2;
        const position: [number, number, number] = [frame.origin[0] + frame.dir[0] * along, bottom, frame.origin[1] + frame.dir[1] * along];
        boxes.push({
          cab,
          offset,
          width: cab.width,
          height,
          depth,
          bottom,
          position,
          rotationY: frame.rotationY,
          cornerSide,
          blind,
          overflow: offset + cab.width > info.length + 0.01,
          drawerFronts,
          door,
        });
      });
    }
  }

  // A fridge space goes up to 5' 8", or up to the overhead box above it (a fridge column).
  for (const b of boxes) {
    if (b.cab.tier !== 'base' || b.cab.type !== 'gap' || b.cab.gapUse !== 'fridge') continue;
    const a0 = b.offset;
    const a1 = b.offset + b.width;
    let limit = wallTop - 2;
    for (const o of boxes) {
      if (o.cab.wall !== b.cab.wall || o.cab.tier === 'base' || o.cab.type === 'gap') continue;
      if (o.offset + o.width > a0 + 0.5 && o.offset < a1 - 0.5) limit = Math.min(limit, o.bottom);
    }
    b.applianceTop = Math.max(cfg.base.legs + cfg.base.height, Math.min(68, limit));
  }

  // Backside storage: on the wall facing wall A, behind the cook.
  const bs = cfg.backside;
  let backZ = 0;
  if (bs && bs.units.length) {
    if (cfg.shape === 'parallel') warnings.push('Backside storage is for straight, L and U kitchens. A parallel kitchen already uses the wall behind the cook.');
    else {
      if (bs.gap < 36) warnings.push(`Only ${inchesText(bs.gap)} between the counter and the backside storage. Keep at least 3' to walk and open the doors.`);
      const total = bs.units.reduce((s2, u) => s2 + u.width, 0);
      const wa = cfg.walls[0] ?? 0;
      if (bs.start + total > wa + 0.5) warnings.push(`Backside storage (${inchesText(total)}) runs ${inchesText(bs.start + total - wa)} past the end of wall A.`);
      let x = bs.start;
      const away = bs.facing === 'away';
      for (const u of bs.units) {
        const top = cfg.base.legs + u.height;
        if (top > ceil) warnings.push(`${backsideLabel(u.use)}: its top (${inchesText(top)}) is above the ceiling (${inchesText(ceil)}).`);
        const zBack = away ? cfg.base.depth + bs.gap : cfg.base.depth + bs.gap + u.depth;
        backZ = Math.max(backZ, cfg.base.depth + bs.gap + u.depth);
        const single = u.width <= 21 || u.use === 'pantry' || u.use === 'broom';
        boxes.push({
          cab: {
            id: `bk-${u.id}`,
            wall: BACKSIDE_WALL,
            tier: 'base',
            width: u.width,
            type: 'tall',
            shelves: u.use === 'broom' ? 1 : u.use === 'wardrobe' ? 2 : 5,
            drawers: [],
            accessories: u.use === 'pantry' ? ['pantry'] : [],
          },
          offset: x - bs.start,
          width: u.width,
          height: u.height,
          depth: u.depth,
          bottom: cfg.base.legs,
          position: [x + u.width / 2, cfg.base.legs, zBack],
          rotationY: away ? 0 : Math.PI,
          cornerSide: null,
          blind: 0,
          overflow: x + u.width > wa + 0.5,
          drawerFronts: [],
          door: { y: 0, h: u.height, x0: -u.width / 2, x1: u.width / 2, count: single ? 1 : 2 },
        });
        x += u.width;
      }
    }
  }

  // Plan bounds for the camera
  const a = cfg.walls[0] ?? 0;
  const b = cfg.walls[1] ?? 0;
  const c = cfg.walls[2] ?? 0;
  const x0 = wallAStart(cfg);
  const bounds = { minX: x0, maxX: x0 + a, minZ: 0, maxZ: cfg.base.depth, height: Math.max(wallTop + cfg.loft.height, counterTop) };
  if (cfg.shape === 'l-shape') bounds.maxZ = Math.max(b, cfg.base.depth);
  if (cfg.shape === 'u-shape') bounds.maxZ = Math.max(b, c, cfg.base.depth);
  if (cfg.shape === 'parallel') {
    bounds.maxX = Math.max(a, b);
    bounds.maxZ = cfg.base.depth * 2 + cfg.aisle;
  }
  if (backZ > 0) bounds.maxZ = Math.max(bounds.maxZ, backZ);
  if (bs?.units.length) bounds.height = Math.max(bounds.height, ...bs.units.map((u) => cfg.base.legs + u.height));

  // The room, when its size is given.
  if (cfg.room) {
    const rl = cfg.room.length;
    const rw = cfg.room.width;
    if (cfg.shape === 'parallel') {
      if (Math.max(a, b) > rl + 0.5) warnings.push(`The runs (${inchesText(Math.max(a, b))}) are longer than the room (${inchesText(rl)}).`);
    } else if (a > rl + 0.5) warnings.push(`Wall A (${inchesText(a)}) is longer than the room (${inchesText(rl)}). Make wall A shorter or the room longer.`);
    const side = cfg.shape === 'l-shape' ? b : cfg.shape === 'u-shape' ? Math.max(b, c) : 0;
    if (side > rw + 0.5) warnings.push(`The side wall run (${inchesText(side)}) is longer than the room width (${inchesText(rw)}).`);
  }

  return { boxes, runs, warnings: [...new Set(warnings)], bounds, wallTop, counterTop };
}

/** Front area (sq.ft) of a placed box, for pricing. */
export function frontSqft(b: PlacedBox): number {
  return (b.width * b.height) / 144;
}

/* ------------------------------------------------------------------ */
/* The room around the units: always three walls (back, left, right)   */
/* ------------------------------------------------------------------ */

export interface RoomWall {
  /** Start corner on the plan, inches. */
  origin: [number, number];
  dir: [number, number];
  /** Rotation so the wall's local +z faces into the room. */
  rotationY: number;
  /** Painted length of the wall, inches. */
  length: number;
  /** True when boxes stand on this wall (it is one of the kitchen's walls). */
  units: boolean;
  letter: 'A' | 'B' | 'C';
}

/**
 * The three walls of the room. Wall i is the kitchen's wall i when boxes stand
 * on it, so lights on "wall B" sit on the same wall as the wall B units.
 *  - straight: A back (units), B left, C right (both plain)
 *  - L-shape:  A back, B left (units), C right (plain)
 *  - U-shape:  A, B, C all with units
 *  - parallel: A and B (the two runs, facing each other), C the end wall
 */
export function roomWalls(cfg: KitchenConfig): RoomWall[] {
  const [a = 0, b = 0, c = 0] = cfg.walls;
  if (cfg.shape === 'parallel') {
    const zp = cfg.base.depth * 2 + cfg.aisle;
    const wr = roomLength(cfg);
    return [
      { origin: [0, 0], dir: [1, 0], rotationY: 0, length: wr, units: true, letter: 'A' },
      { origin: [0, zp], dir: [1, 0], rotationY: Math.PI, length: wr, units: true, letter: 'B' },
      { origin: [0, 0], dir: [0, 1], rotationY: Math.PI / 2, length: zp, units: false, letter: 'C' },
    ];
  }
  const sides = cfg.shape === 'straight' ? 0 : cfg.shape === 'l-shape' ? b : Math.max(b, c);
  const back = cfg.backside?.units.length ? cfg.base.depth + cfg.backside.gap + Math.max(...cfg.backside.units.map((u) => u.depth)) : 0;
  const depth = cfg.room ? Math.max(cfg.room.width, sides, back) : Math.max(96, sides, cfg.base.depth + 72, back);
  const len = Math.max(roomLength(cfg), wallAStart(cfg) + a);
  const backWall: RoomWall = { origin: [0, 0], dir: [1, 0], rotationY: 0, length: len, units: true, letter: 'A' };
  const leftWall: RoomWall = { origin: [0, 0], dir: [0, 1], rotationY: Math.PI / 2, length: depth, units: false, letter: 'B' };
  const rightWall: RoomWall = { origin: [len, 0], dir: [0, 1], rotationY: -Math.PI / 2, length: depth, units: false, letter: 'C' };
  // Wall i is the kitchen's wall i, so lights on "wall B" sit on the same wall as the wall B units.
  if (isMirrored(cfg)) {
    return [backWall, { ...rightWall, letter: 'B', units: true }, { ...leftWall, letter: 'C', units: cfg.shape === 'u-shape' }];
  }
  return [backWall, { ...leftWall, units: cfg.shape !== 'straight' }, { ...rightWall, units: cfg.shape === 'u-shape' }];
}

/** The physical side (back, left, right) of the room wall with this index (see roomWalls). */
export function roomSideOf(cfg: KitchenConfig, index: number): import('../../types').RoomSide {
  if (index === 0) return 'back';
  const mir = isMirrored(cfg) && cfg.shape !== 'parallel';
  if (index === 1) return mir ? 'right' : 'left';
  return mir ? 'left' : 'right';
}
