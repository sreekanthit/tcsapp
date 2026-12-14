/**
 * Materials for the kitchen: one shutter material per laminate in use
 * (base, overhead, loft and any two-tone box), plus shared internal, handle,
 * glass, steel, counter top and appliance materials. Like the wardrobe, each
 * THREE material is created once and updated in place.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { KitchenConfig, Material } from '../../types';
import { applyMaterial, type SlotMaterials } from './useSlotMaterials';
import { getTexture } from './textures';
import { COUNTERTOPS } from '../../features/kitchen/models';

export interface KitchenMaterials {
  /** Slot set for a laminate id (external = that laminate). */
  forLaminate: (id: string | undefined) => SlotMaterials;
  shared: SlotMaterials;
  counter: THREE.MeshPhysicalMaterial;
  steel: THREE.MeshPhysicalMaterial;
  blackGlass: THREE.MeshPhysicalMaterial;
  appliance: THREE.MeshPhysicalMaterial;
  plastic: THREE.MeshStandardMaterial;
  led: THREE.MeshStandardMaterial;
  window: THREE.MeshStandardMaterial;
}

export function useKitchenMaterials(cfg: KitchenConfig, catalogue: Material[]): KitchenMaterials {
  const invalidate = useThree((s) => s.invalidate);
  const byId = useMemo(() => new Map(catalogue.map((m) => [m.id, m])), [catalogue]);

  const shared = useMemo<SlotMaterials>(
    () => ({
      external: new THREE.MeshPhysicalMaterial({ name: 'EXT_laminate', roughness: 0.6 }),
      internal: new THREE.MeshPhysicalMaterial({ name: 'INT_laminate', roughness: 0.8 }),
      handle: new THREE.MeshPhysicalMaterial({ name: 'HDL_metal', roughness: 0.3, metalness: 1 }),
      glass: new THREE.MeshPhysicalMaterial({ name: 'GLS_glass', color: '#cfdadb', roughness: 0.05, transparent: true, opacity: 0.3, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
      groove: new THREE.MeshStandardMaterial({ name: 'GRV_groove', color: '#1b1714', roughness: 0.9 }),
      floor: new THREE.MeshStandardMaterial({ name: 'FLOOR', color: '#e9e2d6', roughness: 0.95 }),
    }),
    [],
  );

  const extra = useMemo(
    () => ({
      counter: new THREE.MeshPhysicalMaterial({ name: 'CTR_stone', roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
      steel: new THREE.MeshPhysicalMaterial({ name: 'STL_steel', color: '#c7c9cb', roughness: 0.28, metalness: 1 }),
      blackGlass: new THREE.MeshPhysicalMaterial({ name: 'BLK_glass', color: '#111214', roughness: 0.06, metalness: 0.2, clearcoat: 1 }),
      appliance: new THREE.MeshPhysicalMaterial({ name: 'APL_body', color: '#d9dadc', roughness: 0.35, metalness: 0.75 }),
      plastic: new THREE.MeshStandardMaterial({ name: 'PLS_grey', color: '#8d9093', roughness: 0.6 }),
      led: new THREE.MeshStandardMaterial({ name: 'LED_strip', color: '#fff3dc', emissive: '#ffe2b0', emissiveIntensity: 2.2 }),
      window: new THREE.MeshStandardMaterial({ name: 'WIN_sky', color: '#cfe3ef', emissive: '#dbeefa', emissiveIntensity: 0.9 }),
    }),
    [],
  );

  // One external material per laminate id in use.
  const laminateMats = useRef(new Map<string, THREE.MeshPhysicalMaterial>());
  const slotCache = useRef(new Map<string, SlotMaterials>());

  const ids = useMemo(() => {
    const s = new Set([cfg.baseMaterialId, cfg.wallMaterialId, cfg.loftMaterialId]);
    cfg.cabinets.forEach((c) => c.materialId && s.add(c.materialId));
    return [...s];
  }, [cfg.baseMaterialId, cfg.wallMaterialId, cfg.loftMaterialId, cfg.cabinets]);

  for (const id of ids) {
    if (!laminateMats.current.has(id)) {
      const m = new THREE.MeshPhysicalMaterial({ name: `EXT_${id}`, roughness: 0.6 });
      laminateMats.current.set(id, m);
      slotCache.current.set(id, { ...shared, external: m });
    }
  }

  useEffect(() => {
    for (const id of ids) applyMaterial(laminateMats.current.get(id)!, byId.get(id), invalidate);
  }, [ids, byId, invalidate]);
  useEffect(() => applyMaterial(shared.internal, byId.get(cfg.internalMaterialId), invalidate), [shared, byId, cfg.internalMaterialId, invalidate]);
  useEffect(() => applyMaterial(shared.handle, byId.get(cfg.handleFinishId), invalidate), [shared, byId, cfg.handleFinishId, invalidate]);

  useEffect(() => {
    const top = COUNTERTOPS.find((c) => c.id === cfg.countertopId) ?? COUNTERTOPS[0];
    const isGranite = top.id.includes('granite') || top.id === 'black-galaxy' || top.id === 'tan-brown';
    const fake: Material = { id: `ct-${top.id}`, name: top.name, brand: '', code: '', category: 'premium', finish: 'High Gloss', pricePerSqft: 0, available: true, color: top.color, accent: top.accent, pattern: isGranite ? 'terrazzo' : 'marble', roughness: top.roughness };
    extra.counter.map = getTexture(fake, invalidate);
    extra.counter.color.set('#ffffff');
    extra.counter.roughness = top.roughness;
    extra.counter.needsUpdate = true;
    invalidate();
  }, [cfg.countertopId, extra, invalidate]);

  useEffect(
    () => () => {
      Object.values(shared).forEach((m) => m.dispose());
      Object.values(extra).forEach((m) => m.dispose());
      laminateMats.current.forEach((m) => m.dispose());
    },
    [shared, extra],
  );

  return {
    forLaminate: (id) => slotCache.current.get(id ?? '') ?? slotCache.current.get(cfg.baseMaterialId) ?? shared,
    shared,
    ...extra,
  };
}
