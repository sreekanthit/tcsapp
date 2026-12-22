/**
 * FINDING THINGS ON AN UPLOADED FLOOR PLAN.
 *
 * Works from the words printed on the plan (read from the PDF's own text, or
 * by the AI model for a scan) and from the dark lines of the drawing:
 *
 *  - Room names become rooms: from each name the drawing is searched left,
 *    right, up and down for the walls around it.
 *  - Room sizes like 12'0" x 11'0" give the scale, by comparing them with the
 *    rooms found. A scale the designer set by hand is always kept.
 *  - Wardrobe marks (WARDROBE, W/ROBE, WR, CUPBOARD, ALMIRAH...) become
 *    wardrobes on the nearest wall, sized from the box drawn around the mark.
 *  - Door and window marks (D, D1, MD, W1, V...) become doors and windows.
 *
 * Nothing found here is final: every result is a suggestion with a
 * confidence, shown on the plan for the designer to check and confirm.
 * The drawing itself is never changed.
 */
import type { FloorPlan, PlanExtracted, PlanItem, PlanOpening, PlanRoom, PlanSide } from '../../types';
import type { PlanLabel } from '../../services/api';
import { guessKind } from './plan';
import { newOpening, newWardrobe, newStorage, SIDES, wallLength, clampToWall } from './items';
import { uid } from '../../utils/id';

export interface DetectResult {
  rooms: PlanRoom[];
  items: PlanItem[];
  openings: PlanOpening[];
  scale?: { pxPerInch: number; confidence: number; from: string };
  notes: string[];
  labels: PlanLabel[];
}

/* ---------------- words ---------------- */

const ROOM_RE = /\b(m\.?\s*bed|bed\s*-?\s*room|bedroom|master|kids|children|guest|kitchen|living|dining|drawing|hall|toilet|bath|wc|puja|pooja|prayer|utility|wash|balcony|sit\s*-?\s*out|study|office|foyer|lobby|dress(?:ing)?|store|family|lounge|servant|home\s*theat(?:er|re)|deck|terrace)\b/i;
const WARDROBE_RE = /\b(w\s*\/\s*robe|w\.?\s*robe|wardrobe|wrd|wdrb|almirah|cup\s*-?\s*board|closet|walk\s*-?\s*in)\b|^\s*(wr|w\.r\.?|wd|ward\.?)\s*$/i;
const PANTRY_RE = /\bpantry\b/i;
const DOOR_RE = /^\s*(m\.?\s*d|md|d\s*\d{0,2}|fd|sd|bd|td|kd|ud|pd|ed|dd)\s*$/i;
const WINDOW_RE = /^\s*(w\s*\d{0,2}|kw\s*\d{0,2}|fw\s*\d{0,2}|v\s*\d{0,2})\s*$/i;
const FEET_RE = /(\d{1,2})\s*['’′]\s*[-\s]?\s*(\d{1,2}(?:\.\d+)?)?\s*(?:["”″]|'')?\s*[xX×*]\s*(\d{1,2})\s*['’′]\s*[-\s]?\s*(\d{1,2}(?:\.\d+)?)?/;
const METRIC_RE = /(\d{1,5}(?:\.\d+)?)\s*(m|mm)?\s*[xX×*]\s*(\d{1,5}(?:\.\d+)?)\s*(m|mm)?/;

/** Joins the pieces of one line of text that the PDF stored separately. */
export function mergeLabels(labels: PlanLabel[]): PlanLabel[] {
  const rest = [...labels].filter((l) => l.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const out: PlanLabel[] = [];
  const used = new Set<number>();
  for (let i = 0; i < rest.length; i++) {
    if (used.has(i)) continue;
    let cur = { ...rest[i] };
    used.add(i);
    let grew = true;
    while (grew) {
      grew = false;
      for (let j = 0; j < rest.length; j++) {
        if (used.has(j)) continue;
        const n = rest[j];
        const sameLine = Math.abs(n.y + n.h / 2 - (cur.y + cur.h / 2)) < Math.max(cur.h, n.h) * 0.45;
        const sameSize = Math.max(n.h, cur.h) / Math.max(1, Math.min(n.h, cur.h)) < 1.5;
        const gap = n.x - (cur.x + cur.w);
        if (sameLine && sameSize && gap > -cur.h * 0.5 && gap < Math.max(cur.h, n.h) * 0.9) {
          cur = { text: `${cur.text}${gap > cur.h * 0.15 ? ' ' : ''}${n.text}`, x: cur.x, y: Math.min(cur.y, n.y), w: n.x + n.w - cur.x, h: Math.max(cur.h, n.h) };
          used.add(j);
          grew = true;
        }
      }
    }
    out.push(cur);
  }
  return out;
}

/** "12'0\" x 11'6\"" -> inches [144, 138]; also metres and millimetres. */
export function parseRoomSize(text: string): [number, number] | null {
  const f = FEET_RE.exec(text);
  if (f) {
    const a = Number(f[1]) * 12 + Number(f[2] ?? 0);
    const b = Number(f[3]) * 12 + Number(f[4] ?? 0);
    if (a >= 36 && b >= 36 && a <= 720 && b <= 720) return [a, b];
  }
  const m = METRIC_RE.exec(text);
  if (m) {
    let a = Number(m[1]);
    let b = Number(m[3]);
    const unit = m[2] || m[4] || (a > 100 || b > 100 ? 'mm' : a < 20 && b < 20 ? 'm' : '');
    if (unit === 'mm') (a /= 25.4), (b /= 25.4);
    else if (unit === 'm') (a = (a * 1000) / 25.4), (b = (b * 1000) / 25.4);
    else return null;
    if (a >= 36 && b >= 36 && a <= 720 && b <= 720) return [Math.round(a), Math.round(b)];
  }
  return null;
}

const titleCase = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/(^|[\s./-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

/* ---------------- drawing ---------------- */

interface Masks {
  w: number;
  h: number;
  /** Every dark pixel (thin lines included). */
  dark: Uint8Array;
  /** Only thick dark strokes: the walls. */
  wall: Uint8Array;
}

async function loadMasks(dataUrl: string, w: number, h: number, labels: PlanLabel[]): Promise<Masks | null> {
  if (typeof document === 'undefined') return null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('The drawing could not be read.'));
    img.src = dataUrl;
  });
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let px: Uint8ClampedArray;
  try {
    px = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null; // a stored picture from another address can't be read back
  }
  const n = w * h;
  const dark = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const g = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
    dark[i] = g < 120 ? 1 : 0;
  }
  // Words are not walls.
  for (const l of labels) {
    const x0 = Math.max(0, Math.floor(l.x - 2));
    const x1 = Math.min(w - 1, Math.ceil(l.x + l.w + 2));
    const y0 = Math.max(0, Math.floor(l.y - 2));
    const y1 = Math.min(h - 1, Math.ceil(l.y + l.h + 2));
    for (let y = y0; y <= y1; y++) dark.fill(0, y * w + x0, y * w + x1 + 1);
  }
  // Erode: keep a pixel only if a 5 x 5 square around it is all dark.
  const r = 2;
  const hor = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x < w; x++) {
      run = dark[y * w + x] ? run + 1 : 0;
      if (run >= 2 * r + 1) hor[y * w + x - r] = 1;
    }
  }
  const wall = new Uint8Array(n);
  for (let x = 0; x < w; x++) {
    let run = 0;
    for (let y = 0; y < h; y++) {
      run = hor[y * w + x] ? run + 1 : 0;
      if (run >= 2 * r + 1) wall[(y - r) * w + x] = 1;
    }
  }
  let count = 0;
  for (let i = 0; i < n; i++) count += wall[i];
  // Plans drawn with hollow (two-line) walls lose everything: use all lines then.
  return { w, h, dark, wall: count > n * 0.003 ? wall : dark };
}

/** Pixels from (x, y) to the first set pixel going (dx, dy); -1 when none. */
function ray(m: Uint8Array, W: number, H: number, x: number, y: number, dx: number, dy: number, max: number, skip = 0): number {
  for (let d = skip; d < max; d++) {
    const xi = Math.round(x + dx * d);
    const yi = Math.round(y + dy * d);
    if (xi < 0 || yi < 0 || xi >= W || yi >= H) return -1;
    if (m[yi * W + xi]) return d;
  }
  return -1;
}

const median = (v: number[]) => {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** The walls around a room name, found by looking outwards from it. */
function roomAround(m: Masks, l: PlanLabel): { x: number; y: number; w: number; h: number } | null {
  const cx = l.x + l.w / 2;
  const cy = l.y + l.h / 2;
  const step = Math.max(4, l.h * 0.9);
  const max = Math.max(m.w, m.h);
  const dist = (dx: number, dy: number) => {
    const out: number[] = [];
    for (const o of [-2, -1, 0, 1, 2]) {
      const sx = cx + (dy !== 0 ? o * step : 0);
      const sy = cy + (dx !== 0 ? o * step * 0.6 : 0);
      const d = ray(m.wall, m.w, m.h, sx, sy, dx, dy, max);
      if (d > 0) out.push(d);
    }
    return out.length >= 3 ? median(out) : NaN;
  };
  const L = dist(-1, 0), R = dist(1, 0), U = dist(0, -1), D = dist(0, 1);
  if ([L, R, U, D].some((v) => !Number.isFinite(v))) return null;
  const rect = { x: cx - L, y: cy - U, w: L + R, h: U + D };
  if (rect.w < l.h * 4 || rect.h < l.h * 4 || rect.w > m.w * 0.9 || rect.h > m.h * 0.9) return null;
  return rect;
}

/* ---------------- the search ---------------- */

const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/**
 * Looks over the plan. `labels` are the words on the drawing; `method` says
 * where they came from (the PDF itself or the AI model).
 */
export async function detectPlan(plan: FloorPlan, labels: PlanLabel[], method: 'pdf' | 'ai'): Promise<DetectResult> {
  const notes: string[] = [];
  const words = mergeLabels(labels);
  const masks = plan.image ? await loadMasks(plan.image, Math.round(plan.imageW), Math.round(plan.imageH), words).catch(() => null) : null;
  if (!masks) notes.push('The drawing lines could not be read, so only the words were used.');

  /* Rooms from their names */
  const rooms: PlanRoom[] = [];
  const allRooms = () => [...plan.rooms, ...rooms];
  for (const l of words) {
    if (!ROOM_RE.test(l.text) || WARDROBE_RE.test(l.text) || parseRoomSize(l.text)) continue;
    const cx = l.x + l.w / 2;
    const cy = l.y + l.h / 2;
    if (allRooms().some((r) => inside(r, cx, cy))) continue;
    if (!masks) continue;
    const rect = roomAround(masks, l);
    if (!rect) continue;
    const name = titleCase(l.text.replace(/[^a-z0-9 ./-]/gi, ' '));
    rooms.push({ id: uid('room'), name, kind: guessKind(name), ...rect, designs: [] });
  }
  if (rooms.length) notes.push(`${rooms.length} room${rooms.length > 1 ? 's' : ''} found from the room names.`);

  /* Scale from the room sizes printed inside the rooms */
  let scale: DetectResult['scale'];
  const ppis: number[] = [];
  for (const l of words) {
    const size = parseRoomSize(l.text);
    if (!size) continue;
    const cx = l.x + l.w / 2;
    const cy = l.y + l.h / 2;
    const r = allRooms().find((q) => inside(q, cx, cy));
    if (!r) continue;
    // The plan may write width x length or length x width: use the order that fits.
    const a = [r.w / size[0], r.h / size[1]];
    const b = [r.w / size[1], r.h / size[0]];
    const fa = Math.abs(a[0] / a[1] - 1);
    const fb = Math.abs(b[0] / b[1] - 1);
    const best = fa <= fb ? a : b;
    if (Math.min(fa, fb) < 0.15) ppis.push((best[0] + best[1]) / 2);
  }
  if (ppis.length) {
    const med = median(ppis);
    const spread = Math.max(...ppis.map((p) => Math.abs(p / med - 1)));
    const confidence = Math.round(Math.min(0.95, 0.55 + 0.12 * ppis.length) * (1 - Math.min(0.5, spread)) * 100) / 100;
    scale = { pxPerInch: med, confidence, from: `${ppis.length} room size${ppis.length > 1 ? 's' : ''} printed on the plan` };
  }

  const ppi = plan.pxPerInch > 0 ? plan.pxPerInch : scale?.pxPerInch ?? 0;
  const work: FloorPlan = { ...plan, pxPerInch: ppi, rooms: allRooms(), items: [...(plan.items ?? [])], openings: [...(plan.openings ?? [])] };
  const items: PlanItem[] = [];
  const openings: PlanOpening[] = [];
  if (!ppi) {
    notes.push('No scale yet: set it from one wall, then find wardrobes again.');
    return { rooms, items, openings, scale, notes, labels: words };
  }

  /* Wardrobes and pantry units from their marks */
  for (const l of words) {
    const isWardrobe = WARDROBE_RE.test(l.text);
    const isPantry = PANTRY_RE.test(l.text);
    if (!isWardrobe && !isPantry) continue;
    const cx = l.x + l.w / 2;
    const cy = l.y + l.h / 2;
    const room = work.rooms.find((q) => inside(q, cx, cy)) ?? nearestRoom(work.rooms, cx, cy, 24 * ppi);
    if (!room) continue;
    const dists: Record<PlanSide, number> = { top: cy - room.y, bottom: room.y + room.h - cy, left: cx - room.x, right: room.x + room.w - cx };
    const side = SIDES.reduce((a, s) => (dists[s] < dists[a] ? s : a), 'top' as PlanSide);
    const horiz = side === 'top' || side === 'bottom';
    const along = (horiz ? cx - room.x : cy - room.y) / ppi;
    const toWall = Math.max(0, dists[side]) / ppi;
    const n = side === 'top' ? [0, 1] : side === 'bottom' ? [0, -1] : side === 'left' ? [1, 0] : [-1, 0];
    const u = horiz ? [1, 0] : [0, 1];

    // Depth: the label usually sits in the middle of the box drawn for the wardrobe.
    let depth = toWall * 2;
    let conf = depth >= 15 && depth <= 32 ? 0.55 : 0.3;
    if (masks) {
      const fronts: number[] = [];
      for (const o of [-1.5, -0.75, 0, 0.75, 1.5]) {
        const sx = cx + u[0] * o * l.h * 2;
        const sy = cy + u[1] * o * l.h * 2;
        const d = ray(masks.dark, masks.w, masks.h, sx, sy, n[0], n[1], 40 * ppi, 1);
        if (d > 0) fronts.push(toWall + d / ppi);
      }
      const fit = fronts.filter((f) => f >= 15 && f <= 34);
      if (fit.length >= 2) {
        const f = median(fit);
        if (Math.abs(f - depth) < 5 || !(depth >= 15 && depth <= 32)) {
          depth = f;
          conf = Math.max(conf, Math.abs(f - toWall * 2) < 5 ? 0.85 : 0.65);
        }
      }
    }
    if (!(depth >= 15 && depth <= 34)) {
      depth = isPantry ? 24 : 24;
      conf = Math.min(conf, 0.4);
    }

    // Width: the ends of the box, looking both ways along the wall at mid depth.
    const wallLen = wallLength(work, room, side);
    let width = Math.min(72, wallLen);
    let start = along - width / 2;
    let widthOk = false;
    if (masks) {
      const lefts: number[] = [];
      const rights: number[] = [];
      for (const f of [0.3, 0.5, 0.7]) {
        const back = { x: horiz ? cx : side === 'left' ? room.x : room.x + room.w, y: horiz ? (side === 'top' ? room.y : room.y + room.h) : cy };
        const sx = back.x + n[0] * depth * f * ppi;
        const sy = back.y + n[1] * depth * f * ppi;
        const a = ray(masks.dark, masks.w, masks.h, sx, sy, -u[0], -u[1], wallLen * ppi, Math.max(2, l.w * 0.5 + 2));
        const b = ray(masks.dark, masks.w, masks.h, sx, sy, u[0], u[1], wallLen * ppi, Math.max(2, l.w * 0.5 + 2));
        if (a > 0) lefts.push(a / ppi);
        if (b > 0) rights.push(b / ppi);
      }
      if (lefts.length >= 2 && rights.length >= 2) {
        const a = median(lefts);
        const b = median(rights);
        const w = a + b;
        if (w >= 24 && w <= wallLen + 1) {
          width = w;
          start = along - a;
          widthOk = true;
          if (Math.abs(a - b) / w < 0.35) conf = Math.min(0.95, conf + 0.1);
        }
      }
    }
    if (!widthOk) conf = Math.min(conf, 0.45);

    const near = [...work.items!, ...items].find((i) => i.roomId === room.id && i.side === side && Math.abs(i.offset + i.width / 2 - (start + width / 2)) < 18);
    if (near) continue;
    const base = isPantry && !isWardrobe ? newStorage(work, room, side, 'pantry') : newWardrobe(work, room, side, along);
    const type = /walk/i.test(l.text) ? 'walk-in' : /slid/i.test(l.text) ? 'sliding' : base.type;
    const item = clampToWall(work, room, {
      ...base,
      offset: start,
      width,
      depth: Math.round(depth),
      type,
      status: 'suggested',
      source: method === 'ai' ? 'ai' : 'detected',
      confidence: Math.round(conf * 100) / 100,
      note: `Found from "${l.text.slice(0, 30)}"${widthOk ? '' : '; width guessed, please check'}`,
    } as PlanItem);
    items.push(item);
    work.items!.push(item);
  }

  /* Doors and windows from their marks */
  for (const l of words) {
    const door = DOOR_RE.test(l.text);
    const win = !door && WINDOW_RE.test(l.text);
    if (!door && !win) continue;
    const cx = l.x + l.w / 2;
    const cy = l.y + l.h / 2;
    let best: { room: PlanRoom; side: PlanSide; along: number; dist: number } | null = null;
    for (const room of work.rooms) {
      for (const side of SIDES) {
        const horiz = side === 'top' || side === 'bottom';
        const wy = side === 'top' ? room.y : room.y + room.h;
        const wx = side === 'left' ? room.x : room.x + room.w;
        const t = horiz ? cx - room.x : cy - room.y;
        const len = horiz ? room.w : room.h;
        if (t < 0 || t > len) continue;
        const dist = horiz ? Math.abs(cy - wy) : Math.abs(cx - wx);
        if (!best || dist < best.dist) best = { room, side, along: t / ppi, dist };
      }
    }
    if (!best || best.dist > 36 * ppi) continue;
    const kind = door ? 'door' : 'window';
    const op = newOpening(work, best.room, best.side, kind);
    const isMain = /^\s*m/i.test(l.text);
    const isVent = /^\s*v/i.test(l.text);
    const smallRoom = best.room.kind === 'toilet';
    const width = door ? (isMain ? 42 : smallRoom ? 30 : 36) : isVent ? 24 : 48;
    if ([...work.openings!, ...openings].some((o) => o.roomId === best!.room.id && o.side === best!.side && Math.abs(o.offset + o.width / 2 - best!.along) < 12)) continue;
    const placed = clampToWall(work, best.room, { ...op, width, offset: best.along - width / 2, status: 'suggested' as const });
    openings.push(placed);
    work.openings!.push(placed);
  }

  if (items.length) notes.push(`${items.length} wardrobe${items.length > 1 ? 's' : ''} or storage unit${items.length > 1 ? 's' : ''} found. Check each one and confirm it.`);
  if (openings.length) notes.push(`${openings.length} door${openings.length > 1 ? 's and windows' : ' or window'} found.`);
  if (!words.length) notes.push('No words could be read from this drawing.');
  else if (!items.length) notes.push('No wardrobe marks were found. Add wardrobes by hand from the room panel.');
  return { rooms, items, openings, scale, notes, labels: words };
}

function nearestRoom(rooms: PlanRoom[], x: number, y: number, max: number): PlanRoom | undefined {
  let best: PlanRoom | undefined;
  let bd = max;
  for (const r of rooms) {
    const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
    const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
    const d = Math.hypot(dx, dy);
    if (d < bd) {
      bd = d;
      best = r;
    }
  }
  return best;
}

/** What gets stored with the plan (the drawing itself stays as uploaded). */
export function extractedFrom(res: DetectResult, method: 'pdf' | 'ai'): PlanExtracted {
  return {
    labels: res.labels.slice(0, 2000).map((l) => ({ text: l.text.slice(0, 80), x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h) })),
    scale: res.scale,
    at: new Date().toISOString(),
    method,
    notes: res.notes.slice(0, 40).map((n) => n.slice(0, 300)),
  };
}
