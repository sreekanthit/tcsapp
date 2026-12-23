/**
 * Drawings of a drawn unit for the client and the workshop: the front with doors shut,
 * the front with doors off (shelves, drawers, rods and every inside size), a side section,
 * and the A3 drawing sheet with a title block and a materials and hardware schedule.
 * Also a DXF of the same drawings, to open and edit in AutoCAD.
 */
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { BRAND } from '../brand';
import { BACK, BOARD, FRONT_LABELS, KIND_PRESETS, drawnBought, frontPanels, inside, walk, type DrawnUnit, type Rect, hasRod } from './model';

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export const ftIn = (mm: number) => {
  const inches = Math.round((mm / 25.4) * 2) / 2;
  const f = Math.floor(inches / 12);
  const i = inches - f * 12;
  return f ? `${f}'${i ? ` ${i}"` : ''}` : `${i}"`;
};

interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer: 'CARCASS' | 'FRONTS' | 'DIMS' | 'HIDDEN';
}
interface Txt {
  x: number;
  y: number;
  text: string;
  size: number;
  layer: 'DIMS' | 'TEXT';
  anchor?: 'start' | 'middle' | 'end';
  rotate?: boolean;
}
export interface Drawing {
  /** Bounds in mm, y up. */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  segs: Seg[];
  texts: Txt[];
  fills: { r: Rect; color: string }[];
}

const rect = (segs: Seg[], r: Rect, layer: Seg['layer']) => {
  segs.push({ x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y, layer }, { x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.h, layer }, { x1: r.x + r.w, y1: r.y + r.h, x2: r.x, y2: r.y + r.h, layer }, { x1: r.x, y1: r.y + r.h, x2: r.x, y2: r.y, layer });
};

/** A size line with ticks and its value. Horizontal when y1 === y2. */
function dim(d: Drawing, a: number, b: number, at: number, horizontal: boolean, size: number) {
  const t = size * 0.4;
  if (horizontal) {
    d.segs.push({ x1: a, y1: at, x2: b, y2: at, layer: 'DIMS' }, { x1: a, y1: at - t, x2: a, y2: at + t, layer: 'DIMS' }, { x1: b, y1: at - t, x2: b, y2: at + t, layer: 'DIMS' });
    d.texts.push({ x: (a + b) / 2, y: at + size * 0.35, text: `${Math.round(b - a)}`, size, layer: 'DIMS', anchor: 'middle' });
  } else {
    d.segs.push({ x1: at, y1: a, x2: at, y2: b, layer: 'DIMS' }, { x1: at - t, y1: a, x2: at + t, y2: a, layer: 'DIMS' }, { x1: at - t, y1: b, x2: at + t, y2: b, layer: 'DIMS' });
    d.texts.push({ x: at - size * 0.35, y: (a + b) / 2, text: `${Math.round(b - a)}`, size, layer: 'DIMS', anchor: 'middle', rotate: true });
  }
}

/** The front: doors shut (open = false) or doors off, showing the inside (open = true). */
export function frontDrawing(u: DrawnUnit, open: boolean): Drawing {
  const fs = Math.max(30, Math.min(60, Math.max(u.width, u.height) / 40));
  const d: Drawing = { minX: -fs * 4, minY: -fs * 4, maxX: u.width + fs * 4, maxY: u.height + fs * 3.5, segs: [], texts: [], fills: [] };
  const { leaves, lines } = walk(u);
  rect(d.segs, { x: 0, y: 0, w: u.width, h: u.height }, 'CARCASS');
  if (u.plinth > 0) rect(d.segs, { x: BOARD, y: 0, w: u.width - 2 * BOARD, h: u.plinth }, 'CARCASS');
  if (open) {
    const ins = inside(u);
    rect(d.segs, ins, 'CARCASS');
    for (const l of lines) {
      rect(d.segs, l.rect, 'CARCASS');
      d.fills.push({ r: l.rect, color: '#d8cdb8' });
    }
    for (const l of leaves) {
      const f = l.node.front ?? 'open';
      const cx = l.rect.x + l.rect.w / 2;
      const cy = l.rect.y + l.rect.h / 2;
      if (hasRod(l.node)) {
        const y = l.rect.y + l.rect.h - 60;
        d.segs.push({ x1: l.rect.x, y1: y, x2: l.rect.x + l.rect.w, y2: y, layer: 'FRONTS' });
      }
      const label = hasRod(l.node) ? 'Hanging' : f === 'open' ? 'Open' : f === 'rod' ? 'Hanging' : f === 'drawer' ? 'Drawer' : f === 'flap' ? 'Flap' : 'Shelf space';
      if (l.rect.w > fs * 3 && l.rect.h > fs * 1.6) d.texts.push({ x: cx, y: cy + fs * 0.6, text: label, size: fs * 0.7, layer: 'TEXT', anchor: 'middle' });
      if (l.rect.w > fs * 3 && l.rect.h > fs * 2.6) d.texts.push({ x: cx, y: cy - fs * 0.6, text: `${Math.round(l.rect.w)} x ${Math.round(l.rect.h)}`, size: fs * 0.6, layer: 'DIMS', anchor: 'middle' });
    }
  } else {
    for (const f of frontPanels(u)) {
      rect(d.segs, f.rect, 'FRONTS');
      d.fills.push({ r: f.rect, color: u.frontColor });
      // Door swing marks: a V from the hinge side to the middle of the other side.
      if (f.kind === 'door') {
        const hx = f.hinge === 'left' ? f.rect.x : f.rect.x + f.rect.w;
        const ox = f.hinge === 'left' ? f.rect.x + f.rect.w : f.rect.x;
        d.segs.push({ x1: ox, y1: f.rect.y, x2: hx, y2: f.rect.y + f.rect.h / 2, layer: 'HIDDEN' }, { x1: hx, y1: f.rect.y + f.rect.h / 2, x2: ox, y2: f.rect.y + f.rect.h, layer: 'HIDDEN' });
      } else if (f.kind === 'flap') {
        d.segs.push({ x1: f.rect.x, y1: f.rect.y, x2: f.rect.x + f.rect.w / 2, y2: f.rect.y + f.rect.h, layer: 'HIDDEN' }, { x1: f.rect.x + f.rect.w / 2, y1: f.rect.y + f.rect.h, x2: f.rect.x + f.rect.w, y2: f.rect.y, layer: 'HIDDEN' });
      } else {
        const hy = f.rect.y + f.rect.h * 0.75;
        d.segs.push({ x1: f.rect.x + f.rect.w * 0.4, y1: hy, x2: f.rect.x + f.rect.w * 0.6, y2: hy, layer: 'FRONTS' });
      }
    }
    for (const l of leaves) {
      if (l.node.front === 'open' || l.node.front === 'rod') {
        rect(d.segs, l.rect, 'CARCASS');
        if (l.rect.w > fs * 3 && l.rect.h > fs * 1.6) d.texts.push({ x: l.rect.x + l.rect.w / 2, y: l.rect.y + l.rect.h / 2, text: hasRod(l.node) ? 'Hanging' : 'Open', size: fs * 0.7, layer: 'TEXT', anchor: 'middle' });
      }
    }
  }
  // Overall sizes.
  dim(d, 0, u.width, -fs * 2.2, true, fs);
  dim(d, 0, u.height, u.width + fs * 2.2, false, fs);
  // The divider positions along the top (inside widths), the shelf heights along the left.
  if (open) {
    const xs = [inside(u).x, ...lines.filter((l) => l.node.split === 'v' && l.space.y + l.space.h >= inside(u).y + inside(u).h - 1).flatMap((l) => [l.rect.x, l.rect.x + l.rect.w]), inside(u).x + inside(u).w].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 1) dim(d, xs[i], xs[i + 1], u.height + fs * 1.6, true, fs * 0.8);
    const firstCol = leaves.filter((l) => l.rect.x <= inside(u).x + 1).sort((a, b) => a.rect.y - b.rect.y);
    for (const l of firstCol) if (l.rect.h > fs) dim(d, l.rect.y, l.rect.y + l.rect.h, -fs * 1.6, false, fs * 0.8);
  }
  return d;
}

/** Side section: depth across, height up, with the shelves, the plinth and the back. */
export function sideDrawing(u: DrawnUnit): Drawing {
  const fs = Math.max(30, Math.min(60, Math.max(u.depth, u.height) / 30));
  const d: Drawing = { minX: -fs * 3, minY: -fs * 4, maxX: u.depth + fs * 4, maxY: u.height + fs * 2, segs: [], texts: [], fills: [] };
  rect(d.segs, { x: 0, y: 0, w: u.depth, h: u.height }, 'CARCASS');
  d.fills.push({ r: { x: 0, y: 0, w: BACK, h: u.height }, color: '#c9bca5' });
  rect(d.segs, { x: 0, y: u.plinth, w: BACK, h: u.height - u.plinth }, 'CARCASS');
  if (u.plinth > 0) rect(d.segs, { x: u.depth - 50 - BOARD, y: 0, w: BOARD, h: u.plinth }, 'CARCASS');
  const ins = inside(u);
  const seen = new Set<number>();
  for (const l of walk(u).lines) {
    if (l.node.split !== 'h') continue;
    const y = Math.round(l.rect.y);
    if (seen.has(y)) continue;
    seen.add(y);
    const r = { x: BACK + 2, y: l.rect.y, w: u.depth - 30, h: BOARD };
    rect(d.segs, r, 'CARCASS');
    d.fills.push({ r, color: '#d8cdb8' });
  }
  rect(d.segs, { x: 0, y: ins.y - BOARD, w: u.depth, h: BOARD }, 'CARCASS');
  rect(d.segs, { x: 0, y: u.height - BOARD, w: u.depth, h: BOARD }, 'CARCASS');
  dim(d, 0, u.depth, -fs * 2.2, true, fs);
  dim(d, 0, u.height, u.depth + fs * 2.2, false, fs);
  return d;
}

/** A drawing as SVG (y flipped so up is up). */
export function drawingSvg(d: Drawing, opts: { title?: string; frame?: string } = {}): string {
  const W = d.maxX - d.minX;
  const H = d.maxY - d.minY;
  const tx = (x: number) => x - d.minX;
  const ty = (y: number) => d.maxY - y;
  const stroke: Record<Seg['layer'], string> = { CARCASS: '#222', FRONTS: '#333', DIMS: '#2b4fd8', HIDDEN: '#8a8a8a' };
  const sw = Math.max(W, H) / 700;
  const body = [
    ...d.fills.map((f) => `<rect x="${tx(f.r.x)}" y="${ty(f.r.y + f.r.h)}" width="${f.r.w}" height="${f.r.h}" fill="${f.color}" stroke="none"/>`),
    ...d.segs.map((s) => `<line x1="${tx(s.x1)}" y1="${ty(s.y1)}" x2="${tx(s.x2)}" y2="${ty(s.y2)}" stroke="${stroke[s.layer]}" stroke-width="${s.layer === 'CARCASS' ? sw * 1.4 : sw}"${s.layer === 'HIDDEN' ? ` stroke-dasharray="${sw * 8} ${sw * 6}"` : ''}/>`),
    ...d.texts.map((t) => {
      const x = tx(t.x);
      const y = ty(t.y);
      return `<text x="${x}" y="${y}" font-size="${t.size}" font-family="Helvetica,Arial,sans-serif" text-anchor="${t.anchor ?? 'start'}" dominant-baseline="middle" fill="${t.layer === 'DIMS' ? '#2b4fd8' : '#444'}"${t.rotate ? ` transform="rotate(-90 ${x} ${y})"` : ''}>${esc(t.text)}</text>`;
    }),
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${opts.frame ? `<rect width="${W}" height="${H}" fill="${opts.frame}"/>` : ''}${body}</svg>`;
}

/* ------------------------------------------------------------------ */
/* A3 drawing sheet                                                    */
/* ------------------------------------------------------------------ */

function drawInPdf(doc: jsPDF, d: Drawing, box: { x: number; y: number; w: number; h: number }, title: string) {
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 30, 30);
  doc.text(title, box.x, box.y + 4);
  doc.setFont('helvetica', 'normal');
  const W = d.maxX - d.minX;
  const H = d.maxY - d.minY;
  const s = Math.min(box.w / W, (box.h - 8) / H);
  const ox = box.x + (box.w - W * s) / 2;
  const oy = box.y + 8 + (box.h - 8 - H * s) / 2;
  const tx = (x: number) => ox + (x - d.minX) * s;
  const ty = (y: number) => oy + (d.maxY - y) * s;
  for (const f of d.fills) {
    const c = f.color.replace('#', '');
    doc.setFillColor(parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16));
    doc.rect(tx(f.r.x), ty(f.r.y + f.r.h), f.r.w * s, f.r.h * s, 'F');
  }
  for (const g of d.segs) {
    if (g.layer === 'DIMS') doc.setDrawColor(43, 79, 216);
    else if (g.layer === 'HIDDEN') doc.setDrawColor(150, 150, 150);
    else doc.setDrawColor(30, 30, 30);
    doc.setLineWidth(g.layer === 'CARCASS' ? 0.3 : 0.15);
    doc.line(tx(g.x1), ty(g.y1), tx(g.x2), ty(g.y2));
  }
  for (const t of d.texts) {
    doc.setFontSize(Math.max(4.5, Math.min(9, t.size * s * 2.6)));
    if (t.layer === 'DIMS') doc.setTextColor(43, 79, 216);
    else doc.setTextColor(70, 70, 70);
    doc.text(t.text, tx(t.x), ty(t.y), { align: t.anchor === 'middle' ? 'center' : t.anchor === 'end' ? 'right' : 'left', angle: t.rotate ? 90 : 0, baseline: 'middle' });
  }
  doc.setTextColor(30, 30, 30);
}

export interface SheetMeta {
  project: string;
  client?: string;
  picture?: string | null;
}

/** The A3 drawing sheet: front shut, front open, side section, 3D picture, schedule and title block. */
export function drawingSheetPdf(u: DrawnUnit, meta: SheetMeta): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const m = 10;
  const tb = 78; // title block width
  doc.setDrawColor(30);
  doc.setLineWidth(0.5);
  doc.rect(m, m, pw - 2 * m, ph - 2 * m);
  doc.line(pw - m - tb, m, pw - m - tb, ph - m);
  const areaW = pw - 2 * m - tb;
  const topH = (ph - 2 * m) * 0.6;
  const third = areaW / 3;
  drawInPdf(doc, frontDrawing(u, false), { x: m + 4, y: m + 3, w: third - 8, h: topH - 6 }, '1. Front, doors shut');
  drawInPdf(doc, frontDrawing(u, true), { x: m + third + 4, y: m + 3, w: third - 8, h: topH - 6 }, '2. Front, doors off (inside sizes)');
  drawInPdf(doc, sideDrawing(u), { x: m + 2 * third + 4, y: m + 3, w: third - 8, h: topH - 6 }, '3. Side section');
  doc.setLineWidth(0.2);
  doc.line(m, m + topH, pw - m - tb, m + topH);

  // Schedule of materials and hardware.
  const bought = drawnBought(u);
  const fronts = walk(u).leaves.map((l) => FRONT_LABELS[l.node.front ?? 'open']);
  const counts = fronts.reduce<Record<string, number>>((a, f) => ((a[f] = (a[f] ?? 0) + 1), a), {});
  autoTable(doc, {
    startY: m + topH + 4,
    margin: { left: m + 4, right: pw - (m + areaW * 0.62) },
    head: [['Materials and hardware', 'Specification']],
    body: [
      ['Carcass', `${BOARD} mm ply, edge band on front edges`],
      ['Back', `${BACK} mm ply`],
      ['Shutters', `${BOARD} mm board with laminate, edge band all round`],
      ['Spaces', Object.entries(counts).map(([k, v]) => `${v} x ${k}`).join(', ')],
      ...bought.map((b) => [b.name, b.qty]),
    ],
    styles: { fontSize: 7.5, cellPadding: 1 },
    headStyles: { fillColor: [198, 167, 123], textColor: 30 },
  });
  if (meta.picture) {
    const bx = m + areaW * 0.64;
    const by = m + topH + 4;
    const bw = areaW * 0.36 - 6;
    const bh = ph - m - by - 4;
    try {
      const props = doc.getImageProperties(meta.picture);
      const s = Math.min(bw / props.width, bh / props.height);
      doc.addImage(meta.picture, 'JPEG', bx + (bw - props.width * s) / 2, by + (bh - props.height * s) / 2, props.width * s, props.height * s, undefined, 'FAST');
    } catch {
      /* no picture */
    }
  }

  // Title block.
  const x0 = pw - m - tb + 4;
  let y = m + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(BRAND.name, x0, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(BRAND.tagline, x0, (y += 5));
  const row = (k: string, v: string) => {
    y += 9;
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(k.toUpperCase(), x0, y);
    doc.setTextColor(20);
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(v || '-', tb - 8) as string[];
    doc.text(lines, x0, y + 4.5);
    y += (lines.length - 1) * 4;
  };
  y += 6;
  row('Project', meta.project);
  row('Client', meta.client ?? '');
  row('Unit', `${u.name || KIND_PRESETS[u.kind].label}`);
  row('Overall size', `${u.width} x ${u.height} x ${u.depth} mm (${ftIn(u.width)} x ${ftIn(u.height)} x ${ftIn(u.depth)})`);
  row('Plinth', u.plinth ? `${u.plinth} mm` : 'None');
  row('Date', new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));
  row('Units', 'Millimetres, not to scale');
  row('Sheet', 'A-01');
  doc.setFontSize(7);
  doc.setTextColor(120);
  doc.text('Check all sizes on site before cutting.', x0, ph - m - 6);
  doc.setTextColor(20);
  return doc;
}

/* ------------------------------------------------------------------ */
/* DXF (AutoCAD R12, ASCII)                                            */
/* ------------------------------------------------------------------ */

/** The three drawings side by side in one DXF, in millimetres, on layers CARCASS, FRONTS, DIMS, HIDDEN and TEXT. */
export function drawingDxf(u: DrawnUnit): string {
  const parts = [frontDrawing(u, false), frontDrawing(u, true), sideDrawing(u)];
  const out: string[] = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  let ox = 0;
  const colour: Record<string, number> = { CARCASS: 7, FRONTS: 3, DIMS: 5, HIDDEN: 8, TEXT: 7 };
  for (const d of parts) {
    const dx = ox - d.minX;
    for (const s of d.segs) out.push('0', 'LINE', '8', s.layer, '62', String(colour[s.layer]), '10', (s.x1 + dx).toFixed(1), '20', s.y1.toFixed(1), '30', '0', '11', (s.x2 + dx).toFixed(1), '21', s.y2.toFixed(1), '31', '0');
    for (const t of d.texts) out.push('0', 'TEXT', '8', t.layer, '62', String(colour[t.layer]), '10', (t.x + dx).toFixed(1), '20', t.y.toFixed(1), '30', '0', '40', t.size.toFixed(1), '1', t.text, '50', t.rotate ? '90' : '0', '72', t.anchor === 'middle' ? '1' : '0', '11', (t.x + dx).toFixed(1), '21', t.y.toFixed(1), '31', '0');
    ox += d.maxX - d.minX + 300;
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\r\n');
}
