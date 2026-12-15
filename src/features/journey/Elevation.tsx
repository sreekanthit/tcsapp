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
}

export function Elevation({ roomType, config, width, height, depth, unit = 'ft' }: Props) {
  const W = Math.max(2, Number(width) || defaults[roomType]?.[0] || 8);
  const H = Math.max(1.5, Number(height) || defaults[roomType]?.[1] || 7);
  const [face, edge] = FINISH[config.finish ?? 'Laminate'] ?? FINISH.Laminate;
  // Fit the unit into a 520 × 400 drawing area.
  const scale = Math.min(440 / W, 300 / H);
  const w = W * scale;
  const h = H * scale;
  const x0 = (560 - w) / 2;
  const floor = 372;
  const y0 = floor - h;
  const acc = config.accessories ?? [];
  return (
    <svg viewBox="0 0 560 420" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Front view of the design">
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
        <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#5a4630" floodOpacity="0.22" />
        </filter>
      </defs>
      <rect width="560" height="420" fill="url(#wall)" />
      <rect y={floor} width="560" height={420 - floor} fill="url(#floor)" />
      {[60, 180, 300, 420, 540].map((x) => <line key={x} x1={x} y1={floor} x2={x - 30} y2="420" stroke="#a88f6e" strokeOpacity="0.35" />)}
      {[140, 280, 420].map((x) => <circle key={x} cx={x} cy="8" r="3" fill="#fff8e6" />)}
      <g filter="url(#shadow)">{draw(roomType, { x0, y0, w, h, W, H, config, acc })}</g>
      {/* size marks */}
      <g fontFamily="Inter, Segoe UI, sans-serif" fontSize="12" fill="#5c5348">
        <line x1={x0} y1={floor + 18} x2={x0 + w} y2={floor + 18} stroke="#5c5348" markerStart="url(#a)" />
        <line x1={x0} y1={floor + 12} x2={x0} y2={floor + 24} stroke="#5c5348" />
        <line x1={x0 + w} y1={floor + 12} x2={x0 + w} y2={floor + 24} stroke="#5c5348" />
        <rect x={x0 + w / 2 - 34} y={floor + 10} width="68" height="16" rx="4" fill="#fffaf0" />
        <text x={x0 + w / 2} y={floor + 22} textAnchor="middle" fontWeight="600">W {fmt(W)} {unit}</text>
        <line x1={x0 - 18} y1={y0} x2={x0 - 18} y2={floor} stroke="#5c5348" />
        <line x1={x0 - 24} y1={y0} x2={x0 - 12} y2={y0} stroke="#5c5348" />
        <line x1={x0 - 24} y1={floor} x2={x0 - 12} y2={floor} stroke="#5c5348" />
        <g transform={`translate(${x0 - 22} ${(y0 + floor) / 2}) rotate(-90)`}>
          <rect x="-34" y="-12" width="68" height="16" rx="4" fill="#fffaf0" />
          <text textAnchor="middle" fontWeight="600">H {fmt(H)} {unit}</text>
        </g>
        {depth ? <text x={x0 + w} y={y0 - 8} textAnchor="end" fill="#7b746a">Depth {fmt(Number(depth))} {unit}</text> : null}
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

function wardrobe({ x0, y0, w, h, W, config, acc }: Ctx) {
  const type = config.type ?? 'Hinged';
  const loft = acc.includes('Loft') ? Math.min(h * 0.22, 70) : 0;
  const profile = acc.includes('Profile Handles') || (config.handle ?? '').toLowerCase().includes('profile');
  const lit = acc.includes('Internal Lighting');
  const bodyY = y0 + loft;
  const bodyH = h - loft;
  const parts: JSX.Element[] = [<rect key="frame" x={x0} y={y0} width={w} height={h} fill="#8f7a5f" rx="3" />];
  if (loft) {
    const n = Math.max(2, Math.round(W / 2));
    for (let i = 0; i < n; i++) parts.push(<rect key={`l${i}`} x={x0 + 3 + (i * (w - 6)) / n} y={y0 + 3} width={(w - 6) / n - 3} height={loft - 5} fill="url(#face)" stroke="#a89377" strokeWidth="0.6" />);
  }
  if (type === 'Open' || type === 'Walk-in') {
    const bays = Math.max(2, Math.round(W / 2.5));
    const bw = (w - 6) / bays;
    for (let b = 0; b < bays; b++) {
      const bx = x0 + 3 + b * bw;
      parts.push(<rect key={`b${b}`} x={bx} y={bodyY + 3} width={bw - 3} height={bodyH - 6} fill="#efe6d8" />);
      if (lit) parts.push(<rect key={`g${b}`} x={bx} y={bodyY + 3} width={bw - 3} height={bodyH * 0.6} fill="url(#glow)" />);
      if (b % 2 === 0) {
        parts.push(<line key={`r${b}`} x1={bx + 6} y1={bodyY + 22} x2={bx + bw - 9} y2={bodyY + 22} stroke="#6f6252" strokeWidth="3" strokeLinecap="round" />);
        for (let k = 0; k < 4; k++) parts.push(<rect key={`c${b}${k}`} x={bx + 10 + k * ((bw - 26) / 4)} y={bodyY + 24} width={(bw - 26) / 5} height={bodyH * 0.42} rx="3" fill={['#7c8a96', '#c7b299', '#5d6b5e', '#a5826a'][k]} opacity="0.75" />);
        parts.push(<rect key={`d${b}`} x={bx + 4} y={bodyY + bodyH * 0.72} width={bw - 11} height={bodyH * 0.12} fill="url(#face)" stroke="#a89377" strokeWidth="0.6" />);
      } else {
        for (let s = 1; s < 6; s++) parts.push(<rect key={`s${b}${s}`} x={bx} y={bodyY + 3 + (s * (bodyH - 6)) / 6} width={bw - 3} height="3" fill="#cdbfa9" />);
        for (let s = 0; s < 5; s++) parts.push(<rect key={`f${b}${s}`} x={bx + 8} y={bodyY + 3 + (s * (bodyH - 6)) / 6 + (bodyH - 6) / 6 - 16} width={bw - 22} height="13" rx="2" fill={['#d8cfc2', '#b9a58c', '#8e9aa3', '#cfc2b0', '#a8957d'][s]} />);
      }
    }
    return parts;
  }
  if (type === 'Sliding') {
    const n = Math.max(2, Math.min(4, Math.round(W / 3)));
    const pw = (w - 6) / n;
    parts.push(<rect key="track" x={x0 + 2} y={bodyY + 1} width={w - 4} height="5" fill="#5b5146" />);
    for (let i = 0; i < n; i++) {
      const px = x0 + 3 + i * pw + (i % 2 ? -4 : 4) * (i > 0 ? 1 : 0);
      const mirror = acc.includes('Mirror') && i === Math.floor(n / 2);
      parts.push(<rect key={`p${i}`} x={px} y={bodyY + 7} width={pw + (i % 2 ? 6 : 0)} height={bodyH - 10} fill={mirror ? 'url(#mirror)' : 'url(#face)'} stroke="#9c8669" strokeWidth="0.8" />);
      parts.push(<rect key={`ph${i}`} x={i % 2 ? px + 6 : px + pw - 9} y={bodyY + bodyH * 0.3} width="3" height={bodyH * 0.4} rx="1.5" fill="#3b342c" />);
    }
    return parts;
  }
  // Hinged
  const n = Math.max(2, Math.round(W / 1.5));
  const sw = (w - 6) / n;
  for (let i = 0; i < n; i++) {
    const sx = x0 + 3 + i * sw;
    const mirror = acc.includes('Mirror') && i === n - 1;
    parts.push(<rect key={`s${i}`} x={sx} y={bodyY + 3} width={sw - 2.5} height={bodyH - 6} fill={mirror ? 'url(#mirror)' : 'url(#face)'} stroke="#a89377" strokeWidth="0.7" />);
    const hx = i % 2 === 0 ? sx + sw - 9 : sx + 6.5;
    parts.push(handle(hx, bodyY + bodyH * (profile ? 0.32 : 0.45), profile ? bodyH * 0.36 : 10, profile, `h${i}`));
  }
  return parts;
}

function kitchen({ x0, y0, w, h, W, config, acc }: Ctx) {
  const parts: JSX.Element[] = [];
  const baseH = h * 0.4;
  const wallH = h * 0.28;
  const baseY = y0 + h - baseH;
  const n = Math.max(3, Math.round(W / 2));
  const uw = w / n;
  // wall units
  for (let i = 0; i < n; i++) {
    if (acc.includes('Chimney Provision') && i === Math.floor(n / 2)) {
      parts.push(<polygon key={`ch${i}`} points={`${x0 + i * uw + uw * 0.2},${y0 + wallH} ${x0 + i * uw + uw * 0.8},${y0 + wallH} ${x0 + i * uw + uw * 0.62},${y0 + 8} ${x0 + i * uw + uw * 0.38},${y0 + 8}`} fill="#9aa1a6" />);
      continue;
    }
    parts.push(<rect key={`w${i}`} x={x0 + i * uw + 1.5} y={y0} width={uw - 3} height={wallH} fill="url(#face)" stroke="#a89377" strokeWidth="0.7" />);
    parts.push(<rect key={`wh${i}`} x={x0 + i * uw + uw / 2 - 12} y={y0 + wallH - 7} width="24" height="2.5" rx="1" fill="#3b342c" />);
  }
  if (acc.includes('Profile Lighting')) parts.push(<rect key="light" x={x0} y={y0 + wallH} width={w} height={h * 0.3} fill="url(#glow)" />);
  // backsplash and counter
  parts.push(<rect key="bs" x={x0} y={y0 + wallH} width={w} height={baseY - y0 - wallH} fill="#efe8dc" opacity="0.6" />);
  parts.push(<rect key="ct" x={x0 - 4} y={baseY - 6} width={w + 8} height="8" fill="#3f3a35" />);
  // sink + hob
  parts.push(<rect key="sink" x={x0 + uw * 0.3} y={baseY - 8} width={uw * 1.1} height="3" fill="#b8bec2" />);
  parts.push(<rect key="hob" x={x0 + w - uw * 1.7} y={baseY - 9} width={uw * 1.2} height="3" fill="#1f1f1f" />);
  for (let i = 0; i < n; i++) {
    const ux = x0 + i * uw + 1.5;
    const drawers = acc.includes('Tandem Drawers') && i % 2 === 1;
    if (drawers) {
      for (let d = 0; d < 3; d++) {
        parts.push(<rect key={`d${i}${d}`} x={ux} y={baseY + 3 + (d * (baseH - 12)) / 3} width={uw - 3} height={(baseH - 12) / 3 - 3} fill="url(#face)" stroke="#a89377" strokeWidth="0.7" />);
        parts.push(<rect key={`dh${i}${d}`} x={ux + uw / 2 - 12} y={baseY + 8 + (d * (baseH - 12)) / 3} width="24" height="2.5" fill="#3b342c" />);
      }
    } else {
      parts.push(<rect key={`b${i}`} x={ux} y={baseY + 3} width={uw - 3} height={baseH - 12} fill="url(#face)" stroke="#a89377" strokeWidth="0.7" />);
      parts.push(<rect key={`bh${i}`} x={ux + uw / 2 - 12} y={baseY + 9} width="24" height="2.5" fill="#3b342c" />);
    }
  }
  parts.push(<rect key="plinth" x={x0} y={y0 + h - 9} width={w} height="9" fill="#5b5146" />);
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
