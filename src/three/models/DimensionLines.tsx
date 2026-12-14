/**
 * Width / height / depth dimension lines drawn around the wardrobe (in mm).
 */
import { Html, Line } from '@react-three/drei';
import { ftIn } from '../../utils/format';

interface Props {
  width: number;
  height: number;
  depth: number;
}

function Label({ position, text }: { position: [number, number, number]; text: string }) {
  return (
    <Html position={position} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div className="dim-label">{text}</div>
    </Html>
  );
}

export function DimensionLines({ width: W, height: H, depth: D }: Props) {
  const off = 120;
  const c = '#8a7356';
  const z = D / 2 + 30;
  return (
    <group>
      {/* Width (above the top) */}
      <Line points={[[-W / 2, H + off, z], [W / 2, H + off, z]]} color={c} lineWidth={1.2} />
      <Line points={[[-W / 2, H + off - 40, z], [-W / 2, H + off + 40, z]]} color={c} lineWidth={1.2} />
      <Line points={[[W / 2, H + off - 40, z], [W / 2, H + off + 40, z]]} color={c} lineWidth={1.2} />
      <Label position={[0, H + off + 70, z]} text={`W ${ftIn(W)}`} />

      {/* Height (left side) */}
      <Line points={[[-W / 2 - off, 0, z], [-W / 2 - off, H, z]]} color={c} lineWidth={1.2} />
      <Line points={[[-W / 2 - off - 40, 0, z], [-W / 2 - off + 40, 0, z]]} color={c} lineWidth={1.2} />
      <Line points={[[-W / 2 - off - 40, H, z], [-W / 2 - off + 40, H, z]]} color={c} lineWidth={1.2} />
      <Label position={[-W / 2 - off - 10, H / 2, z]} text={`H ${ftIn(H)}`} />

      {/* Depth (right side, along the floor) */}
      <Line points={[[W / 2 + off, 5, -D / 2], [W / 2 + off, 5, D / 2]]} color={c} lineWidth={1.2} />
      <Label position={[W / 2 + off + 10, 60, 0]} text={`D ${ftIn(D)}`} />
    </group>
  );
}
