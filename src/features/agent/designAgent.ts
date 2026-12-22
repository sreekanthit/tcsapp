/**
 * DESIGN AGENT: from the client, the room type, its size (feet), the door and windows, a style,
 * colours, a budget and special needs, it
 *  1. lays the units and furniture out on a 2D top view with sizes and positions, and warns
 *     when something does not fit or the walking space is too narrow,
 *  2. lists every unit with its size, material and finish,
 *  3. lists the materials and hardware with quantities (rates left blank for the quotation),
 *  4. writes a 3D render prompt for an image tool, and
 *  5. writes a short client summary in English and Tenglish (no price).
 *
 * It is a built-in rule engine (the way interior designers place furniture: walls without the
 * door or window first, walking space in front of every unit). It needs no AI key and costs
 * nothing to run. When a detail is missing, or the room is too small for what was asked, it
 * returns questions instead of guessing.
 *
 * All sizes inside are inches. The plan's x runs along the top wall (left to right), y runs
 * from the top wall down (top to bottom).
 */
import type { QuoteItem } from '../journey/types';
import { inchesText } from '../../utils/format';

export type AgentRoom = 'kitchen' | 'living' | 'master-bedroom' | 'bedroom' | 'kids-bedroom' | 'pooja' | 'tv-unit' | 'wardrobe' | 'dining' | 'study';
export type AgentStyle = 'modern' | 'traditional' | 'contemporary' | 'minimal' | 'scandinavian' | 'luxury' | 'industrial';
export type Wall = 'top' | 'right' | 'bottom' | 'left';
export type Budget = 'budget' | 'medium' | 'premium';
export type BedSize = 'single' | 'double' | 'queen' | 'king' | 'bunk';
export type Seating = '3' | '3+2' | '3+1+1' | 'L';
export type Spot = 'start' | 'center' | 'end';
export type Need = 'extra-storage' | 'pooja-space' | 'study-table' | 'vastu';

export interface AgentWindow {
  wall: Wall;
  pos: Spot;
  /** Feet. */
  width?: number;
}

export interface AgentInput {
  clientName?: string;
  projectName?: string;
  room?: AgentRoom;
  /** Feet. Length runs along the top wall of the plan, width along the left wall. */
  length?: number;
  width?: number;
  /** Ceiling height, feet. Optional: a standard height is used (and said) when it is not known. */
  ceiling?: number;
  style?: AgentStyle;
  /** Free text, e.g. "sage green + white". */
  colours?: string;
  budget?: Budget;
  /** Undefined = not answered yet; an empty list = nothing special. */
  needs?: Need[];
  /** Anything else the client asked for, in words (shown in the notes and the prompt). */
  needsNote?: string;
  doorWall?: Wall;
  /** Where the door is along its wall. */
  doorPos?: Spot;
  /** Door width, feet. */
  doorWidth?: number;
  /** Undefined = not answered yet; an empty list = no window. */
  windows?: AgentWindow[];
  falseCeiling?: boolean;
  bed?: BedSize;
  wardrobe?: boolean;
  seating?: Seating;
  tvWall?: Wall;
  wardrobeWall?: Wall;
  seats?: 4 | 6 | 8;
  /** Only asked when vastu is one of the needs. */
  northWall?: Wall;
  /** Unit sizes changed by hand, by unit key: [width, depth, height] in inches. */
  sizes?: Record<string, [number, number, number]>;
}

export interface AgentQuestion {
  key: keyof AgentInput;
  text: string;
  /** Quick answers (value written into the input when picked). */
  options?: { label: string; value: unknown }[];
}

export interface PlacedItem {
  /** Stable name of the unit, used to change its size by hand. */
  key: string;
  label: string;
  /** Plan rectangle, inches. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Size as built: width x depth x height, inches. */
  size: [number, number, number];
  kind: 'storage' | 'bed' | 'seating' | 'table' | 'appliance' | 'counter';
  /** Wall it stands against, if any. */
  wall?: Wall;
  /** Distance from the nearer corner along its wall, inches, and which corner. */
  offset?: { from: string; inches: number };
  note?: string;
  /** Walking space it needs in front, inches. */
  clear: number;
  /** Full-height unit (kept away from windows). */
  tall?: boolean;
  /** Not made by us (fridge, the client's sofa): drawn, but not in the quotation. */
  byClient?: boolean;
  /** Places along a kitchen run (sink, hob), inches from the run's start. */
  marks?: { label: string; at: number; len: number }[];
  /** Wall cabinets above a kitchen run. */
  wallCabinets?: boolean;
  material: string;
  finish: string;
}

export interface MaterialLine {
  name: string;
  spec: string;
  qty: number;
  unit: string;
}

export interface AgentWarning {
  text: string;
  /** A one-tap fix: set this unit to this size. */
  fix?: { key: string; size: [number, number, number]; label: string };
}

type Opening = { wall: Wall; from: number; width: number };

export interface AgentResult {
  ok: true;
  input: AgentInput & Required<Pick<AgentInput, 'room' | 'length' | 'width' | 'style' | 'colours' | 'budget' | 'needs'>> & { ceiling: number };
  L: number;
  W: number;
  door: Opening;
  windows: Opening[];
  items: PlacedItem[];
  notes: string[];
  warnings: AgentWarning[];
  prompt: string;
  negativePrompt: string;
  materials: MaterialLine[];
  quoteItems: QuoteItem[];
  materialQuoteItems: QuoteItem[];
  summary: { english: string; tenglish: string };
}

export type AgentAnswer = AgentResult | { ok: false; questions: AgentQuestion[] };

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */

export const ROOM_LABELS: Record<AgentRoom, string> = {
  kitchen: 'Kitchen',
  living: 'Hall / living room',
  'master-bedroom': 'Master bedroom',
  bedroom: 'Bedroom',
  'kids-bedroom': "Kids' bedroom",
  pooja: 'Pooja room',
  'tv-unit': 'TV unit wall',
  wardrobe: 'Wardrobe',
  dining: 'Dining',
  study: 'Study / home office',
};

export const STYLE_INFO: Record<AgentStyle, { label: string; accents: string; materials: string; mood: string }> = {
  modern: { label: 'Modern', accents: 'matte black profiles and warm wood', materials: 'matte laminates, handleless profile shutters, fluted glass', mood: 'clean lines, flat shutters, layered warm lighting' },
  traditional: { label: 'Traditional', accents: 'teak wood and antique brass', materials: 'wood-grain laminate or veneer, moulded shutters, brass handles, jaali details', mood: 'rich wood, carved jaali, warm brass lamps' },
  contemporary: { label: 'Contemporary', accents: 'light oak and brass', materials: 'suede laminates, oak finish, fabric panels, brass trims', mood: 'soft curves, panelled walls, cove lighting' },
  minimal: { label: 'Minimal', accents: 'pale wood', materials: 'super-matte laminate, hidden handles', mood: 'clutter-free, flat shutters, lots of daylight' },
  scandinavian: { label: 'Scandinavian', accents: 'light oak, cane and linen', materials: 'light oak laminate, white matte, cane details', mood: 'airy, natural textures, cosy warm light' },
  luxury: { label: 'Luxury', accents: 'champagne gold and marble', materials: 'high-gloss acrylic or PU, marble-look panels, gold profiles', mood: 'statement lighting, marble textures, mirror and gold accents' },
  industrial: { label: 'Industrial', accents: 'black metal and dark oak', materials: 'concrete-look laminate, black metal frames, dark oak', mood: 'raw textures, metal frames, Edison lights' },
};

export const BUDGET_INFO: Record<Budget, { label: string; board: string; shutter: string; hardware: string; counter: string }> = {
  budget: { label: 'Budget', board: '18 mm BWR plywood', shutter: '1 mm laminate', hardware: 'soft-close hinges and channels (Ebco or equal)', counter: 'Black granite' },
  medium: { label: 'Medium', board: '18 mm BWR plywood', shutter: '1 mm designer laminate', hardware: 'soft-close hinges and channels (Hettich or equal)', counter: 'Granite / quartz' },
  premium: { label: 'Premium', board: '18 mm BWP plywood', shutter: 'Acrylic or PU finish', hardware: 'soft-close hinges and channels (Blum or equal)', counter: 'Quartz' },
};

export const NEED_LABELS: Record<Need, string> = {
  'extra-storage': 'Extra storage',
  'pooja-space': 'Pooja space',
  'study-table': 'Study table',
  vastu: 'Vastu',
};

export const WALL_LABELS: Record<Wall, string> = { top: 'top wall', right: 'right wall', bottom: 'bottom wall', left: 'left wall' };
const BED_SIZES: Record<BedSize, [number, number, string]> = {
  single: [36, 75, 'Single bed'],
  double: [48, 75, 'Double bed'],
  queen: [60, 78, 'Queen bed'],
  king: [72, 78, 'King bed'],
  bunk: [36, 75, 'Bunk bed'],
};
/** Used when the ceiling height is not known (most Hyderabad flats). */
export const STANDARD_CEILING = 10;
const ft = (inches: number) => inchesText(inches);
const sqft = (a: number, b: number) => Math.round(((a * b) / 144) * 10) / 10;
const horiz = (w: Wall) => w === 'top' || w === 'bottom';
const bedroomRooms: AgentRoom[] = ['master-bedroom', 'bedroom', 'kids-bedroom'];

/** Names of the two ends of a wall, for door and window positions. */
export function spotLabels(w: Wall): Record<Spot, string> {
  return horiz(w) ? { start: 'Left end', center: 'Middle', end: 'Right end' } : { start: 'Top end', center: 'Middle', end: 'Bottom end' };
}

/* ------------------------------------------------------------------ */
/* Questions: what must be known before a plan can be drawn            */
/* ------------------------------------------------------------------ */

function wallOptions(i: AgentInput, skip: Wall[] = []) {
  return (['top', 'right', 'bottom', 'left'] as Wall[])
    .filter((w) => !skip.includes(w))
    .map((w) => {
      const len = horiz(w) ? i.length : i.width;
      return { label: `${WALL_LABELS[w].replace(' wall', '')}${len ? ` (${ft(len * 12)})` : ''}`, value: w };
    });
}
const yesNo = [{ label: 'Yes', value: true }, { label: 'No', value: false }];

export function missingQuestions(i: AgentInput): AgentQuestion[] {
  const q: AgentQuestion[] = [];
  if (!i.clientName?.trim()) q.push({ key: 'clientName', text: "What is the client's name?" });
  if (!i.projectName?.trim()) q.push({ key: 'projectName', text: 'What should I call this project (for example "Kondapur flat, kitchen")?' });
  if (!i.room) q.push({ key: 'room', text: 'Which room is it?', options: (Object.keys(ROOM_LABELS) as AgentRoom[]).map((r) => ({ label: ROOM_LABELS[r], value: r })) });
  if (!i.length || i.length < 4 || i.length > 40) q.push({ key: 'length', text: 'How long is the room along the top wall of the plan, in feet (4 to 40)?' });
  if (!i.width || i.width < 4 || i.width > 40) q.push({ key: 'width', text: 'How wide is the room along the left wall of the plan, in feet (4 to 40)?' });
  if (i.ceiling !== undefined && (i.ceiling < 7.5 || i.ceiling > 16)) q.push({ key: 'ceiling', text: 'The ceiling height looks wrong. What is it, in feet (7.5 to 16)?' });
  if (!i.style) q.push({ key: 'style', text: 'Which style do you want?', options: (Object.keys(STYLE_INFO) as AgentStyle[]).map((s) => ({ label: STYLE_INFO[s].label, value: s })) });
  if (!i.colours?.trim()) q.push({ key: 'colours', text: 'Which colours does the client like?', options: ['White + wood', 'Grey + walnut', 'Sage green + white', 'Navy blue + white', 'Beige + oak'].map((c) => ({ label: c, value: c })) });
  if (!i.budget) q.push({ key: 'budget', text: 'What is the budget range?', options: (Object.keys(BUDGET_INFO) as Budget[]).map((b) => ({ label: BUDGET_INFO[b].label, value: b })) });
  if (i.needs === undefined) q.push({ key: 'needs', text: 'Any special needs?', options: [{ label: 'Nothing special', value: [] }, ...(Object.keys(NEED_LABELS) as Need[]).map((n) => ({ label: NEED_LABELS[n], value: [n] }))] });
  if (!i.doorWall) q.push({ key: 'doorWall', text: 'Which wall is the door on?', options: wallOptions(i) });
  else if (!i.doorPos) q.push({ key: 'doorPos', text: `Where is the door on the ${WALL_LABELS[i.doorWall]}?`, options: (Object.entries(spotLabels(i.doorWall)) as [Spot, string][]).map(([v, label]) => ({ label, value: v })) });
  if (!i.doorWidth) q.push({ key: 'doorWidth', text: 'How wide is the door opening?', options: [2.5, 3, 3.5, 4].map((v) => ({ label: ft(v * 12), value: v })) });
  if (i.windows === undefined) q.push({ key: 'windows', text: 'Which wall has a window? (pick the nearest; you can add more in the form)', options: [...wallOptions(i).map((o) => ({ label: `${o.label}, middle`, value: [{ wall: o.value, pos: 'center' }] })), { label: 'No window', value: [] }] });
  else if (i.windows.some((w) => !w.width)) q.push({ key: 'windows', text: 'About how wide is the window?', options: [2, 3, 4, 5, 6].map((v) => ({ label: ft(v * 12), value: (i.windows ?? []).map((w) => ({ ...w, width: w.width ?? v })) })) });
  const room = i.room;
  if (room && room !== 'kitchen' && room !== 'pooja' && room !== 'tv-unit' && room !== 'wardrobe' && i.falseCeiling === undefined) q.push({ key: 'falseCeiling', text: 'Do you want a false ceiling with cove lights?', options: yesNo });
  if (room && bedroomRooms.includes(room) && !i.bed) q.push({ key: 'bed', text: 'Which bed size?', options: (room === 'kids-bedroom' ? ['single', 'bunk', 'double'] : ['queen', 'king', 'double']).map((b) => ({ label: BED_SIZES[b as BedSize][2], value: b })) });
  if (room && bedroomRooms.includes(room) && i.wardrobe === undefined) q.push({ key: 'wardrobe', text: 'Do you need a wardrobe in this room?', options: yesNo });
  if (room === 'living' && !i.seating) q.push({ key: 'seating', text: 'What seating do you want?', options: [{ label: '3 seater', value: '3' }, { label: '3 + 2', value: '3+2' }, { label: '3 + 1 + 1', value: '3+1+1' }, { label: 'L-shape', value: 'L' }] });
  if ((room === 'living' || room === 'tv-unit') && !i.tvWall) q.push({ key: 'tvWall', text: 'Which wall should the TV go on?', options: wallOptions(i, i.doorWall ? [i.doorWall] : []) });
  if (room === 'wardrobe' && !i.wardrobeWall) q.push({ key: 'wardrobeWall', text: 'Which wall should the wardrobe go on?', options: wallOptions(i, i.doorWall ? [i.doorWall] : []) });
  if (room === 'dining' && !i.seats) q.push({ key: 'seats', text: 'How many seats at the dining table?', options: [4, 6, 8].map((n) => ({ label: `${n} seats`, value: n })) });
  if (i.needs?.includes('vastu') && !i.northWall) q.push({ key: 'northWall', text: 'For vastu: which wall faces north?', options: wallOptions(i) });
  // Openings must fit on their walls.
  if (i.doorWall && i.doorWidth && i.length && i.width) {
    const len = (horiz(i.doorWall) ? i.length : i.width) * 12;
    if (i.doorWidth * 12 > len - 4) q.push({ key: 'doorWidth', text: `A ${ft(i.doorWidth * 12)} door does not fit on a ${ft(len)} wall. How wide is the door?` });
  }
  if ((room === 'living' || room === 'tv-unit') && i.tvWall && i.doorWall && i.tvWall === i.doorWall) q.push({ key: 'tvWall', text: 'The TV wall is also the door wall. Which other wall can take the TV?', options: wallOptions(i, [i.doorWall]) });
  if (room === 'wardrobe' && i.wardrobeWall && i.doorWall && i.wardrobeWall === i.doorWall && i.length && i.width && (horiz(i.doorWall) ? i.length : i.width) < 8) q.push({ key: 'wardrobeWall', text: 'The wardrobe wall also has the door and is too short for both. Which other wall can take it?', options: wallOptions(i, [i.doorWall]) });
  return q;
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

interface Rect { x: number; y: number; w: number; h: number }
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const opposite: Record<Wall, Wall> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const clockwise: Record<Wall, Wall> = { top: 'right', right: 'bottom', bottom: 'left', left: 'top' };

type ItemSpec = Omit<PlacedItem, 'key' | 'x' | 'y' | 'w' | 'h' | 'material' | 'finish' | 'clear'> & { key?: string; clear?: number };

class Planner {
  items: PlacedItem[] = [];
  zones: { rect: Rect; owner: string }[] = [];
  blocked: Rect[] = [];
  constructor(public L: number, public W: number, public door: Opening, public windowsOn: Opening[], swingIn = true) {
    // Door leaf swing and the walk-in space (just the doorway when the door opens outward).
    const sw = door.width + 6;
    this.blocked.push(this.body(door.wall, door.from - 3, sw, swingIn ? sw : 12));
  }
  len(w: Wall) {
    return horiz(w) ? this.L : this.W;
  }
  body(w: Wall, s: number, len: number, depth: number): Rect {
    if (w === 'top') return { x: s, y: 0, w: len, h: depth };
    if (w === 'bottom') return { x: s, y: this.W - depth, w: len, h: depth };
    if (w === 'left') return { x: 0, y: s, w: depth, h: len };
    return { x: this.L - depth, y: s, w: depth, h: len };
  }
  front(w: Wall, s: number, len: number, depth: number, clear: number): Rect {
    if (w === 'top') return { x: s, y: depth, w: len, h: clear };
    if (w === 'bottom') return { x: s, y: this.W - depth - clear, w: len, h: clear };
    if (w === 'left') return { x: depth, y: s, w: clear, h: len };
    return { x: this.L - depth - clear, y: s, w: clear, h: len };
  }
  inside(r: Rect) {
    return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= this.L + 0.5 && r.y + r.h <= this.W + 0.5;
  }
  free(r: Rect, zone?: Rect, ignoreZones = false) {
    if (!this.inside(r)) return false;
    if (this.blocked.some((b) => hit(b, r))) return false;
    if (this.items.some((it) => hit(it, r))) return false;
    if (!ignoreZones && this.zones.some((z) => hit(z.rect, r))) return false;
    if (zone) {
      if (!this.inside(zone)) return false;
      if (this.items.some((it) => hit(it, zone))) return false;
    }
    return true;
  }
  underWindow(w: Wall, s: number, len: number) {
    return this.windowsOn.some((win) => win.wall === w && s < win.from + win.width && win.from < s + len);
  }
  /** Best start along a wall for a unit, or null. */
  along(w: Wall, len: number, depth: number, o: { clear: number; tall?: boolean; prefer?: 'center' | 'corner' | 'window' | number; ignoreZones?: boolean }): number | null {
    const wl = this.len(w);
    let best: number | null = null;
    let bestScore = Infinity;
    for (let s = 0; s + len <= wl + 0.01; s += 1) {
      if (o.tall && this.underWindow(w, s, len)) continue;
      const r = this.body(w, s, len, depth);
      if (!this.free(r, o.clear ? this.front(w, s, len, depth, o.clear) : undefined, o.ignoreZones)) continue;
      let score = Math.abs(s + len / 2 - wl / 2);
      if (o.prefer === 'corner') score = Math.min(s, wl - (s + len));
      if (o.prefer === 'window') {
        const win = this.windowsOn.find((x) => x.wall === w);
        score = win ? Math.abs(s + len / 2 - (win.from + win.width / 2)) : score + 1000;
      }
      if (typeof o.prefer === 'number') score = Math.abs(s - o.prefer);
      if (score < bestScore - 0.01) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }
  keyFor(label: string) {
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    let key = base;
    for (let n = 2; this.items.some((it) => it.key === key); n++) key = `${base}-${n}`;
    return key;
  }
  offsetOf(wall: Wall, r: Rect): PlacedItem['offset'] {
    const wl = this.len(wall);
    const s = horiz(wall) ? r.x : r.y;
    const e = s + (horiz(wall) ? r.w : r.h);
    const startName = horiz(wall) ? 'left wall' : 'top wall';
    const endName = horiz(wall) ? 'right wall' : 'bottom wall';
    return s <= wl - e ? { from: startName, inches: Math.round(s) } : { from: endName, inches: Math.round(wl - e) };
  }
  put(it: ItemSpec, r: Rect, withZone = true): PlacedItem {
    const placed: PlacedItem = { material: '', finish: '', clear: 0, ...it, key: it.key ?? this.keyFor(it.label), ...r };
    if (it.wall) placed.offset = this.offsetOf(it.wall, r);
    this.items.push(placed);
    if (withZone && it.wall && placed.clear) {
      const s = horiz(it.wall) ? r.x : r.y;
      this.zones.push({ rect: this.front(it.wall, s, it.size[0], horiz(it.wall) ? r.h : r.w, placed.clear), owner: placed.key });
    }
    return placed;
  }
  /** Put a unit against a wall: the first wall in `walls` that has room. */
  onWall(it: ItemSpec, walls: Wall[], depth: number, o: { tall?: boolean; prefer?: 'center' | 'corner' | 'window' } = {}): PlacedItem | null {
    const len = it.size[0];
    const clear = it.clear ?? 0;
    for (const w of walls) {
      const s = this.along(w, len, depth, { clear, tall: o.tall, prefer: o.prefer });
      if (s === null) continue;
      return this.put({ ...it, wall: w, clear, tall: o.tall }, this.body(w, s, len, depth));
    }
    return null;
  }
  /** Walls ordered by preference: no door first, then no window, then longest. */
  wallOrder(avoid: Wall[] = []): Wall[] {
    const all: Wall[] = ['top', 'right', 'bottom', 'left'];
    return all
      .filter((w) => !avoid.includes(w))
      .sort((a, b) => {
        const s = (w: Wall) => (w === this.door.wall ? 100 : 0) + (this.windowsOn.some((x) => x.wall === w) ? 10 : 0) - this.len(w) / 100;
        return s(a) - s(b);
      });
  }
}

/** Compass direction of each wall, from the north wall. */
function compass(north: Wall): Record<Wall, string> {
  const east = clockwise[north];
  const south = opposite[north];
  const west = opposite[east];
  return { [north]: 'north', [east]: 'east', [south]: 'south', [west]: 'west' } as Record<Wall, string>;
}
function wallFacing(north: Wall, dir: 'north' | 'east' | 'south' | 'west'): Wall {
  const c = compass(north);
  return (Object.keys(c) as Wall[]).find((w) => c[w] === dir)!;
}

/* ------------------------------------------------------------------ */
/* Layout per room type                                                */
/* ------------------------------------------------------------------ */

type Ctx = { p: Planner; i: AgentResult['input']; q: AgentQuestion[]; notes: string[] };

function addPoojaSpace(c: Ctx) {
  const { p, i } = c;
  const prefer = i.northWall ? [wallFacing(i.northWall, 'east'), wallFacing(i.northWall, 'north')] : [];
  const walls = [...prefer, ...p.wallOrder(prefer)];
  const it = p.onWall({ label: 'Pooja unit (wall mounted)', size: [24, 15, 36], kind: 'storage', clear: 30, note: 'Back-lit jaali, small drawer for pooja items' }, walls, 15);
  if (!it) c.notes.push('Pooja space left out: no free wall of 2 ft with walking space in front.');
}

function addStudyTable(c: Ctx) {
  const { p } = c;
  const win = p.windowsOn[0]?.wall;
  const walls = win ? [win, ...p.wallOrder([win])] : p.wallOrder();
  const it = p.onWall({ label: 'Study table', size: [48, 24, 30], kind: 'table', clear: 30, note: 'Drawer and shelf above' }, walls, 24, { prefer: 'window' });
  if (!it) c.notes.push('Study table left out: no 4 ft wall left with space for a chair.');
}

function planBedroom(c: Ctx) {
  const { p, i, q, notes } = c;
  const [bw, bl, bedLabel] = BED_SIZES[i.bed!];
  const kids = i.room === 'kids-bedroom';
  const st = 18; // side table
  // Headboard wall: south for vastu, else opposite the door, else the best other wall.
  const first = i.northWall ? wallFacing(i.northWall, 'south') : opposite[p.door.wall];
  const order = [first, ...p.wallOrder([first])];
  let placed = false;
  for (const withTables of [true, false]) {
    for (const w of order) {
      const unit = bw + (withTables ? (kids ? st : 2 * st) : 0);
      const s = p.along(w, unit, bl, { clear: 24, prefer: kids ? 'corner' : 'center' });
      if (s === null) continue;
      const side = withTables && !kids ? st : 0;
      p.put({ label: `${bedLabel} with storage`, key: 'bed', size: [bw, bl, 18], kind: 'bed', wall: w, clear: 24, note: i.bed === 'bunk' ? 'Bunk bed, ladder at the foot end' : 'Hydraulic storage box' }, p.body(w, s + side, bw, bl));
      if (withTables) {
        if (!kids) p.put({ label: 'Side table', size: [st, st, 22], kind: 'table', wall: w }, p.body(w, s, st, st));
        p.put({ label: 'Side table', size: [st, st, 22], kind: 'table', wall: w }, p.body(w, s + side + bw, st, st));
      } else notes.push('Side tables left out: there is not enough wall beside the bed.');
      if (i.northWall && w !== first) notes.push(`For vastu the bed head is best on the south wall (${WALL_LABELS[first]}), but that wall has no room for the bed, so it is on the ${WALL_LABELS[w]}.`);
      placed = true;
      break;
    }
    if (placed) break;
  }
  if (!placed) {
    const smaller = (['king', 'queen', 'double', 'single'] as BedSize[]).filter((b) => BED_SIZES[b][0] < bw);
    q.push({ key: 'bed', text: `A ${bedLabel.toLowerCase()} does not fit with walking space in a ${ft(p.L)} x ${ft(p.W)} room. Which smaller bed should I use?`, options: smaller.map((b) => ({ label: BED_SIZES[b][2], value: b })) });
    return;
  }
  if (i.wardrobe) {
    let done = false;
    const extra = i.needs.includes('extra-storage');
    // 8 ft is plenty for a bedroom (6 ft in a kids' room, 10 ft for extra storage).
    for (let len = Math.min(kids ? 72 : extra ? 120 : 96, Math.max(p.L, p.W)); len >= 48 && !done; len -= 6) {
      const h = Math.min(84, i.ceiling * 12 - 24);
      done = !!p.onWall({ label: 'Wardrobe', key: 'wardrobe', size: [len, 24, h], kind: 'storage', clear: 36, note: `${Math.ceil(len / 18)} shutters, loft above` }, p.wallOrder(), 24, { tall: true, prefer: 'corner' });
    }
    if (!done) q.push({ key: 'wardrobe', text: 'No wall has 4 ft free (away from the door and windows) for a wardrobe with 3 ft in front. Shall I leave the wardrobe out?', options: [{ label: 'Leave it out', value: false }] });
  }
  if (i.needs.includes('study-table') || kids) addStudyTable(c);
  if (i.room === 'master-bedroom') p.onWall({ label: 'Dresser with mirror', size: [36, 18, 30], kind: 'storage', clear: 30 }, p.wallOrder(), 18, { prefer: 'corner' });
  if (kids || i.needs.includes('extra-storage')) p.onWall({ label: 'Book shelf', size: [30, 12, 72], kind: 'storage', clear: 24 }, p.wallOrder(), 12, { tall: true, prefer: 'corner' });
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
}

function placeTvUnit(c: Ctx, tvLen: number) {
  const { p, i, q } = c;
  const tv = i.tvWall!;
  const sTv = p.along(tv, tvLen, 16, { clear: 36, tall: true });
  if (sTv === null) {
    q.push({ key: 'tvWall', text: `The ${WALL_LABELS[tv]} has no free stretch of ${ft(tvLen)} for a TV unit (door or window in the way). Which wall should the TV go on?`, options: wallOptions(i, [tv]) });
    return null;
  }
  return p.put({ label: 'TV unit with back panel', key: 'tv-unit', size: [tvLen, 16, 84], kind: 'storage', wall: tv, clear: 36, tall: true, note: 'Floating console, panel for a 55" TV' }, p.body(tv, sTv, tvLen, 16));
}

function sofaFacing(c: Ctx, sofaLen: number, label: string, byClient: boolean): PlacedItem | null {
  const { p, i } = c;
  const tv = i.tvWall!;
  const seatWall = opposite[tv];
  const s = p.along(seatWall, sofaLen, 36, { clear: 18 });
  if (s !== null) return p.put({ label, key: 'sofa', size: [sofaLen, 36, 32], kind: 'seating', wall: seatWall, clear: 18, byClient }, p.body(seatWall, s, sofaLen, 36));
  // Free-standing sofa facing the TV, up to 9 ft away.
  const dist = Math.min(108, (horiz(tv) ? p.W : p.L) - 16 - 36 - 24);
  if (dist < 60) return null;
  const r: Rect = tv === 'top' ? { x: (p.L - sofaLen) / 2, y: 16 + dist, w: sofaLen, h: 36 } : tv === 'bottom' ? { x: (p.L - sofaLen) / 2, y: p.W - 16 - dist - 36, w: sofaLen, h: 36 } : tv === 'left' ? { x: 16 + dist, y: (p.W - sofaLen) / 2, w: 36, h: sofaLen } : { x: p.L - 16 - dist - 36, y: (p.W - sofaLen) / 2, w: 36, h: sofaLen };
  if (!p.free(r)) return null;
  return p.put({ label, key: 'sofa', size: [sofaLen, 36, 32], kind: 'seating', clear: 24, byClient, note: 'Stands free, walkway behind it' }, r);
}

function planLiving(c: Ctx) {
  const { p, i, q, notes } = c;
  const tv = i.tvWall!;
  if (!placeTvUnit(c, Math.min(96, p.len(tv) - 24))) return;
  const seatWall = opposite[tv];
  const sofaLen = i.seating === 'L' ? 96 : 84;
  const sofa = sofaFacing(c, sofaLen, i.seating === 'L' ? 'L-shape sofa' : '3 seater sofa', false);
  if (!sofa) {
    q.push({ key: 'seating', text: `A ${ft(sofaLen)} sofa does not fit facing the TV in this room. Shall I use a smaller seating set?`, options: [{ label: '3 seater', value: '3' }] });
    return;
  }
  if (i.seating === 'L') {
    const ch: Rect = horiz(seatWall) ? { x: sofa.x, y: seatWall === 'top' ? sofa.y + 36 : sofa.y - 30, w: 36, h: 30 } : { x: seatWall === 'left' ? sofa.x + 36 : sofa.x - 30, y: sofa.y, w: 30, h: 36 };
    if (p.free(ch)) p.put({ label: 'Chaise end of L-sofa', size: [36, 30, 32], kind: 'seating' }, ch);
  }
  // Coffee table between the sofa and the TV.
  const ct: Rect = horiz(seatWall) ? { x: sofa.x + (sofa.w - 42) / 2, y: seatWall === 'top' ? sofa.y + sofa.h + 18 : sofa.y - 18 - 24, w: 42, h: 24 } : { x: seatWall === 'left' ? sofa.x + sofa.w + 18 : sofa.x - 18 - 24, y: sofa.y + (sofa.h - 42) / 2, w: 24, h: 42 };
  if (p.free(ct)) p.put({ label: 'Coffee table', size: [42, 24, 16], kind: 'table' }, ct);
  const tvSofa = horiz(tv) ? Math.abs((tv === 'top' ? sofa.y : p.W - sofa.y - sofa.h) - 16) : Math.abs((tv === 'left' ? sofa.x : p.L - sofa.x - sofa.w) - 16);
  if (tvSofa < 84) notes.push(`The sofa is ${ft(tvSofa)} from the TV unit; 7 ft or more is better for a 55" TV. A 43" TV suits this distance.`);
  if (i.seating === '3+2' || i.seating === '3+1+1') {
    const extra = i.seating === '3+2' ? [[60, '2 seater sofa']] : [[32, 'Lounge chair'], [32, 'Lounge chair']];
    for (const [len, label] of extra as [number, string][]) {
      if (!p.onWall({ label, size: [len, 34, 32], kind: 'seating', clear: 18 }, p.wallOrder([tv, seatWall]), 34)) notes.push(`${label} left out: no free side wall.`);
    }
  }
  // Shoe rack beside the door.
  p.onWall({ label: 'Shoe rack', size: [36, 14, 36], kind: 'storage', clear: 24 }, [p.door.wall], 14, { prefer: 'corner' });
  if (i.needs.includes('extra-storage')) p.onWall({ label: 'Side storage unit', size: [36, 16, 84], kind: 'storage', clear: 30 }, p.wallOrder([tv]), 16, { tall: true, prefer: 'corner' });
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
  if (i.needs.includes('study-table')) addStudyTable(c);
}

function planTvWall(c: Ctx) {
  const { p, i, notes } = c;
  const wl = p.len(i.tvWall!);
  const tvLen = Math.min(i.needs.includes('extra-storage') ? 132 : 108, wl - 12);
  if (!placeTvUnit(c, tvLen)) return;
  const sofa = sofaFacing(c, 84, 'Sofa (for reference)', true);
  if (!sofa) notes.push('There is no room for a sofa facing the TV with walking space; check the viewing distance on site.');
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
  if (i.needs.includes('study-table')) addStudyTable(c);
}

function planWardrobeRoom(c: Ctx) {
  const { p, i, q } = c;
  const w = i.wardrobeWall!;
  const h = Math.min(84, i.ceiling * 12 - 24);
  let it: PlacedItem | null = null;
  for (let len = p.len(w); len >= 36 && !it; len -= 3) {
    const s = p.along(w, len, 24, { clear: 36, tall: true, prefer: 'corner' });
    if (s !== null) it = p.put({ label: 'Wardrobe', key: 'wardrobe', size: [len, 24, h], kind: 'storage', wall: w, clear: 36, tall: true, note: `${Math.ceil(len / 18)} shutters, loft above` }, p.body(w, s, len, 24));
  }
  if (!it) {
    q.push({ key: 'wardrobeWall', text: `The ${WALL_LABELS[w]} has no 3 ft stretch free of the door and windows. Which wall should the wardrobe go on?`, options: wallOptions(i, [w]) });
    return;
  }
  if (i.needs.includes('extra-storage')) p.onWall({ label: 'Dresser with drawers', size: [36, 18, 30], kind: 'storage', clear: 30 }, p.wallOrder([w]), 18, { prefer: 'corner' });
  if (i.needs.includes('study-table')) addStudyTable(c);
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
}

function planDining(c: Ctx) {
  const { p, i, q } = c;
  const sizes: Record<number, [number, number]> = { 4: [48, 36], 6: [66, 36], 8: [84, 42] };
  const [tl, tw] = sizes[i.seats!];
  const along = p.L >= p.W;
  const w = along ? tl : tw;
  const h = along ? tw : tl;
  if (p.L < w + 72 || p.W < h + 72) {
    q.push({ key: 'seats', text: `A ${i.seats} seat table needs about ${ft(w + 72)} x ${ft(h + 72)} with chairs pulled out; this room is ${ft(p.L)} x ${ft(p.W)}. How many seats should I plan?`, options: ([4, 6, 8] as const).filter((n) => n < i.seats!).map((n) => ({ label: `${n} seats`, value: n })) });
    return;
  }
  const t: Rect = { x: (p.L - w) / 2, y: (p.W - h) / 2, w, h };
  p.put({ label: `Dining table, ${i.seats} seats`, key: 'dining-table', size: [tl, tw, 30], kind: 'table', clear: 36, note: 'Chairs need 3 ft all round' }, t);
  p.zones.push({ rect: { x: t.x - 36, y: t.y - 36, w: t.w + 72, h: t.h + 72 }, owner: 'dining-table' });
  p.onWall({ label: 'Crockery unit', size: [i.needs.includes('extra-storage') ? 72 : 48, 16, 84], kind: 'storage', clear: 24, note: 'Glass top, drawers below' }, p.wallOrder(), 16, { tall: true });
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
}

function planStudy(c: Ctx) {
  const { p, notes, i } = c;
  const win = p.windowsOn[0]?.wall;
  const walls = win ? [win, ...p.wallOrder([win])] : p.wallOrder();
  p.onWall({ label: 'Work desk', size: [60, 24, 30], kind: 'table', clear: 36, note: 'Cable tray and drawer unit' }, walls, 24, { prefer: 'window' });
  p.onWall({ label: 'Book shelf / storage', size: [i.needs.includes('extra-storage') ? 72 : 48, 14, 84], kind: 'storage', clear: 30 }, p.wallOrder(), 14, { tall: true, prefer: 'corner' });
  p.onWall({ label: 'Reading chair', size: [30, 30, 34], kind: 'seating', clear: 18 }, p.wallOrder(), 30, { prefer: 'corner' });
  if (p.items.length < 2) notes.push('The room is small: only the desk fits with comfortable walking space.');
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
}

function planPooja(c: Ctx) {
  const { p, i, q, notes } = c;
  // Vastu: the unit on the east wall (you face east while praying); else facing the door.
  const first = i.northWall ? wallFacing(i.northWall, 'east') : opposite[p.door.wall];
  const walls = [first, ...p.wallOrder([first])];
  let done = false;
  for (const w of walls) {
    const len = Math.min(48, p.len(w) - 12);
    if (len < 24) continue;
    const s = p.along(w, len, 18, { clear: 30, prefer: 'center' });
    if (s === null) continue;
    p.put({ label: 'Pooja unit', key: 'pooja-unit', size: [len, 18, 72], kind: 'storage', wall: w, clear: 30, note: 'Back-lit jaali panel, drawers for pooja items' }, p.body(w, s, len, 18));
    if (i.northWall && w !== first) notes.push(`For vastu the pooja unit is best on the east wall (${WALL_LABELS[first]}), but that wall has no room, so it is on the ${WALL_LABELS[w]}.`);
    done = true;
    break;
  }
  if (!done) {
    q.push({ key: 'doorWall', text: 'No wall has 2 ft free for a pooja unit with walking space. Is the door on another wall?', options: wallOptions(i) });
    return;
  }
  if (i.needs.includes('extra-storage') || p.L * p.W >= 36 * 36 * 4) p.onWall({ label: 'Storage cabinet', size: [24, 15, 72], kind: 'storage', clear: 24 }, p.wallOrder(['top', 'right', 'bottom', 'left'].filter((w) => w === p.items[0].wall) as Wall[]), 15, { tall: true, prefer: 'corner' });
}

function planKitchen(c: Ctx) {
  const { p, i, q, notes } = c;
  const depth = 24;
  const runs: PlacedItem[] = [];
  // Run 1: the longest wall without the door (a window wall is fine: the sink goes there).
  // Run 2: a wall next to it (an L-shape) when one has room, else the facing wall (parallel).
  const score = (w: Wall) => (w === p.door.wall ? 100 : 0) - p.len(w) / 100;
  const order = (['top', 'right', 'bottom', 'left'] as Wall[]).sort((a, b) => score(a) - score(b));
  const tryRun = (w: Wall): boolean => {
    for (let len = p.len(w); len >= 48; len -= 3) {
      // A second run may turn the corner into the first run's working space.
      const s = p.along(w, len, depth, { clear: 42, prefer: 'corner', ignoreZones: runs.length === 1 });
      if (s === null) continue;
      runs.push(p.put({ label: `Counter run ${runs.length + 1}`, key: `run-${runs.length + 1}`, size: [len, depth, 34], kind: 'counter', wall: w, clear: 42, wallCabinets: true, note: 'Base cabinets 2 ft 10 in high, wall cabinets above' }, p.body(w, s, len, depth)));
      return true;
    }
    return false;
  };
  for (const w of order) if (tryRun(w)) break;
  if (runs.length === 1) {
    const first = runs[0].wall!;
    const across = horiz(first) ? p.W : p.L;
    const second = [...order.filter((w) => w !== first && w !== opposite[first]), ...(across >= 96 ? [opposite[first]] : [])];
    // Only worth it when the second run is at least 4 ft long (tryRun stops at 4 ft).
    for (const w of second) if (tryRun(w)) break;
  }
  if (!runs.length) {
    q.push({ key: 'doorPos', text: 'No wall has 4 ft free for kitchen cabinets with 3 ft 6 in in front. Can you check where the door is?' });
    return;
  }
  const startOf = (r: PlacedItem) => (horiz(r.wall!) ? r.x : r.y);
  const endOf = (r: PlacedItem) => startOf(r) + r.size[0];
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const doorMid = (() => {
    const d = p.door;
    const m = d.from + d.width / 2;
    return d.wall === 'top' ? { x: m, y: 0 } : d.wall === 'bottom' ? { x: m, y: p.W } : d.wall === 'left' ? { x: 0, y: m } : { x: p.L, y: m };
  })();
  // Free run ends (not where two runs meet), nearest the door first.
  const ends: { run: PlacedItem; atStart: boolean; pt: { x: number; y: number } }[] = [];
  for (const r of runs) {
    for (const atStart of [true, false]) {
      const pos = atStart ? startOf(r) : endOf(r);
      const pt = horiz(r.wall!) ? { x: pos, y: r.wall === 'top' ? 12 : p.W - 12 } : { x: r.wall === 'left' ? 12 : p.L - 12, y: pos };
      const touches = runs.some((o) => o !== r && hit({ x: pt.x - 13, y: pt.y - 13, w: 26, h: 26 }, o));
      if (!touches) ends.push({ run: r, atStart, pt });
    }
  }
  ends.sort((a, b) => dist(a.pt, doorMid) - dist(b.pt, doorMid));
  /** Take `len` inches off one end of a run and put a tall unit there. */
  const carve = (end: (typeof ends)[number], len: number, spec: ItemSpec): PlacedItem | null => {
    const r = end.run;
    if (r.size[0] - len < 60) return null;
    const s = end.atStart ? startOf(r) : endOf(r) - len;
    if (p.underWindow(r.wall!, s, len)) return null;
    r.size = [r.size[0] - len, r.size[1], r.size[2]];
    if (horiz(r.wall!)) {
      if (end.atStart) r.x += len;
      r.w -= len;
    } else {
      if (end.atStart) r.y += len;
      r.h -= len;
    }
    r.offset = p.offsetOf(r.wall!, r);
    const zone = p.zones.find((z) => z.owner === r.key);
    if (zone) zone.rect = p.front(r.wall!, startOf(r), r.size[0], r.size[1], r.clear);
    const body = p.body(r.wall!, s, len, spec.size[1]);
    return p.put({ ...spec, wall: r.wall, tall: true }, body, false);
  };
  let fridge: PlacedItem | null = null;
  for (const e of ends) {
    fridge = carve(e, 30, { label: 'Fridge space', key: 'fridge', size: [30, 28, 72], kind: 'appliance', clear: 42, byClient: true, note: 'Space for a double-door fridge (by client)' });
    if (fridge) {
      ends.splice(ends.indexOf(e), 1);
      break;
    }
  }
  if (!fridge) notes.push('No run is long enough to give 2 ft 6 in to the fridge. Keep the fridge outside the kitchen or on the door wall.');
  const extra = i.needs.includes('extra-storage');
  if (extra) {
    let pantry: PlacedItem | null = null;
    for (const e of [...ends].reverse()) {
      pantry = carve(e, 24, { label: 'Tall pantry unit', key: 'pantry', size: [24, 24, 84], kind: 'storage', clear: 42, note: 'Full-height pull-out pantry' });
      if (pantry) break;
    }
    notes.push(pantry ? 'Extra storage: a tall pantry unit and a loft above the wall cabinets.' : 'Extra storage: a loft above the wall cabinets (no run is long enough for a tall pantry as well).');
  }
  // Sink under the window (or the middle of run 1), hob at least 2 ft away (on run 2 when there is one).
  const sinkRun = runs.find((r) => p.windowsOn.some((w) => w.wall === r.wall)) ?? runs[0];
  const win = p.windowsOn.find((w) => w.wall === sinkRun.wall);
  const sStart = startOf(sinkRun);
  let sinkAt = (win ? win.from + win.width / 2 : sStart + sinkRun.size[0] / 2) - 16.5 - sStart;
  sinkAt = Math.max(3, Math.min(sinkRun.size[0] - 36, sinkAt));
  sinkRun.marks = [{ label: 'Sink', at: Math.round(sinkAt), len: 33 }];
  const hobRun = runs.find((r) => r !== sinkRun) ?? sinkRun;
  if (hobRun === sinkRun) {
    // Same run: the hob on the side with more room, at least 24" from the sink.
    const leftRoom = sinkAt;
    const rightRoom = sinkRun.size[0] - (sinkAt + 33);
    const at = rightRoom >= leftRoom ? sinkAt + 33 + Math.max(24, (rightRoom - 30) / 2) : Math.min(sinkAt - 24 - 30, (leftRoom - 30) / 2);
    if (at >= 0 && at + 30 <= sinkRun.size[0]) sinkRun.marks.push({ label: 'Hob', at: Math.round(at), len: 30 });
    else notes.push('The run is short: keep at least 2 ft of counter between the sink and the hob.');
  } else {
    // Other run: away from the corner where the two runs meet.
    const corner = startOf(hobRun) < 30 && runs.some((o) => o !== hobRun && hit({ ...hobRun, w: horiz(hobRun.wall!) ? 30 : hobRun.w, h: horiz(hobRun.wall!) ? hobRun.h : 30 }, { ...o, x: o.x - 1, y: o.y - 1, w: o.w + 2, h: o.h + 2 }));
    const at = corner ? Math.max(24, (hobRun.size[0] - 30) / 2) : Math.min(hobRun.size[0] - 30 - 24, (hobRun.size[0] - 30) / 2);
    hobRun.marks = [{ label: 'Hob', at: Math.round(Math.max(0, at)), len: 30 }];
  }
  const shape = runs.length === 1 ? 'Straight' : opposite[runs[0].wall!] === runs[1].wall ? 'Parallel' : 'L-shape';
  notes.unshift(`${shape} kitchen${runs.length > 1 ? ' on two walls' : ''}: sink under the window, hob with a chimney above, fridge at the end of a run near the door. Open the Kitchen Designer to plan each cabinet.`);
  if (i.northWall) {
    const se = `${compass(i.northWall)[hobRun.wall!]}`;
    notes.push(`Vastu: the hob is on the ${se} side (${WALL_LABELS[hobRun.wall!]}). Vastu prefers the hob in the south-east, cooking while facing east; move the hob in the Kitchen Designer if needed.`);
  }
  if (i.needs.includes('pooja-space')) addPoojaSpace(c);
  if (i.needs.includes('study-table')) notes.push('A study table is not planned inside a kitchen.');
}

/* ------------------------------------------------------------------ */
/* Sizes changed by hand, fit and walking-space checks                  */
/* ------------------------------------------------------------------ */

function applySizes(p: Planner, sizes: Record<string, [number, number, number]>, warnings: AgentWarning[]) {
  for (const [key, want] of Object.entries(sizes)) {
    const it = p.items.find((x) => x.key === key);
    if (!it || !want || want.some((v) => !(v > 0))) continue;
    if (want[0] === it.size[0] && want[1] === it.size[1] && want[2] === it.size[2]) continue;
    const old = { ...it, size: [...it.size] as [number, number, number] };
    p.items.splice(p.items.indexOf(it), 1);
    const zi = p.zones.findIndex((z) => z.owner === key);
    const zone = zi >= 0 ? p.zones.splice(zi, 1)[0] : null;
    const restore = () => {
      p.items.push(old);
      if (zone) p.zones.push(zone);
    };
    if (it.wall) {
      const [len, depth] = want;
      const startNow = horiz(it.wall) ? it.x : it.y;
      const ignoreZones = it.kind === 'counter';
      const s = p.along(it.wall, len, depth, { clear: it.clear, tall: it.tall, prefer: startNow, ignoreZones });
      if (s !== null) {
        const r = p.body(it.wall, s, len, depth);
        const moved = Math.abs(s - startNow) > 1;
        p.put({ ...it, size: [...want], key }, r);
        if (moved) warnings.push({ text: `${it.label} moved ${ft(Math.abs(s - startNow))} along the ${WALL_LABELS[it.wall]} to fit at ${ft(len)}.` });
        continue;
      }
      // Find the largest width that fits on this wall.
      let fit = 0;
      for (let l = Math.floor(len) - 1; l >= 12; l -= 1) {
        if (p.along(it.wall, l, depth, { clear: it.clear, tall: it.tall, prefer: startNow, ignoreZones }) !== null) {
          fit = l;
          break;
        }
      }
      restore();
      warnings.push({
        text: `${it.label} at ${ft(len)} wide does not fit on the ${WALL_LABELS[it.wall]} with ${ft(it.clear)} walking space${fit ? `; the most that fits is ${ft(fit)}` : ''}. Kept at ${ft(old.size[0])}.`,
        fix: fit && fit !== old.size[0] ? { key, size: [fit, depth, want[2]], label: `Use ${ft(fit)}` } : undefined,
      });
    } else {
      const r: Rect = { x: it.x + (it.w - want[0]) / 2, y: it.y + (it.h - want[1]) / 2, w: want[0], h: want[1] };
      if (p.free(r, undefined, true)) {
        p.put({ ...it, size: [...want], key }, r, false);
        if (zone) p.zones.push({ rect: { x: r.x - it.clear, y: r.y - it.clear, w: r.w + 2 * it.clear, h: r.h + 2 * it.clear }, owner: key });
      } else {
        restore();
        warnings.push({ text: `${it.label} at ${ft(want[0])} x ${ft(want[1])} runs into another unit or the door. Kept at ${ft(old.size[0])} x ${ft(old.size[1])}.` });
      }
    }
  }
}

/** Clear space in front of a wall unit, up to the next unit or wall. */
function frontClear(p: { items: PlacedItem[]; L: number; W: number }, it: PlacedItem): number {
  const w = it.wall!;
  // Units that touch this one (two counters meeting at a corner, a fridge beside a run) are not in its way.
  const touches = (o: PlacedItem) => hit({ x: it.x - 1, y: it.y - 1, w: it.w + 2, h: it.h + 2 }, o);
  // A unit only blocks the walkway if it overlaps at least 6" of this unit's width.
  const overlap = (o: PlacedItem) => (horiz(w) ? Math.min(o.x + o.w, it.x + it.w) - Math.max(o.x, it.x) : Math.min(o.y + o.h, it.y + it.h) - Math.max(o.y, it.y)) >= 6;
  const others = p.items.filter((o) => o !== it && !touches(o) && overlap(o));
  let lim: number;
  if (w === 'top') {
    lim = p.W - (it.y + it.h);
    for (const o of others) if (o.x < it.x + it.w - 0.5 && it.x < o.x + o.w - 0.5 && o.y >= it.y + it.h - 0.5) lim = Math.min(lim, o.y - (it.y + it.h));
  } else if (w === 'bottom') {
    lim = it.y;
    for (const o of others) if (o.x < it.x + it.w - 0.5 && it.x < o.x + o.w - 0.5 && o.y + o.h <= it.y + 0.5) lim = Math.min(lim, it.y - (o.y + o.h));
  } else if (w === 'left') {
    lim = p.L - (it.x + it.w);
    for (const o of others) if (o.y < it.y + it.h - 0.5 && it.y < o.y + o.h - 0.5 && o.x >= it.x + it.w - 0.5) lim = Math.min(lim, o.x - (it.x + it.w));
  } else {
    lim = it.x;
    for (const o of others) if (o.y < it.y + it.h - 0.5 && it.y < o.y + o.h - 0.5 && o.x + o.w <= it.x + 0.5) lim = Math.min(lim, it.x - (o.x + o.w));
  }
  return Math.max(0, lim);
}

function checkSpace(p: Planner, warnings: AgentWarning[], notes: string[]) {
  const swing = p.blocked[0];
  for (const it of p.items) {
    if (hit(it, swing)) warnings.push({ text: `${it.label} is in the way of the door. Move it or make it smaller.` });
    if (it.tall && it.wall && p.underWindow(it.wall, horiz(it.wall) ? it.x : it.y, it.size[0])) warnings.push({ text: `${it.label} is full height and covers the window on the ${WALL_LABELS[it.wall]}.` });
  }
  const tight: string[] = [];
  for (const it of p.items) {
    if (!it.wall || !it.clear || it.byClient) continue;
    const c = frontClear(p, it);
    const min = it.kind === 'counter' ? 36 : it.kind === 'seating' ? 15 : 24;
    if (c < min) warnings.push({ text: `Only ${ft(c)} of walking space in front of the ${it.label.toLowerCase()}; keep at least ${ft(min)}${it.kind === 'counter' ? ' (3 ft 6 in is better for a kitchen)' : ''}.` });
    else if (c < it.clear) tight.push(`${it.label} ${ft(c)}`);
  }
  if (tight.length) notes.push(`Walking space is a little tight in front of: ${tight.join(', ')}.`);
}

/* ------------------------------------------------------------------ */
/* Materials, quotation, prompt and client summary                     */
/* ------------------------------------------------------------------ */

type Base = Omit<AgentResult, 'prompt' | 'negativePrompt' | 'materials' | 'quoteItems' | 'materialQuoteItems' | 'summary'>;

/** Budget details; a kitchen gets waterproof BWP plywood from the medium budget up. */
function budgetFor(i: AgentResult['input']) {
  const b = BUDGET_INFO[i.budget];
  return i.room === 'kitchen' && i.budget === 'medium' ? { ...b, board: '18 mm BWP plywood' } : b;
}

function describeMaterial(it: PlacedItem, i: AgentResult['input']): { material: string; finish: string } {
  const b = budgetFor(i);
  const colours = i.colours.trim();
  if (it.byClient) return { material: 'By client', finish: '' };
  if (it.kind === 'seating') return { material: 'Wooden frame, foam and fabric', finish: `Fabric in ${colours} tones` };
  if (it.kind === 'counter') return { material: `${b.board}, ${b.counter} counter`, finish: `${b.shutter}, ${colours}` };
  if (it.kind === 'bed') return { material: b.board, finish: `${b.shutter}, ${colours}; upholstered headboard` };
  if (it.key === 'tv-unit') return { material: b.board, finish: `${b.shutter} with fluted / panel back, ${colours}` };
  return { material: b.board, finish: `${b.shutter}, ${colours}` };
}

function buildMaterials(r: Base): { materials: MaterialLine[]; quote: QuoteItem[]; materialQuote: QuoteItem[] } {
  const i = r.input;
  const b = budgetFor(i);
  const roomName = ROOM_LABELS[i.room];
  const colours = i.colours.trim();
  const quote: QuoteItem[] = [];
  let carcass = 0; // sq.ft of 18 mm board
  let back = 0; // sq.ft of 8 mm board
  let outer = 0; // sq.ft of outer laminate
  let inner = 0; // sq.ft of inner laminate
  let hinges = 0;
  let handles = 0;
  let channels = 0;
  let bedLift = 0;
  let counterRft = 0;
  let sinks = 0;
  const add = (it: PlacedItem | null, name: string, size: string, qty: number, unit: string, desc: string, l?: number, w?: number, h?: number) =>
    quote.push({ room: roomName, name, description: desc, size, material: it?.material ?? b.board, hardware: b.hardware, finish: it?.finish ?? `${b.shutter}, ${colours}`, scope: 'Supply and installation', length: l ?? null, width: w ?? null, height: h ?? null, quantity: Math.round(qty * 100) / 100, unit, rate: 0 });
  const loftH = Math.max(0, Math.min(36, i.ceiling * 12 - 84 - 6));
  for (const it of r.items) {
    if (it.byClient) continue;
    const [w, d, h] = it.size;
    const lbl = it.label;
    if (lbl === 'Wardrobe') {
      const front = sqft(w, h);
      add(it, 'Wardrobe', `${ft(w)} x ${ft(h)} x ${ft(d)} deep`, front, 'sqft', `${it.note ?? ''}, hanging, shelves and 2 drawers`, w / 12, d / 12, h / 12);
      if (loftH >= 12) add(it, 'Wardrobe loft', `${ft(w)} x ${ft(loftH)}`, sqft(w, loftH), 'sqft', 'Loft above the wardrobe', w / 12, d / 12, loftH / 12);
      const f = front + sqft(w, loftH);
      carcass += f * 2.2; back += f; outer += f * 1.1; inner += f * 2.2;
      const doors = Math.ceil(w / 18);
      hinges += doors * 3 + (loftH >= 12 ? doors * 2 : 0); handles += doors; channels += 2;
    } else if (it.kind === 'bed') {
      add(it, lbl, `${ft(w)} x ${ft(d)}`, 1, 'nos', it.note ?? 'Bed with storage', w / 12, d / 12, h / 12);
      carcass += ((w * d * 2 + 2 * (w + d) * h) / 144) * 1.1; outer += ((2 * (w + d) * h) / 144) * 1.1 + sqft(w, 42); inner += sqft(w, d) * 2;
      bedLift += 1;
    } else if (it.kind === 'table' || lbl === 'Dresser with mirror' || lbl === 'Dresser with drawers') {
      add(it, lbl, `${ft(w)} x ${ft(d)}`, 1, 'nos', it.note ?? lbl, w / 12, d / 12, h / 12);
      const a = sqft(w, d) * 2 + sqft(2 * (w + d), h) * 0.6;
      carcass += a; outer += a * 0.8; inner += a * 0.6;
      if (lbl !== 'Coffee table' && !lbl.startsWith('Dining')) { channels += 1; handles += 1; }
    } else if (it.kind === 'storage') {
      const front = sqft(w, h);
      add(it, lbl, `${ft(w)} x ${ft(h)}`, front, 'sqft', it.note ?? lbl, w / 12, d / 12, h / 12);
      carcass += front * 1.8; back += front; outer += front * 1.1; inner += front * 1.6;
      const doors = Math.ceil(w / 18);
      hinges += doors * 2; handles += doors;
      if (lbl === 'Tall pantry unit') channels += 4;
    } else if (it.kind === 'counter') {
      const rft = Math.round((w / 12) * 10) / 10;
      counterRft += rft;
      if (it.marks?.some((m) => m.label === 'Sink')) sinks += 1;
      const f = rft * (2.83 + 2.33);
      carcass += f * 2.4; back += f; outer += f * 1.1; inner += f * 2.4;
      hinges += Math.ceil(w / 18) * 4; handles += Math.ceil(w / 18) * 2; channels += Math.ceil(w / 36) * 3;
    } else if (it.kind === 'seating') {
      add(it, lbl, `${ft(w)} x ${ft(d)}`, 1, 'nos', 'Upholstered, fabric to choose', w / 12, d / 12, h / 12);
    }
  }
  if (counterRft) {
    const runs = r.items.filter((x) => x.kind === 'counter');
    const sizes = runs.map((x) => ft(x.size[0])).join(' + ');
    const run1 = runs[0];
    add(run1, 'Base cabinets', sizes, counterRft, 'rft', 'Base cabinets with shutters, drawers and accessories, 2 ft 10 in high', undefined, 2, 2.83);
    add(run1, 'Wall cabinets', sizes, counterRft, 'rft', 'Wall cabinets 2 ft 4 in high (chimney gap over the hob)', undefined, 1, 2.33);
    add(run1, 'Countertop', sizes, counterRft, 'rft', `${b.counter} counter with front edge moulding`, undefined, 2);
    if (i.needs.includes('extra-storage') && loftH >= 12) {
      add(run1, 'Loft above wall cabinets', sizes, counterRft, 'rft', `Loft ${ft(loftH)} high up to the ceiling`, undefined, 1, loftH / 12);
      carcass += counterRft * (loftH / 12) * 2.2; outer += counterRft * (loftH / 12) * 1.1; inner += counterRft * (loftH / 12) * 2;
      hinges += Math.ceil((counterRft * 12) / 18) * 2;
    }
    if (sinks) add(null, 'Sink with tap', 'Single bowl with drain board', sinks, 'nos', 'Stainless steel sink, tap and waste coupling');
  }
  // Same item twice (two side tables): one line with the total.
  const merged: QuoteItem[] = [];
  for (const it of quote) {
    const same = merged.find((m) => m.name === it.name && (it.unit !== 'nos' || m.size === it.size));
    if (same) {
      same.quantity = Math.round((same.quantity + it.quantity) * 100) / 100;
      if (it.unit !== 'nos') {
        same.size = `${same.size} + ${it.size}`;
        same.length = null;
      }
    } else merged.push({ ...it });
  }
  const area = sqft(r.L, r.W);
  const perim = (2 * (r.L + r.W)) / 12;
  if (i.falseCeiling) {
    merged.push({ room: roomName, name: 'False ceiling', description: 'Gypsum false ceiling with cove, POP finish and paint', size: `${ft(r.L)} x ${ft(r.W)}`, material: 'Gypsum board on GI frame', hardware: '', finish: 'Emulsion paint', scope: 'Supply and installation', length: r.L / 12, width: r.W / 12, height: null, quantity: area, unit: 'sqft', rate: 0 });
    merged.push({ room: roomName, name: 'Cove LED strip', description: 'Warm white 3000K LED strip with driver', size: `${Math.round(perim - 2)} ft`, material: 'LED strip', hardware: 'Driver', finish: '', scope: 'Supply and installation', length: null, width: null, height: null, quantity: Math.round(perim - 2), unit: 'rft', rate: 0 });
    merged.push({ room: roomName, name: 'Downlights', description: '9 W recessed LED downlights', size: '', material: 'LED', hardware: '', finish: '', scope: 'Supply and installation', length: null, width: null, height: null, quantity: Math.max(2, Math.ceil(area / 24)), unit: 'nos', rate: 0 });
  }
  const sheets = (sf: number) => Math.ceil((sf * 1.08) / 32);
  const materials: MaterialLine[] = [];
  if (carcass > 0) {
    materials.push({ name: 'Plywood 18 mm', spec: `${b.board}, 8 x 4 ft sheet`, qty: sheets(carcass), unit: 'sheets' });
    materials.push({ name: 'Plywood 8 mm (backs)', spec: 'BWR, 8 x 4 ft sheet', qty: sheets(back), unit: 'sheets' });
    materials.push({ name: 'Outer laminate / finish', spec: `${b.shutter}, ${colours}, 8 x 4 ft`, qty: sheets(outer), unit: 'sheets' });
    materials.push({ name: 'Inner laminate 0.8 mm', spec: 'White / frosty, 8 x 4 ft', qty: sheets(inner), unit: 'sheets' });
    materials.push({ name: 'Edge banding 2 mm', spec: `PVC edge band to match ${colours}`, qty: Math.ceil(carcass * 0.9), unit: 'rft' });
    materials.push({ name: 'Adhesive (Fevicol SH or equal)', spec: '5 kg pack', qty: Math.max(1, Math.ceil((sheets(carcass) + sheets(outer)) / 10)), unit: 'packs' });
  }
  if (counterRft) {
    materials.push({ name: `Countertop (${b.counter.toLowerCase()})`, spec: '2 ft deep slab with front moulding', qty: Math.ceil(counterRft * 2 * 1.1), unit: 'sqft' });
    materials.push({ name: 'Kitchen legs and skirting', spec: 'PVC legs, aluminium skirting', qty: Math.ceil(counterRft / 1.5) * 2, unit: 'nos' });
    materials.push({ name: 'Cutlery and plate baskets', spec: 'Stainless steel, soft-close', qty: 2, unit: 'sets' });
  }
  if (hinges) materials.push({ name: 'Soft-close hinges', spec: b.hardware, qty: hinges, unit: 'nos' });
  if (handles) materials.push({ name: 'Handles / profiles', spec: `To suit the ${STYLE_INFO[i.style].label.toLowerCase()} style`, qty: handles, unit: 'nos' });
  if (channels) materials.push({ name: 'Drawer channels (telescopic, soft-close)', spec: '18 inch, pair', qty: channels, unit: 'pairs' });
  if (bedLift) materials.push({ name: 'Hydraulic bed lift', spec: 'Gas-spring lift set', qty: bedLift, unit: 'sets' });
  if (i.falseCeiling) {
    materials.push({ name: 'Gypsum board 12.5 mm', spec: '6 x 4 ft board', qty: Math.ceil((area * 1.1) / 24), unit: 'boards' });
    materials.push({ name: 'GI channels and studs', spec: 'Ceiling section, perimeter and intermediate', qty: Math.ceil(area * 1.2), unit: 'rft' });
    materials.push({ name: 'LED cove strip', spec: '3000K, 12 W per metre, with driver', qty: Math.ceil(((perim - 2) * 0.3048) / 5) * 5, unit: 'm' });
    materials.push({ name: 'LED downlights', spec: '9 W, warm white', qty: Math.max(2, Math.ceil(area / 24)), unit: 'nos' });
  }
  const materialQuote: QuoteItem[] = materials.map((m) => ({ room: roomName, name: m.name, description: m.spec, size: '', material: m.name, hardware: '', finish: '', scope: 'Supply', length: null, width: null, height: null, quantity: m.qty, unit: m.unit, rate: 0 }));
  return { materials, quote: merged, materialQuote };
}

const placeWords = (it: PlacedItem) => (it.wall ? `on the ${WALL_LABELS[it.wall]}` : 'in the middle');

function buildPrompt(r: Base): { prompt: string; negative: string } {
  const i = r.input;
  const st = STYLE_INFO[i.style];
  const b = BUDGET_INFO[i.budget];
  const room = ROOM_LABELS[i.room].toLowerCase();
  const units = r.items
    .map((it) => {
      const marks = it.marks?.length ? `, ${it.marks.map((m) => m.label.toLowerCase()).join(' and ')} on it` : '';
      const wc = it.wallCabinets ? ' with wall cabinets above' : '';
      return `${it.label.replace(/ \(.*\)$/, '').toLowerCase()} ${ft(it.size[0])} wide${it.size[2] ? ` and ${ft(it.size[2])} high` : ''} ${placeWords(it)}${wc}${marks}`;
    })
    .join('; ');
  const win = r.windows.length ? `daylight from ${r.windows.map((w) => `a ${ft(w.width)} window on the ${WALL_LABELS[w.wall]}`).join(' and ')}` : 'no window, warm artificial light only';
  const ceiling = i.falseCeiling ? `false ceiling with a warm 3000K cove light and recessed downlights, ceiling ${ft(i.ceiling * 12)} high` : `ceiling ${ft(i.ceiling * 12)} high with neat downlights`;
  const kitchenBits = i.room === 'kitchen' ? `${b.counter} countertop, under-cabinet LED strip, chimney above the hob. ` : '';
  const prompt =
    `Photorealistic 3D interior render of a ${st.label.toLowerCase()} ${room} in an Indian apartment (Hyderabad), room size ${ft(r.L)} x ${ft(r.W)}, ${ft(i.ceiling * 12)} ceiling. ` +
    `Units: ${units}. ` +
    `Door on the ${WALL_LABELS[r.door.wall]}. ` +
    `Colours: ${i.colours.trim()} as the main colours, with ${st.accents}. Materials: ${st.materials}; shutters in ${b.shutter}. ${kitchenBits}` +
    `Mood: ${st.mood}. Lighting: ${ceiling}, ${win}. ` +
    `Neat, professional, uncluttered styling with a few decor pieces. ${i.needsNote?.trim() ? `Also: ${i.needsNote.trim()}. ` : ''}` +
    `Camera at eye level (5 ft) from the door, 24 mm wide lens, whole room in view, true-to-scale proportions. ` +
    `Ultra detailed, realistic textures, soft shadows, V-Ray / Corona style, 16:9.`;
  const negative = 'distorted furniture, wrong proportions, cluttered, extra doors, warped walls, floating objects, low resolution, cartoon, text, watermark, people';
  return { prompt, negative };
}

function buildSummary(r: Base): { english: string; tenglish: string } {
  const i = r.input;
  const name = i.clientName?.trim() || 'there';
  const room = ROOM_LABELS[i.room].toLowerCase().replace('hall / living room', 'hall');
  const size = `${ft(r.L)} x ${ft(r.W)}`;
  const own = r.items.filter((x) => !x.byClient);
  const main = own.slice(0, 4);
  const listEn = main.map((it) => `${it.label.replace(/ \(.*\)$/, '').toLowerCase()} (${ft(it.size[0])}) ${placeWords(it)}`);
  const listTe = main.map((it) => `${it.wall ? `${WALL_LABELS[it.wall].replace(' wall', '')} wall meeda` : 'madhyalo'} ${it.label.replace(/ \(.*\)$/, '').toLowerCase()} (${ft(it.size[0])})`);
  const join = (a: string[], last: string) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} ${last} ${a[a.length - 1]}`);
  const runs = r.items.filter((x) => x.kind === 'counter');
  const shape = runs.length > 1 ? (opposite[runs[0].wall!] === runs[1].wall ? 'parallel' : 'L-shape') : 'straight';
  const style = STYLE_INFO[i.style].label.toLowerCase();
  const colours = i.colours.trim();
  const sink = runs.find((x) => x.marks?.some((m) => m.label === 'Sink'));
  const hob = runs.find((x) => x.marks?.some((m) => m.label === 'Hob'));
  const fridge = r.items.find((x) => x.key === 'fridge');
  const extra = i.needs.includes('extra-storage');
  let en: string[];
  let te: string[];
  if (i.room === 'kitchen') {
    en = [
      `Hi ${name}, here is the design plan for your ${size} kitchen.`,
      `It is ${shape === 'L-shape' ? 'an' : 'a'} ${shape} kitchen: ${join(runs.map((x) => `a ${ft(x.size[0])} counter ${placeWords(x)}`), 'and')}${sink ? `, with the sink${r.windows.some((w) => w.wall === sink.wall) ? ' under the window' : ''}` : ''}${hob ? ` and the hob with a chimney ${hob === sink ? 'on the same counter' : placeWords(hob)}` : ''}.`,
      `${fridge ? `The fridge space is ${placeWords(fridge)}, near the entrance. ` : ''}${extra ? 'For extra storage there is a loft above the wall cabinets' + (r.items.some((x) => x.key === 'pantry') ? ' and a tall pantry unit.' : '.') : 'Wall cabinets run above the counters for storage.'}`,
      `Colours: ${colours} in a clean ${style} style, with soft-close fittings and enough walking space to work comfortably.`,
      `Please have a look and let us know if you want any changes.`,
    ];
    te = [
      `Hi ${name} garu, mee ${size} kitchen design plan idi.`,
      `${shape === 'L-shape' ? 'L-shape' : shape === 'parallel' ? 'Parallel' : 'Straight'} kitchen: ${join(runs.map((x) => `${WALL_LABELS[x.wall!].replace(' wall', '')} wall meeda ${ft(x.size[0])} counter`), 'and')}${sink ? `, sink ${r.windows.some((w) => w.wall === sink.wall) ? 'window kinda' : sink.wall ? `${WALL_LABELS[sink.wall].replace(' wall', '')} wall counter lo` : ''}` : ''}${hob ? `, hob and chimney ${hob === sink ? 'same counter meeda' : `${WALL_LABELS[hob.wall!].replace(' wall', '')} wall meeda`}` : ''}.`,
      `${fridge ? `Fridge space entrance daggara ${WALL_LABELS[fridge.wall!].replace(' wall', '')} wall side lo untundi. ` : ''}${extra ? 'Extra storage kosam wall cabinets paina loft' + (r.items.some((x) => x.key === 'pantry') ? ', inka tall pantry unit kuda untundi.' : ' untundi.') : 'Counter paina wall cabinets storage kosam untayi.'}`,
      `${colours} colours lo neat ${style} style, soft-close fittings tho, pani cheyyadaniki saripada walking space untundi.`,
      `Okasari choosi emaina changes kavali ante cheppandi.`,
    ];
  } else {
    const ceiling = i.falseCeiling ? ' A false ceiling with soft cove lights finishes the look.' : '';
    en = [
      `Hi ${name}, here is the design plan for your ${size} ${room}.`,
      `It has ${join(listEn, 'and')}${own.length > main.length ? `, plus ${own.length - main.length} more unit${own.length - main.length > 1 ? 's' : ''}` : ''}.`,
      `The door and walkways are kept clear, so the room stays easy to move around in.${ceiling}`,
      `Colours: ${colours} in a neat ${style} style, with soft-close fittings${extra ? ' and extra storage as you asked' : ''}.`,
      `Please have a look and let us know if you want any changes.`,
    ];
    te = [
      `Hi ${name} garu, mee ${size} ${room} design plan idi.`,
      `Indulo ${join(listTe, 'and')}${own.length > main.length ? `, inka ${own.length - main.length} units` : ''} untayi.`,
      `Door and nadiche dari free ga unchamu, room lo easy ga thiragochu.${i.falseCeiling ? ' False ceiling lo soft cove lights kuda untayi.' : ''}`,
      `${colours} colours lo neat ${style} style, soft-close fittings tho${extra ? ', meeru adigina extra storage kuda pettamu' : ''}.`,
      `Okasari choosi emaina changes kavali ante cheppandi.`,
    ];
  }
  return { english: en.join('\n'), tenglish: te.join('\n') };
}

/* ------------------------------------------------------------------ */
/* The agent                                                           */
/* ------------------------------------------------------------------ */

const spotFrom = (pos: Spot, wallLen: number, width: number) => (pos === 'start' ? Math.min(6, wallLen - width) : pos === 'end' ? Math.max(0, wallLen - width - 6) : Math.round((wallLen - width) / 2));

export function runDesignAgent(input: AgentInput): AgentAnswer {
  const first = missingQuestions(input);
  if (first.length) return { ok: false, questions: first };
  const i = { ...input, ceiling: input.ceiling ?? STANDARD_CEILING } as AgentResult['input'];
  const L = Math.round(i.length * 12);
  const W = Math.round(i.width * 12);
  const dw = Math.round(i.doorWidth! * 12);
  const door = { wall: i.doorWall!, from: spotFrom(i.doorPos!, horiz(i.doorWall!) ? L : W, dw), width: dw };
  const windows = (i.windows ?? []).map((win) => {
    const len = horiz(win.wall) ? L : W;
    let width = Math.min(Math.round((win.width ?? 4) * 12), len - 12);
    let from = spotFrom(win.pos, len, width);
    // A window cannot share wall with the door: shift it off the door.
    if (win.wall === door.wall && from < door.from + door.width && door.from < from + width) {
      const after = door.from + door.width + 6;
      const before = door.from - 6 - width;
      if (after + width <= len) from = after;
      else if (before >= 0) from = before;
      else width = 0;
    }
    return { wall: win.wall, from, width };
  }).filter((w) => w.width > 0);
  // A small pooja room has its door opening outward, so the door swing takes no room inside.
  const depthIn = horiz(door.wall) ? W : L;
  const outward = i.room === 'pooja' && depthIn < door.width + 6 + 48;
  const p = new Planner(L, W, door, windows, !outward);
  const questions: AgentQuestion[] = [];
  const notes: string[] = [];
  const warnings: AgentWarning[] = [];
  const c: Ctx = { p, i, q: questions, notes };
  switch (i.room) {
    case 'master-bedroom':
    case 'bedroom':
    case 'kids-bedroom':
      planBedroom(c);
      break;
    case 'living':
      planLiving(c);
      break;
    case 'tv-unit':
      planTvWall(c);
      break;
    case 'wardrobe':
      planWardrobeRoom(c);
      break;
    case 'dining':
      planDining(c);
      break;
    case 'study':
      planStudy(c);
      break;
    case 'pooja':
      planPooja(c);
      break;
    case 'kitchen':
      planKitchen(c);
      break;
  }
  if (questions.length) return { ok: false, questions };
  if (i.sizes) applySizes(p, i.sizes, warnings);
  checkSpace(p, warnings, notes);
  if (outward) notes.push('The room is small, so the door should open outward (or be a sliding or folding door).');
  if (input.ceiling === undefined) notes.push(`Ceiling height not given: heights and lofts are worked out for a ${STANDARD_CEILING} ft ceiling. Measure it on site and enter it to update.`);
  if (i.needs.includes('vastu') && i.northWall) {
    const cmp = compass(i.northWall);
    notes.push(`Compass: top wall faces ${cmp.top}, right wall ${cmp.right}, bottom wall ${cmp.bottom}, left wall ${cmp.left}.`);
  }
  if (i.needsNote?.trim()) notes.push(`Client also asked: ${i.needsNote.trim()}.`);
  for (const it of p.items) Object.assign(it, describeMaterial(it, i));
  const base: Base = { ok: true, input: i, L, W, door, windows, items: p.items, notes, warnings };
  const { prompt, negative } = buildPrompt(base);
  const { materials, quote, materialQuote } = buildMaterials(base);
  return { ...base, prompt, negativePrompt: negative, materials, quoteItems: quote, materialQuoteItems: materialQuote, summary: buildSummary(base) };
}

/** Where an item is, in words: "against the left wall, 2' 6" from the top wall". */
export function positionText(it: PlacedItem): string {
  if (!it.wall) return `stands free, ${ft(Math.round(it.x))} from the left wall and ${ft(Math.round(it.y))} from the top wall`;
  return `against the ${WALL_LABELS[it.wall]}${it.offset ? `, ${ft(it.offset.inches)} from the ${it.offset.from}` : ''}`;
}

/** Walking space in front of a wall unit, inches (null for free-standing units). */
export function walkingSpace(r: { items: PlacedItem[]; L: number; W: number }, it: PlacedItem): number | null {
  return it.wall ? frontClear(r, it) : null;
}

export const sizeText = (s: [number, number, number]) => `${ft(s[0])} x ${ft(s[1])}${s[2] ? ` x ${ft(s[2])} H` : ''}`;

/* ------------------------------------------------------------------ */
/* Laying out a given list of units in one room (quotation + plan)      */
/* ------------------------------------------------------------------ */

export type LayoutType = 'kitchen' | 'bed' | 'side-table' | 'wardrobe' | 'tv' | 'sofa' | 'coffee-table' | 'dining' | 'tall' | 'wall-unit' | 'table' | 'pooja';

export interface LayoutUnit {
  /** Name shown on the drawing. */
  label: string;
  type: LayoutType;
  /** Width along the wall, depth, height: inches. */
  w: number;
  d: number;
  h: number;
  /** Where it came from in the quotation, to list it when it does not fit. */
  source: string;
  /** "East wall" in the quotation: the compass side it belongs on. */
  compass?: 'north' | 'south' | 'east' | 'west';
}

export interface RoomLayout {
  L: number;
  W: number;
  door: Opening;
  windows: Opening[];
  items: PlacedItem[];
  notFit: { label: string; source: string; reason: string }[];
  notes: string[];
  warnings: AgentWarning[];
}

const KIND_OF: Record<LayoutType, PlacedItem['kind']> = { kitchen: 'counter', bed: 'bed', 'side-table': 'table', wardrobe: 'storage', tv: 'storage', sofa: 'seating', 'coffee-table': 'table', dining: 'table', tall: 'storage', 'wall-unit': 'storage', table: 'table', pooja: 'storage' };
const CLEAR_OF: Record<LayoutType, number> = { kitchen: 42, bed: 24, 'side-table': 0, wardrobe: 36, tv: 36, sofa: 18, 'coffee-table': 0, dining: 36, tall: 30, 'wall-unit': 24, table: 30, pooja: 30 };
const ORDER: LayoutType[] = ['kitchen', 'bed', 'wardrobe', 'tv', 'sofa', 'dining', 'tall', 'pooja', 'table', 'wall-unit', 'side-table', 'coffee-table'];

/** Places the units from a quotation in a room of a floor plan, and says which ones do not fit. */
export function layoutRoom(o: { L: number; W: number; door: Opening; windows: Opening[]; swingIn?: boolean; north?: Wall; units: LayoutUnit[] }): RoomLayout {
  const p = new Planner(o.L, o.W, o.door, o.windows, o.swingIn !== false);
  /** The wall a unit asks for ("East wall"), when the plan's north is known. */
  const asked = (u: LayoutUnit): Wall | null => (u.compass && o.north ? wallFacing(o.north, u.compass) : null);
  const first = (u: LayoutUnit, walls: Wall[]) => {
    const a = asked(u);
    return a ? [a, ...walls.filter((w) => w !== a)] : walls;
  };
  const notFit: RoomLayout['notFit'] = [];
  const notes: string[] = [];
  const warnings: AgentWarning[] = [];
  const units = [...o.units].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || b.w - a.w);
  /** The longest unit of this depth that fits on any wall now. */
  const longestFree = (d: number, clear: number, tall?: boolean) => {
    let best = 0;
    for (const w of ['top', 'right', 'bottom', 'left'] as Wall[]) {
      for (let l = Math.min(p.len(w), best ? p.len(w) : 1e9); l > best; l -= 3) {
        if (p.along(w, l, d, { clear, tall }) !== null) {
          best = l;
          break;
        }
      }
    }
    return best;
  };
  const miss = (u: LayoutUnit, why?: string) => {
    const free = longestFree(u.d, CLEAR_OF[u.type], u.type === 'wardrobe' || u.type === 'tall');
    notFit.push({ label: u.label, source: u.source, reason: why ?? (free ? `Needs ${ft(u.w)} of free wall; the longest free stretch left is ${ft(free)}.` : 'No free wall is left (door, windows or other units in the way).') });
  };
  let sofa: PlacedItem | null = null;
  let tvWall: Wall | null = null;
  let bed: PlacedItem | null = null;
  /** Kitchen runs already placed: a second run (another quotation line) may meet them at the corner. */
  let kitchenRuns = 0;
  for (const u of units) {
    const spec: ItemSpec = { label: u.label, size: [u.w, u.d, u.h], kind: KIND_OF[u.type], clear: CLEAR_OF[u.type], note: u.source };
    const tall = u.type === 'wardrobe' || u.type === 'tall' || u.type === 'tv';
    if (u.type === 'kitchen') {
      // One run, or two meeting at a corner (or facing) when one wall is not long enough.
      const score = (w: Wall) => (w === p.door.wall ? 100 : 0) - p.len(w) / 100;
      const walls = first(u, (['top', 'right', 'bottom', 'left'] as Wall[]).sort((a, b) => score(a) - score(b)));
      let left = u.w;
      const runs: PlacedItem[] = [];
      // After the first run: the walls next to it first (an L), the facing wall last.
      const next = () => {
        if (!runs.length || asked(u)) return walls;
        const done = runs.map((r) => r.wall!);
        const adj = walls.filter((w) => !done.includes(w) && done.some((d) => opposite[d] !== w));
        return [...adj, ...walls.filter((w) => !done.includes(w) && !adj.includes(w))];
      };
      const tried = new Set<Wall>();
      for (let k = 0; k < 4 && runs.length < 3; k++) {
        const w = next().find((x) => !tried.has(x));
        if (!w || left < 24) break;
        tried.add(w);
        for (let len = Math.min(left, p.len(w)); len >= 24; len -= 3) {
          const s = p.along(w, len, 24, { clear: 42, prefer: 'corner', ignoreZones: runs.length > 0 || kitchenRuns > 0 });
          if (s === null) continue;
          kitchenRuns++;
          runs.push(p.put({ ...spec, label: `${u.label}${runs.length ? ` (part ${runs.length + 1})` : ''}`, size: [len, 24, u.h], wall: w, wallCabinets: true }, p.body(w, s, len, 24)));
          left -= len;
          break;
        }
      }
      if (!runs.length) miss(u);
      else if (left >= 6) notFit.push({ label: u.label, source: u.source, reason: `Only ${ft(u.w - left)} of the ${ft(u.w)} run fits on the free walls; ${ft(left)} is left over.` });
      if (runs.length > 1) notes.push(`${u.label}: the ${ft(u.w)} run is split over ${runs.length} walls.`);
      continue;
    }
    if (u.type === 'bed') {
      const walls = [opposite[p.door.wall], ...p.wallOrder([opposite[p.door.wall]])];
      let s: number | null = null;
      let wall: Wall | null = null;
      for (const w of walls) {
        // Leave 18" each side for side tables where the wall allows it.
        s = p.along(w, u.w + 36, u.d, { clear: 24, prefer: 'center' });
        if (s !== null) {
          s += 18;
          wall = w;
          break;
        }
        s = p.along(w, u.w, u.d, { clear: 24, prefer: 'center' });
        if (s !== null) {
          wall = w;
          break;
        }
      }
      if (wall === null || s === null) miss(u);
      else bed = p.put({ ...spec, wall }, p.body(wall, s, u.w, u.d));
      continue;
    }
    if (u.type === 'side-table' && bed?.wall) {
      const bs = horiz(bed.wall) ? bed.x : bed.y;
      const spots = [bs - u.w, bs + bed.size[0]];
      const at = spots.find((s) => s >= 0 && p.free(p.body(bed!.wall!, s, u.w, u.d)));
      if (at !== undefined) {
        p.put({ ...spec, wall: bed.wall }, p.body(bed.wall, at, u.w, u.d));
        continue;
      }
    }
    if (u.type === 'sofa' && tvWall) {
      const seatWall = opposite[tvWall];
      const s = p.along(seatWall, u.w, u.d, { clear: 18, prefer: 'center' });
      if (s !== null) {
        sofa = p.put({ ...spec, wall: seatWall }, p.body(seatWall, s, u.w, u.d));
        continue;
      }
    }
    if (u.type === 'coffee-table' && sofa?.wall) {
      const sw = sofa.wall;
      const r: Rect = horiz(sw) ? { x: sofa.x + (sofa.w - u.w) / 2, y: sw === 'top' ? sofa.y + sofa.h + 18 : sofa.y - 18 - u.d, w: u.w, h: u.d } : { x: sw === 'left' ? sofa.x + sofa.w + 18 : sofa.x - 18 - u.d, y: sofa.y + (sofa.h - u.w) / 2, w: u.d, h: u.w };
      if (p.free(r)) {
        p.put(spec, r);
        continue;
      }
    }
    if (u.type === 'dining') {
      const along = p.L >= p.W;
      const w = along ? u.w : u.d;
      const h = along ? u.d : u.w;
      const r: Rect = { x: (p.L - w) / 2, y: (p.W - h) / 2, w, h };
      if (p.free(r) && p.free({ x: r.x - 30, y: r.y - 30, w: r.w + 60, h: r.h + 60 }, undefined, true)) {
        const it = p.put(spec, r);
        p.zones.push({ rect: { x: r.x - 36, y: r.y - 36, w: r.w + 72, h: r.h + 72 }, owner: it.key });
      } else miss(u, `Needs about ${ft(w + 60)} x ${ft(h + 60)} of open floor with the chairs; there is not that much free.`);
      continue;
    }
    // A tall unit for the TV ("TV tall unit, left side") stands right beside the TV unit.
    const tvUnit = p.items.find((x) => x.wall && x.wall === tvWall);
    if (u.type === 'tall' && /\btv\b/i.test(u.label) && tvUnit?.wall) {
      const ts = horiz(tvUnit.wall) ? tvUnit.x : tvUnit.y;
      const leftFirst = /\bleft\b/i.test(u.label);
      const spots = leftFirst ? [ts - u.w, ts + tvUnit.size[0]] : [ts + tvUnit.size[0], ts - u.w];
      const at = spots.find((sp) => sp >= 0 && sp + u.w <= p.len(tvUnit.wall!) && !p.underWindow(tvUnit.wall!, sp, u.w) && p.free(p.body(tvUnit.wall!, sp, u.w, u.d)));
      if (at !== undefined) {
        p.put({ ...spec, wall: tvUnit.wall, tall: true }, p.body(tvUnit.wall, at, u.w, u.d));
        continue;
      }
    }
    const prefer = u.type === 'tv' ? 'center' : u.type === 'table' ? 'window' : 'corner';
    const walls = first(u, u.type === 'table' && p.windowsOn[0] ? [p.windowsOn[0].wall, ...p.wallOrder([p.windowsOn[0].wall])] : p.wallOrder());
    const it = p.onWall(spec, walls, u.d, { tall, prefer });
    if (!it) miss(u);
    else if (u.type === 'tv') tvWall = it.wall ?? null;
  }
  checkSpace(p, warnings, notes);
  return { L: o.L, W: o.W, door: o.door, windows: o.windows, items: p.items, notFit, notes, warnings };
}
