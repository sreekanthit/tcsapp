/**
 * Loads a real GLB/GLTF wardrobe model (e.g. exported from Blender) and
 * applies the selected laminates to it in real time.
 *
 * NAMING CONVENTION FOR BLENDER MODELS
 * Name each mesh (or its material) with one of these prefixes:
 *   EXT_…   external laminate (shutters, sides, loft)
 *   INT_…   internal laminate (shelves, partitions, drawers)
 *   HDL_…   handles, rods, tracks (metal finish)
 *   GLS_…   glass
 * Anything else keeps the material it was exported with.
 *
 * Doors that should animate: name the door's parent empty DOOR_L_… (hinge on
 * the left) or DOOR_R_… (hinge on the right), with the empty's origin placed
 * on the hinge line.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import * as THREE from 'three';
import type { SlotMaterials } from '../materials/useSlotMaterials';

interface Props {
  url: string;
  mats: SlotMaterials;
  doorsOpen: boolean;
  /** Height (mm) the model should be scaled to so it matches the scene. */
  targetHeight: number;
}

const PREFIXES = ['EXT', 'INT', 'HDL', 'GLS'] as const;
type Slot = (typeof PREFIXES)[number];

/** Finds the slot from the mesh name, its material name, or the nearest named parent. */
function slotFor(mesh: THREE.Mesh): Slot | null {
  const matName = (Array.isArray(mesh.material) ? mesh.material[0]?.name : mesh.material?.name) ?? '';
  const check = (name: string) => PREFIXES.find((p) => name.toUpperCase().startsWith(`${p}_`)) ?? null;
  const own = check(mesh.name) ?? check(matName);
  if (own) return own;
  if (/^(GRV|HIT)_/i.test(mesh.name)) return null; // grooves keep their dark material
  for (let p = mesh.parent; p; p = p.parent) {
    const s = check(p.name);
    if (s) return s;
  }
  return null;
}

export function GlbWardrobe({ url, mats, doorsOpen, targetHeight }: Props) {
  const gltf = useGLTF(url);
  // Clone so the cached original is never modified.
  const scene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
  const doors = useRef<{ obj: THREE.Object3D; dir: number }[]>([]);

  // Assign shared slot materials by name prefix (runs once per model).
  useEffect(() => {
    doors.current = [];
    scene.traverse((o) => {
      const name = o.name.toUpperCase();
      if (name.startsWith('DOOR_L')) doors.current.push({ obj: o, dir: -1 });
      if (name.startsWith('DOOR_R')) doors.current.push({ obj: o, dir: 1 });
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const slot = slotFor(mesh);
      if (slot === 'EXT') mesh.material = mats.external;
      else if (slot === 'INT') mesh.material = mats.internal;
      else if (slot === 'HDL') mesh.material = mats.handle;
      else if (slot === 'GLS') mesh.material = mats.glass;
    });
  }, [scene, mats]);

  // Scale the model (whatever units Blender used) so its height matches the
  // configured height in mm, and stand it on the floor, centred.
  const { scale, offset } = useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const s = targetHeight / (box.max.y - box.min.y || 1);
    const c = box.getCenter(new THREE.Vector3());
    return { scale: s, offset: [-c.x * s, -box.min.y * s, -c.z * s] as [number, number, number] };
  }, [scene, targetHeight]);

  useFrame((state, dt) => {
    let moving = false;
    for (const d of doors.current) {
      if (easing.damp(d.obj.rotation, 'y', doorsOpen ? d.dir * 1.75 : 0, 0.35, dt)) moving = true;
    }
    if (moving) state.invalidate();
  });

  return (
    <primitive object={scene} scale={scale} position={offset} />
  );
}
