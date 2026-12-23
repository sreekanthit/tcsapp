/**
 * DRAW A UNIT: a cabinet drawn from its front, the way a carpenter sketches it on paper.
 *
 * The designer types the outer size, then draws lines across the front: a line across a
 * space becomes a shelf (drawn across) or a divider (drawn down), from wall to wall of that
 * space. Each space left is then given a front: a door, two doors, drawers, a flap, an open
 * shelf or a hanging rod. The 3D view, the cutting list and the quotation line come from it.
 *
 * Sizes are millimetres. The inside of the carcass is split as a tree: every line splits
 * one space into two (a = below / left, b = above / right). Board thickness 18 mm; the back
 * is 8 mm; a plinth (kickboard) is optional.
 */
import type { CutPart } from '../production/cutlist';

export const BOARD = 18;
export const BACK = 8;
const GAP = 3;

export type FrontKind = 'open' | 'door-left' | 'door-right' | 'doors' | 'drawer' | 'flap' | 'rod';
export type DrawnKind = 'wardrobe' | 'tv-unit' | 'shoe-rack' | 'crockery' | 'study' | 'other';

export interface CellNode {
  id: string;
  /** h: a shelf across (splits bottom / top); v: a divider down (splits left / right). */
  split?: 'h' | 'v';
  /** Centre line of the shelf or divider, mm from the inside left (v) or inside bottom (h). */
  at?: number;
  a?: CellNode;
  b?: CellNode;
  front?: FrontKind;
  /** A hanging rod inside the space, behind whatever front it has. */
  rod?: boolean;
}

/** True when the space has a hanging rod (the rod flag, or the older 'rod' front). */
export const hasRod = (n: CellNode) => !!n.rod || n.front === 'rod';

export interface DrawnUnit {
  id: string;
  name: string;
  kind: DrawnKind;
  width: number;
  height: number;
  depth: number;
  /** Plinth (kickboard) height, mm. 0 = none (wall-hung or on legs). */
  plinth: number;
  root: CellNode;
  carcassColor: string;
  frontColor: string;
  updatedAt: string;
}

export const KIND_PRESETS: Record<DrawnKind, { label: string; width: number; height: number; depth: number; plinth: number }> = {
  wardrobe: { label: 'Wardrobe', width: 1800, height: 2100, depth: 600, plinth: 100 },
  'tv-unit': { label: 'TV unit', width: 1800, height: 450, depth: 400, plinth: 0 },
  'shoe-rack': { label: 'Shoe rack', width: 900, height: 1050, depth: 350, plinth: 100 },
  crockery: { label: 'Crockery unit', width: 1200, height: 2100, depth: 450, plinth: 100 },
  study: { label: 'Study unit', width: 1200, height: 750, depth: 500, plinth: 0 },
  other: { label: 'Other unit', width: 1200, height: 900, depth: 450, plinth: 100 },
};

export const FRONT_LABELS: Record<FrontKind, string> = {
  open: 'Open',
  'door-left': 'Door (hinges left)',
  'door-right': 'Door (hinges right)',
  doors: 'Two doors',
  drawer: 'Drawer',
  flap: 'Flap (lift-up)',
  rod: 'Hanging rod (open)',
};

/** The fronts offered as buttons; a hanging rod is a separate switch so a rod space can still have doors. */
export const FRONT_CHOICES: FrontKind[] = ['open', 'door-left', 'door-right', 'doors', 'drawer', 'flap'];

let n = 0;
export const nodeId = () => `c${Date.now().toString(36)}${(n++).toString(36)}`;

export function newUnit(kind: DrawnKind = 'wardrobe'): DrawnUnit {
  const p = KIND_PRESETS[kind];
  return { id: `du_${Date.now().toString(36)}`, name: p.label, kind, width: p.width, height: p.height, depth: p.depth, plinth: p.plinth, root: { id: nodeId(), front: 'open' }, carcassColor: '#efe9df', frontColor: '#9fb8a4', updatedAt: new Date().toISOString() };
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The inside of the carcass (between the sides, above the bottom, under the top). */
export function inside(u: DrawnUnit): Rect {
  return { x: BOARD, y: u.plinth + BOARD, w: u.width - 2 * BOARD, h: u.height - u.plinth - 2 * BOARD };
}

export interface Leaf {
  node: CellNode;
  rect: Rect;
}
export interface Line {
  node: CellNode;
  /** The board's own rectangle on the front. */
  rect: Rect;
  /** The space it splits. */
  space: Rect;
}

/** Spaces (leaves) and boards (lines) of the tree, in unit coordinates (x from the left, y from the floor). */
export function walk(u: DrawnUnit): { leaves: Leaf[]; lines: Line[] } {
  const leaves: Leaf[] = [];
  const lines: Line[] = [];
  const base = inside(u);
  const go = (node: CellNode, r: Rect) => {
    if (!node.split || node.at === undefined || !node.a || !node.b) {
      leaves.push({ node, rect: r });
      return;
    }
    const t = BOARD / 2;
    if (node.split === 'h') {
      const y = base.y + node.at;
      lines.push({ node, rect: { x: r.x, y: y - t, w: r.w, h: BOARD }, space: r });
      go(node.a, { x: r.x, y: r.y, w: r.w, h: y - t - r.y });
      go(node.b, { x: r.x, y: y + t, w: r.w, h: r.y + r.h - (y + t) });
    } else {
      const x = base.x + node.at;
      lines.push({ node, rect: { x: x - t, y: r.y, w: BOARD, h: r.h }, space: r });
      go(node.a, { x: r.x, y: r.y, w: x - t - r.x, h: r.h });
      go(node.b, { x: x + t, y: r.y, w: r.x + r.w - (x + t), h: r.h });
    }
  };
  go(u.root, base);
  return { leaves, lines };
}

export function findLeafAt(u: DrawnUnit, x: number, y: number): Leaf | null {
  return walk(u).leaves.find((l) => x >= l.rect.x && x <= l.rect.x + l.rect.w && y >= l.rect.y && y <= l.rect.y + l.rect.h) ?? null;
}

/** Smallest useful space either side of a new board, mm. */
export const MIN_SPACE = 60;

/**
 * Where a line drawn in a space lands: to the middle of the space when near it, else to the
 * nearest whole 10 mm, and never closer than MIN_SPACE to the space's edges.
 * Returns the centre line in inside coordinates, or null when it does not fit.
 */
export function snapLine(u: DrawnUnit, leaf: Leaf, dir: 'h' | 'v', pos: number): number | null {
  const base = inside(u);
  const r = leaf.rect;
  const lo = dir === 'h' ? r.y : r.x;
  const len = dir === 'h' ? r.h : r.w;
  const mid = lo + len / 2;
  let p = Math.abs(pos - mid) < Math.max(25, len * 0.06) ? mid : Math.round(pos / 10) * 10;
  const min = lo + MIN_SPACE + BOARD / 2;
  const max = lo + len - MIN_SPACE - BOARD / 2;
  if (max < min) return null;
  p = Math.min(max, Math.max(min, p));
  return p - (dir === 'h' ? base.y : base.x);
}

/* ------------------------------------------------------------------ */
/* Tree edits (return a new unit; the old one stays for undo)           */
/* ------------------------------------------------------------------ */

function mapNode(node: CellNode, id: string, f: (n: CellNode) => CellNode): CellNode {
  if (node.id === id) return f(node);
  if (!node.a || !node.b) return node;
  return { ...node, a: mapNode(node.a, id, f), b: mapNode(node.b, id, f) };
}

export function splitLeaf(u: DrawnUnit, leafId: string, dir: 'h' | 'v', at: number): DrawnUnit {
  return {
    ...u,
    root: mapNode(u.root, leafId, (n) => ({ id: n.id, split: dir, at, a: { id: nodeId(), front: n.front === 'rod' && dir === 'h' ? 'open' : n.front ?? 'open', rod: dir === 'h' ? undefined : n.rod }, b: { id: nodeId(), front: n.front ?? 'open', rod: n.rod } })),
  };
}

export function setFront(u: DrawnUnit, leafIds: string[], front: FrontKind): DrawnUnit {
  let root = u.root;
  for (const id of leafIds) root = mapNode(root, id, (n) => ({ ...n, front, rod: hasRod(n) || undefined }));
  return { ...u, root };
}

/** Puts a hanging rod in the spaces, or takes it out when every one of them already has one. */
export function toggleRod(u: DrawnUnit, leafIds: string[]): DrawnUnit {
  const leaves = walk(u).leaves.filter((l) => leafIds.includes(l.node.id));
  const on = !leaves.every((l) => hasRod(l.node));
  let root = u.root;
  for (const id of leafIds) root = mapNode(root, id, (n) => ({ ...n, rod: on || undefined, front: n.front === 'rod' ? 'open' : n.front }));
  return { ...u, root };
}

/** Removes a shelf or divider: the two spaces become one again (keeping the first one's front). */
export function removeLine(u: DrawnUnit, nodeIdToMerge: string): DrawnUnit {
  return { ...u, root: mapNode(u.root, nodeIdToMerge, (n) => ({ id: n.id, front: firstFront(n), rod: anyRod(n) || undefined })) };
}
function anyRod(n: CellNode): boolean {
  return n.a && n.b ? anyRod(n.a) || anyRod(n.b) : hasRod(n);
}
function firstFront(n: CellNode): FrontKind {
  if (!n.a) return n.front ?? 'open';
  return firstFront(n.a);
}

/** Moves a shelf or divider (centre line in inside coordinates), keeping every space at least MIN_SPACE. */
export function moveLine(u: DrawnUnit, id: string, at: number): DrawnUnit {
  const line = walk(u).lines.find((l) => l.node.id === id);
  if (!line) return u;
  const base = inside(u);
  const s = line.space;
  const lo = line.node.split === 'h' ? s.y - base.y : s.x - base.x;
  const len = line.node.split === 'h' ? s.h : s.w;
  // Every board inside the two halves must keep its own space too: stay inside the nearest boards.
  const inner = walk({ ...u, root: line.node }).lines.filter((l) => l.node.id !== id && l.node.split === line.node.split);
  let min = lo + MIN_SPACE + BOARD / 2;
  let max = lo + len - MIN_SPACE - BOARD / 2;
  for (const l of inner) {
    const c = (line.node.split === 'h' ? l.rect.y - base.y : l.rect.x - base.x) + BOARD / 2;
    if (c < (line.node.at ?? 0)) min = Math.max(min, c + BOARD + MIN_SPACE);
    else max = Math.min(max, c - BOARD - MIN_SPACE);
  }
  if (max < min) return u;
  const v = Math.min(max, Math.max(min, Math.round(at)));
  return { ...u, root: mapNode(u.root, id, (n) => ({ ...n, at: v })) };
}

/** Keeps every board inside the unit after the outer size changes (lines scale with the inside). */
export function resize(u: DrawnUnit, patch: Partial<Pick<DrawnUnit, 'width' | 'height' | 'depth' | 'plinth'>>): DrawnUnit {
  const before = inside(u);
  const next = { ...u, ...patch };
  const after = inside(next);
  const sx = after.w / before.w;
  const sy = after.h / before.h;
  const scale = (nd: CellNode): CellNode => (!nd.split ? nd : { ...nd, at: Math.round((nd.at ?? 0) * (nd.split === 'h' ? sy : sx)), a: scale(nd.a!), b: scale(nd.b!) });
  return { ...next, root: scale(u.root) };
}

/* ------------------------------------------------------------------ */
/* Fronts, boards and the quotation                                    */
/* ------------------------------------------------------------------ */

export interface FrontPanel {
  leafId: string;
  kind: 'door' | 'drawer' | 'flap';
  /** Front rectangle on the unit's face (full overlay), mm. */
  rect: Rect;
  /** Door hinge side. */
  hinge?: 'left' | 'right';
}

/** The shutters and drawer fronts: each covers its space and half of the boards round it, 3 mm smaller for the gaps. */
export function frontPanels(u: DrawnUnit): FrontPanel[] {
  const out: FrontPanel[] = [];
  for (const l of walk(u).leaves) {
    const f = l.node.front ?? 'open';
    if (f === 'open' || f === 'rod') continue;
    const r = { x: l.rect.x - BOARD / 2 + GAP / 2, y: l.rect.y - BOARD / 2 + GAP / 2, w: l.rect.w + BOARD - GAP, h: l.rect.h + BOARD - GAP };
    if (f === 'doors') {
      const w = (r.w - GAP) / 2;
      out.push({ leafId: l.node.id, kind: 'door', rect: { ...r, w }, hinge: 'left' });
      out.push({ leafId: l.node.id, kind: 'door', rect: { ...r, x: r.x + w + GAP, w }, hinge: 'right' });
    } else if (f === 'drawer') out.push({ leafId: l.node.id, kind: 'drawer', rect: r });
    else if (f === 'flap') out.push({ leafId: l.node.id, kind: 'flap', rect: r });
    else out.push({ leafId: l.node.id, kind: 'door', rect: r, hinge: f === 'door-left' ? 'left' : 'right' });
  }
  return out;
}

export function drawnCutList(u: DrawnUnit): CutPart[] {
  const parts: CutPart[] = [];
  const unit = 'U1';
  const unitName = u.name || KIND_PRESETS[u.kind].label;
  const add = (board: string, kind: CutPart['kind'], thickness: number, name: string, a: number, b: number, qty: number, edges: string) => {
    const [L, W] = a >= b ? [Math.round(a), Math.round(b)] : [Math.round(b), Math.round(a)];
    if (!(L > 0 && W > 0 && qty > 0)) return;
    // A board bigger than one 8' x 4' sheet is cut in equal pieces that fit and joined (behind a divider for a back).
    const nL = Math.ceil(L / 2420);
    const nW = W > 1200 ? Math.ceil(W / 1200) : 1;
    const pieces = nL * nW;
    if (pieces === 1) parts.push({ board, kind, thickness, unit, unitName, name, length: L, width: W, qty, edges });
    else parts.push({ board, kind, thickness, unit, unitName, name: `${name} (in ${pieces} pieces, joined)`, length: Math.ceil(L / nL) + (nL > 1 ? 10 : 0), width: Math.ceil(W / nW) + (nW > 1 ? 10 : 0), qty: qty * pieces, edges });
  };
  const carcass = 'Carcass 18 mm ply';
  const D = u.depth;
  add(carcass, 'carcass', BOARD, 'Side', u.height, D, 2, 'L1');
  add(carcass, 'carcass', BOARD, 'Top', u.width - 2 * BOARD, D, 1, 'L1');
  add(carcass, 'carcass', BOARD, 'Bottom', u.width - 2 * BOARD, D, 1, 'L1');
  if (u.plinth > 0) add(carcass, 'carcass', BOARD, 'Plinth (kickboard)', u.width - 2 * BOARD, u.plinth, 1, 'L1');
  add('Back 8 mm ply', 'back', BACK, 'Back', u.width - 2 * BOARD + 10, u.height - u.plinth - 2 * BOARD + 10, 1, '');
  const { lines, leaves } = walk(u);
  for (const l of lines) {
    if (l.node.split === 'h') add(carcass, 'carcass', BOARD, 'Shelf', l.rect.w, D - 30, 1, 'L1');
    else add(carcass, 'carcass', BOARD, 'Divider', l.rect.h, D - 10, 1, 'L1');
  }
  for (const f of frontPanels(u)) add('Shutter 18 mm', 'shutter', BOARD, f.kind === 'drawer' ? 'Drawer front' : f.kind === 'flap' ? 'Flap' : 'Door', f.rect.w, f.rect.h, 1, 'L1 L2 W1 W2');
  // Drawer boxes in 12 mm board (sides, front, back) and an 8 mm bottom, for channels 25 mm a side.
  for (const l of leaves) {
    if (l.node.front !== 'drawer') continue;
    const h = Math.max(60, Math.min(250, l.rect.h - 40));
    const w = l.rect.w - 50;
    const d = Math.min(D - 60, 550);
    add('Drawer box 12 mm ply', 'carcass', 12, 'Drawer side', d, h, 2, 'W1');
    add('Drawer box 12 mm ply', 'carcass', 12, 'Drawer front and back', w - 24, h, 2, 'W1');
    add('Back 8 mm ply', 'back', BACK, 'Drawer bottom', w, d, 1, '');
  }
  // Merge equal lines.
  const merged: CutPart[] = [];
  for (const p of parts) {
    const same = merged.find((m) => m.board === p.board && m.name === p.name && m.length === p.length && m.width === p.width && m.edges === p.edges);
    if (same) same.qty += p.qty;
    else merged.push({ ...p });
  }
  return merged;
}

export function drawnBought(u: DrawnUnit): { name: string; qty: string }[] {
  const fronts = frontPanels(u);
  const doors = fronts.filter((f) => f.kind === 'door');
  const hinges = doors.reduce((a, d) => a + (d.rect.h > 1500 ? 4 : d.rect.h > 900 ? 3 : 2), 0) + fronts.filter((f) => f.kind === 'flap').length * 2;
  const drawers = fronts.filter((f) => f.kind === 'drawer').length;
  const rods = walk(u).leaves.filter((l) => hasRod(l.node));
  const out: { name: string; qty: string }[] = [];
  if (hinges) out.push({ name: 'Soft-close hinges', qty: `${hinges} nos` });
  if (fronts.filter((f) => f.kind === 'flap').length) out.push({ name: 'Lift-up flap stays', qty: `${fronts.filter((f) => f.kind === 'flap').length} sets` });
  if (drawers) out.push({ name: 'Drawer channels (telescopic, soft-close)', qty: `${drawers} pairs` });
  if (fronts.length) out.push({ name: 'Handles', qty: `${fronts.length} nos` });
  for (const r of rods) out.push({ name: `Wardrobe rod with brackets, ${Math.round(r.rect.w)} mm`, qty: '1 no' });
  const edge = drawnCutList(u).reduce((a, p) => a + p.qty * p.edges.split(' ').filter(Boolean).reduce((s, e) => s + (e.startsWith('L') ? p.length : p.width), 0), 0);
  out.push({ name: 'Edge band tape (with 10% extra)', qty: `${Math.ceil((edge * 1.1) / 1000)} m` });
  return out;
}

const ft = (mm: number) => Math.round((mm / 304.8) * 100) / 100;

/** One quotation line for the unit: its size and what it has, priced by the front area (rate left blank). */
export function drawnQuoteItem(u: DrawnUnit, room = ''): import('../journey/types').QuoteItem {
  const fronts = frontPanels(u);
  const leaves = walk(u).leaves;
  const count = (k: FrontKind) => leaves.filter((l) => l.node.front === k).length;
  const bits = [
    fronts.filter((f) => f.kind === 'door').length && `${fronts.filter((f) => f.kind === 'door').length} doors`,
    count('drawer') && `${count('drawer')} drawers`,
    count('flap') && `${count('flap')} flaps`,
    leaves.filter((l) => hasRod(l.node)).length && `${leaves.filter((l) => hasRod(l.node)).length} hanging rods`,
    count('open') && `${count('open')} open shelves`,
  ].filter(Boolean);
  return {
    room: room || KIND_PRESETS[u.kind].label,
    name: u.name || KIND_PRESETS[u.kind].label,
    description: `${u.name || KIND_PRESETS[u.kind].label}, ${bits.join(', ') || 'open unit'}`,
    size: `${u.width} x ${u.height} x ${u.depth} mm`,
    material: '18 mm ply carcass, 8 mm back',
    hardware: 'Soft-close hinges and channels',
    finish: 'Laminate',
    scope: 'Supply and installation',
    length: ft(u.width),
    width: ft(u.depth),
    height: ft(u.height),
    quantity: Math.round(ft(u.width) * ft(u.height) * 100) / 100,
    unit: 'sqft',
    rate: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Saved units (this device)                                           */
/* ------------------------------------------------------------------ */

const KEY = 'cubik.drawnUnits';
export function loadUnits(): DrawnUnit[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as DrawnUnit[]) : [];
  } catch {
    return [];
  }
}
export function saveUnit(u: DrawnUnit) {
  const list = loadUnits().filter((x) => x.id !== u.id);
  list.unshift({ ...u, updatedAt: new Date().toISOString() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
}
export function deleteUnit(id: string) {
  localStorage.setItem(KEY, JSON.stringify(loadUnits().filter((x) => x.id !== id)));
}
