/**
 * Geometry helpers.
 *
 * A normal BoxGeometry stretches its texture over each face, so a 2 m door
 * and a 20 cm drawer would show the same grain stretched differently.
 * `panelGeometry` rewrites the UVs in real-world units so the texture
 * repeats every TILE millimetres on every board – just like real laminate.
 */
import * as THREE from 'three';

const TILE = 600; // mm covered by one repeat of the texture
const cache = new Map<string, THREE.BoxGeometry>();

/** Box geometry sized in millimetres with real-world UVs (cached by size). */
export function panelGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w.toFixed(1)}|${h.toFixed(1)}|${d.toFixed(1)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // BoxGeometry faces, 4 vertices each, in this order: +x, -x, +y, -y, +z, -z
  const faceSize: [number, number][] = [
    [d, h], [d, h], // sides: u = depth, v = height
    [w, d], [w, d], // top / bottom
    [w, h], [w, h], // front / back
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceSize[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * su) / TILE, (uv.getY(i) * sv) / TILE);
    }
  }
  uv.needsUpdate = true;
  cache.set(key, g);
  if (cache.size > 600) cache.delete(cache.keys().next().value as string);
  return g;
}
