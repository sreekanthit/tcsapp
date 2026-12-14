/**
 * Shared 3D materials for each "slot" of the wardrobe.
 *
 * KEY IDEA FOR REAL-TIME UPDATES:
 * We create each THREE material ONCE and keep it for the life of the viewer.
 * When the customer picks a new laminate, we only change the colour, texture
 * and roughness of that existing material object. Every mesh using it updates
 * on the very next frame – no model reload, no geometry rebuild.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { Material } from '../../types';
import { getTexture } from './textures';

export interface SlotMaterials {
  external: THREE.MeshPhysicalMaterial;
  internal: THREE.MeshPhysicalMaterial;
  handle: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  groove: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
}

/** Copies a catalogue material's look onto an existing THREE material. */
export function applyMaterial(target: THREE.MeshPhysicalMaterial, m: Material | undefined, invalidate: () => void) {
  if (!m) return;
  const usesImage = m.pattern !== 'plain' || !!m.textureUrl;
  target.map = usesImage ? getTexture(m, invalidate) : null;
  // When a texture is used, it already carries the colour; tint must be white.
  target.color.set(usesImage ? '#ffffff' : m.color);
  target.roughness = m.roughness;
  target.metalness = m.metalness ?? 0;
  target.clearcoat = m.clearcoat ?? 0;
  target.clearcoatRoughness = 0.08;
  target.needsUpdate = true; // map was added/removed → recompile shader once
  invalidate();
}

export function useSlotMaterials(external?: Material, internal?: Material, handle?: Material): SlotMaterials {
  const invalidate = useThree((s) => s.invalidate);

  // Created once.
  const mats = useMemo<SlotMaterials>(
    () => ({
      external: new THREE.MeshPhysicalMaterial({ name: 'EXT_laminate', roughness: 0.6 }),
      internal: new THREE.MeshPhysicalMaterial({ name: 'INT_laminate', roughness: 0.8 }),
      handle: new THREE.MeshPhysicalMaterial({ name: 'HDL_metal', roughness: 0.3, metalness: 1 }),
      glass: new THREE.MeshPhysicalMaterial({
        name: 'GLS_glass',
        color: '#c9d6d8',
        roughness: 0.05,
        metalness: 0,
        transparent: true,
        opacity: 0.28,
        clearcoat: 1,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      groove: new THREE.MeshStandardMaterial({ name: 'GRV_groove', color: '#1b1714', roughness: 0.9 }),
      floor: new THREE.MeshStandardMaterial({ name: 'FLOOR', color: '#e9e2d6', roughness: 0.95 }),
    }),
    [],
  );

  // Updated in place whenever a selection changes.
  useEffect(() => applyMaterial(mats.external, external, invalidate), [mats, external, invalidate]);
  useEffect(() => applyMaterial(mats.internal, internal, invalidate), [mats, internal, invalidate]);
  useEffect(() => applyMaterial(mats.handle, handle, invalidate), [mats, handle, invalidate]);

  // Free GPU memory when the viewer is closed.
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  return mats;
}
