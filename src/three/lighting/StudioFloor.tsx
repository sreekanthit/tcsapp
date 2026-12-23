/**
 * The dark studio around a design: a deep blue-black background and a faint floor grid
 * (1 ft squares, a stronger line every 4 ft) that fades into the distance, the way
 * professional cabinet design programs show a room. Drawn in metres, outside the
 * 0.001-scaled design group.
 */
import { Grid } from '@react-three/drei';

export const STUDIO_BG = '#121820';

export function StudioFloor({ y = -0.003 }: { y?: number }) {
  return (
    <Grid
      position={[0, y, 0]}
      args={[60, 60]}
      cellSize={0.3048}
      cellThickness={0.6}
      cellColor="#243040"
      sectionSize={1.2192}
      sectionThickness={1}
      sectionColor="#30435a"
      fadeDistance={26}
      fadeStrength={1.6}
      infiniteGrid
      followCamera={false}
    />
  );
}
