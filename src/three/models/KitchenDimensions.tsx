/**
 * Size lines on the 3D kitchen, drawn the way furniture CAD programs draw
 * them: a thin blue line with an arrow at each end and the size written
 * above it, one line per box.
 *  - overhead boxes: a line just under each box
 *  - base boxes: a line just above the counter, over each box
 *  - fridge spaces and tall units: a standing line for the height on the
 *    right and a line for the width under them, at the floor
 *  - doors split into two rows and loft boxes: the height written inside
 * The numbers follow the size unit chosen (mm or feet and inches).
 */
import { Html, Line } from '@react-three/drei';
import type { KitchenConfig } from '../../types';
import { BACKSIDE_WALL, type KitchenLayout, type PlacedBox } from '../../features/kitchen/layout';
import { lengthText, useDimUnit, type DimUnit } from '../../features/kitchen/units';

const I = 25.4;
export const DIM_BLUE = '#2b4fd8';
type V3 = [number, number, number];

function DimText({ at, text, vertical = false }: { at: V3; text: string; vertical?: boolean }) {
  return (
    <Html position={at} center zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`dim-cad${vertical ? ' dim-cad-v' : ''}`}>{text}</div>
    </Html>
  );
}

/** A dimension line from a to b (in one plane), with open arrows and end ticks. */
function DimLine({ a, b, text, side = 1 }: { a: V3; b: V3; text: string; side?: 1 | -1 }) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Perpendicular in the same plane, for ticks and arrow wings.
  const px = -uy;
  const py = ux;
  const arrow = Math.min(45, len / 5);
  const wing = arrow * 0.45;
  const tick = 55;
  const z = a[2];
  const arrowAt = (p: V3, dir: 1 | -1): V3[] => [
    [p[0] + dir * ux * arrow + px * wing, p[1] + dir * uy * arrow + py * wing, z],
    p,
    [p[0] + dir * ux * arrow - px * wing, p[1] + dir * uy * arrow - py * wing, z],
  ];
  const mid: V3 = [(a[0] + b[0]) / 2 + px * 38 * side, (a[1] + b[1]) / 2 + py * 38 * side, z];
  return (
    <group>
      <Line points={[a, b]} color={DIM_BLUE} lineWidth={1.4} />
      <Line points={arrowAt(a, 1)} color={DIM_BLUE} lineWidth={1.4} />
      <Line points={arrowAt(b, -1)} color={DIM_BLUE} lineWidth={1.4} />
      <Line points={[[a[0] - px * tick, a[1] - py * tick, z], [a[0] + px * tick * 0.4, a[1] + py * tick * 0.4, z]]} color={DIM_BLUE} lineWidth={1} />
      <Line points={[[b[0] - px * tick, b[1] - py * tick, z], [b[0] + px * tick * 0.4, b[1] + py * tick * 0.4, z]]} color={DIM_BLUE} lineWidth={1} />
      <DimText at={mid} text={text} vertical={Math.abs(ux) < 0.5} />
    </group>
  );
}

function BoxDims({ b, config, unit, wallLine }: { b: PlacedBox; config: KitchenConfig; unit: DimUnit; /** Height (inches) of the lowest overhead box bottom on this wall, so all overhead lines sit in one row. */ wallLine: number }) {
  const W = b.width * I;
  const H = b.height * I;
  const D = b.depth * I;
  const z = D + 40;
  const cab = b.cab;
  const out: JSX.Element[] = [];
  const fridge = cab.type === 'gap' && cab.gapUse === 'fridge';
  const column = fridge || cab.type === 'tall';

  if (cab.tier === 'wall') {
    // Not under a chimney with nothing to measure? The hood space is measured too, like in the reel.
    const y = (wallLine - b.bottom) * I - 70;
    out.push(<DimLine key="w" a={[-W / 2 + 4, y, z]} b={[W / 2 - 4, y, z]} text={lengthText(b.width, unit)} side={1} />);
  } else if (cab.tier === 'base' && !column) {
    const y = H + (config.base.counter + 3) * I;
    out.push(<DimLine key="w" a={[-W / 2 + 4, y, z]} b={[W / 2 - 4, y, z]} text={lengthText(b.width, unit)} side={1} />);
  } else if (column) {
    const legs = config.base.legs * I;
    const top = fridge ? (b.applianceTop ?? 68) * I - legs : H;
    const hx = fridge ? W / 2 + 70 : W / 2 - 90;
    out.push(<DimLine key="h" a={[hx, -legs, z]} b={[hx, top, z]} text={lengthText(fridge ? b.applianceTop ?? 68 : b.height + config.base.legs, unit)} side={-1} />);
    out.push(<DimLine key="w" a={[-W / 2 + 4, -legs + 40, z + 60]} b={[W / 2 - 4, -legs + 40, z + 60]} text={lengthText(b.width, unit)} side={1} />);
  }

  // Heights written inside: loft boxes and boxes whose doors are split into two rows.
  const rows = b.door?.rows ?? 1;
  if (b.door && rows === 2) {
    const rh = b.door.h / 2;
    for (let r = 0; r < 2; r++) out.push(<DimText key={`r${r}`} at={[0, (b.door.y + rh * r + rh / 2) * I, D + 30]} text={lengthText(rh, unit)} />);
  } else if (cab.tier === 'loft' && cab.type !== 'gap') {
    out.push(<DimText key="lh" at={[0, H / 2, D + 30]} text={lengthText(b.height, unit)} />);
  }
  return <>{out}</>;
}

export function KitchenDimensions({ config, layout }: { config: KitchenConfig; layout: KitchenLayout }) {
  const unit = useDimUnit();
  const lowest = new Map<number, number>();
  for (const b of layout.boxes) if (b.cab.tier === 'wall') lowest.set(b.cab.wall, Math.min(lowest.get(b.cab.wall) ?? Infinity, b.bottom));
  return (
    <group name="DIMENSIONS">
      {layout.boxes
        .filter((b) => b.cab.wall !== BACKSIDE_WALL)
        .map((b) => (
          <group key={b.cab.id} position={[b.position[0] * I, b.position[1] * I, b.position[2] * I]} rotation-y={b.rotationY}>
            <BoxDims b={b} config={config} unit={unit} wallLine={lowest.get(b.cab.wall) ?? b.bottom} />
          </group>
        ))}
    </group>
  );
}
