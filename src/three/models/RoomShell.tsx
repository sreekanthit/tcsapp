/**
 * The room around a design: three painted walls (back, left, right) with
 * skirting, a ceiling, a window on a plain side wall and the floor. Sizes in
 * inches, drawn in mm (place it in a group scaled 0.001, like the units).
 *
 * Walls and the ceiling are drawn from the room side only, so a wall between
 * the camera and the room disappears and the 3D view always looks in, the way
 * an interior designer's cut-away render does.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { floorTileTexture, wallPaintTexture, woodFloorTexture } from '../materials/roomTextures';

const I = 25.4;

export interface ShellWall {
  origin: [number, number];
  dir: [number, number];
  rotationY: number;
  length: number;
}

interface Props {
  walls: ShellWall[];
  /** Ceiling height, inches (with any raised cove middle). */
  ceiling: number;
  /** Wall with a window (a plain side wall), if any. */
  windowWall?: number;
  floor?: 'tile' | 'wood';
  evening?: boolean;
  /** SketchUp look: plain white surfaces. */
  sketch?: boolean;
}

const skirtMat = new THREE.MeshStandardMaterial({ name: 'ROOM_skirting', color: '#e6dfd4', roughness: 0.6 });
const capMat = new THREE.MeshStandardMaterial({ name: 'ROOM_wallcut', color: '#3f3b37', roughness: 0.9 });
const frameMat = new THREE.MeshStandardMaterial({ name: 'ROOM_window_frame', color: '#f4f2ee', roughness: 0.4, metalness: 0.1 });
const slabMat = new THREE.MeshStandardMaterial({ name: 'ROOM_slab', color: '#d9d3ca', roughness: 0.9 });
const ceilMat = new THREE.MeshStandardMaterial({ name: 'ROOM_ceiling', color: '#f7f5f1', roughness: 0.95, emissive: '#f4efe7', emissiveIntensity: 0.2 });

export function roomRect(walls: ShellWall[]) {
  const xs: number[] = [];
  const zs: number[] = [];
  for (const w of walls) {
    xs.push(w.origin[0], w.origin[0] + w.dir[0] * w.length);
    zs.push(w.origin[1], w.origin[1] + w.dir[1] * w.length);
  }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function RoomShell({ walls, ceiling, windowWall, floor = 'tile', evening = false, sketch = false }: Props) {
  const paintMat = useMemo(() => new THREE.MeshStandardMaterial({ name: 'ROOM_paint', map: wallPaintTexture(), roughness: 0.95 }), []);
  const floorTex = useMemo(() => {
    const t = (floor === 'wood' ? woodFloorTexture() : floorTileTexture()).clone();
    t.needsUpdate = true;
    return t;
  }, [floor]);
  const floorMat = useMemo(() => new THREE.MeshPhysicalMaterial({ name: 'ROOM_floor', map: floorTex, roughness: floor === 'wood' ? 0.5 : 0.3, clearcoat: floor === 'wood' ? 0.25 : 0.4, clearcoatRoughness: 0.4 }), [floorTex, floor]);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        name: 'ROOM_window_glass',
        color: evening ? '#1c2533' : '#dcebf5',
        emissive: evening ? '#141d2b' : '#eaf4fb',
        emissiveIntensity: evening ? 0.6 : 0.9,
        roughness: 0.05,
        metalness: 0.2,
      }),
    [evening],
  );
  const rect = roomRect(walls);
  const fw = (rect.maxX - rect.minX) * I;
  const fd = (rect.maxZ - rect.minZ) * I;
  floorTex.repeat.set(fw / (48 * I), fd / (48 * I));
  const H = ceiling * I;
  // A painted ceiling is lit by light bouncing off the floor; fake that bounce by day.
  ceilMat.emissiveIntensity = sketch ? 0.35 : evening ? 0.03 : 0.32;
  const thick = 4.5 * I;

  return (
    <group name="ROOM">
      {/* Floor and the cut edge of the slab under it */}
      <mesh rotation-x={-Math.PI / 2} position={[((rect.minX + rect.maxX) / 2) * I, 0, ((rect.minZ + rect.maxZ) / 2) * I]} receiveShadow material={sketch ? ceilMat : floorMat}>
        <planeGeometry args={[fw, fd]} />
      </mesh>
      <mesh position={[((rect.minX + rect.maxX) / 2) * I, -2 * I - 1, ((rect.minZ + rect.maxZ) / 2) * I]} material={slabMat}>
        <boxGeometry args={[fw + 2 * thick, 4 * I, fd + 2 * thick]} />
      </mesh>

      {/* Ceiling, seen from below only */}
      <mesh rotation-x={Math.PI / 2} position={[((rect.minX + rect.maxX) / 2) * I, H, ((rect.minZ + rect.maxZ) / 2) * I]} material={ceilMat} receiveShadow>
        <planeGeometry args={[fw, fd]} />
      </mesh>

      {walls.map((w, i) => {
        if (w.length <= 0) return null;
        const len = w.length * I;
        const pos: [number, number, number] = [(w.origin[0] + (w.dir[0] * w.length) / 2) * I, 0, (w.origin[1] + (w.dir[1] * w.length) / 2) * I];
        const win = i === windowWall && w.length >= 54;
        const ww = Math.min(54, w.length * 0.45) * I;
        const sill = 36 * I;
        const wh = Math.min(48 * I, H - sill - 14 * I);
        return (
          <group key={i} position={pos} rotation-y={w.rotationY}>
            <mesh position={[0, H / 2, -2]} receiveShadow material={sketch ? ceilMat : paintMat}>
              <planeGeometry args={[len, H]} />
            </mesh>
            {/* skirting */}
            <mesh position={[0, 2 * I, 10]} material={skirtMat}>
              <planeGeometry args={[len, 4 * I]} />
            </mesh>
            {/* cut top of the wall, seen from above */}
            <mesh position={[0, H + 1, -thick / 2 - 2]} rotation-x={-Math.PI / 2} material={capMat}>
              <planeGeometry args={[len + thick * 2, thick]} />
            </mesh>
            {win && (
              <group position={[0, sill + wh / 2, 0]}>
                <mesh position={[0, 0, 4]} material={glassMat}>
                  <planeGeometry args={[ww, wh]} />
                </mesh>
                {/* frame, mullion and sill, drawn from the room side */}
                {[
                  [0, wh / 2 + 25, ww + 100, 50],
                  [0, -wh / 2 - 25, ww + 100, 50],
                  [-ww / 2 - 25, 0, 50, wh],
                  [ww / 2 + 25, 0, 50, wh],
                  [0, 0, 36, wh],
                  [0, wh * 0.18, ww, 30],
                ].map(([x, y, sw, sh], k) => (
                  <mesh key={k} position={[x, y, 12]} material={frameMat}>
                    <planeGeometry args={[sw, sh]} />
                  </mesh>
                ))}
                <mesh position={[0, -wh / 2 - 50, 60]} rotation-x={-Math.PI / 2} material={frameMat}>
                  <planeGeometry args={[ww + 160, 120]} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}
