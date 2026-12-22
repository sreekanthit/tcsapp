/**
 * FRONT VIEW DRAWING of one kitchen wall, the way furniture CAD programs draw
 * it: every box to scale, doors with hinge marks, drawers, glass doors,
 * appliances, the counter, and blue size lines with arrow ends:
 *  - one line under each overhead box and one above each base box
 *  - a standing line for the height of a fridge space or tall unit, and a
 *    line for its width under it
 *  - heights of split doors and loft boxes written inside
 *  - a chain of heights on the right and the full wall length at the bottom
 * A title block names the company, project, wall and the boards used.
 *
 * Returns plain SVG text, so the same drawing shows on screen, saves as a
 * PNG and goes into the PDF. Units of the SVG are millimetres.
 */
import type { KitchenConfig } from '../../types';
import { computeKitchenLayout, BACKSIDE_WALL, kitchenCeiling, runStart, wallFrame, type PlacedBox } from './layout';
import { COUNTERTOPS, GAP_LABELS, KIND_INFO, WALL_NAMES, wallCount } from './models';
import { lengthText, type DimUnit } from './units';

export const DIM_COLOR = '#2b4fd8';

export interface ElevationOptions {
  unit: DimUnit;
  hingeMarks: boolean;
  /** Name for the title block (company), project name and today's date text. */
  company: string;
  project: string;
  date: string;
  /** Laminate id → { name, color }. */
  material: (id: string) => { name: string; color: string } | undefined;
  handleLabel: string;
}

const MM = 25.4;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Lighter / darker version of a hex colour (for door faces and edges). */
function shade(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Walls that have boxes, in order: [0] or [0, 1] or [0, 1, 2]. */
export function drawableWalls(cfg: KitchenConfig): number[] {
  return Array.from({ length: wallCount(cfg.shape) }, (_, i) => i).filter((w) => cfg.cabinets.some((c) => c.wall === w));
}

/** True when a wall's boxes run right to left as seen from the room. */
function mirrored(cfg: KitchenConfig, wall: number): boolean {
  const f = wallFrame(cfg, wall);
  const lx = Math.cos(f.rotationY);
  const lz = -Math.sin(f.rotationY);
  return lx * f.dir[0] + lz * f.dir[1] < 0;
}

export function buildElevationSvg(cfg: KitchenConfig, wall: number, o: ElevationOptions): string {
  const layout = computeKitchenLayout(cfg);
  const wallLen = (cfg.walls[wall] ?? 0) * MM;
  const ceiling = kitchenCeiling(cfg) * MM;
  const legs = cfg.base.legs * MM;
  const counterT = cfg.base.counter * MM;
  const counterTop = layout.counterTop * MM;
  const mir = mirrored(cfg, wall);
  const boxes = layout.boxes.filter((b) => b.cab.wall === wall && b.cab.wall !== BACKSIDE_WALL);
  const hasCounter = (KIND_INFO[cfg.kind] ?? KIND_INFO.kitchen).counter;
  const topOfUnits = Math.max(counterTop, ...boxes.map((b) => (b.bottom + b.height) * MM));

  // Sizes of text and lines follow the size of the drawing.
  const fs = Math.max(44, Math.min(78, wallLen / 55));
  const pad = fs * 4;
  const rightChain = fs * 7.5;
  const titleH = fs * 6.4;
  const W = wallLen + pad * 2 + rightChain;
  const top = Math.max(ceiling, topOfUnits) + fs * 2;
  const H = top + fs * 14.4;
  // World (mm from the wall's left end, mm from the floor) → SVG.
  const X = (x: number) => pad + x;
  const Y = (y: number) => fs * 1.5 + (top - y);
  const t = (n: number) => n.toFixed(1);
  const len = (inches: number) => lengthText(inches, o.unit);
  const parts: string[] = [];
  const add = (s: string) => parts.push(s);

  /* ---------- helpers ---------- */
  const rect = (x: number, y: number, w: number, h: number, fill: string, stroke = '#3d3d3d', sw = fs * 0.06, extra = '') =>
    add(`<rect x="${t(X(x))}" y="${t(Y(y + h))}" width="${t(w)}" height="${t(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${t(sw)}" ${extra}/>`);
  const line = (x1: number, y1: number, x2: number, y2: number, stroke = '#3d3d3d', sw = fs * 0.05, extra = '') =>
    add(`<line x1="${t(X(x1))}" y1="${t(Y(y1))}" x2="${t(X(x2))}" y2="${t(Y(y2))}" stroke="${stroke}" stroke-width="${t(sw)}" ${extra}/>`);
  const text = (x: number, y: number, s: string, size = fs, fill = '#2b2b2b', anchor = 'middle', extra = '') =>
    add(`<text x="${t(X(x))}" y="${t(Y(y))}" font-size="${t(size)}" fill="${fill}" text-anchor="${anchor}" font-family="Inter, Arial, sans-serif" ${extra}>${esc(s)}</text>`);
  const dimText = (x: number, y: number, s: string, vertical = false) =>
    vertical
      ? add(`<text transform="translate(${t(X(x))} ${t(Y(y))}) rotate(-90)" font-size="${t(fs * 0.9)}" fill="${DIM_COLOR}" text-anchor="middle" font-style="italic" font-family="Inter, Arial, sans-serif">${esc(s)}</text>`)
      : text(x, y, s, fs * 0.9, DIM_COLOR, 'middle', 'font-style="italic"');

  /** Horizontal size line between x1 and x2 at height y, text above (or below). */
  const hDim = (x1: number, x2: number, y: number, label: string, below = false, ext?: [number, number]) => {
    const a = Math.min(fs * 0.6, (x2 - x1) / 5);
    const w = a * 0.42;
    const sw = fs * 0.045;
    line(x1, y, x2, y, DIM_COLOR, sw);
    add(`<polyline points="${t(X(x1 + a))},${t(Y(y + w))} ${t(X(x1))},${t(Y(y))} ${t(X(x1 + a))},${t(Y(y - w))}" fill="none" stroke="${DIM_COLOR}" stroke-width="${t(sw)}"/>`);
    add(`<polyline points="${t(X(x2 - a))},${t(Y(y + w))} ${t(X(x2))},${t(Y(y))} ${t(X(x2 - a))},${t(Y(y - w))}" fill="none" stroke="${DIM_COLOR}" stroke-width="${t(sw)}"/>`);
    // Extension lines to the object (thin, green like the reel's guide lines are not needed: blue ticks)
    const [e1, e2] = ext ?? [y - fs * 0.5, y + fs * 0.5];
    line(x1, e1, x1, e2, DIM_COLOR, sw * 0.7);
    line(x2, e1, x2, e2, DIM_COLOR, sw * 0.7);
    dimText((x1 + x2) / 2, below ? y - fs * 1.1 : y + fs * 0.35, label);
  };
  /** Vertical size line between y1 and y2 at x, text on the left of the line. */
  const vDim = (x: number, y1: number, y2: number, label: string, textRight = false) => {
    const a = Math.min(fs * 0.6, (y2 - y1) / 5);
    const w = a * 0.42;
    const sw = fs * 0.045;
    line(x, y1, x, y2, DIM_COLOR, sw);
    add(`<polyline points="${t(X(x - w))},${t(Y(y1 + a))} ${t(X(x))},${t(Y(y1))} ${t(X(x + w))},${t(Y(y1 + a))}" fill="none" stroke="${DIM_COLOR}" stroke-width="${t(sw)}"/>`);
    add(`<polyline points="${t(X(x - w))},${t(Y(y2 - a))} ${t(X(x))},${t(Y(y2))} ${t(X(x + w))},${t(Y(y2 - a))}" fill="none" stroke="${DIM_COLOR}" stroke-width="${t(sw)}"/>`);
    line(x - fs * 0.5, y1, x + fs * 0.5, y1, DIM_COLOR, sw * 0.7);
    line(x - fs * 0.5, y2, x + fs * 0.5, y2, DIM_COLOR, sw * 0.7);
    if (y2 - y1 > fs * 1.6) dimText(textRight ? x + fs * 0.75 : x - fs * 0.35, (y1 + y2) / 2, label, true);
    else text(textRight ? x + fs * 0.4 : x - fs * 0.4, (y1 + y2) / 2 - fs * 0.3, label, fs * 0.8, DIM_COLOR, textRight ? 'start' : 'end', 'font-style="italic"');
  };

  /** Hinge mark: two dashed lines from the handle side corners to the middle of the hinge side. */
  const hinge = (x: number, y: number, w: number, h: number, side: 'left' | 'right' | 'top') => {
    if (!o.hingeMarks) return;
    const d = `stroke-dasharray="${t(fs * 0.35)} ${t(fs * 0.25)}"`;
    const c = '#6b6b6b';
    const sw = fs * 0.035;
    if (side === 'top') {
      line(x, y, x + w / 2, y + h, c, sw, d);
      line(x + w, y, x + w / 2, y + h, c, sw, d);
      return;
    }
    const hx = side === 'left' ? x : x + w;
    const ox = side === 'left' ? x + w : x;
    line(ox, y + h, hx, y + h / 2, c, sw, d);
    line(ox, y, hx, y + h / 2, c, sw, d);
  };
  const handleBar = (x: number, y: number, w: number, h: number, edge: 'left' | 'right' | 'top' | 'bottom') => {
    if (cfg.handleType === 'none' || cfg.handleType === 'gola') return;
    const c = '#555';
    const L = Math.min(h * 0.45, 160);
    const m = 32;
    if (edge === 'top' || edge === 'bottom') {
      const yy = edge === 'top' ? y + h - m : y + m;
      line(x + w / 2 - Math.min(w * 0.3, 80), yy, x + w / 2 + Math.min(w * 0.3, 80), yy, c, 14, 'stroke-linecap="round"');
    } else {
      const xx = edge === 'left' ? x + m : x + w - m;
      line(xx, y + h / 2 - L / 2, xx, y + h / 2 + L / 2, c, 14, 'stroke-linecap="round"');
    }
  };

  /* ---------- the wall itself ---------- */
  rect(-60, 0, wallLen + 120, Math.max(ceiling, topOfUnits), '#faf9f6', '#d8d4cc', fs * 0.04);
  line(-pad * 0.6, 0, wallLen + pad * 0.6, 0, '#3d3d3d', fs * 0.09);
  line(-60, ceiling, wallLen + 60, ceiling, '#b8b2a8', fs * 0.04, `stroke-dasharray="${t(fs * 0.6)} ${t(fs * 0.4)}"`);
  text(wallLen + 40, ceiling + fs * 0.3, 'Ceiling', fs * 0.7, '#9a9389', 'end');

  const xOf = (b: PlacedBox) => {
    const start = runStart(cfg, wall, b.cab.tier) * MM;
    const x = start + b.offset * MM;
    return mir ? wallLen - x - b.width * MM : x;
  };
  const laminate = (b: PlacedBox) => b.cab.materialId ?? (b.cab.tier === 'base' ? cfg.baseMaterialId : b.cab.tier === 'wall' ? cfg.wallMaterialId : cfg.loftMaterialId);
  const faceColor = (b: PlacedBox) => shade(o.material(laminate(b))?.color ?? '#c9c9c9', 0.05);
  const carcass = '#ece9e3';

  /* ---------- boxes ---------- */
  for (const b of boxes) {
    const x = xOf(b);
    const y = b.bottom * MM;
    const w = b.width * MM;
    const h = b.height * MM;
    const cab = b.cab;
    const face = faceColor(b);
    const edge = shade(face, -0.35);

    if (cab.type === 'gap') {
      drawGap(b, x, y, w, h);
      continue;
    }
    // Plinth under base and tall boxes.
    if (cab.tier === 'base' && legs > 0) rect(x, 0, w, legs, shade(face, -0.12), edge, fs * 0.04);
    // Carcass
    rect(x, y, w, h, cab.type === 'open' ? carcass : face, edge, fs * 0.06);

    // Blind corner part (closed panel)
    if (b.cornerSide && b.blind) {
      const bw = (b.blind + 3) * MM;
      const leftSide = (b.cornerSide === 'left') !== mir;
      const bx = leftSide ? x : x + w - bw;
      rect(bx, y, bw, h, '#e4e0d8', edge, fs * 0.04);
      line(bx, y, bx + bw, y + h, '#c9c3b8', fs * 0.03);
      line(bx, y + h, bx + bw, y, '#c9c3b8', fs * 0.03);
    }

    // Open shelves
    if (cab.type === 'open') {
      for (let i = 1; i <= cab.shelves; i++) line(x + 18, y + (h * i) / (cab.shelves + 1), x + w - 18, y + (h * i) / (cab.shelves + 1), edge, fs * 0.05);
    }

    // Drawers
    for (const f of b.drawerFronts) {
      const fy = y + f.y * MM;
      const fh = f.h * MM;
      rect(x + 3, fy + 3, w - 6, fh - 6, face, edge, fs * 0.05);
      handleBar(x + 3, fy + 3, w - 6, fh - 6, 'top');
    }

    // Doors
    if (b.door) {
      const rows = b.door.rows ?? 1;
      const count = b.door.count;
      let dx0 = b.door.x0 * MM;
      let dx1 = b.door.x1 * MM;
      if (mir) [dx0, dx1] = [-dx1, -dx0];
      const doorW = dx1 - dx0;
      const each = doorW / count;
      const rowH = (b.door.h * MM) / rows;
      const glass = cab.accessories.includes('profile-door');
      const rolling = cab.accessories.includes('rolling-shutter');
      const lift = cab.accessories.includes('lift-up');
      const pull = cab.accessories.some((a) => a === 'bottle-pullout' || a === 'pantry' || a === 'waste-bin');
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < count; i++) {
          const lx = x + w / 2 + dx0 + each * i + 3;
          const ly = y + b.door.y * MM + rowH * r + 3;
          const lw = each - 6;
          const lh = rowH - 6;
          if (rolling) {
            rect(lx, ly, lw, lh, face, edge, fs * 0.05);
            for (let k = 1; k < Math.floor(lh / 45); k++) line(lx, ly + k * 45, lx + lw, ly + k * 45, edge, fs * 0.025);
            continue;
          }
          if (glass) {
            rect(lx, ly, lw, lh, '#2f3236', '#2f3236', fs * 0.05);
            rect(lx + 22, ly + 22, lw - 44, lh - 44, '#f4f1e6', '#7d7d7d', fs * 0.03);
            // Shelves seen through the glass
            for (let s2 = 1; s2 <= cab.shelves; s2++) {
              const sy = y + b.door.y * MM + (b.door.h * MM * s2) / (cab.shelves + 1);
              if (sy > ly + 22 && sy < ly + lh - 22) line(lx + 22, sy, lx + lw - 22, sy, '#8a8a8a', fs * 0.05);
            }
            if (cab.accessories.includes('dish-rack') && r === 0) {
              const ry = ly + 40;
              line(lx + 30, ry, lx + lw - 30, ry, '#555', fs * 0.06);
              for (let k = lx + 40; k < lx + lw - 30; k += 22) line(k, ry, k, ry + 70, '#555', fs * 0.035);
              line(lx + 30, ry + 70, lx + lw - 30, ry + 70, '#555', fs * 0.04);
            }
          } else {
            rect(lx, ly, lw, lh, face, edge, fs * 0.05);
          }
          if (lift) {
            hinge(lx, ly, lw, lh, 'top');
            handleBar(lx, ly, lw, lh, 'bottom');
            continue;
          }
          if (pull) {
            handleBar(lx, ly, lw, lh, 'top');
            continue;
          }
          let side: 'left' | 'right' = count === 2 ? (i === 0 ? 'left' : 'right') : cab.hinge ?? (b.cornerSide === 'left' ? 'right' : 'left');
          if (mir && count === 1 && !cab.hinge) side = side === 'left' ? 'right' : 'left';
          hinge(lx, ly, lw, lh, side);
          handleBar(lx, ly, lw, lh, side === 'left' ? 'right' : 'left');
        }
      }
      // Heights of split doors written inside
      if (rows === 2) {
        for (let r = 0; r < 2; r++) dimText(x + w / 2, y + b.door.y * MM + rowH * r + rowH / 2 - fs * 0.3, len((b.door.h / 2)));
      }
    }
    if (cab.tier === 'loft' && (b.door?.rows ?? 1) === 1) dimText(x + w / 2, y + h / 2 - fs * 0.3, len(b.height));
  }

  function drawGap(b: PlacedBox, x: number, y: number, w: number, h: number) {
    const use = b.cab.gapUse ?? 'space';
    const steel = '#d9dadc';
    const dark = '#5c5f63';
    switch (use) {
      case 'fridge': {
        const fh = (b.applianceTop ?? 68) * MM - 15;
        const fw = Math.min(w - 30, 30 * MM);
        const fx = x + (w - fw) / 2;
        rect(fx, 15, fw, fh - 15, '#e3e5e8', dark, fs * 0.06, `rx="${t(fs * 0.4)}"`);
        line(fx, 15 + (fh - 15) * 0.38, fx + fw, 15 + (fh - 15) * 0.38, dark, fs * 0.05);
        line(fx + fw - 50, 15 + (fh - 15) * 0.44, fx + fw - 50, 15 + (fh - 15) * 0.6, dark, 16, 'stroke-linecap="round"');
        line(fx + fw - 50, 15 + (fh - 15) * 0.3, fx + fw - 50, 15 + (fh - 15) * 0.2, dark, 16, 'stroke-linecap="round"');
        break;
      }
      case 'cooker': {
        const ch = counterTop - 10;
        const cw = Math.min(w - 10, 24 * MM);
        const cx = x + (w - cw) / 2;
        rect(cx, 0, cw, ch, steel, dark, fs * 0.06);
        rect(cx + 10, ch - 110, cw - 20, 100, '#c9cbce', dark, fs * 0.04);
        for (let k = 0; k < 4; k++) add(`<circle cx="${t(X(cx + cw * (0.2 + k * 0.2)))}" cy="${t(Y(ch - 60))}" r="${t(18)}" fill="${dark}"/>`);
        rect(cx + 30, ch * 0.18, cw - 60, ch * 0.5, '#e8e9eb', dark, fs * 0.05);
        rect(cx + 80, ch * 0.25, cw - 160, ch * 0.3, '#3a3d41', dark, fs * 0.03);
        line(cx + 70, ch * 0.62, cx + cw - 70, ch * 0.62, dark, 14, 'stroke-linecap="round"');
        rect(cx + 30, 25, cw - 60, ch * 0.13, '#e8e9eb', dark, fs * 0.04);
        // Burner grates on top
        line(cx + 20, ch + 18, cx + cw - 20, ch + 18, '#2a2a2a', 24);
        break;
      }
      case 'dishwasher':
        rect(x + 4, y, w - 8, h, '#eef0f2', dark, fs * 0.06);
        line(x + 4, y + h - 90, x + w - 4, y + h - 90, dark, fs * 0.04);
        break;
      case 'washer': {
        const wh = Math.min(34 * MM, counterTop - 10);
        rect(x + 15, 0, w - 30, wh, '#f4f4f2', dark, fs * 0.06);
        add(`<circle cx="${t(X(x + w / 2))}" cy="${t(Y(wh * 0.45))}" r="${t(Math.min(w, wh) * 0.27)}" fill="#cfd3d8" stroke="${dark}" stroke-width="${t(fs * 0.06)}"/>`);
        break;
      }
      case 'chimney': {
        const hw = Math.min(w - 20, 36 * MM);
        const hx = x + (w - hw) / 2;
        add(`<polygon points="${t(X(hx))},${t(Y(y))} ${t(X(hx + hw))},${t(Y(y))} ${t(X(hx + hw * 0.62))},${t(Y(y + 150))} ${t(X(hx + hw * 0.38))},${t(Y(y + 150))}" fill="#3a3d41" stroke="${dark}" stroke-width="${t(fs * 0.05)}"/>`);
        if (!b.door) rect(x + w / 2 - Math.min(w * 0.17, 140), y + 150, Math.min(w * 0.34, 280), h - 150, steel, dark, fs * 0.05);
        if (b.door) {
          const dy = y + b.door.y * MM;
          const dh = b.door.h * MM;
          const face = faceColor(b);
          const rows = b.door.rows ?? 1;
          const each = w / b.door.count;
          for (let r = 0; r < rows; r++) {
            for (let i = 0; i < b.door.count; i++) {
              const lx = x + each * i + 3;
              const ly = dy + (dh / rows) * r + 3;
              rect(lx, ly, each - 6, dh / rows - 6, face, shade(face, -0.35), fs * 0.05);
              hinge(lx, ly, each - 6, dh / rows - 6, b.door.count === 2 ? (i === 0 ? 'left' : 'right') : b.cab.hinge ?? 'left');
            }
          }
        }
        break;
      }
      case 'window':
        rect(x + 30, y + 30, w - 60, h - 60, '#e6f0f5', dark, fs * 0.06);
        line(x + w / 2, y + 30, x + w / 2, y + h - 30, dark, fs * 0.05);
        break;
      case 'tv':
        rect(x + 4, y, w - 8, h, faceColor(b), dark, fs * 0.05);
        rect(x + w * 0.15, y + h * 0.25, w * 0.7, Math.min(h * 0.55, w * 0.7 * 0.5625), '#15171a', dark, fs * 0.05);
        break;
      default:
        rect(x, y, w, h, 'none', '#9c9c9c', fs * 0.04, `stroke-dasharray="${t(fs * 0.4)} ${t(fs * 0.3)}"`);
        text(x + w / 2, y + h / 2, GAP_LABELS[use] ?? 'Space', fs * 0.7, '#8a8a8a');
    }
  }

  /* ---------- counter top over base boxes (not over fridge, cooker, tall or empty space) ---------- */
  const ctop = COUNTERTOPS.find((c) => c.id === cfg.countertopId) ?? COUNTERTOPS[0];
  if (hasCounter) {
    const base = boxes.filter((b) => b.cab.tier === 'base' && b.cab.type !== 'tall' && !(b.cab.type === 'gap' && (b.cab.gapUse === 'fridge' || b.cab.gapUse === 'space' || b.cab.gapUse === 'cooker')));
    for (const b of base) {
      const x = xOf(b);
      rect(x, counterTop - counterT, b.width * MM, counterT, ctop.color, shade(ctop.color, -0.4), fs * 0.04);
      // Front edge of the top
      line(x, counterTop - counterT + 4, x + b.width * MM, counterTop - counterT + 4, shade(ctop.accent, -0.2), fs * 0.12);
    }
  }

  /* ---------- size lines per box ---------- */
  const wallBoxes = boxes.filter((b) => b.cab.tier === 'wall');
  const lowestWall = wallBoxes.length ? Math.min(...wallBoxes.map((b) => b.bottom * MM)) : counterTop + 600;
  for (const b of boxes) {
    const x = xOf(b);
    const w = b.width * MM;
    const cab = b.cab;
    const fridge = cab.type === 'gap' && cab.gapUse === 'fridge';
    const column = fridge || cab.type === 'tall';
    if (cab.tier === 'wall') {
      const y = lowestWall - fs * 1.6;
      hDim(x, x + w, y, len(b.width), false, [y - fs * 0.4, b.bottom * MM]);
    } else if (cab.tier === 'base' && !column) {
      const y = counterTop + fs * 1.4;
      hDim(x, x + w, y, len(b.width), false, [counterTop, y + fs * 0.4]);
    } else if (column) {
      const topY = fridge ? (b.applianceTop ?? 68) * MM : (b.bottom + b.height) * MM;
      // Outside on the right when nothing stands there (end of the wall), else just inside the unit.
      const atEnd = x + w >= wallLen - 1;
      vDim(atEnd ? x + w + fs * 0.9 : x + w - fs * 1.1, 0, topY, len(fridge ? b.applianceTop ?? 68 : b.bottom + b.height), atEnd);
      hDim(x, x + w, -fs * 1.3, len(b.width), true, [-fs * 1.7, 0]);
    }
  }

  /* ---------- heights chain on the right, wall length at the bottom ---------- */
  const cx = wallLen + pad * 0.55 + fs * 1.2;
  const levels: { y: number; inches: number }[] = [{ y: 0, inches: 0 }];
  if (boxes.some((b) => b.cab.tier === 'base')) levels.push({ y: counterTop, inches: layout.counterTop });
  if (wallBoxes.length) {
    levels.push({ y: lowestWall, inches: lowestWall / MM });
    levels.push({ y: layout.wallTop * MM, inches: layout.wallTop });
  }
  if (cfg.loft.height > 0 && boxes.some((b) => b.cab.tier === 'loft')) levels.push({ y: (layout.wallTop + cfg.loft.height) * MM, inches: layout.wallTop + cfg.loft.height });
  const uniq = levels.filter((l, i) => i === 0 || l.y - levels[i - 1].y > 5);
  for (let i = 1; i < uniq.length; i++) vDim(cx, uniq[i - 1].y, uniq[i].y, len(uniq[i].inches - uniq[i - 1].inches));
  if (uniq.length > 2) vDim(cx + fs * 2.4, 0, uniq[uniq.length - 1].y, len(uniq[uniq.length - 1].inches));
  hDim(0, wallLen, -fs * 3.6, `${WALL_NAMES[wall] ?? 'Wall'}  ${len(cfg.walls[wall] ?? 0)}`, true, [-fs * 4, 0]);

  /* ---------- title block ---------- */
  const tbY = -fs * 5.2;
  const tbH = titleH - fs * 0.6;
  const tbW = wallLen + rightChain + pad * 1.2;
  add(`<rect x="${t(pad * 0.4)}" y="${t(Y(tbY))}" width="${t(tbW)}" height="${t(tbH)}" fill="#ffffff" stroke="#3d3d3d" stroke-width="${t(fs * 0.05)}"/>`);
  const tx = (frac: number) => -pad * 0.6 + tbW * frac;
  const row1 = tbY - fs * 1.4;
  const row2 = tbY - fs * 2.7;
  const row3 = tbY - fs * 3.9;
  const row4 = tbY - fs * 5.0;
  text(tx(0.02), row1, o.company, fs * 1.05, '#1f1f1f', 'start', 'font-weight="700"');
  text(tx(0.02), row2, `${o.project}  ·  ${WALL_NAMES[wall] ?? 'Wall'} front view`, fs * 0.85, '#333', 'start');
  const shut = o.material(cfg.baseMaterialId)?.name ?? 'Laminate';
  const shutW = o.material(cfg.wallMaterialId)?.name ?? shut;
  const inner = o.material(cfg.internalMaterialId)?.name ?? 'Internal laminate';
  text(tx(0.02), row3, `Shutters: ${shut}${shutW !== shut ? ` (base), ${shutW} (overhead)` : ''}  ·  Carcass: 18 mm board, ${inner} inside`, fs * 0.68, '#555', 'start');
  text(tx(0.02), row4, `Counter: ${ctop.name}  ·  Handles: ${o.handleLabel}  ·  Ceiling ${len(kitchenCeiling(cfg))}  ·  Base depth ${len(cfg.base.depth)}`, fs * 0.68, '#555', 'start');
  text(tx(0.98), row1, o.date, fs * 0.75, '#555', 'end');
  text(tx(0.98), row2, o.unit === 'mm' ? 'All sizes in mm' : 'All sizes in feet and inches', fs * 0.75, DIM_COLOR, 'end', 'font-style="italic"');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t(W)} ${t(H)}" width="${t(W)}" height="${t(H)}"><rect width="100%" height="100%" fill="#ffffff"/>${parts.join('')}</svg>`;
}

/** Renders an SVG string to a PNG (or JPEG, much smaller in a PDF) data URL, `px` pixels wide. */
export async function svgToPng(svg: string, px = 2400, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<{ url: string; w: number; h: number }> {
  const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const vw = m ? Number(m[1]) : 1000;
  const vh = m ? Number(m[2]) : 600;
  const scale = px / vw;
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const src = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('The drawing could not be turned into a picture.'));
      i.src = src;
    });
    const c = document.createElement('canvas');
    c.width = Math.round(vw * scale);
    c.height = Math.round(vh * scale);
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return { url: type === 'image/jpeg' ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png'), w: c.width, h: c.height };
  } finally {
    URL.revokeObjectURL(src);
  }
}
