/**
 * A live front view (elevation) of the room being configured in Design Studio.
 * It follows the chosen type, size, finish and accessories, so the customer
 * sees the change as soon as an option is picked. No prices are drawn.
 */
import type { RoomConfig } from './types';

const FINISH: Record<string, [string, string]> = {
  Laminate: ['#d9cbb6', '#cbb999'],
  Acrylic: ['#efe9e1', '#ddd3c6'],
  Veneer: ['#b98d62', '#a57a50'],
  'PU Paint': ['#e6e1d8', '#d4cdc1'],
  Glass: ['#c9d6d9', '#b3c4c8'],
  Membrane: ['#d5c7b3', '#c4b49c'],
};

interface Props {
  roomType: string;
  config: RoomConfig;
  width?: number | null;
  height?: number | null;
  depth?: number | null;
  unit?: string;
  /** Light studio look (no wall or floor), used by the Design Studio configurator. */
  studio?: boolean;
  svgRef?: React.Ref<SVGSVGElement>;
}

/** The room's slab ceiling in feet (9' 6"); it is fixed. */
export const CEILING_FT = 9.5;
/** Standard wardrobe: 7 ft body with a 2 ft loft on top. */
export const STD_WARDROBE_FT = 7;
export const STD_LOFT_FT = 2;
/** Kitchen heights in inches, the same as the 3D kitchen designer. */
const K = { plinth: 4, counterTop: 35, wallBottom: 55, wallH: 28, loftH: 24 };

/** Wardrobes and kitchens are drawn to scale inside a room with the 9' 6" ceiling. */
const inRoom = (roomType: string) => roomType === 'wardrobe' || roomType === 'kitchen';
const hasLoft = (roomType: string, config: RoomConfig) => inRoom(roomType) && (config.accessories ?? []).includes('Loft');

/** Where the unit sits in the 560 × 420 drawing, so callers can place markers on it. */
export function elevationBox(roomType: string, config: RoomConfig, width?: number | null, height?: number | null) {
  const unit = config.unitHint as string;
  const W = Math.max(2, toFt(width, unit) || defaults[roomType]?.[0] || 8);
  const floor = 372;
  if (inRoom(roomType)) {
    const loftFt = hasLoft(roomType, config) ? toFt(Number(config.loftHeight) || 0, unit) || STD_LOFT_FT : 0;
    const bodyFt = roomType === 'wardrobe' ? Math.max(1.5, toFt(height, unit) || STD_WARDROBE_FT) : (K.wallBottom + K.wallH) / 12;
    const H = bodyFt + loftFt;
    const scale = Math.min(430 / W, 312 / Math.max(CEILING_FT, H));
    const w = W * scale;
    const h = H * scale;
    const x0 = (560 - w) / 2;
    const y0 = floor - h;
    const loft = loftFt * scale;
    const open = roomType === 'wardrobe' && config.type !== 'Open' && config.type !== 'Walk-in';
    const cutW = open ? Math.max(48, w * 0.28) : 0;
    return { W, H, w, h, x0, y0, floor, loft, cutW, scale, bodyFt, loftFt, ceilY: floor - CEILING_FT * scale };
  }
  const H = Math.max(1.5, toFt(height, unit) || defaults[roomType]?.[1] || 7);
  const scale = Math.min(440 / W, 300 / H);
  const w = W * scale;
  const h = H * scale;
  const x0 = (560 - w) / 2;
  const y0 = floor - h;
  return { W, H, w, h, x0, y0, floor, loft: 0, cutW: 0, scale, bodyFt: H, loftFt: 0, ceilY: 0 };
}

/** 9.5 → 9' 6" */
export function feetInches(ft: number) {
  const total = Math.round(ft * 12);
  const f = Math.floor(total / 12);
  const i = total % 12;
  return i ? `${f}' ${i}"` : `${f}'`;
}

/** Sizes in mm or inches are drawn in feet, so the drawing keeps its proportions. */
function toFt(v: number | null | undefined, unit?: string) {
  const n = Number(v) || 0;
  if (!n) return 0;
  if (unit === 'mm') return n / 304.8;
  if (unit === 'in') return n / 12;
  return n;
}

export function Elevation({ roomType, config, width, height, depth, unit = 'ft', studio, svgRef }: Props) {
  const box = elevationBox(roomType, { ...config, unitHint: unit }, width, height);
  const { W, w, h, x0, y0, floor } = box;
  const room = inRoom(roomType);
  const fromFt = (ft: number) => (unit === 'mm' ? Math.round(ft * 304.8) : unit === 'in' ? Math.round(ft * 12) : ft);
  const showW = Number(width) || fromFt(W);
  const showH = room ? (roomType === 'wardrobe' ? Number(height) || fromFt(box.bodyFt) : fromFt(box.bodyFt)) : Number(height) || fromFt(box.H);
  const bodyTop = y0 + box.loft;
  const [face, edge] = FINISH[config.finish ?? 'Laminate'] ?? FINISH.Laminate;
  const acc = config.accessories ?? [];
  return (
    <svg ref={svgRef} viewBox="0 0 560 420" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Front view of the design" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="wall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f4efe7" />
          <stop offset="1" stopColor="#e9e1d4" />
        </linearGradient>
        <linearGradient id="floor" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#cdb89a" />
          <stop offset="1" stopColor="#b79f7e" />
        </linearGradient>
        <linearGradient id="face" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={face} />
          <stop offset="1" stopColor={edge} />
        </linearGradient>
        <linearGradient id="mirror" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#eef4f6" />
          <stop offset="0.5" stopColor="#c7d7dd" />
          <stop offset="1" stopColor="#e6eef1" />
        </linearGradient>
        <radialGradient id="glow" cx="0.5" cy="0" r="0.9">
          <stop offset="0" stopColor="#ffe3a8" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffe3a8" stopOpacity="0" />
        </radialGradient>
        <pattern id="grain" width="14" height="60" patternUnits="userSpaceOnUse">
          <path d="M3 0 C4 15 2 30 3.5 60 M9 0 C10 20 8 38 9.5 60" fill="none" stroke="#6b5232" strokeOpacity="0.07" strokeWidth="1" />
        </pattern>
        <linearGradient id="sheen" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id="roomwall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f7f3ec" />
          <stop offset="1" stopColor="#efe8dd" />
        </linearGradient>
        <pattern id="tiles" width="22" height="14" patternUnits="userSpaceOnUse">
          <rect width="22" height="14" fill="#f3efe8" />
          <path d="M0 13.5 H22 M21.5 0 V14" stroke="#d9d1c4" strokeWidth="1" />
        </pattern>
        <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#5a4630" floodOpacity="0.22" />
        </filter>
      </defs>
      {room ? (
        <>
          <rect x="30" y={box.ceilY} width="500" height={floor - box.ceilY} fill="url(#roomwall)" stroke="#e4dccf" />
          <rect x="30" y={box.ceilY} width="500" height="6" fill="#e9e2d6" />
          <line x1="22" y1={box.ceilY} x2="538" y2={box.ceilY} stroke="#9b8f80" strokeWidth="1.2" strokeDasharray="6 4" />
          <rect x="30" y={floor - 6} width="500" height="6" fill="#d8cdbc" />
          <rect x="18" y={floor} width="524" height="16" fill="#cbb89c" opacity="0.55" />
          <line x1="18" y1={floor} x2="542" y2={floor} stroke="#8c7a63" strokeWidth="1.2" />
        </>
      ) : studio ? (
        <>
          <ellipse cx="280" cy={floor + 4} rx={Math.min(270, w / 2 + 70)} ry="26" fill="none" stroke="#b9b2a8" strokeDasharray="5 5" />
          <ellipse cx="280" cy={floor + 2} rx={w / 2 + 6} ry="10" fill="#5a4630" opacity="0.18" />
        </>
      ) : (
        <>
          <rect width="560" height="420" fill="url(#wall)" />
          <rect y={floor} width="560" height={420 - floor} fill="url(#floor)" />
          {[60, 180, 300, 420, 540].map((x) => <line key={x} x1={x} y1={floor} x2={x - 30} y2="420" stroke="#a88f6e" strokeOpacity="0.35" />)}
          {[140, 280, 420].map((x) => <circle key={x} cx={x} cy="8" r="3" fill="#fff8e6" />)}
        </>
      )}
      <g filter="url(#shadow)">{draw(roomType, { x0, y0, w, h, W, H: box.H, config, acc, cutW: box.cutW, loft: box.loft, scale: box.scale })}</g>
      {/* size marks */}
      <g fontFamily="Inter, Segoe UI, sans-serif" fontSize="12" fill="#5c5348">
        <line x1={x0} y1={floor + 18} x2={x0 + w} y2={floor + 18} stroke="#5c5348" markerStart="url(#a)" />
        <line x1={x0} y1={floor + 12} x2={x0} y2={floor + 24} stroke="#5c5348" />
        <line x1={x0 + w} y1={floor + 12} x2={x0 + w} y2={floor + 24} stroke="#5c5348" />
        <rect x={x0 + w / 2 - 34} y={floor + 10} width="68" height="16" rx="4" fill="#fffaf0" />
        <text x={x0 + w / 2} y={floor + 22} textAnchor="middle" fontWeight="600">W {fmt(showW)} {unit}</text>
        {(() => {
          const top = room && roomType === 'wardrobe' ? bodyTop : y0;
          const label = roomType === 'kitchen' ? `Overhead top ${feetInches(box.bodyFt)}` : `H ${fmt(showH)} ${unit}`;
          const lw = Math.max(68, label.length * 6.6);
          return (
            <>
              <line x1={x0 - 18} y1={top} x2={x0 - 18} y2={floor} stroke="#5c5348" />
              <line x1={x0 - 24} y1={top} x2={x0 - 12} y2={top} stroke="#5c5348" />
              <line x1={x0 - 24} y1={floor} x2={x0 - 12} y2={floor} stroke="#5c5348" />
              <g transform={`translate(${x0 - 22} ${(top + floor) / 2}) rotate(-90)`}>
                <rect x={-lw / 2} y="-12" width={lw} height="16" rx="4" fill="#fffaf0" />
                <text textAnchor="middle" fontWeight="600">{label}</text>
              </g>
            </>
          );
        })()}
        {room && box.loft > 0 && (
          <>
            <line x1={x0 - 18} y1={y0} x2={x0 - 18} y2={bodyTop} stroke="#b8893f" />
            <line x1={x0 - 24} y1={y0} x2={x0 - 12} y2={y0} stroke="#b8893f" />
            <rect x={x0 - 98} y={(y0 + bodyTop) / 2 - 9} width="72" height="16" rx="4" fill="#fbf1de" />
            <text x={x0 - 62} y={(y0 + bodyTop) / 2 + 3} textAnchor="middle" fontWeight="600" fill="#8a6328">Loft {feetInches(box.loftFt)}</text>
          </>
        )}
        {room && (
          <>
            <line x1={x0 + w + 22} y1={box.ceilY} x2={x0 + w + 22} y2={floor} stroke="#9b8f80" strokeDasharray="3 3" />
            <line x1={x0 + w + 16} y1={box.ceilY} x2={x0 + w + 28} y2={box.ceilY} stroke="#9b8f80" />
            <g transform={`translate(${x0 + w + 26} ${(box.ceilY + floor) / 2}) rotate(90)`}>
              <rect x="-52" y="-12" width="104" height="16" rx="4" fill="#fffaf0" />
              <text textAnchor="middle" fontWeight="600" fill="#6e655a">Ceiling {feetInches(CEILING_FT)} fixed</text>
            </g>
            {box.H > CEILING_FT && <text x="280" y={box.ceilY - 6} textAnchor="middle" fill="#b3261e" fontWeight="600">Taller than the 9' 6" ceiling</text>}
          </>
        )}
        {depth ? <text x={x0 + w} y={(room ? box.ceilY + 18 : y0 - 8)} textAnchor="end" fill="#7b746a">Depth {fmt(Number(depth))} {unit}</text> : null}
      </g>
    </svg>
  );
}

const defaults: Record<string, [number, number]> = { wardrobe: [8, 7], kitchen: [10, 7], tv_unit: [8, 6], pooja_unit: [3, 5], bedroom: [6, 3], living_dining: [6, 6], other: [6, 6] };
const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

interface Ctx {
  x0: number;
  y0: number;
  w: number;
  h: number;
  W: number;
  H: number;
  config: RoomConfig;
  acc: string[];
  cutW: number;
  loft: number;
  scale: number;
}

function draw(type: string, c: Ctx) {
  if (type === 'wardrobe') return wardrobe(c);
  if (type === 'kitchen') return kitchen(c);
  if (type === 'tv_unit') return tvUnit(c);
  if (type === 'pooja_unit') return pooja(c);
  return generic(c);
}

function handle(x: number, y: number, len: number, profile: boolean, key: string) {
  return profile ? <rect key={key} x={x - 1.5} y={y} width="3" height={len} rx="1.5" fill="#3b342c" /> : <circle key={key} cx={x} cy={y + len / 2} r="3.2" fill="#3b342c" />;
}

const PROFILE: Record<string, string> = {
  'Aluminium (Silver)': '#a9adb1',
  'Matte Black': '#2b2b2b',
  Champagne: '#c9a76a',
  'Rose Gold': '#c08a7a',
  'Wood Grain': '#8a6a48',
};
const CLOTHES = ['#e9e3d9', '#c9b79f', '#8d9aa5', '#d8cbb8', '#6f7f71', '#b8a184', '#efeae2', '#9fa7ad'];

/** The open part on the left: shelves, hanging rods, drawers and the extras picked in Internal Configuration. */
function wardrobeInside(c: Ctx, x: number, top: number, cw: number, ch: number) {
  const cfg = c.config;
  const shelves = clamp(Number(cfg.shelves ?? 5), 0, 10);
  const rods = clamp(Number(cfg.rods ?? 2), 0, 3);
  const drawers = clamp(Number(cfg.drawers ?? 3), 0, 6);
  const shoe = c.acc.includes('Shoe Rack');
  const baskets = c.acc.includes('Wire Baskets');
  const pants = c.acc.includes('Trouser Pull-out');
  const lit = c.acc.includes('Internal Lighting');
  const parts: JSX.Element[] = [<rect key="in" x={x} y={top} width={cw} height={ch} fill="#efe6d8" />];
  if (lit) parts.push(<rect key="lit" x={x} y={top} width={cw} height={ch * 0.7} fill="url(#glow)" />);
  // Bottom zone: drawers, then shoe rack or baskets.
  const drawerH = Math.min(ch * 0.09, 26);
  const bottomExtras = (shoe ? 1 : 0) + (baskets ? 1 : 0);
  let y = top + ch;
  for (let i = 0; i < bottomExtras; i++) {
    y -= drawerH;
    const isShoe = shoe && i === 0;
    parts.push(<rect key={`bx${i}`} x={x + 2} y={y + 1} width={cw - 4} height={drawerH - 2} fill="#e3d8c6" />);
    if (isShoe) {
      parts.push(<line key={`sl${i}`} x1={x + 3} y1={y + drawerH - 3} x2={x + cw - 3} y2={y + 4} stroke="#8f7a5f" strokeWidth="1.5" />);
      for (let k = 0; k < 3; k++) parts.push(<ellipse key={`sh${i}${k}`} cx={x + 10 + k * ((cw - 20) / 2.4)} cy={y + drawerH - 6 - k * 3} rx="6" ry="2.6" fill={['#3c3a37', '#a5826a', '#7c8a96'][k]} />);
    } else {
      for (let k = 1; k < 6; k++) parts.push(<line key={`wb${i}${k}`} x1={x + 2 + (k * (cw - 4)) / 6} y1={y + 2} x2={x + 2 + (k * (cw - 4)) / 6} y2={y + drawerH - 2} stroke="#9a9fa3" strokeWidth="0.8" />);
      parts.push(<rect key={`wbf${i}`} x={x + 2} y={y + 1} width={cw - 4} height={drawerH - 2} fill="none" stroke="#9a9fa3" strokeWidth="1" />);
    }
  }
  for (let i = 0; i < drawers; i++) {
    y -= drawerH;
    parts.push(<rect key={`dr${i}`} x={x + 2} y={y + 1} width={cw - 4} height={drawerH - 2} rx="1.5" fill="url(#face)" stroke="#a89377" strokeWidth="0.7" />);
    parts.push(<rect key={`drh${i}`} x={x + cw / 2 - 9} y={y + drawerH / 2 - 1} width="18" height="2.4" rx="1" fill="#6f655a" />);
  }
  const bottomEdge = y;
  // Top zone: shelves with folded clothes; middle zone: rods with hanging clothes.
  const avail = bottomEdge - top;
  const hangZone = rods ? Math.min(avail * 0.62, rods * 70) : 0;
  const shelfZone = avail - hangZone;
  const sh = shelves ? shelfZone / (shelves + (rods ? 0 : 0)) : 0;
  for (let i = 0; i < shelves; i++) {
    const sy = top + (i + 1) * sh;
    parts.push(<rect key={`s${i}`} x={x} y={sy - 2} width={cw} height="3" fill="#cdbfa9" />);
    const stack = Math.max(1, Math.min(3, Math.floor((sh - 6) / 6)));
    for (let k = 0; k < stack; k++) parts.push(<rect key={`f${i}${k}`} x={x + 6} y={sy - 4 - (k + 1) * 5.2} width={cw * 0.55} height="4.6" rx="1.2" fill={CLOTHES[(i * 3 + k) % CLOTHES.length]} />);
    if (sh > 18) parts.push(<rect key={`bx2${i}`} x={x + cw * 0.68} y={sy - 12} width={cw * 0.24} height="10" rx="1" fill="#d8c3a2" />);
  }
  const rodGap = rods ? hangZone / rods : 0;
  for (let r = 0; r < rods; r++) {
    const ry = top + shelfZone + r * rodGap + 8;
    parts.push(<line key={`rod${r}`} x1={x + 2} y1={ry} x2={x + cw - 2} y2={ry} stroke="#8c8f93" strokeWidth="2.6" strokeLinecap="round" />);
    const n = Math.max(3, Math.floor((cw - 8) / 7));
    const len = Math.min(rodGap - 14, 62);
    for (let k = 0; k < n; k++) {
      const hx = x + 5 + k * ((cw - 10) / n);
      parts.push(<path key={`hg${r}${k}`} d={`M${hx + 2} ${ry} l0 3 M${hx - 1} ${ry + 5} h6 l-1 ${len * (k % 3 === 0 ? 0.6 : 1)} h-4 z`} fill={CLOTHES[(k + r * 2) % CLOTHES.length]} stroke="#6f6252" strokeWidth="0.3" />);
    }
    if (r < rods - 1 && rodGap > 30) parts.push(<rect key={`rs${r}`} x={x} y={ry + rodGap - 12} width={cw} height="3" fill="#cdbfa9" />);
  }
  if (pants) {
    const py = bottomEdge - 18;
    parts.push(<rect key="pr" x={x + 4} y={py} width={cw - 8} height="12" rx="2" fill="none" stroke="#8c8f93" strokeWidth="1.2" />);
    for (let k = 0; k < 5; k++) parts.push(<line key={`pr${k}`} x1={x + 8 + k * ((cw - 16) / 4)} y1={py + 2} x2={x + 8 + k * ((cw - 16) / 4)} y2={py + 10} stroke={CLOTHES[k + 2]} strokeWidth="2.2" />);
  }
  // Side panel shade so the open bay reads as inside the carcass.
  parts.push(<rect key="shade" x={x} y={top} width="5" height={ch} fill="#000" opacity="0.08" />);
  return parts;
}

function wardrobe(c: Ctx) {
  const { x0, y0, w, h, W, config, acc, loft, cutW } = c;
  const type = config.type ?? 'Hinged';
  const profileColor = PROFILE[config.profile as string] ?? '#a9adb1';
  const handleProfile = acc.includes('Profile Handles') || (config.handle ?? '').toLowerCase().includes('profile');
  const gap = loft ? 3 : 0;
  const plinth = Math.max(5, (4 / 12) * c.scale);
  const bodyY = y0 + loft + gap;
  const bodyH = h - loft - gap - plinth;
  const parts: JSX.Element[] = [
    <rect key="frame" x={x0} y={bodyY} width={w} height={bodyH} fill="#8f7a5f" rx="2" />,
    <rect key="plinth" x={x0 + 4} y={bodyY + bodyH} width={w - 8} height={plinth} fill="#4f463c" />,
  ];
  if (loft) {
    const n = Math.max(2, Math.round(W / 2));
    parts.push(<rect key="lframe" x={x0} y={y0} width={w} height={loft} fill="#8f7a5f" rx="2" />);
    for (let i = 0; i < n; i++) {
      const lx = x0 + 3 + (i * (w - 6)) / n;
      const lw = (w - 6) / n - 3;
      parts.push(<rect key={`l${i}`} x={lx} y={y0 + 3} width={lw} height={loft - 6} fill="url(#face)" stroke="#a89377" strokeWidth="0.6" />);
      parts.push(<rect key={`lg${i}`} x={lx} y={y0 + 3} width={lw} height={loft - 6} fill="url(#grain)" />);
      parts.push(<rect key={`ls${i}`} x={lx} y={y0 + 3} width={lw} height={loft - 6} fill="url(#sheen)" />);
      parts.push(<circle key={`lk${i}`} cx={i % 2 === 0 ? lx + lw - 7 : lx + 7} cy={y0 + loft - 10} r="2.6" fill="#3b342c" />);
    }
    // Shadow line between the loft and the wardrobe below.
    parts.push(<rect key="lgap" x={x0} y={y0 + loft} width={w} height={gap} fill="#3d342b" opacity="0.55" />);
  }
  if (type === 'Open' || type === 'Walk-in') {
    const bays = Math.max(2, Math.round(W / 2.5));
    const bw = (w - 6) / bays;
    for (let b = 0; b < bays; b++) parts.push(...wardrobeInside({ ...c, config: { ...config, rods: b % 2 === 0 ? config.rods ?? 1 : 0, drawers: b % 2 === 0 ? config.drawers ?? 2 : 0 } }, x0 + 3 + b * bw, bodyY + 3, bw - 3, bodyH - 6));
    return parts;
  }
  // Open bay on the left so the customer sees the inside.
  parts.push(...wardrobeInside(c, x0 + 3, bodyY + 3, cutW - 3, bodyH - 6));
  const dx = x0 + cutW + 1;
  const dw = w - cutW - 4;
  const n = clamp(Number(config.doors) || Math.max(2, Math.round((W * (dw / w)) / (type === 'Sliding' ? 3 : 1.5))), 1, 8);
  const layout = (config.doorLayout as string) ?? 'full';
  const filling = config.finish ?? 'Laminate';
  const glassy = /mirror|glass/i.test(filling);
  const fillFor = (i: number) => (glassy ? (i % 2 === 1 || n === 1 ? 'url(#mirror)' : 'url(#face)') : 'url(#face)');
  const splits = (px: number, py: number, pw: number, ph: number, key: string, stroke: string) => {
    if (layout === 'two') return [<line key={`${key}a`} x1={px} y1={py + ph * 0.5} x2={px + pw} y2={py + ph * 0.5} stroke={stroke} strokeWidth="2" />];
    if (layout === 'three') return [0.33, 0.66].map((f, k) => <line key={`${key}${k}`} x1={px} y1={py + ph * f} x2={px + pw} y2={py + ph * f} stroke={stroke} strokeWidth="2" />);
    return [];
  };
  if (type === 'Sliding') {
    const pw = dw / n;
    parts.push(<rect key="track" x={dx} y={bodyY + 1} width={dw} height="5" fill="#5b5146" />);
    parts.push(<rect key="btrack" x={dx} y={bodyY + bodyH - 6} width={dw} height="5" fill="#5b5146" />);
    for (let i = 0; i < n; i++) {
      const px = dx + i * pw;
      parts.push(<rect key={`p${i}`} x={px} y={bodyY + 6} width={pw + (i < n - 1 ? 3 : 0)} height={bodyH - 12} fill={fillFor(i)} stroke={profileColor} strokeWidth="3.2" />);
      if (!glassy) parts.push(<rect key={`pg${i}`} x={px} y={bodyY + 6} width={pw} height={bodyH - 12} fill="url(#grain)" />);
      parts.push(<rect key={`pn${i}`} x={px} y={bodyY + 6} width={pw} height={bodyH - 12} fill="url(#sheen)" />);
      parts.push(...splits(px, bodyY + 6, pw, bodyH - 12, `sp${i}`, profileColor));
    }
    return parts;
  }
  // Hinged
  const sw = dw / n;
  for (let i = 0; i < n; i++) {
    const sx = dx + i * sw;
    parts.push(<rect key={`s${i}`} x={sx + 1} y={bodyY + 3} width={sw - 2.5} height={bodyH - 6} fill={glassy ? fillFor(i) : 'url(#face)'} stroke="#a89377" strokeWidth="0.7" />);
    if (!glassy) parts.push(<rect key={`sg${i}`} x={sx + 1} y={bodyY + 3} width={sw - 2.5} height={bodyH - 6} fill="url(#grain)" />);
    parts.push(<rect key={`sn${i}`} x={sx + 1} y={bodyY + 3} width={sw - 2.5} height={bodyH - 6} fill="url(#sheen)" />);
    parts.push(...splits(sx + 1, bodyY + 3, sw - 2.5, bodyH - 6, `hs${i}`, '#a89377'));
    const hx = i % 2 === 0 ? sx + sw - 9 : sx + 6.5;
    parts.push(handle(hx, bodyY + bodyH * (handleProfile ? 0.32 : 0.45), handleProfile ? bodyH * 0.36 : 10, handleProfile, `h${i}`));
  }
  return parts;
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : a));

function kitchen({ x0, y0, w, h, W, config, acc, loft, scale }: Ctx) {
  const parts: JSX.Element[] = [];
  // Base and middle (wall) sections can each be left out of the design.
  const baseOn = config.base !== false;
  const midOn = config.middle !== false;
  const floor = y0 + h;
  const at = (inch: number) => floor - (inch / 12) * scale;
  const px = (inch: number) => (inch / 12) * scale;
  const n = Math.max(3, Math.round(W / 2));
  const uw = w / n;
  const profileHandles = acc.includes('Profile Lighting') || (config.handle ?? '').toLowerCase().includes('profile');
  const tall = acc.includes('Tall Unit');
  const chimneyAt = acc.includes('Chimney Provision') ? Math.floor(n / 2) : -1;
  const shutter = (key: string, x: number, y: number, sw: number, sh: number) => [
    <rect key={key} x={x} y={y} width={sw} height={sh} fill="url(#face)" stroke="#a89377" strokeWidth="0.7" />,
    <rect key={`${key}g`} x={x} y={y} width={sw} height={sh} fill="url(#grain)" />,
    <rect key={`${key}s`} x={x} y={y} width={sw} height={sh} fill="url(#sheen)" />,
  ];
  // Back wall tiles between the counter and the overhead units.
  parts.push(<rect key="tiles" x={x0} y={at(K.wallBottom)} width={w} height={at(K.counterTop) - at(K.wallBottom)} fill="url(#tiles)" />);
  // Loft row on top.
  if (loft) {
    for (let i = 0; i < n; i++) {
      if (tall && i === n - 1) continue;
      const lx = x0 + i * uw + 1.5;
      parts.push(...shutter(`lf${i}`, lx, y0 + 1, uw - 3, loft - 3));
      parts.push(<circle key={`lfk${i}`} cx={lx + uw / 2 - 1.5} cy={y0 + loft - 9} r="2.4" fill="#3b342c" />);
    }
  }
  // Overhead units.
  const wTop = at(K.wallBottom + K.wallH);
  const wH = px(K.wallH);
  for (let i = 0; i < n && midOn; i++) {
    if (tall && i === n - 1) continue;
    const ux = x0 + i * uw + 1.5;
    if (i === chimneyAt) {
      parts.push(<rect key="duct" x={ux + uw * 0.36} y={loft ? y0 + loft : wTop} width={uw * 0.28} height={at(62) - (loft ? y0 + loft : wTop)} fill="#a7adb2" />);
      parts.push(<polygon key="hood" points={`${ux + uw * 0.1},${at(56)} ${ux + uw * 0.9 - 3},${at(56)} ${ux + uw * 0.66},${at(62)} ${ux + uw * 0.34},${at(62)}`} fill="#8e959b" />);
      parts.push(<rect key="hoodb" x={ux + uw * 0.1} y={at(56)} width={uw * 0.8 - 3} height="3" fill="#2e3033" />);
      continue;
    }
    parts.push(...shutter(`w${i}`, ux, wTop, uw - 3, wH - 2));
    parts.push(<rect key={`wh${i}`} x={ux + uw / 2 - 12} y={wTop + wH - 8} width="24" height="2.5" rx="1" fill="#3b342c" />);
  }
  if (acc.includes('Profile Lighting')) parts.push(<rect key="light" x={x0} y={at(K.wallBottom)} width={w} height={px(16)} fill="url(#glow)" />);
  // Base units, counter and plinth.
  const bTop = at(K.counterTop - 1);
  const bBottom = at(K.plinth);
  for (let i = 0; i < n && baseOn; i++) {
    if (tall && i === n - 1) continue;
    const ux = x0 + i * uw + 1.5;
    const drawers = acc.includes('Tandem Drawers') && i % 2 === 1;
    if (drawers) {
      const dh = (bBottom - bTop - 2) / 3;
      for (let d = 0; d < 3; d++) {
        parts.push(...shutter(`d${i}${d}`, ux, bTop + 2 + d * dh, uw - 3, dh - 2.5));
        parts.push(profileHandles ? <rect key={`dh${i}${d}`} x={ux} y={bTop + 2 + d * dh} width={uw - 3} height="2" fill="#a9adb1" /> : <rect key={`dh${i}${d}`} x={ux + uw / 2 - 12} y={bTop + 6 + d * dh} width="24" height="2.5" fill="#3b342c" />);
      }
    } else {
      parts.push(...shutter(`b${i}`, ux, bTop + 2, uw - 3, bBottom - bTop - 3));
      parts.push(<rect key={`bh${i}`} x={ux + uw / 2 - 12} y={bTop + 7} width="24" height="2.5" fill="#3b342c" />);
    }
  }
  if (baseOn) {
    const counterW = tall ? w - uw : w;
    parts.push(<rect key="ct" x={x0 - 3} y={at(K.counterTop) - 1} width={counterW + (tall ? 3 : 6)} height={Math.max(5, px(1.5))} fill="#3f3a35" />);
    parts.push(<rect key="cte" x={x0 - 3} y={at(K.counterTop) - 1} width={counterW + (tall ? 3 : 6)} height="1.5" fill="#6d6660" />);
    parts.push(<rect key="plinth" x={x0 + 2} y={bBottom} width={counterW - 4} height={floor - bBottom} fill="#4f463c" />);
    // Sink with tap, and hob.
    const sx = x0 + uw * 0.35;
    parts.push(<rect key="sink" x={sx} y={at(K.counterTop) - 3} width={uw * 1.1} height="3" fill="#b8bec2" />);
    parts.push(<path key="tap" d={`M${sx + uw * 0.55} ${at(K.counterTop) - 3} v-14 q0 -5 6 -5 h4`} fill="none" stroke="#9aa0a5" strokeWidth="2.4" strokeLinecap="round" />);
    const hx = x0 + counterW - uw * 1.6;
    parts.push(<rect key="hob" x={hx} y={at(K.counterTop) - 4} width={uw * 1.2} height="3" fill="#1f1f1f" />);
    for (let k = 0; k < 3; k++) parts.push(<rect key={`bn${k}`} x={hx + uw * (0.18 + k * 0.35)} y={at(K.counterTop) - 6} width={uw * 0.14} height="2" rx="1" fill="#3a3a3a" />);
  }
  // Tall unit on the right, floor to overhead top (and loft above).
  if (tall) {
    const tx = x0 + w - uw + 1.5;
    parts.push(...shutter('tall', tx, wTop, uw - 3, bBottom - wTop - 1));
    parts.push(<rect key="tallh" x={tx + 5} y={at(40)} width="2.6" height={px(24)} rx="1.3" fill="#3b342c" />);
    parts.push(<rect key="tallp" x={tx + 1} y={bBottom} width={uw - 5} height={floor - bBottom} fill="#4f463c" />);
    if (loft) parts.push(...shutter('tallloft', tx, y0 + 1, uw - 3, loft - 3));
  }
  parts.push(<text key="lbl" x={x0 + 6} y={y0 - 8} fontSize="12" fill="#7b746a" fontFamily="Inter, sans-serif">{config.type ?? 'L-shape'} kitchen, front wall</text>);
  return parts;
}

function tvUnit({ x0, y0, w, h, config, acc }: Ctx) {
  const parts: JSX.Element[] = [];
  if (acc.includes('Back Panel') || config.type === 'Full wall panel') parts.push(<rect key="bp" x={x0} y={y0} width={w} height={h} fill="url(#face)" opacity="0.9" />);
  for (let i = 1; i < 6 && acc.includes('Back Panel'); i++) parts.push(<line key={`g${i}`} x1={x0 + (i * w) / 6} y1={y0} x2={x0 + (i * w) / 6} y2={y0 + h * 0.75} stroke="#a89377" strokeWidth="0.6" />);
  const tvW = w * 0.5;
  parts.push(<rect key="tv" x={x0 + (w - tvW) / 2} y={y0 + h * 0.18} width={tvW} height={tvW * 0.56} rx="3" fill="#1c1d1f" />);
  if (acc.includes('Profile Lighting')) parts.push(<rect key="lt" x={x0} y={y0} width={w} height={h * 0.5} fill="url(#glow)" />);
  const baseY = config.type === 'Wall-mounted' ? y0 + h * 0.72 : y0 + h * 0.78;
  const baseH = config.type === 'Wall-mounted' ? h * 0.12 : y0 + h - baseY;
  parts.push(<rect key="base" x={x0} y={baseY} width={w} height={baseH} fill="#7d6a52" />);
  const n = 4;
  for (let i = 0; i < n; i++) parts.push(<rect key={`d${i}`} x={x0 + 3 + (i * (w - 6)) / n} y={baseY + 3} width={(w - 6) / n - 3} height={baseH - 6} fill="url(#face)" stroke="#a89377" strokeWidth="0.6" />);
  return parts;
}

function pooja({ x0, y0, w, h, acc }: Ctx) {
  const r = w / 2;
  const parts: JSX.Element[] = [
    <path key="arch" d={`M${x0} ${y0 + h} V${y0 + r} A${r} ${r} 0 0 1 ${x0 + w} ${y0 + r} V${y0 + h} Z`} fill="url(#face)" stroke="#9c8669" />,
    <path key="in" d={`M${x0 + 12} ${y0 + h * 0.7} V${y0 + r + 6} A${r - 12} ${r - 12} 0 0 1 ${x0 + w - 12} ${y0 + r + 6} V${y0 + h * 0.7} Z`} fill={acc.includes('Back-lit Panel') ? '#ffe9b8' : '#efe3cf'} />,
    <rect key="sh" x={x0 + 12} y={y0 + h * 0.5} width={w - 24} height="4" fill="#9c8669" />,
    <rect key="dr" x={x0 + 6} y={y0 + h * 0.74} width={w - 12} height={h * 0.22} fill="url(#face)" stroke="#9c8669" />,
  ];
  if (acc.includes('Bell Hooks')) parts.push(<circle key="b1" cx={x0 + w * 0.3} cy={y0 + r + 22} r="5" fill="#c99a3a" />, <circle key="b2" cx={x0 + w * 0.7} cy={y0 + r + 22} r="5" fill="#c99a3a" />);
  if (acc.includes('Jaali Doors')) for (let i = 0; i < 6; i++) parts.push(<circle key={`j${i}`} cx={x0 + w * 0.25 + (i % 3) * w * 0.25} cy={y0 + h * 0.8 + Math.floor(i / 3) * 12} r="3.5" fill="none" stroke="#7d6a52" />);
  return parts;
}

function generic({ x0, y0, w, h, W }: Ctx) {
  const n = Math.max(2, Math.round(W / 2));
  return [
    <rect key="f" x={x0} y={y0} width={w} height={h} fill="#8f7a5f" rx="3" />,
    ...Array.from({ length: n }, (_, i) => <rect key={i} x={x0 + 3 + (i * (w - 6)) / n} y={y0 + 3} width={(w - 6) / n - 3} height={h - 6} fill="url(#face)" stroke="#a89377" strokeWidth="0.7" />),
  ];
}
