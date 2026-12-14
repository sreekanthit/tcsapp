/**
 * Wardrobe layout engine.
 *
 * Converts a WardrobeConfig (what the customer chose) into a list of physical
 * boards, drawers, rods and shutters with exact positions in millimetres.
 * The SAME layout is used by:
 *   - the 3D viewer (to draw the wardrobe), and
 *   - the pricing engine (to count shutters, drawers, etc.)
 * so the picture and the price can never disagree.
 *
 * Coordinate system (mm):
 *   x: left (-W/2) → right (+W/2)
 *   y: floor (0) → top (H)
 *   z: back (-D/2) → front (+D/2)
 */
import type { WardrobeConfig, WardrobeSection } from '../../types';
import { BOARD, LIMITS } from './models';
import { ftIn } from '../../utils/format';

export const PLINTH = 100; // skirting height at the bottom
export const BACK = 8; // back panel thickness
export const DRAWER_H = 200; // drawer front height
export const HANGING_ZONE = 1000; // clear height needed for shirts/jackets
export const MIN_SHELF_GAP = 180; // smallest usable gap between shelves
const SHUTTER_T = 18; // shutter thickness
const GAP = 3; // gap between shutters

export type Vec3 = [number, number, number];

/** A rectangular board / block in the carcass. */
export interface Part {
  key: string;
  kind: 'side' | 'top' | 'bottom' | 'back' | 'partition' | 'shelf' | 'plinth' | 'loft' | 'drawer' | 'rod';
  /** Which material slot paints this part. */
  slot: 'external' | 'internal' | 'handle';
  center: Vec3;
  size: Vec3;
}

/** A door. Hinged doors swing around `hingeX`; sliding doors move along x. */
export interface Shutter {
  key: string;
  center: Vec3;
  size: Vec3;
  /** For hinged doors: which edge the hinge is on. */
  hingeSide: 'left' | 'right';
  /** For sliding doors: which track (0 = back, 1 = front) and how far it slides when opened. */
  track: 0 | 1;
  slideBy: number;
  /** For sliding doors: how far this one panel moves when it is clicked on its own (back panels slide behind the front ones). */
  pushBy?: number;
  isLoft: boolean;
  /** Section index this shutter belongs to (hinged only). */
  sectionIndex: number;
}

export interface WardrobeLayout {
  parts: Part[];
  shutters: Shutter[];
  /** Inside x-range of each bay, useful for labels and picking. */
  bays: { index: number; x0: number; x1: number; y0: number; y1: number }[];
  bodyHeight: number;
  warnings: string[];
}

/** Total outer width implied by the section widths. */
export function widthFromSections(sections: WardrobeSection[]): number {
  return Math.round(sections.reduce((sum, sec) => sum + sec.width, 0) + (sections.length + 1) * BOARD);
}

/**
 * Re-distributes the section widths so they exactly fill `totalWidth`,
 * keeping their relative proportions. Called whenever the overall width changes.
 */
export function fitSectionsToWidth(sections: WardrobeSection[], totalWidth: number): WardrobeSection[] {
  const clear = totalWidth - (sections.length + 1) * BOARD;
  const current = sections.reduce((sum, sec) => sum + sec.width, 0) || 1;
  let used = 0;
  return sections.map((sec, i) => {
    const w = i === sections.length - 1 ? clear - used : Math.round((sec.width / current) * clear);
    used += w;
    return { ...sec, width: w };
  });
}

/** Number of hinged doors a bay gets: wide bays get a pair of doors. */
export function doorsForBay(width: number): number {
  return width > 650 ? 2 : 1;
}

/** Number of sliding shutters for an overall width. */
export function slidingPanels(width: number): number {
  if (width <= 1900) return 2;
  if (width <= 3000) return 3;
  return 4;
}

export function computeLayout(cfg: WardrobeConfig): WardrobeLayout {
  const { width: W, height: H, depth: D } = cfg;
  const loft = cfg.loftHeight > 0 ? cfg.loftHeight : 0;
  const bodyH = H - loft;
  const parts: Part[] = [];
  const shutters: Shutter[] = [];
  const warnings: string[] = [];
  const bays: WardrobeLayout['bays'] = [];

  // Sliding shutters sit in a track in front of the carcass, so the carcass is
  // a bit shallower when sliding is selected (overall depth stays as entered).
  const trackDepth = cfg.shutterType === 'sliding' ? 70 : SHUTTER_T + 2;
  const carcassD = D - trackDepth;
  const zBack = -D / 2;
  const zCarcassFront = zBack + carcassD;
  const zMid = zBack + carcassD / 2;

  const add = (p: Part) => parts.push(p);

  // ---------- Carcass (outer box) ----------
  add({ key: 'side-l', kind: 'side', slot: 'external', center: [-W / 2 + BOARD / 2, bodyH / 2, zMid], size: [BOARD, bodyH, carcassD] });
  add({ key: 'side-r', kind: 'side', slot: 'external', center: [W / 2 - BOARD / 2, bodyH / 2, zMid], size: [BOARD, bodyH, carcassD] });
  add({ key: 'top', kind: 'top', slot: 'internal', center: [0, bodyH - BOARD / 2, zMid], size: [W - 2 * BOARD, BOARD, carcassD] });
  add({ key: 'bottom', kind: 'bottom', slot: 'internal', center: [0, PLINTH + BOARD / 2, zMid], size: [W - 2 * BOARD, BOARD, carcassD] });
  add({ key: 'plinth', kind: 'plinth', slot: 'external', center: [0, PLINTH / 2, zCarcassFront - 40], size: [W - 2 * BOARD, PLINTH, BOARD] });
  add({ key: 'back', kind: 'back', slot: 'internal', center: [0, bodyH / 2, zBack + BACK / 2], size: [W - 2 * BOARD, bodyH, BACK] });

  // ---------- Loft ----------
  if (loft > 0) {
    const ly = bodyH + loft / 2;
    add({ key: 'loft-l', kind: 'loft', slot: 'external', center: [-W / 2 + BOARD / 2, ly, zMid], size: [BOARD, loft, carcassD] });
    add({ key: 'loft-r', kind: 'loft', slot: 'external', center: [W / 2 - BOARD / 2, ly, zMid], size: [BOARD, loft, carcassD] });
    add({ key: 'loft-top', kind: 'loft', slot: 'external', center: [0, H - BOARD / 2, zMid], size: [W, BOARD, carcassD] });
    add({ key: 'loft-back', kind: 'back', slot: 'internal', center: [0, ly, zBack + BACK / 2], size: [W - 2 * BOARD, loft, BACK] });
  } else {
    // Top cover so the external laminate shows on the top surface.
    add({ key: 'cover-top', kind: 'top', slot: 'external', center: [0, H + 4, zMid], size: [W, 8, carcassD] });
  }

  // ---------- Bays: partitions, shelves, drawers, rods ----------
  const innerBottom = PLINTH + BOARD;
  const innerTop = bodyH - BOARD;
  let x = -W / 2 + BOARD;
  cfg.sections.forEach((sec, i) => {
    const x0 = x;
    const x1 = x + sec.width;
    const cx = (x0 + x1) / 2;
    bays.push({ index: i, x0, x1, y0: innerBottom, y1: innerTop });

    // Partition to the right of every bay except the last one.
    if (i < cfg.sections.length - 1) {
      add({ key: `part-${sec.id}`, kind: 'partition', slot: 'internal', center: [x1 + BOARD / 2, (innerBottom + innerTop) / 2, zMid + BACK / 2], size: [BOARD, innerTop - innerBottom, carcassD - BACK] });
    }

    const innerDepth = carcassD - BACK - 20;
    const zInner = zBack + BACK + innerDepth / 2;

    // Drawers stacked from the bottom.
    let yCursor = innerBottom;
    for (let d = 0; d < sec.drawers; d++) {
      add({ key: `drw-${sec.id}-${d}`, kind: 'drawer', slot: 'internal', center: [cx, yCursor + DRAWER_H / 2, zInner], size: [sec.width - 6, DRAWER_H - 6, innerDepth] });
      yCursor += DRAWER_H;
    }
    if (sec.drawers > 0) {
      // Fixed shelf above the drawer stack.
      add({ key: `drwtop-${sec.id}`, kind: 'shelf', slot: 'internal', center: [cx, yCursor + BOARD / 2, zInner], size: [sec.width, BOARD, innerDepth] });
      yCursor += BOARD;
    }

    // Hanging zone at the top of the bay.
    let shelfCeiling = innerTop;
    if (sec.hanging) {
      const zoneBottom = innerTop - HANGING_ZONE;
      if (zoneBottom < yCursor + 50) {
        warnings.push(`Bay ${i + 1}: not enough height for a hanging space above the drawers.`);
      }
      add({ key: `rod-${sec.id}`, kind: 'rod', slot: 'handle', center: [cx, innerTop - 70, zInner], size: [sec.width - 10, 25, 25] });
      shelfCeiling = Math.max(yCursor, zoneBottom);
      if (sec.width > 1000) warnings.push(`Bay ${i + 1}: hanging rods wider than 3' 3" may sag — add a partition.`);
    }

    // Loose shelves distributed evenly in the remaining space.
    if (sec.shelves > 0) {
      const span = shelfCeiling - yCursor;
      // With hanging, the first shelf forms the floor of the hanging zone.
      const gaps = sec.hanging ? sec.shelves : sec.shelves + 1;
      const gap = span / gaps;
      if (gap < MIN_SHELF_GAP) {
        warnings.push(`Bay ${i + 1}: shelves are only ${ftIn(gap)} apart — remove a shelf or increase the height.`);
      }
      for (let k = 1; k <= sec.shelves; k++) {
        const y = yCursor + gap * k;
        if (y > innerTop - BOARD) continue;
        add({ key: `shelf-${sec.id}-${k}`, kind: 'shelf', slot: 'internal', center: [cx, y - BOARD / 2, zInner], size: [sec.width, BOARD, innerDepth] });
      }
    }

    x = x1 + BOARD;
  });

  // ---------- Shutters ----------
  const zDoor = zCarcassFront + SHUTTER_T / 2 + 1;
  if (cfg.shutterType === 'hinged') {
    // Doors cover each bay; edges meet at the centre of the partitions.
    // Boundaries: outer left edge, centre of every partition, outer right edge.
    const edges = [-W / 2, ...bays.slice(0, -1).map((b) => b.x1 + BOARD / 2), W / 2];
    cfg.sections.forEach((sec, i) => {
      const left = edges[i];
      const right = edges[i + 1];
      const count = doorsForBay(sec.width);
      const doorW = (right - left) / count;
      for (let d = 0; d < count; d++) {
        const l = left + d * doorW;
        // Pairs open outwards; single doors alternate so neighbours don't clash.
        const hinge: 'left' | 'right' = count === 2 ? (d === 0 ? 'left' : 'right') : i % 2 === 0 ? 'left' : 'right';
        const make = (isLoft: boolean): Shutter => {
          const y0 = isLoft ? bodyH : PLINTH;
          const y1 = isLoft ? H : bodyH;
          return {
            key: `door-${sec.id}-${d}${isLoft ? '-loft' : ''}`,
            center: [l + doorW / 2, (y0 + y1) / 2, zDoor],
            size: [doorW - GAP, y1 - y0 - GAP, SHUTTER_T],
            hingeSide: hinge,
            track: 0,
            slideBy: 0,
            isLoft,
            sectionIndex: i,
          };
        };
        shutters.push(make(false));
        if (loft > 0) shutters.push(make(true));
      }
    });
  } else {
    // Sliding: n panels that overlap by 40 mm and alternate between 2 tracks.
    const n = slidingPanels(W);
    const overlap = 40;
    const panelW = (W - 2 * BOARD + overlap * (n - 1)) / n;
    for (let p = 0; p < n; p++) {
      const l = -W / 2 + BOARD + p * (panelW - overlap);
      const track: 0 | 1 = (p % 2) as 0 | 1;
      // Outer panels slide towards the centre, inner panels slide sideways.
      const slideBy = p === 0 ? panelW - overlap : p === n - 1 ? -(panelW - overlap) : p % 2 === 1 ? -(panelW - overlap) : panelW - overlap;
      shutters.push({
        key: `slide-${p}`,
        center: [l + panelW / 2, (PLINTH + bodyH) / 2, zCarcassFront + 18 + track * 24],
        size: [panelW, bodyH - PLINTH - 10, SHUTTER_T],
        hingeSide: 'left',
        track,
        slideBy: track === 1 ? slideBy : 0,
        pushBy: slideBy,
        isLoft: false,
        sectionIndex: -1,
      });
    }
    // Sliding wardrobes still get hinged loft shutters.
    if (loft > 0) {
      const count = Math.max(2, cfg.sections.length);
      const doorW = W / count;
      for (let d = 0; d < count; d++) {
        shutters.push({
          key: `loftdoor-${d}`,
          center: [-W / 2 + doorW * d + doorW / 2, bodyH + loft / 2, zCarcassFront + SHUTTER_T / 2 + 1],
          size: [doorW - GAP, loft - GAP, SHUTTER_T],
          hingeSide: d % 2 === 0 ? 'left' : 'right',
          track: 0,
          slideBy: 0,
          isLoft: true,
          sectionIndex: -1,
        });
      }
    }
    // Top and bottom track profiles.
    add({ key: 'track-top', kind: 'rod', slot: 'handle', center: [0, bodyH - 6, zCarcassFront + 30], size: [W - 2 * BOARD, 12, 60] });
    add({ key: 'track-bottom', kind: 'rod', slot: 'handle', center: [0, PLINTH + 3, zCarcassFront + 30], size: [W - 2 * BOARD, 6, 60] });
  }

  // ---------- Basic sanity checks ----------
  if (W < LIMITS.width.min || W > LIMITS.width.max) warnings.push(`Width should be between ${ftIn(LIMITS.width.min)} and ${ftIn(LIMITS.width.max)}.`);
  if (bodyH - PLINTH < 900) warnings.push('The main body is very short — reduce the loft height.');

  return { parts, shutters, bays, bodyHeight: bodyH, warnings };
}
