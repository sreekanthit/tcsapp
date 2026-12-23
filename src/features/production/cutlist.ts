/**
 * CUTTING LIST AND SHEET PLAN.
 *
 * Turns a design into the boards a carpenter cuts (sizes in mm, how many, which edges
 * get edge band) and lays them on 8 x 4 ft sheets (2440 x 1220 mm) to count how many
 * sheets of each board to buy.
 *
 * Board rules (usual Indian modular practice, stated so the list can be checked):
 *  - Carcass: 18 mm ply. Sides run the full box height; bottom and top fit between the sides.
 *  - Bottom boxes have no full top, only two 100 mm rails (the counter sits on them).
 *  - Back: 8 mm ply, fitted between the sides.
 *  - Shelves: 18 mm, 40 mm shorter in depth than the box so the back and the door clear.
 *  - Shutters and drawer fronts: 18 mm, 3 mm smaller than the opening for the gaps.
 *  - Edge band: the front edge of sides, bottoms, tops and shelves; all four edges of
 *    shutters and drawer fronts.
 *  - Aluminium glass doors, drawer boxes (tandem, baskets) and skirting are bought, not cut.
 *
 * Sheets: 10 mm trimmed off every sheet edge, 4 mm for each saw cut. Boards may be turned
 * (the list says when a laminate's grain should be checked).
 */
import type { KitchenConfig } from '../../types';
import { computeKitchenLayout, type PlacedBox } from '../kitchen/layout';
import { boxName } from '../kitchen/modules';

export const SHEET = { length: 2440, width: 1220, trim: 10, kerf: 4 };
const T = 18;
const BACK = 8;
const GAP = 3;
const mm = (inches: number) => Math.round(inches * 25.4);

export type BoardKind = 'carcass' | 'back' | 'shutter';

export interface CutPart {
  /** Board group the part is cut from, e.g. "Carcass 18 mm ply". */
  board: string;
  kind: BoardKind;
  thickness: number;
  /** Which unit it belongs to, e.g. "A-B2" (wall A, bottom box 2). */
  unit: string;
  unitName: string;
  name: string;
  /** Length and width, mm (length is the longer side). */
  length: number;
  width: number;
  qty: number;
  /** Edges with edge band: L1 L2 are the long edges, W1 W2 the short ones. */
  edges: string;
}

export interface BoardNames {
  carcass?: string;
  back?: string;
  /** Shutter board by level: base, wall, loft. */
  shutter?: { base?: string; wall?: string; loft?: string };
}

const TIER_CODE = { base: 'B', wall: 'W', loft: 'L' } as const;

/** The boards of every box in a kitchen (or a TV, crockery, utility or puja unit made with the same engine). */
export function kitchenCutList(cfg: KitchenConfig, names: BoardNames = {}): CutPart[] {
  const layout = computeKitchenLayout(cfg);
  const carcass = names.carcass ?? 'Carcass 18 mm ply';
  const back = names.back ?? 'Back 8 mm ply';
  const parts: CutPart[] = [];
  const counters: Record<string, number> = {};
  for (const b of layout.boxes) {
    const tier = b.cab.tier;
    const wallLetter = b.cab.wall >= 9 ? 'S' : 'ABC'[b.cab.wall] ?? 'X';
    const key = `${wallLetter}-${TIER_CODE[tier]}`;
    counters[key] = (counters[key] ?? 0) + 1;
    const unit = `${key}${counters[key]}`;
    const unitName = boxName(b.cab);
    const shutterBoard = names.shutter?.[tier] ?? `Shutter 18 mm (${tier === 'base' ? 'bottom' : tier === 'wall' ? 'overhead' : 'loft'})`;
    const add = (p: Omit<CutPart, 'unit' | 'unitName' | 'board' | 'thickness'> & { board?: string; thickness?: number }) => {
      if (p.length <= 0 || p.width <= 0 || p.qty <= 0) return;
      const [L, W] = p.length >= p.width ? [p.length, p.width] : [p.width, p.length];
      parts.push({ board: p.board ?? (p.kind === 'back' ? back : p.kind === 'shutter' ? shutterBoard : carcass), thickness: p.thickness ?? (p.kind === 'back' ? BACK : T), unit, unitName, ...p, length: L, width: W });
    };
    const isGap = b.cab.type === 'gap';
    if (!isGap) boxBoards(b, add);
    fronts(b, add);
  }
  return parts;
}

type Add = (p: Omit<CutPart, 'unit' | 'unitName' | 'board' | 'thickness'> & { board?: string; thickness?: number }) => void;

function boxBoards(b: PlacedBox, add: Add) {
  const w = mm(b.width);
  const h = mm(b.height);
  const d = mm(b.depth);
  const inner = w - 2 * T;
  add({ kind: 'carcass', name: 'Side', length: h, width: d, qty: 2, edges: 'L1' });
  add({ kind: 'carcass', name: 'Bottom', length: inner, width: d, qty: 1, edges: 'L1' });
  const counterBox = b.cab.tier === 'base' && b.cab.type !== 'tall';
  if (counterBox) add({ kind: 'carcass', name: 'Top rail', length: inner, width: 100, qty: 2, edges: '' });
  else add({ kind: 'carcass', name: 'Top', length: inner, width: d, qty: 1, edges: 'L1' });
  add({ kind: 'back', name: 'Back', length: inner, width: h - 10, qty: 1, edges: '' });
  const noShelves = b.cab.type === 'drawers' || (b.cab.type === 'hob' && !b.door);
  const shelves = noShelves ? 0 : b.cab.shelves ?? 0;
  if (shelves > 0) add({ kind: 'carcass', name: 'Shelf', length: inner - 2, width: d - 40, qty: shelves, edges: 'L1' });
}

function fronts(b: PlacedBox, add: Add) {
  const glass = b.cab.accessories.includes('profile-door');
  if (b.door && !glass) {
    const rows = b.door.rows ?? 1;
    const dw = mm((b.door.x1 - b.door.x0) / b.door.count) - GAP;
    const dh = mm(b.door.h / rows) - GAP;
    add({ kind: 'shutter', name: b.cab.type === 'gap' ? 'Chimney shutter' : 'Shutter', length: dh, width: dw, qty: b.door.count * rows, edges: 'L1 L2 W1 W2' });
  }
  for (const f of b.drawerFronts) add({ kind: 'shutter', name: 'Drawer front', length: mm(b.width) - GAP, width: mm(f.h) - GAP, qty: 1, edges: 'L1 L2 W1 W2' });
}

/* ------------------------------------------------------------------ */
/* Bought items that go with the boards                                */
/* ------------------------------------------------------------------ */

export function kitchenBoughtItems(cfg: KitchenConfig): { name: string; qty: string }[] {
  const layout = computeKitchenLayout(cfg);
  let glass = 0;
  let drawers = 0;
  let edgeTotal = 0;
  for (const b of layout.boxes) {
    if (b.cab.accessories.includes('profile-door') && b.door) glass += b.door.count * (b.door.rows ?? 1);
    drawers += b.drawerFronts.length;
  }
  for (const p of kitchenCutList(cfg)) {
    const e = p.edges.split(' ').filter(Boolean);
    edgeTotal += p.qty * e.reduce((a, x) => a + (x.startsWith('L') ? p.length : p.width), 0);
  }
  const skirting = layout.boxes.filter((b) => b.cab.tier === 'base' && b.cab.type !== 'gap').reduce((a, b) => a + b.width, 0);
  const out = [{ name: 'Edge band tape (with 10% extra)', qty: `${Math.ceil((edgeTotal * 1.1) / 1000)} m` }];
  if (drawers) out.push({ name: 'Drawer channels / tandem boxes', qty: `${drawers} sets` });
  if (glass) out.push({ name: 'Aluminium profile glass doors', qty: `${glass} nos` });
  if (skirting) out.push({ name: 'Skirting (PVC or aluminium)', qty: `${Math.ceil((mm(skirting) / 304.8) * 10) / 10} running ft` });
  return out;
}

/* ------------------------------------------------------------------ */
/* Sheets                                                              */
/* ------------------------------------------------------------------ */

export interface Placed {
  part: CutPart;
  /** Part number on the list (P1, P2 ...). */
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
}

export interface SheetPlan {
  board: string;
  thickness: number;
  sheets: { placed: Placed[]; used: number }[];
  /** Parts larger than a sheet. */
  tooBig: CutPart[];
}

/** Numbers each part line P1, P2 ... in list order. */
export function numberParts(parts: CutPart[]): Map<CutPart, string> {
  return new Map(parts.map((p, i) => [p, `P${i + 1}`]));
}

/**
 * Lays the parts of each board group on sheets, shelf by shelf (rows across the sheet,
 * the way a panel saw cuts), longest parts first.
 */
export function planSheets(parts: CutPart[]): SheetPlan[] {
  const labels = numberParts(parts);
  const groups = new Map<string, CutPart[]>();
  for (const p of parts) {
    const k = `${p.board}|${p.thickness}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  }
  const W = SHEET.length - 2 * SHEET.trim;
  const H = SHEET.width - 2 * SHEET.trim;
  const kerf = SHEET.kerf;
  const out: SheetPlan[] = [];
  for (const [k, list] of groups) {
    const [board, th] = k.split('|');
    const items: CutPart[] = [];
    for (const p of list) for (let i = 0; i < p.qty; i++) items.push(p);
    items.sort((a, b) => b.length - a.length || b.width - a.width);
    type Shelf = { y: number; h: number; x: number };
    const sheets: { placed: Placed[]; shelves: Shelf[]; usedH: number; area: number }[] = [];
    const tooBig: CutPart[] = [];
    for (const p of items) {
      // Long side along the sheet length when it fits; otherwise turned.
      const options: [number, number, boolean][] = [];
      if (p.length <= W && p.width <= H) options.push([p.length, p.width, false]);
      if (p.width <= W && p.length <= H) options.push([p.width, p.length, true]);
      if (!options.length) {
        tooBig.push(p);
        continue;
      }
      let done = false;
      for (const s of sheets) {
        // Best existing shelf: the one it fills most snugly.
        let best: { sh: Shelf; o: [number, number, boolean]; waste: number } | null = null;
        for (const sh of s.shelves) {
          for (const o of options) {
            if (o[1] <= sh.h && sh.x + o[0] <= W) {
              const waste = sh.h - o[1];
              if (!best || waste < best.waste) best = { sh, o, waste };
            }
          }
        }
        if (best) {
          const { sh, o } = best;
          s.placed.push({ part: p, label: labels.get(p) ?? '', x: sh.x, y: sh.y, w: o[0], h: o[1], rotated: o[2] });
          sh.x += o[0] + kerf;
          s.area += o[0] * o[1];
          done = true;
          break;
        }
        // A new shelf on this sheet.
        const o = options[0];
        if (s.usedH + o[1] <= H) {
          const sh: Shelf = { y: s.usedH, h: o[1], x: o[0] + kerf };
          s.shelves.push(sh);
          s.placed.push({ part: p, label: labels.get(p) ?? '', x: 0, y: sh.y, w: o[0], h: o[1], rotated: o[2] });
          s.usedH += o[1] + kerf;
          s.area += o[0] * o[1];
          done = true;
          break;
        }
      }
      if (!done) {
        const o = options[0];
        sheets.push({ placed: [{ part: p, label: labels.get(p) ?? '', x: 0, y: 0, w: o[0], h: o[1], rotated: o[2] }], shelves: [{ y: 0, h: o[1], x: o[0] + kerf }], usedH: o[1] + kerf, area: o[0] * o[1] });
      }
    }
    out.push({ board, thickness: Number(th), sheets: sheets.map((s) => ({ placed: s.placed, used: s.area / (SHEET.length * SHEET.width) })), tooBig });
  }
  return out;
}

/** A sheet plan drawn as SVG (sheet in grey, parts with their numbers and sizes). */
export function sheetSvg(placed: Placed[], o: { title?: string; width?: number } = {}): string {
  const W = SHEET.length;
  const H = SHEET.width;
  const pad = 30;
  const fs = 34;
  const vbW = W + pad * 2;
  const vbH = H + pad * 2 + (o.title ? 60 : 0);
  const oy = pad + (o.title ? 60 : 0);
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
  const rects = placed
    .map((p) => {
      const x = pad + SHEET.trim + p.x;
      const y = oy + SHEET.trim + p.y;
      const small = p.w < 260 || p.h < 120;
      const text = small
        ? `<text x="${x + p.w / 2}" y="${y + p.h / 2}" font-size="${Math.min(fs, p.h * 0.6, p.w * 0.25)}" text-anchor="middle" dominant-baseline="middle" fill="#3b3326">${esc(p.label)}</text>`
        : `<text x="${x + p.w / 2}" y="${y + p.h / 2 - fs * 0.6}" font-size="${fs}" font-weight="700" text-anchor="middle" fill="#3b3326">${esc(p.label)} · ${esc(p.part.unit)}</text><text x="${x + p.w / 2}" y="${y + p.h / 2 + fs * 0.7}" font-size="${fs * 0.85}" text-anchor="middle" fill="#5d5547">${p.w} x ${p.h}</text>`;
      return `<rect x="${x}" y="${y}" width="${p.w}" height="${p.h}" fill="#f3e3c2" stroke="#8a6d3b" stroke-width="3"/>${text}`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}"${o.width ? ` width="${o.width}"` : ''}>${o.title ? `<text x="${pad}" y="${pad + 30}" font-size="40" font-weight="700" fill="#222">${esc(o.title)}</text>` : ''}<rect x="${pad}" y="${oy}" width="${W}" height="${H}" fill="#e9e6e0" stroke="#777" stroke-width="3"/>${rects}</svg>`;
}

/** Sheets to buy for each board, in one line each. */
export function sheetSummary(plans: SheetPlan[]): { board: string; thickness: number; sheets: number; use: number }[] {
  return plans.map((p) => ({ board: p.board, thickness: p.thickness, sheets: p.sheets.length, use: p.sheets.length ? p.sheets.reduce((a, s) => a + s.used, 0) / p.sheets.length : 0 }));
}
