/**
 * SketchUp-style drawing: thin dark outlines on every edge of the model.
 * Outlines are added as children of each mesh, so they follow opening doors
 * and drawers. Glows, glass reflections and selection boxes are skipped.
 */
import { useEffect, type RefObject } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
export const sketchLineMat = new THREE.LineBasicMaterial({ name: 'SKETCH_line', color: '#1b1a18' });

function skip(m: THREE.Mesh) {
  const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material & { blending?: THREE.Blending };
  if (!mat || !m.geometry) return true;
  if (mat.blending === THREE.AdditiveBlending) return true;
  if (mat.type === 'MeshBasicMaterial' && mat.transparent) return true;
  if (m.name.startsWith('HIT_') || m.userData.noEdges) return true;
  if ((m as THREE.Mesh & { isLine2?: boolean; isLineSegments2?: boolean }).isLineSegments2 || mat.type === 'LineMaterial') return true;
  return false;
}

export function SketchOutlines({ root, enabled, deps }: { root: RefObject<THREE.Object3D>; enabled: boolean; deps: unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const r = root.current;
    if (!r) return;
    const added: THREE.LineSegments[] = [];
    // Push the faces back a little so the outlines on their edges are never hidden by them.
    const offset: THREE.Material[] = [];
    if (enabled) {
      const meshes: THREE.Mesh[] = [];
      r.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !skip(o as THREE.Mesh)) meshes.push(o as THREE.Mesh);
      });
      for (const m of meshes) {
        let eg = edgeCache.get(m.geometry);
        if (!eg) {
          eg = new THREE.EdgesGeometry(m.geometry, 24);
          edgeCache.set(m.geometry, eg);
        }
        const line = new THREE.LineSegments(eg, sketchLineMat);
        line.name = 'SKETCH_edges';
        line.raycast = () => {};
        line.renderOrder = 1;
        m.add(line);
        added.push(line);
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          if (!mat.polygonOffset && !offset.includes(mat)) {
            mat.polygonOffset = true;
            mat.polygonOffsetFactor = 1;
            mat.polygonOffsetUnits = 1;
            mat.needsUpdate = true;
            offset.push(mat);
          }
        }
      }
    }
    invalidate();
    return () => {
      added.forEach((l) => l.parent?.remove(l));
      offset.forEach((mat) => {
        mat.polygonOffset = false;
        mat.polygonOffsetFactor = 0;
        mat.polygonOffsetUnits = 0;
        mat.needsUpdate = true;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, root, invalidate, ...deps]);
  return null;
}
