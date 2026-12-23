/** 3D view of a drawn unit: carcass, shelves, dividers, rods and fronts (which open on a switch). */
import { useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from '@react-three/drei';
import { StudioFloor } from '../../three/lighting/StudioFloor';
import { BACK, BOARD, frontPanels, hasRod, inside, walk, type DrawnUnit } from '../../features/drawunit/model';

const S = 0.001;

function Board({ x, y, z, w, h, d, mat }: { x: number; y: number; z: number; w: number; h: number; d: number; mat: THREE.Material }) {
  return (
    <mesh position={[(x + w / 2) * S, (y + h / 2) * S, (z + d / 2) * S]} material={mat} castShadow receiveShadow>
      <boxGeometry args={[w * S, h * S, d * S]} />
    </mesh>
  );
}

export function DrawUnit3D({ unit, open }: { unit: DrawnUnit; open: boolean }) {
  const mats = useMemo(
    () => ({
      carcass: new THREE.MeshStandardMaterial({ color: unit.carcassColor, roughness: 0.7 }),
      front: new THREE.MeshStandardMaterial({ color: unit.frontColor, roughness: 0.45 }),
      back: new THREE.MeshStandardMaterial({ color: '#d9d2c5', roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: '#c9ced4', metalness: 0.85, roughness: 0.25 }),
      handle: new THREE.MeshStandardMaterial({ color: '#2b2b2b', metalness: 0.5, roughness: 0.4 }),
    }),
    [unit.carcassColor, unit.frontColor],
  );
  const W = unit.width;
  const H = unit.height;
  const D = unit.depth;
  const ins = inside(unit);
  const { lines, leaves } = walk(unit);
  const fronts = frontPanels(unit);
  const cx = W / 2;
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3, 2, 2]} intensity={0.5} />
      <StudioFloor />
      <group position={[-cx * S, 0, -D * S * 0.5]}>
        <Board x={0} y={0} z={0} w={BOARD} h={H} d={D} mat={mats.carcass} />
        <Board x={W - BOARD} y={0} z={0} w={BOARD} h={H} d={D} mat={mats.carcass} />
        <Board x={BOARD} y={H - BOARD} z={0} w={W - 2 * BOARD} h={BOARD} d={D} mat={mats.carcass} />
        <Board x={BOARD} y={unit.plinth} z={0} w={W - 2 * BOARD} h={BOARD} d={D} mat={mats.carcass} />
        {unit.plinth > 0 && <Board x={BOARD} y={0} z={D - 50 - BOARD} w={W - 2 * BOARD} h={unit.plinth} d={BOARD} mat={mats.carcass} />}
        <Board x={BOARD} y={ins.y} z={0} w={ins.w} h={ins.h} d={BACK} mat={mats.back} />
        {lines.map((l) => (l.node.split === 'h' ? <Board key={l.node.id} x={l.rect.x} y={l.rect.y} z={BACK} w={l.rect.w} h={BOARD} d={D - 30} mat={mats.carcass} /> : <Board key={l.node.id} x={l.rect.x} y={l.rect.y} z={BACK} w={BOARD} h={l.rect.h} d={D - 10 - BACK} mat={mats.carcass} />))}
        {leaves
          .filter((l) => hasRod(l.node))
          .map((l) => (
            <mesh key={l.node.id} position={[(l.rect.x + l.rect.w / 2) * S, (l.rect.y + l.rect.h - 60) * S, (D / 2) * S]} rotation-z={Math.PI / 2} material={mats.metal}>
              <cylinderGeometry args={[12 * S, 12 * S, l.rect.w * S, 16]} />
            </mesh>
          ))}
        {fronts.map((f, i) => {
          const t = BOARD;
          const z = D;
          if (f.kind === 'drawer') {
            const out = open ? Math.min(400, D * 0.7) : 0;
            return (
              <group key={i} position={[0, 0, out * S]}>
                <Board x={f.rect.x} y={f.rect.y} z={z} w={f.rect.w} h={f.rect.h} d={t} mat={mats.front} />
                <Board x={f.rect.x + f.rect.w * 0.35} y={f.rect.y + f.rect.h * 0.7} z={z + t} w={f.rect.w * 0.3} h={14} d={18} mat={mats.handle} />
              </group>
            );
          }
          if (f.kind === 'flap') {
            const ang = open ? -Math.PI / 2.4 : 0;
            return (
              <group key={i} position={[0, (f.rect.y + f.rect.h) * S, z * S]} rotation-x={ang}>
                <group position={[0, -(f.rect.y + f.rect.h) * S, -z * S]}>
                  <Board x={f.rect.x} y={f.rect.y} z={z} w={f.rect.w} h={f.rect.h} d={t} mat={mats.front} />
                  <Board x={f.rect.x + f.rect.w * 0.35} y={f.rect.y + 30} z={z + t} w={f.rect.w * 0.3} h={14} d={18} mat={mats.handle} />
                </group>
              </group>
            );
          }
          const hx = f.hinge === 'left' ? f.rect.x : f.rect.x + f.rect.w;
          const ang = open ? (f.hinge === 'left' ? -1 : 1) * Math.PI * 0.55 : 0;
          const hand = f.hinge === 'left' ? f.rect.x + f.rect.w - 45 : f.rect.x + 30;
          const hy = f.rect.h > 900 ? f.rect.y + Math.min(f.rect.h * 0.5, 1050 - f.rect.y) : f.rect.y + f.rect.h * 0.75;
          return (
            <group key={i} position={[hx * S, 0, (z + t / 2) * S]} rotation-y={ang}>
              <group position={[-hx * S, 0, -(z + t / 2) * S]}>
                <Board x={f.rect.x} y={f.rect.y} z={z} w={f.rect.w} h={f.rect.h} d={t} mat={mats.front} />
                <Board x={hand} y={hy - Math.min(150, f.rect.h * 0.3) / 2} z={z + t} w={14} h={Math.min(150, f.rect.h * 0.3)} d={18} mat={mats.handle} />
              </group>
            </group>
          );
        })}
      </group>
      <OrbitControls makeDefault target={[0, (H / 2) * S, 0]} minDistance={0.6} maxDistance={12} />
    </>
  );
}
