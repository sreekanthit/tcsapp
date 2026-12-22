/**
 * QUOTATION + FLOOR PLAN → FURNITURE LAYOUT.
 *
 * Takes the lines of a quotation (from the app, or read from a quotation PDF) and the rooms of a
 * floor plan (a saved plan, or one read from an uploaded PDF / picture), puts each quotation item
 * in the room it belongs to, and lays it out against the walls with layoutRoom(). Items with no
 * size, no matching room or no free wall are listed, never guessed.
 *
 * Sizes inside are inches. Quotation lengths, widths and heights are feet.
 */
import type { QuoteItem } from '../journey/types';
import type { FloorPlan, PlanRoomKind } from '../../types';
import { guessKind, roomInches } from '../plan/plan';
import { layoutRoom, type LayoutType, type LayoutUnit, type RoomLayout, type Wall } from './designAgent';

export interface LayoutRoomInput {
  id: string;
  name: string;
  kind: PlanRoomKind;
  /** Inches; 0 = not known yet. */
  L: number;
  W: number;
  /** open = no door leaf (an open side or an arch), only the opening. */
  door: { wall: Wall; from: number; width: number; open?: boolean } | null;
  windows: { wall: Wall; from: number; width: number }[];
  /** Where the room sits on the plan picture (for the overview), plan pixels. */
  rect?: { x: number; y: number; w: number; h: number };
}

/** One quotation line, as the layout reads it (sizes in feet, may be missing). */
export interface LayoutQuoteLine {
  id: string;
  room: string;
  name: string;
  length: number | null;
  width: number | null;
  height: number | null;
  quantity: number;
  unit: string;
}

export interface ClassifiedLine {
  line: LayoutQuoteLine;
  /** null = not something that stands on the floor (ceiling, paint, electrical, labour...). */
  type: LayoutType | null;
  /** Why it is not drawn, when it is not. */
  skip?: string;
  units: LayoutUnit[];
}

const RULES: { re: RegExp; type: LayoutType | null; d: number; h: number; skip?: string }[] = [
  { re: /\bloft\b/i, type: null, d: 0, h: 0, skip: 'Sits above another unit (loft), so it is not drawn on the floor.' },
  { re: /\b(wall\s*cabinets?|upper\s*cabinets?|overhead)\b/i, type: null, d: 0, h: 0, skip: 'Wall cabinets hang above the counter; shown as the dashed line on the kitchen run.' },
  { re: /\b(counter\s*top|countertop|granite|quartz)\b/i, type: null, d: 0, h: 0, skip: 'Countertop sits on the base cabinets.' },
  { re: /\b(above|wall[\s-]*mounted|wall[\s-]*hung)\b/i, type: null, d: 0, h: 0, skip: 'Fixed high on the wall, so it is not drawn on the floor.' },
  { re: /\b(beadings?|panel|panell?ing|partition|arch|frame|back\s*wall|wall\s*design|mirror|cladding|moulding|molding)\b/i, type: null, d: 0, h: 0, skip: 'Wall finish or panel, not a floor unit, so it is not drawn.' },
  { re: /\bbreakfast\b/i, type: 'table', d: 24, h: 34 },
  { re: /\b(false\s*ceiling|ceiling|cove|downlights?|led|lights?|paint|painting|electrical|wiring|plumbing|civil|tiles?|flooring|wallpaper|curtains?|blinds?|labour|transport|installation|sink|tap|chimney|hob|appliances?|accessor(?:y|ies)|basket|handles?|hinges?|hardware)\b/i, type: null, d: 0, h: 0, skip: 'Not a floor unit, so it is not drawn.' },
  { re: /\b(base\s*cabinets?|kitchen\s*cabinets?|modular\s*kitchen|kitchen\s*base|kitchen)\b/i, type: 'kitchen', d: 24, h: 34 },
  { re: /\b(tall\s*unit|pantry|utility\s*unit|broom)\b/i, type: 'tall', d: 24, h: 84 },
  { re: /\b(wardrobe|w\s*\/\s*robe|almirah|closet)\b/i, type: 'wardrobe', d: 24, h: 84 },
  { re: /\b(side\s*table|bedside|night\s*stand)\b/i, type: 'side-table', d: 18, h: 22 },
  { re: /\b(bed|cot)\b/i, type: 'bed', d: 78, h: 18 },
  { re: /\b(tv|t\.v\.|television|entertainment)\b/i, type: 'tv', d: 16, h: 84 },
  { re: /\b(coffee\s*table|centre\s*table|center\s*table)\b/i, type: 'coffee-table', d: 24, h: 16 },
  { re: /\b(sofa|couch|seater)\b/i, type: 'sofa', d: 36, h: 32 },
  { re: /\b(dining\s*table|dining)\b/i, type: 'dining', d: 36, h: 30 },
  { re: /\b(pooja|puja|mandir|temple|prayer)\b/i, type: 'pooja', d: 18, h: 72 },
  { re: /\b(study|desk|work\s*table|computer\s*table|office\s*table)\b/i, type: 'table', d: 24, h: 30 },
  { re: /\b(dresser|dressing|vanity|console)\b/i, type: 'wall-unit', d: 18, h: 30 },
  { re: /\b(crockery|bar\s*unit|book\s*(shelf|case)|shelf|shelves|display|storage|cabinet|unit|shoe\s*rack|chest)\b/i, type: 'wall-unit', d: 16, h: 36 },
];
/** Usual sizes (inches) for items that a quotation often lists by count only. */
const USUAL: Partial<Record<LayoutType, [number, number]>> = { 'side-table': [18, 18], 'coffee-table': [42, 24], sofa: [84, 36], dining: [66, 36] };
const BEDS: [RegExp, number, number][] = [
  [/\bking\b/i, 72, 78],
  [/\bqueen\b/i, 60, 78],
  [/\bdouble\b/i, 48, 75],
  [/\b(single|bunk)\b/i, 36, 75],
];

/** What a quotation line is and how big it is on the floor. */
const KITCHEN_BASE = /\b(base\s*units?|base\s*cabinets?|bottom\s*units?|counter(?!\s*top)|hob\s*side|sink\s*side)\b/i;

export function classifyLine(line: LayoutQuoteLine): ClassifiedLine {
  const text = line.name;
  // In a kitchen, "Base Unit – East Wall" is a kitchen run (elsewhere "base unit" is storage).
  const kitchenRun = /kitchen/i.test(line.room) && KITCHEN_BASE.test(text) && !/\bbreakfast\b/i.test(text);
  const rule = kitchenRun ? RULES.find((r) => r.type === 'kitchen') : RULES.find((r) => r.re.test(text));
  if (!rule) return { line, type: null, skip: 'Not a furniture item, so it is not drawn. If it is one, rename it (for example "Wardrobe").', units: [] };
  if (!rule.type) return { line, type: null, skip: rule.skip, units: [] };
  const t = rule.type;
  const L = line.length ? line.length * 12 : 0;
  const Wd = line.width ? line.width * 12 : 0;
  const H = line.height ? line.height * 12 : 0;
  const unit = line.unit.toLowerCase();
  const count = unit === 'nos' || unit === 'no' || unit === 'pcs' || unit === 'set' || unit === 'sets' || unit === 'unit' ? Math.max(1, Math.min(8, Math.round(line.quantity || 1))) : 1;
  let w = L;
  let d = Wd && Wd < (L || 1e9) ? Wd : rule.d;
  let h = H || rule.h;
  if (t === 'kitchen' && !w && (unit === 'rft' || unit === 'ft' || unit === 'rmt')) w = unit === 'rmt' ? line.quantity * 39.37 : line.quantity * 12;
  if (!w && unit === 'sqft' && H && line.quantity) w = (line.quantity * 144) / H; // front area / height
  if (t === 'bed') {
    const b = BEDS.find(([re]) => re.test(text));
    if (!w && b) w = b[1];
    if (b) d = Wd && Wd > w ? Wd : b[2];
    else if (Wd && Wd > w) d = Wd;
    else d = Math.max(75, Wd);
  }
  if (!w && USUAL[t]) [w, d] = USUAL[t]!;
  if (!w) return { line, type: t, skip: 'The quotation gives no length for it. Add the length (in feet) to have it drawn.', units: [] };
  if (t === 'kitchen') {
    d = 24;
    h = 34;
  }
  if (t === 'sofa' && Wd) d = Wd;
  w = Math.round(w);
  d = Math.round(d);
  h = Math.round(h);
  const source = `${line.room || 'No room'} · ${line.name}`;
  // "East wall" in the name: put it on that wall (when the plan's north is known).
  const compass = (/\b(north|south|east|west)\s*(?:side\s*)?wall\b/i.exec(text)?.[1].toLowerCase() as LayoutUnit['compass']) ?? undefined;
  const label = line.name.replace(/\s*[–-]\s*(north|south|east|west)\s*wall\b/i, '').trim();
  const units: LayoutUnit[] = Array.from({ length: count }, () => ({ label, type: t, w, d, h, source, compass }));
  return { line, type: t, units };
}

/* ---------- Matching quotation rooms to plan rooms ---------- */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const number = (s: string) => Number(/\b(\d)\b/.exec(s)?.[1] ?? 0);
const master = (s: string) => /\b(master|m\s*bed|mbr|m\.?\s*bed)/i.test(s);

/** For each quotation room, the plan room it most likely is (or '' when none fits). */
export function matchRooms(quoteRooms: string[], rooms: LayoutRoomInput[]): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  const kindOf = (s: string): PlanRoomKind => (/\b(toilet|wash\s*rooms?|bath|wc)\b/i.test(s) ? 'toilet' : /\b(hall|living|drawing|lounge|family)\b/i.test(s) ? 'living' : guessKind(s));
  // A quotation often lists "Drawing room" and "Dining area" for one plan room "Drawing / Dining".
  const word = (q: string) => /\b(drawing|dining|living|kitchen|puja|pooja|utility|master|sit\s*out|balcony)\b/i.exec(q)?.[1].toLowerCase().replace('pooja', 'puja');
  // Exact names first, then the same kind (master to master, numbers to numbers), then in order.
  const bedroomish = (k: PlanRoomKind) => k === 'master' || k === 'bedroom' || k === 'kids' || k === 'guest';
  for (const pass of [0, 1, 2, 3]) {
    for (const q of quoteRooms) {
      if (out[q] !== undefined) continue;
      const k = kindOf(q);
      const cands = rooms.filter((r) => !used.has(r.id));
      let hit: LayoutRoomInput | undefined;
      if (pass === 0) hit = cands.find((r) => norm(r.name) === norm(q)) ?? (word(q) ? rooms.find((r) => r.name.toLowerCase().replace('pooja', 'puja').includes(word(q)!)) : undefined);
      if (pass === 1) hit = cands.find((r) => r.kind === k && master(r.name) === master(q) && (!number(q) || number(r.name) === number(q)));
      if (pass === 2) hit = cands.find((r) => r.kind === k);
      if (pass === 3 && bedroomish(k)) hit = cands.find((r) => bedroomish(r.kind));
      if (hit) {
        out[q] = hit.id;
        // A room named in both ("Drawing / Dining") may take more than one quotation room.
        if (!(pass === 0 && word(q))) used.add(hit.id);
      }
    }
  }
  for (const q of quoteRooms) if (out[q] === undefined) out[q] = '';
  return out;
}

/* ---------- Rooms from a floor plan ---------- */

/** The rooms of a floor plan in inches, with the door and windows marked on it. */
export function roomsFromPlan(plan: FloorPlan): LayoutRoomInput[] {
  const scaled = plan.pxPerInch > 0;
  return plan.rooms.map((r) => {
    const size = scaled ? roomInches(plan, r) : { w: 0, h: 0 };
    const ops = (plan.openings ?? []).filter((o) => o.roomId === r.id);
    const door = ops.find((o) => o.kind === 'door');
    return {
      id: r.id,
      name: r.name,
      kind: r.kind,
      L: Math.round(size.w),
      W: Math.round(size.h),
      door: door ? { wall: door.side as Wall, from: Math.round(door.offset), width: Math.round(door.width) } : null,
      windows: ops.filter((o) => o.kind === 'window').map((o) => ({ wall: o.side as Wall, from: Math.round(o.offset), width: Math.round(o.width) })),
      rect: { x: r.x, y: r.y, w: r.w, h: r.h },
    };
  });
}

/* ---------- The whole job ---------- */

export interface QuoteLayoutResult {
  rooms: { room: LayoutRoomInput; quoteRooms: string[]; layout: RoomLayout | null; question?: string; lines: ClassifiedLine[]; /** Set when the plan marks no door and one was assumed. */ assumedDoor?: string }[];
  /** Items that could not be put on the plan, with the reason. */
  notFit: { room: string; label: string; reason: string }[];
  /** Lines that are not floor units (ceiling, paint, lofts...). */
  notDrawn: { room: string; label: string; reason: string }[];
  /** True when the quotation names compass walls and north was taken as the top of the plan. */
  northAssumed?: boolean;
}

export function buildQuoteLayout(lines: LayoutQuoteLine[], rooms: LayoutRoomInput[], mapping: Record<string, string>, north?: Wall): QuoteLayoutResult {
  const classified = lines.map(classifyLine);
  const notFit: QuoteLayoutResult['notFit'] = [];
  const notDrawn: QuoteLayoutResult['notDrawn'] = [];
  for (const c of classified) {
    if (c.units.length) continue;
    if (c.type) notFit.push({ room: c.line.room, label: c.line.name, reason: c.skip ?? 'No size.' });
    else notDrawn.push({ room: c.line.room, label: c.line.name, reason: c.skip ?? '' });
  }
  const out: QuoteLayoutResult['rooms'] = [];
  // Plans are drawn north up unless they say otherwise.
  const northAssumed = !north && classified.some((c) => c.units.some((u) => u.compass));
  if (northAssumed) north = 'top';
  for (const room of rooms) {
    const quoteRooms = Object.keys(mapping).filter((q) => mapping[q] === room.id);
    const mine = classified.filter((c) => quoteRooms.includes(c.line.room));
    const units = mine.flatMap((c) => c.units);
    if (!quoteRooms.length) {
      out.push({ room, quoteRooms, layout: null, lines: mine });
      continue;
    }
    let question: string | undefined;
    if (!(room.L >= 36 && room.W >= 36) && units.length) question = `What is the size of ${room.name}? Enter its length and width.`;
    // Most plans do not label every door. Rather than stop, draw one at the left end of the bottom wall
    // and say so on the drawing, so the designer can move it in step 1.
    let assumedDoor: string | undefined;
    let door = room.door;
    if (!door && !question) {
      // Keep the walls the quotation names (Base unit – East wall...) free of the door.
      const CW: Wall[] = ['top', 'right', 'bottom', 'left'];
      const COMPASS = ['north', 'east', 'south', 'west'];
      const asked = new Set(units.filter((u) => u.compass && north).map((u) => CW[(CW.indexOf(north!) + COMPASS.indexOf(u.compass!)) % 4]));
      const wall = (['bottom', 'left', 'top', 'right'] as Wall[]).find((w) => !asked.has(w)) ?? 'bottom';
      const len = wall === 'top' || wall === 'bottom' ? room.L : room.W;
      if (/puja|pooja|prayer/i.test(room.name)) {
        // A puja area usually opens fully to the room in front, with no door swinging in.
        door = { wall, from: 0, width: len, open: true };
        assumedDoor = `The plan does not mark a door here, so the ${wall} side is drawn open, as puja areas usually are. If it has a door, set it in step 1 and the layout redraws.`;
      } else {
        door = { wall, from: 6, width: room.kind === 'toilet' ? 30 : 36 };
        const where = wall === 'bottom' || wall === 'top' ? 'at the left' : 'near the top';
        assumedDoor = `The plan does not mark this room's door, so it is drawn on the ${wall} wall ${where}. If it is elsewhere, set the door in step 1 and the layout redraws.`;
      }
    }
    if (question || !units.length) {
      out.push({ room, quoteRooms, layout: null, question, lines: mine });
      if (question) for (const u of units) notFit.push({ room: room.name, label: u.label, reason: 'Waiting for the room size.' });
      continue;
    }
    const layout = layoutRoom({ L: room.L, W: room.W, door: door!, windows: room.windows, swingIn: !door!.open, north, units });
    for (const n of layout.notFit) notFit.push({ room: room.name, label: n.label, reason: n.reason });
    out.push({ room, quoteRooms, layout, lines: mine, assumedDoor });
  }
  // Quotation rooms with no room on the plan.
  for (const [q, id] of Object.entries(mapping)) {
    if (id) continue;
    for (const c of classified.filter((x) => x.line.room === q && x.units.length)) notFit.push({ room: q, label: c.line.name, reason: `There is no "${q}" on the plan. Pick the plan room it belongs to.` });
  }
  return { rooms: out, notFit, notDrawn, northAssumed };
}

/** Quotation lines from the app's own quotation items. */
export const linesFromQuote = (items: QuoteItem[]): LayoutQuoteLine[] =>
  items
    .filter((i) => (i.name || i.description || '').trim())
    .map((i, k) => ({ id: `q${k}`, room: (i.room || '').trim() || 'General', name: (i.name || i.description).trim().slice(0, 80), length: i.length ?? null, width: i.width ?? null, height: i.height ?? null, quantity: Number(i.quantity) || 0, unit: i.unit || 'nos' }));

/* ---------- Reading a quotation PDF ---------- */

const ROOM_LINE = /^(?:\d+[.)]?\s*)?(master\s*bed\s*room|master\s*bedroom|m\.?\s*bed\s*room|bed\s*room\s*\d?|bedroom\s*\d?|kids?\s*(?:bed\s*)?room|guest\s*(?:bed\s*)?room|kitchen|utility|living(?:\s*room)?|hall|drawing(?:\s*room)?|dining(?:\s*area|\s*room)?|foyer|pooja(?:\s*room)?|puja(?:\s*room)?|study(?:\s*room)?|balcony|family\s*lounge|home\s*office)\b/i;
export const SIZE3 = /(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in))?\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in))?(?:\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?)?/;
const QTY_UNIT = /(\d+(?:\.\d+)?)\s*(sqft|sq\.?\s*ft|rft|r\.?\s*ft|nos|no\.?|pcs|sets?|rmt)\b/i;

/** Reads the room headings and item lines out of a quotation PDF (best effort; checked by the designer). */
export async function linesFromQuotePdf(file: File): Promise<{ lines: LayoutQuoteLine[]; text: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const rows: string[] = [];
  const pages: PdfWord[][] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    pages.push((tc.items as { str?: string; transform?: number[] }[]).filter((it) => (it.str ?? '').trim() && it.transform).map((it) => ({ s: it.str!.trim(), x: it.transform![4], y: it.transform![5] })));
    // Group the words into lines by their height on the page.
    const byY = new Map<number, { x: number; s: string }[]>();
    for (const it of tc.items as { str?: string; transform?: number[] }[]) {
      const s = (it.str ?? '').trim();
      if (!s || !it.transform) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!byY.has(y)) byY.set(y, []);
      byY.get(y)!.push({ x: it.transform[4], s });
    }
    for (const y of [...byY.keys()].sort((a, b) => b - a)) rows.push(byY.get(y)!.sort((a, b) => a.x - b.x).map((w) => w.s).join(' '));
  }
  // A quotation laid out in columns (S.No | Particulars | Description | Area/Nos ...) is read by
  // column; anything else line by line.
  const byColumns = linesFromQuoteColumns(pages);
  return { lines: byColumns?.length ? byColumns : linesFromQuoteText(rows), text: rows.length };
}

export type PdfWord = { s: string; x: number; y: number };
const SIZE_LINE = /\d+\s*'\s*(?:\d+(?:\.\d+)?\s*")?\s*[xX×]\s*\d+\s*'/;
const QTY_RE = /^(\d+(?:\.\d+)?)\s*(sft|sq\.?\s*ft|sqft|rft|r\.?\s*ft|rmt|nos?\.?|pcs|sets?|units?)\b/i;
const feetOf = (t: string): number | null => {
  const m = /(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*")?/.exec(t);
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) / 12 : 0) : null;
};

/** Reads a quotation table by its columns (S.No, Particulars, Area/Nos): one block per item number. */
export function linesFromQuoteColumns(pages: PdfWord[][]): LayoutQuoteLine[] | null {
  // The header row gives the columns.
  let cols: { part: number; desc: number; qty: number } | null = null;
  for (const words of pages) {
    const sno = words.find((w) => /^s\.?\s*no\.?$/i.test(w.s));
    const part = words.find((w) => /^(particulars|item|items|item\s*name)$/i.test(w.s) && (!sno || Math.abs(w.y - sno.y) < 4));
    const desc = words.find((w) => /^(description|details|specification)$/i.test(w.s) && part && Math.abs(w.y - part.y) < 4);
    const qty = words.find((w) => /^(area\s*\/\s*nos|qty|quantity|area|nos)$/i.test(w.s) && part && Math.abs(w.y - part.y) < 4);
    if (sno && part && desc && qty) {
      cols = { part: part.x, desc: desc.x, qty: qty.x };
      break;
    }
  }
  if (!cols) return null;
  const C = cols;
  const out: LayoutQuoteLine[] = [];
  let room = 'General';
  for (const words of pages) {
    const header = words.find((w) => /^(particulars|item|items)$/i.test(w.s));
    const top = header ? header.y - 2 : Infinity;
    const nums = words.filter((w) => w.x < C.part - 2 && /^\d+(\.\d+)?\.?$/.test(w.s) && w.y < top).sort((a, b) => b.y - a.y);
    const partWords = words.filter((w) => w.x >= C.part - 6 && w.x < C.desc - 4 && w.y < top);
    const qtyWords = words.filter((w) => w.x >= C.qty - 30 && w.x < C.qty + 90 && QTY_RE.test(w.s));
    const lineH = 11;
    nums.forEach((n, k) => {
      const prevY = k ? nums[k - 1].y : top;
      const nextY = k + 1 < nums.length ? nums[k + 1].y : -Infinity;
      const hi = Math.min(prevY - 1, (prevY + n.y) / 2 + (k ? 0 : lineH * 3));
      const lo = Math.max(nextY + 1, (n.y + nextY) / 2, n.y - lineH * 3.5);
      const mine = partWords.filter((w) => w.y <= hi && w.y >= lo).sort((a, b) => b.y - a.y || a.x - b.x);
      // Words on one height make one line.
      const texts: string[] = [];
      let lastY = Infinity;
      for (const w of mine) {
        if (Math.abs(w.y - lastY) < 3) texts[texts.length - 1] += ` ${w.s}`;
        else texts.push(w.s);
        lastY = w.y;
      }
      if (/^\d+\.?$/.test(n.s)) {
        // A section number: its words are the room ("1  DRAWING ROOM").
        const head = partWords.filter((w) => Math.abs(w.y - n.y) < 3).map((w) => w.s).join(' ').trim();
        if (head) room = head.replace(/\s+/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
        return;
      }
      const sizeText = texts.find((t) => SIZE_LINE.test(t) && !/^previous|^earlier|^old/i.test(t));
      const name = texts
        .filter((t) => !SIZE_LINE.test(t) && !/^(previous|earlier|old)\b/i.test(t) && !/^lump\s*sum$/i.test(t) && !QTY_RE.test(t))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      if (!name) return;
      const q = qtyWords.find((w) => Math.abs(w.y - n.y) < lineH * 1.6);
      const qm = q ? QTY_RE.exec(q.s) : null;
      const unitRaw = qm ? qm[2].toLowerCase().replace(/[^a-z]/g, '') : 'nos';
      const unit = /^s/.test(unitRaw) ? 'sqft' : /^r/.test(unitRaw) ? (unitRaw === 'rmt' ? 'rmt' : 'rft') : 'nos';
      let length: number | null = null;
      let height: number | null = null;
      if (sizeText) {
        const [a, b] = sizeText.split(/[xX×]/);
        length = feetOf(a);
        // An area rate (sq.ft) measures the front: width x height.
        height = feetOf(b);
      }
      out.push({ id: `c${out.length}`, room, name, length, width: null, height, quantity: qm ? Number(qm[1]) : 1, unit });
    });
  }
  return out;
}

const FIELD = /^(group|model|shutter|carcass|finish|material|width|depth|height|hsn|accessor|•|-\s|\(mm\)|sizes?\b|layout\b|units\b|laminates?\b|inside\b|doors?\b|drawers?\b)/i;
/** The room a line's own name points to ("Master Wardrobe", "Living TV Unit"). */
function roomFromName(name: string): string | null {
  if (/\bmaster\b|\bm\.?\s*bed/i.test(name)) return 'Master Bedroom';
  if (/\bkids?\b|\bchild/i.test(name)) return "Kids' Bedroom";
  if (/\bguest\b/i.test(name)) return 'Guest Bedroom';
  const bed = /\bbed\s*-?\s*room\s*-?\s*(\d)/i.exec(name);
  if (bed) return `Bedroom ${bed[1]}`;
  if (/\b(living|hall|drawing)\b/i.test(name)) return 'Living';
  if (/\bdining\b/i.test(name)) return 'Dining';
  if (/\b(pooja|puja)\b/i.test(name)) return 'Pooja';
  if (/\butility\b/i.test(name)) return 'Utility';
  if (/\bkitchen\b/i.test(name)) return 'Kitchen';
  return null;
}

/** Room headings and item lines from the text lines of a quotation (best effort). */
export function linesFromQuoteText(rows: string[]): LayoutQuoteLine[] {
  const lines: LayoutQuoteLine[] = [];
  let room = 'General';
  let last: LayoutQuoteLine | null = null;
  for (const raw of rows) {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text || text.length > 200) continue;
    // "Width: 3200" (mm) anywhere on a line fills in the item it belongs to.
    const dims = [...text.matchAll(/\b(width|depth|height)\s*:\s*(\d+(?:\.\d+)?)\s*(mm)?/gi)];
    const applyDims = (to: LayoutQuoteLine | null) => {
      if (!to) return;
      for (const m of dims) {
        const v = Number(m[2]);
        const feet = Math.round((m[3] || v > 60 ? v / 304.8 : v) * 100) / 100;
        const k = m[1].toLowerCase();
        if (k === 'width') to.length = feet;
        else if (k === 'depth') to.width = feet;
        else to.height = feet;
      }
    };
    if (FIELD.test(text)) {
      applyDims(last);
      continue;
    }
    const head = ROOM_LINE.exec(text);
    // A room heading: the room name with little else on the line.
    if (head && text.replace(head[0], '').replace(/[^a-z]/gi, '').length < 12 && !SIZE3.test(text)) {
      room = head[0].replace(/^\d+[.)]?\s*/, '').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());
      continue;
    }
    const cls = RULES.find((r) => r.re.test(text));
    if (!cls) continue;
    const name = text
      .replace(/^\d+(?:\.\d+)?[.)]?\s*(?:[A-Z]{1,3}\d{1,2}\s+)?/, '')
      .split(/\s{2,}|\s(?=\d+(?:\.\d+)?\s*(?:'|ft|feet|x|X|×))/)[0]
      .replace(/(?:[₹,•]|\bRs\.?\s*\d|\bINR\b|\b(?:width|depth|height|group|model|shutter|carcass)\b\s*:?).*$/i, '')
      .trim()
      .replace(/[\s\-–:]+$/, '')
      .slice(0, 60);
    if (!name || name.length < 3 || /^(total|sub\s*total|grand|gst|tax|amount|rate|sr\.?\s*no|s\.?\s*no|unit|units|sqft|nos|pcs|rs\b)/i.test(name)) continue;
    const sz = SIZE3.exec(text);
    const ft = (a?: string, b?: string) => (a ? Number(a) + (b ? Number(b) / 12 : 0) : null);
    let length: number | null = null;
    let width: number | null = null;
    let height: number | null = null;
    if (sz) {
      length = ft(sz[1], sz[2]);
      const second = ft(sz[3], sz[4]);
      const third = sz[5] ? Number(sz[5]) : null;
      // "8' x 7'" on a wardrobe is width x height; with three numbers it is L x W x H.
      if (third !== null) {
        width = second;
        height = third;
      } else if (cls.type === 'wardrobe' || cls.type === 'tv' || cls.type === 'tall' || cls.type === 'wall-unit' || cls.type === 'pooja') height = second;
      else width = second;
    }
    const qu = QTY_UNIT.exec(text);
    const named = room === 'General' ? roomFromName(name) : null;
    last = { id: `p${lines.length}`, room: named ?? room, name, length, width, height, quantity: qu ? Number(qu[1]) : 1, unit: qu ? qu[2].toLowerCase().replace(/[^a-z]/g, '').replace(/^no$/, 'nos') : 'nos' };
    lines.push(last);
    applyDims(last);
  }
  return lines;

}

/* ---------- Room sizes written on the plan ---------- */

const ROOM_NAME = /\b(m\.?\s*bed|bed\s*-?\s*room|bedroom|master|kids|guest|kitchen|living|dining|drawing|hall|toilet|bath|wc|puja|pooja|utility|balcony|sit\s*-?\s*out|study|foyer|store|dress(?:ing)?|family|lounge)\b/i;

/**
 * Room sizes printed under the room names ("BED ROOM-1 3050x3660", "KITCHEN 11'0"x8'1"") are more
 * exact than the room outline, so they win. The first number runs left to right on the plan.
 * Rooms whose outline was not found still come in, from their name and size, without a place.
 */
export function withPrintedSizes(rooms: LayoutRoomInput[], labels: { text: string; x: number; y: number; w: number; h: number }[], parse: (t: string) => [number, number] | null): LayoutRoomInput[] {
  const names = labels.filter((l) => ROOM_NAME.test(l.text) && !parse(l.text));
  const sizes = labels.map((l) => ({ l, v: parse(l.text) })).filter((x): x is { l: (typeof labels)[number]; v: [number, number] } => !!x.v);
  const out = rooms.map((r) => ({ ...r }));
  const key = (t: string) => t.toLowerCase().replace(/^[\d\s.)]+/, '').replace(/[^a-z0-9]/g, '');
  const inRect = (r: LayoutRoomInput, x: number, y: number) => !!r.rect && x >= r.rect.x && x <= r.rect.x + r.rect.w && y >= r.rect.y && y <= r.rect.y + r.rect.h;
  // An outline that holds another room's name was traced too wide: keep the room, drop its outline and door.
  for (const r of out) {
    if (!r.rect) continue;
    const others = names.filter((n) => key(n.text) !== key(r.name) && inRect(r, n.x + n.w / 2, n.y + n.h / 2));
    if (others.length) {
      r.rect = undefined;
      r.door = null;
      r.windows = [];
    }
  }
  const used = new Set<number>();
  const claimed = new Set<string>();
  for (const n of names) {
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    // The size label just under (or beside) the name.
    let best = -1;
    let bestD = Infinity;
    sizes.forEach((s, k) => {
      if (used.has(k)) return;
      const sx = s.l.x + s.l.w / 2;
      const sy = s.l.y + s.l.h / 2;
      const dy = sy - cy;
      const dx = Math.abs(sx - cx);
      if (dy < -n.h * 0.5 || dy > n.h * 4 || dx > Math.max(n.w, s.l.w) * 0.9 + n.h) return;
      const d = dy + dx * 0.5;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    const name = n.text.replace(/^[\d\s.)]+/, '').replace(/[^a-z0-9 ./-]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s./-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\bDinin\b/, 'Dining').replace(/\bDrawin\b/, 'Drawing').replace(/\bKitche\b/, 'Kitchen');
    if (best >= 0) used.add(best);
    const size = best >= 0 ? sizes[best].v : null;
    // The room traced from this very name, else an unnamed outline around it.
    const room = out.find((r) => !claimed.has(r.id) && key(r.name) === key(name)) ?? out.find((r) => !claimed.has(r.id) && inRect(r, cx, cy) && !names.some((m) => m !== n && key(m.text) === key(r.name)));
    if (room) {
      claimed.add(room.id);
      if (key(room.name) === key(name)) room.name = name;
      if (size) {
        room.L = Math.round(size[0]);
        room.W = Math.round(size[1]);
      }
    } else if (!out.some((r) => key(r.name) === key(name))) {
      const id = `label-${out.length}`;
      claimed.add(id);
      out.push({ id, name, kind: guessKind(name), L: size ? Math.round(size[0]) : 0, W: size ? Math.round(size[1]) : 0, door: null, windows: [] });
    }
  }
  return out;
}

/**
 * Which side of the plan is north, from the compass letters printed on it (N above S means north is at
 * the top). Returns null when no compass is found.
 */
export function northFromLabels(labels: { text: string; x: number; y: number; w: number; h: number }[]): Wall | null {
  const ones = labels.filter((l) => l.text.trim().length === 1);
  const pick = (c: string) => ones.filter((l) => l.text.trim().toUpperCase() === c);
  const mid = (l: (typeof labels)[number]) => [l.x + l.w / 2, l.y + l.h / 2];
  let best: { d: number; wall: Wall } | null = null;
  for (const n of pick('N')) {
    const [nx, ny] = mid(n);
    for (const s of pick('S')) {
      const [sx, sy] = mid(s);
      const d = Math.hypot(sx - nx, sy - ny);
      if (d < n.h * 1.5 || d > n.h * 25) continue;
      // E and W, when read, should sit between them.
      const others = [...pick('E'), ...pick('W')].filter((o) => {
        const [ox, oy] = mid(o);
        return Math.hypot(ox - (nx + sx) / 2, oy - (ny + sy) / 2) < d * 0.8;
      });
      const wall: Wall = Math.abs(sy - ny) >= Math.abs(sx - nx) ? (ny < sy ? 'top' : 'bottom') : nx < sx ? 'left' : 'right';
      const score = d - others.length * n.h * 10;
      if (!best || score < best.d) best = { d: score, wall };
    }
  }
  return best?.wall ?? null;
}
