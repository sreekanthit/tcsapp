/**
 * Design Agent: the 2D top view of a room, drawn to scale (1 SVG unit = 1 inch).
 * Walls, door swing, windows, every unit with its name and size, a chain of sizes along each
 * wall, the overall room size and the walking space in front of the main units.
 */
import { forwardRef } from 'react';
import type { AgentResult, PlacedItem, Wall } from '../../features/agent/designAgent';
import { ROOM_LABELS, walkingSpace } from '../../features/agent/designAgent';

/** What the drawing needs: a room, its openings and units, and the title lines. */
export interface PlanView {
  L: number;
  W: number;
  door: AgentResult['door'] & { open?: boolean };
  windows: AgentResult['windows'];
  items: PlacedItem[];
  title: string;
  subtitle: string;
  north?: Wall;
  /** The door opens outward (small rooms). */
  swingOut?: boolean;
}

/** The drawing's view of a Design Agent result. */
export function viewOfResult(r: AgentResult): PlanView {
  return {
    L: r.L,
    W: r.W,
    door: r.door,
    windows: r.windows,
    items: r.items,
    title: `${r.input.clientName ?? ''} · ${r.input.projectName ?? ''}`,
    subtitle: `${ROOM_LABELS[r.input.room]} · ${ft(r.L)} x ${ft(r.W)} · ceiling ${ft(r.input.ceiling * 12)} · top view, sizes in feet and inches`,
    north: r.input.northWall,
    swingOut: r.notes.some((n) => n.startsWith('The room is small, so the door should open outward')),
  };
}
import { inchesText as ft } from '../../utils/format';

const T = 5; // wall thickness
const FILL: Record<PlacedItem['kind'], [string, string]> = {
  storage: ['#f3ead9', '#a8834b'],
  counter: ['#e6eee3', '#5f8358'],
  bed: ['#ece6f2', '#7d6b98'],
  seating: ['#e4edf4', '#5c7f9c'],
  table: ['#f4ecdf', '#a8834b'],
  appliance: ['#f1f1f1', '#8a8a8a'],
};
const DIM = '#2f6fb3';
const horiz = (w: Wall) => w === 'top' || w === 'bottom';

function Dim({ x1, y1, x2, y2, label, side = -1, size = 7 }: { x1: number; y1: number; x2: number; y2: number; label: string; side?: 1 | -1; size?: number }) {
  const h = Math.abs(y2 - y1) < 0.01;
  const len = h ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const t = 3;
  return (
    <g stroke={DIM} strokeWidth={0.6} fill="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {h ? (
        <>
          <line x1={x1} y1={y1 - t} x2={x1} y2={y1 + t} />
          <line x1={x2} y1={y2 - t} x2={x2} y2={y2 + t} />
          <line x1={x1 - 2} y1={y1 + 2} x2={x1 + 2} y2={y1 - 2} strokeWidth={1} />
          <line x1={x2 - 2} y1={y2 + 2} x2={x2 + 2} y2={y2 - 2} strokeWidth={1} />
        </>
      ) : (
        <>
          <line x1={x1 - t} y1={y1} x2={x1 + t} y2={y1} />
          <line x1={x2 - t} y1={y2} x2={x2 + t} y2={y2} />
          <line x1={x1 - 2} y1={y1 + 2} x2={x1 + 2} y2={y1 - 2} strokeWidth={1} />
          <line x1={x2 - 2} y1={y2 + 2} x2={x2 + 2} y2={y2 - 2} strokeWidth={1} />
        </>
      )}
      {len >= size * 1.6 && (
        <text
          x={h ? mx : mx + side * 2.5}
          y={h ? my + side * 2.5 : my}
          fill={DIM}
          stroke="none"
          fontSize={size}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline={h ? (side < 0 ? 'auto' : 'hanging') : 'middle'}
          transform={h ? undefined : `rotate(-90 ${mx + side * 2.5} ${my})`}
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** Point `s` inches along a wall, on its inside face. */
function along(r: PlanView, w: Wall, s: number): [number, number] {
  if (w === 'top') return [s, 0];
  if (w === 'bottom') return [s, r.W];
  if (w === 'left') return [0, s];
  return [r.L, s];
}
const inward: Record<Wall, [number, number]> = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] };

function WallGap({ r, w, from, width }: { r: PlanView; w: Wall; from: number; width: number }) {
  const [x, y] = along(r, w, from);
  return horiz(w) ? <rect x={x} y={w === 'top' ? -T - 0.5 : r.W - 0.5} width={width} height={T + 1} fill="#fff" /> : <rect x={w === 'left' ? -T - 0.5 : r.L - 0.5} y={y} width={T + 1} height={width} fill="#fff" />;
}

function ItemShape({ it, r }: { it: PlacedItem; r: PlanView }) {
  const [fill, stroke] = FILL[it.kind];
  const vertical = it.h > it.w * 1.3;
  const minSide = Math.min(it.w, it.h);
  const fs = Math.max(3.2, Math.min(7.5, minSide / 3.4, (vertical ? it.h : it.w) / (it.label.length * 0.62)));
  const cx = it.x + it.w / 2;
  const cy = it.y + it.h / 2;
  const name = it.label.replace(/ \(.*\)$/, '');
  const size = `${ft(it.size[0])} x ${ft(it.size[1])}`;
  const marks = it.marks ?? [];
  return (
    <g>
      <rect x={it.x} y={it.y} width={it.w} height={it.h} fill={fill} stroke={stroke} strokeWidth={0.9} strokeDasharray={it.byClient ? '3 2' : undefined} rx={it.kind === 'seating' ? 3 : 0.8} />
      {it.wallCabinets && it.wall && (() => {
        // Wall cabinets above: dashed line 12" from the wall.
        const d = 12;
        if (it.wall === 'top') return <line x1={it.x} y1={d} x2={it.x + it.w} y2={d} stroke={stroke} strokeWidth={0.6} strokeDasharray="2.5 2" />;
        if (it.wall === 'bottom') return <line x1={it.x} y1={r.W - d} x2={it.x + it.w} y2={r.W - d} stroke={stroke} strokeWidth={0.6} strokeDasharray="2.5 2" />;
        if (it.wall === 'left') return <line x1={d} y1={it.y} x2={d} y2={it.y + it.h} stroke={stroke} strokeWidth={0.6} strokeDasharray="2.5 2" />;
        return <line x1={r.L - d} y1={it.y} x2={r.L - d} y2={it.y + it.h} stroke={stroke} strokeWidth={0.6} strokeDasharray="2.5 2" />;
      })()}
      {it.wall &&
        marks.map((m) => {
          const s0 = (horiz(it.wall!) ? it.x : it.y) + m.at;
          const box = horiz(it.wall!) ? { x: s0, y: it.y + 3, w: m.len, h: it.h - 6 } : { x: it.x + 3, y: s0, w: it.w - 6, h: m.len };
          const mx = box.x + box.w / 2;
          const my = box.y + box.h / 2;
          if (m.label === 'Sink')
            return (
              <g key={m.label}>
                <rect {...{ x: box.x, y: box.y, width: box.w, height: box.h }} rx={2.5} fill="#fff" stroke="#5f8358" strokeWidth={0.7} />
                <rect x={box.x + 2.5} y={box.y + 2.5} width={box.w - 5} height={box.h - 5} rx={2} fill="#eef4f7" stroke="#7d9bb0" strokeWidth={0.5} />
                <circle cx={mx} cy={my} r={1.3} fill="#7d9bb0" />
                <text x={mx} y={my + (horiz(it.wall!) ? 6 : 0)} fontSize={3.6} textAnchor="middle" fill="#3c5a3a" dominantBaseline="middle">SINK</text>
              </g>
            );
          const off = Math.min(box.w, box.h) / 4.2;
          return (
            <g key={m.label}>
              <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={1.5} fill="#2d2d2d" />
              {[-1, 1].flatMap((a) => [-1, 1].map((b) => <circle key={`${a}${b}`} cx={mx + a * off} cy={my + b * off} r={off * 0.62} fill="none" stroke="#bbb" strokeWidth={0.6} />))}
              <text x={mx} y={my} fontSize={3.4} textAnchor="middle" fill="#fff" dominantBaseline="middle">HOB</text>
            </g>
          );
        })}
      {!marks.length && (
        <g transform={vertical ? `rotate(-90 ${cx} ${cy})` : undefined}>
          <text x={cx} y={cy - fs * 0.15} fontSize={fs} fontWeight={600} textAnchor="middle" fill="#2b2b2b">
            {name}
          </text>
          <text x={cx} y={cy + fs * 1.05} fontSize={fs * 0.82} textAnchor="middle" fill="#555">
            {size}
          </text>
        </g>
      )}
      {marks.length > 0 && (() => {
        // Counter label in the free part of the run, away from the sink and hob.
        const runLen = it.size[0];
        const used = marks.map((m) => [m.at, m.at + m.len]).sort((a, b) => a[0] - b[0]);
        let gap = [0, 0];
        let prev = 0;
        for (const [a, b] of [...used, [runLen, runLen]]) {
          if (a - prev > gap[1] - gap[0]) gap = [prev, a];
          prev = Math.max(prev, b);
        }
        const mid = (horiz(it.wall!) ? it.x : it.y) + (gap[0] + gap[1]) / 2;
        const gx = horiz(it.wall!) ? mid : cx;
        const gy = horiz(it.wall!) ? cy : mid;
        const fs2 = Math.max(3.2, Math.min(6.5, (gap[1] - gap[0]) / 9));
        return (
          <g transform={vertical ? `rotate(-90 ${gx} ${gy})` : undefined}>
            <text x={gx} y={gy - fs2 * 0.1} fontSize={fs2} fontWeight={600} textAnchor="middle" fill="#2b2b2b">
              {name.replace('Counter run', 'Counter')}
            </text>
            <text x={gx} y={gy + fs2 * 1.05} fontSize={fs2 * 0.82} textAnchor="middle" fill="#555">
              {ft(it.size[0])} run
            </text>
          </g>
        );
      })()}
    </g>
  );
}

export const AgentPlan = forwardRef<SVGSVGElement, { r: PlanView }>(function AgentPlan({ r }, ref) {
  const { L, W } = r;
  const M = 44; // room for size chains on top / left
  const E = 30; // right / bottom
  const head = 26; // title block above
  const vb = { x: -M, y: -M - head, w: L + M + E, h: W + M + E + head };
  // Size chains along each wall: unit edges and openings.
  const chains = (['top', 'right', 'bottom', 'left'] as Wall[]).map((w) => {
    const len = horiz(w) ? L : W;
    const pts = new Set<number>([0, len]);
    for (const it of r.items) {
      if (it.wall !== w) continue;
      const s = horiz(w) ? it.x : it.y;
      pts.add(Math.round(s));
      pts.add(Math.round(s + it.size[0]));
    }
    for (const o of [r.door, ...r.windows]) {
      if (o.wall !== w) continue;
      pts.add(Math.round(o.from));
      pts.add(Math.round(o.from + o.width));
    }
    const list = [...pts].filter((v) => v >= 0 && v <= len).sort((a, b) => a - b);
    return { w, segs: list.slice(1).map((v, k) => [list[k], v] as [number, number]).filter(([a, b]) => b - a >= 1) };
  });
  const chainLine = (w: Wall, off: number) => (w === 'top' ? -T - off : w === 'bottom' ? W + T + off : w === 'left' ? -T - off : L + T + off);
  const north = r.north;
  const walks = r.items
    .filter((it) => it.wall && !it.byClient && (it.kind === 'counter' || it.label === 'Wardrobe' || it.key === 'tv-unit' || it.key === 'bed'))
    .map((it) => ({ it, c: walkingSpace(r, it) ?? 0 }))
    .filter((x) => x.c >= 12);
  const swingIn = !r.swingOut;
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: '100%', height: 'auto', display: 'block', fontFamily: 'Inter, Arial, sans-serif', background: '#fff' }}>
      {/* Title */}
      <text x={-M + 2} y={-M - head + 9} fontSize={8} fontWeight={700} fill="#2b2b2b">
        {r.title}
      </text>
      <text x={-M + 2} y={-M - head + 18} fontSize={6} fill="#666">
        {r.subtitle}
      </text>
      {/* Walls and floor */}
      <rect x={-T} y={-T} width={L + 2 * T} height={W + 2 * T} fill="#3d3d3d" />
      <rect x={0} y={0} width={L} height={W} fill="#fbf8f3" />
      {/* Floor tile grid (2 ft) */}
      <g stroke="#efe8dc" strokeWidth={0.4}>
        {Array.from({ length: Math.floor(L / 24) }, (_, k) => <line key={`gx${k}`} x1={(k + 1) * 24} y1={0} x2={(k + 1) * 24} y2={W} />)}
        {Array.from({ length: Math.floor(W / 24) }, (_, k) => <line key={`gy${k}`} x1={0} y1={(k + 1) * 24} x2={L} y2={(k + 1) * 24} />)}
      </g>
      {/* Windows */}
      {r.windows.map((o, k) => {
        const [x, y] = along(r, o.wall, o.from);
        return (
          <g key={`win${k}`}>
            <WallGap r={r} w={o.wall} from={o.from} width={o.width} />
            {horiz(o.wall) ? (
              <g stroke="#4f8fc0" strokeWidth={0.8}>
                <line x1={x} y1={o.wall === 'top' ? -T : W} x2={x + o.width} y2={o.wall === 'top' ? -T : W} />
                <line x1={x} y1={o.wall === 'top' ? -T / 2 : W + T / 2} x2={x + o.width} y2={o.wall === 'top' ? -T / 2 : W + T / 2} />
                <line x1={x} y1={o.wall === 'top' ? 0 : W + T} x2={x + o.width} y2={o.wall === 'top' ? 0 : W + T} />
              </g>
            ) : (
              <g stroke="#4f8fc0" strokeWidth={0.8}>
                <line x1={o.wall === 'left' ? -T : L} y1={y} x2={o.wall === 'left' ? -T : L} y2={y + o.width} />
                <line x1={o.wall === 'left' ? -T / 2 : L + T / 2} y1={y} x2={o.wall === 'left' ? -T / 2 : L + T / 2} y2={y + o.width} />
                <line x1={o.wall === 'left' ? 0 : L + T} y1={y} x2={o.wall === 'left' ? 0 : L + T} y2={y + o.width} />
              </g>
            )}
          </g>
        );
      })}
      {/* Door with its swing */}
      {(() => {
        const d = r.door;
        const [hx, hy] = along(r, d.wall, d.from);
        const [ex, ey] = along(r, d.wall, d.from + d.width);
        const [nx, ny] = inward[d.wall].map((v) => (swingIn ? v : -v));
        const off = swingIn ? 0 : T;
        const H: [number, number] = [hx + nx * off, hy + ny * off];
        const E2: [number, number] = [ex + nx * off, ey + ny * off];
        const tip: [number, number] = [H[0] + nx * d.width, H[1] + ny * d.width];
        const cross = (E2[0] - H[0]) * (tip[1] - H[1]) - (E2[1] - H[1]) * (tip[0] - H[0]);
        if (d.open)
          return (
            <g>
              <WallGap r={r} w={d.wall} from={d.from} width={d.width} />
              <text x={(hx + ex) / 2 + inward[d.wall][0] * 8} y={(hy + ey) / 2 + inward[d.wall][1] * 8} fontSize={5} textAnchor="middle" dominantBaseline="middle" fill="#9a7b4f" fontWeight={700}>
                OPEN
              </text>
            </g>
          );
        return (
          <g>
            <WallGap r={r} w={d.wall} from={d.from} width={d.width} />
            <path d={`M ${E2[0]} ${E2[1]} A ${d.width} ${d.width} 0 0 ${cross > 0 ? 1 : 0} ${tip[0]} ${tip[1]}`} fill="none" stroke="#9a7b4f" strokeWidth={0.6} strokeDasharray="2 1.5" />
            <line x1={H[0]} y1={H[1]} x2={tip[0]} y2={tip[1]} stroke="#9a7b4f" strokeWidth={1.6} />
            <text x={(H[0] + E2[0]) / 2 + nx * 8} y={(H[1] + E2[1]) / 2 + ny * 8} fontSize={5} textAnchor="middle" dominantBaseline="middle" fill="#9a7b4f" fontWeight={700}>
              DOOR
            </text>
          </g>
        );
      })()}
      {/* Units */}
      {r.items.map((it) => (
        <ItemShape key={it.key} it={it} r={r} />
      ))}
      {/* Walking space */}
      {walks.map(({ it, c }) => {
        const w = it.wall!;
        const [nx, ny] = inward[w];
        const cxm = it.x + it.w / 2;
        const cym = it.y + it.h / 2;
        const s: [number, number] = w === 'top' ? [cxm, it.y + it.h] : w === 'bottom' ? [cxm, it.y] : w === 'left' ? [it.x + it.w, cym] : [it.x, cym];
        const e: [number, number] = [s[0] + nx * c, s[1] + ny * c];
        const ok = c >= (it.kind === 'counter' ? 36 : 24);
        const col = ok ? '#2e7d32' : '#c62828';
        // Labels of lines from the top / bottom walls sit near the unit, so they never cross the side ones.
        const t = horiz(w) ? 0.22 : 0.5;
        const mx = s[0] + (e[0] - s[0]) * t;
        const my = s[1] + (e[1] - s[1]) * t;
        return (
          <g key={`walk-${it.key}`} stroke={col} fill={col}>
            <line x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} strokeWidth={0.6} strokeDasharray="2 1.5" />
            <circle cx={s[0]} cy={s[1]} r={0.9} />
            <circle cx={e[0]} cy={e[1]} r={0.9} />
            <text x={mx + (horiz(w) ? 2 : 0)} y={my + (horiz(w) ? 0 : -2)} fontSize={4.6} stroke="none" textAnchor={horiz(w) ? 'start' : 'middle'} dominantBaseline="middle" fontWeight={600}>
              {`walk ${ft(c)}`}
            </text>
          </g>
        );
      })}
      {/* Size chains and overall sizes */}
      {chains.map(({ w, segs }) =>
        segs.length > 1 || w === 'right' || w === 'bottom'
          ? segs.map(([a, b]) => {
              const o = chainLine(w, 10);
              const side = w === 'top' || w === 'left' ? -1 : 1;
              return horiz(w) ? <Dim key={`${w}${a}`} x1={a} y1={o} x2={b} y2={o} label={ft(b - a)} side={side as 1 | -1} size={5} /> : <Dim key={`${w}${a}`} x1={o} y1={a} x2={o} y2={b} label={ft(b - a)} side={side as 1 | -1} size={5} />;
            })
          : null,
      )}
      <Dim x1={0} y1={chainLine('top', 26)} x2={L} y2={chainLine('top', 26)} label={ft(L)} size={7.5} />
      <Dim x1={chainLine('left', 26)} y1={0} x2={chainLine('left', 26)} y2={W} label={ft(W)} size={7.5} />
      {/* North arrow */}
      {north && (
        <g transform={`translate(${L + E - 12} ${-M - head + 12}) rotate(${{ top: 0, right: 90, bottom: 180, left: 270 }[north]})`}>
          <circle r={8} fill="#fff" stroke="#555" strokeWidth={0.6} />
          <path d="M 0 -7 L 3 3 L 0 1 L -3 3 Z" fill="#2b2b2b" />
          <text y={-9.5} fontSize={5} textAnchor="middle" fontWeight={700} fill="#2b2b2b">N</text>
        </g>
      )}
    </svg>
  );
});

/** Save the plan drawing as a PNG file. */
export async function downloadPlanPng(svg: SVGSVGElement, fileName: string) {
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((ok, bad) => {
      img.onload = () => ok();
      img.onerror = () => bad(new Error('Could not draw the plan'));
      img.src = url;
    });
    const vb = svg.viewBox.baseVal;
    const width = 2400;
    const height = Math.round((width * vb.height) / vb.width);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = fileName;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
