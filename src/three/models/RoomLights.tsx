/**
 * The room's ceiling and wall lights in 3D (sizes in inches, drawn in mm, like
 * the kitchen). Every fitting is drawn; its light is shown with soft glows
 * (cheap, any number of them) and, in the evening view, a few real lights.
 *
 *  - The room has three walls (back, left, right). Ceiling fittings sit on a line
 *    parallel to the walls that have units: over the counter edge for kitchens,
 *    further out for TV, crockery and puja units and wardrobes.
 *  - A cove strip adds a false ceiling border along the walls, glowing upwards.
 *  - Under-cabinet profiles light the wall tiles and the counter under every overhead box.
 *  - Wall lights and wall washers go on the wall picked for them (A, B or C),
 *    in the free parts of the wall where they can.
 *  - Shelf profiles light the inside of open and glass boxes.
 */
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { KitchenConfig, LightTone, RoomLight } from '../../types';
import { kitchenCeiling, roomWalls, type KitchenLayout } from '../../features/kitchen/layout';
import { KIND_INFO } from '../../features/kitchen/models';
import { getLightSpec, lightWatts, toneColor } from '../../features/lights/lights';

const I = 25.4;
const T = 18;

/* ---------- shared textures and materials ---------- */

let radialTex: THREE.Texture | null = null;
let linearTex: THREE.Texture | null = null;
let scallopTex: THREE.Texture | null = null;

function canvasTex(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
/** Round pool of light, bright centre fading out. */
function radial() {
  return (radialTex ??= canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.35, '#999');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }));
}
/** Bright at the top edge, fading down (strips). */
function linear() {
  return (linearTex ??= canvasTex(4, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.25, '#888');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 128);
  }));
}
/** The classic "scallop" a downlight or wall washer throws on a wall. */
function scallop() {
  return (scallopTex ??= canvasTex(128, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 256);
    const gr = g.createRadialGradient(64, 40, 4, 64, 90, 150);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.4, '#777');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(64, 10);
    g.bezierCurveTo(140, 60, 128, 256, 64, 256);
    g.bezierCurveTo(0, 256, -12, 60, 64, 10);
    g.fill();
  }));
}

const cache = new Map<string, THREE.Material>();
export function glowMat(kind: 'radial' | 'linear' | 'scallop', tone: LightTone, opacity: number) {
  const key = `${kind}:${tone}:${opacity.toFixed(2)}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      name: 'LIGHT_glow',
      color: toneColor(tone),
      alphaMap: kind === 'radial' ? radial() : kind === 'linear' ? linear() : scallop(),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    cache.set(key, m);
  }
  return m;
}
export function lampMat(tone: LightTone, on: boolean) {
  const key = `lamp:${tone}:${on}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ name: 'LIGHT_lamp', color: '#ffffff', emissive: toneColor(tone), emissiveIntensity: on ? 2.6 : 0.9, roughness: 0.3, toneMapped: !on });
    cache.set(key, m);
  }
  return m;
}
const rimMat = new THREE.MeshStandardMaterial({ name: 'LIGHT_rim', color: '#f4f2ee', roughness: 0.35, metalness: 0.2 });
const blackMat = new THREE.MeshStandardMaterial({ name: 'LIGHT_black', color: '#222222', roughness: 0.45, metalness: 0.4 });
export const ceilingMat = new THREE.MeshStandardMaterial({ name: 'CEILING', color: '#f7f5f1', roughness: 0.95, side: THREE.FrontSide });

/* ---------- the room, as the lights see it (inches) ---------- */

export interface GeoWall {
  origin: [number, number];
  dir: [number, number];
  /** Local +z faces into the room. */
  rotationY: number;
  length: number;
  /** Part of the wall with units, where ceiling fittings line up. */
  run?: { start: number; len: number; cornerAtStart: boolean };
}

export interface GeoBox {
  key: string;
  /** Middle of the back edge at the bottom, inches. */
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  depth: number;
  bottom: number;
  wall: number;
}

export interface RoomGeo {
  walls: GeoWall[];
  ceiling: number;
  /** Ceiling fittings: inches out from the walls with units. */
  out: number;
  poolY: number;
  poolOut: number;
  pendantOut: number;
  pendantDrop: number;
  /** Every box, to keep wall lights clear of them. */
  boxes: GeoBox[];
  /** Overhead boxes that get an under-cabinet profile. */
  underBoxes: GeoBox[];
  /** Boxes and bays that get a shelf profile. */
  profileBoxes: GeoBox[];
  /** Height of wall lit below an overhead box. */
  splash: number;
  /** Depth of the counter lit by under-cabinet strips, 0 = none. */
  counterDepth: number;
}

/** Raised middle of the ceiling when there is a cove strip, inches. */
export const coveRecess = (lights: RoomLight[] | undefined) => (lights?.some((l) => l.kind === 'cove') ? 5 : 0);

/** The room of a kitchen, TV unit or other wall unit design. */
export function kitchenRoomGeo(cfg: KitchenConfig, layout: KitchenLayout): RoomGeo {
  const info = KIND_INFO[cfg.kind] ?? KIND_INFO.kitchen;
  const out = info.counter ? cfg.base.depth + 3 : cfg.kind === 'tv-unit' ? 54 : 36;
  const walls: GeoWall[] = roomWalls(cfg).map((rw, i) => ({
    ...rw,
    run: rw.units ? { start: 0, len: cfg.walls[i] ?? 0, cornerAtStart: i > 0 && cfg.shape !== 'parallel' } : undefined,
  }));
  const toGeo = (b: KitchenLayout['boxes'][number]): GeoBox => ({ key: b.cab.id, position: b.position, rotationY: b.rotationY, width: b.width, height: b.height, depth: b.depth, bottom: b.bottom, wall: b.cab.wall });
  const real = layout.boxes.filter((b) => b.cab.type !== 'gap');
  const under = real.filter((b) => b.cab.tier === 'wall');
  let lit = layout.boxes.filter((b) => b.cab.type === 'open' || b.cab.accessories.includes('profile-door'));
  if (!lit.length) lit = under;
  return {
    walls,
    ceiling: kitchenCeiling(cfg),
    out,
    poolY: info.counter ? layout.counterTop + 0.3 : 0.3,
    poolOut: info.counter ? cfg.base.depth * 0.55 : out,
    pendantOut: info.counter ? cfg.base.depth + 10 : out,
    pendantDrop: info.counter ? Math.max(layout.counterTop + 30, kitchenCeiling(cfg) - 42) : kitchenCeiling(cfg) - 36,
    boxes: real.map(toGeo),
    underBoxes: under.map(toGeo),
    profileBoxes: lit.map(toGeo),
    splash: Math.max(6, cfg.wall.bottom - (info.counter ? layout.counterTop : 0)),
    counterDepth: info.counter ? cfg.base.depth : 0,
  };
}

/* ---------- placement helpers ---------- */

/** A point on wall w: `along` inches from its start, `out` inches into the room, `y` inches up. */
function onWall(geo: RoomGeo, w: number, along: number, out: number, y: number): [number, number, number] {
  const f = geo.walls[w];
  const nx = Math.sin(f.rotationY);
  const nz = Math.cos(f.rotationY);
  return [(f.origin[0] + f.dir[0] * along + nx * out) * I, y * I, (f.origin[1] + f.dir[1] * along + nz * out) * I];
}

/** Spreads `qty` points over segments of walls. */
function spread(segs: { w: number; start: number; len: number }[], qty: number): { w: number; along: number }[] {
  const total = segs.reduce((a, s) => a + s.len, 0);
  if (!total || qty <= 0) return [];
  const pts: { w: number; along: number }[] = [];
  for (let i = 0; i < qty; i++) {
    let d = ((i + 0.5) * total) / qty;
    for (const s of segs) {
      if (d <= s.len + 1e-6) {
        pts.push({ w: s.w, along: s.start + d });
        break;
      }
      d -= s.len;
    }
  }
  return pts;
}

/** `qty` points along the walls with units, `out` inches from them. */
function pointsAlongRuns(geo: RoomGeo, qty: number, out: number) {
  const segs: { w: number; start: number; len: number }[] = [];
  geo.walls.forEach((wall, w) => {
    if (!wall.run) return;
    // Walls B and C start after the corner, so their lights don't sit on top of wall A's.
    const skip = wall.run.cornerAtStart ? out + 12 : 0;
    const len = Math.max(0, wall.run.len - skip);
    if (len > 0) segs.push({ w, start: wall.run.start + skip, len });
  });
  return spread(segs, qty);
}

/** Position of a box along wall w, and the half width it covers. */
function boxSpan(geo: RoomGeo, w: number, b: GeoBox) {
  const f = geo.walls[w];
  const mid = (b.position[0] - f.origin[0]) * f.dir[0] + (b.position[2] - f.origin[1]) * f.dir[1];
  return { mid, half: b.width / 2 };
}

/** Depth (inches) of the boxes covering a point on a wall at a height, 0 = bare wall. */
function coveredDepth(geo: RoomGeo, w: number, along: number, y: number) {
  let d = 0;
  for (const b of geo.boxes) {
    if (b.wall !== w) continue;
    const { mid, half } = boxSpan(geo, w, b);
    if (Math.abs(along - mid) <= half && y >= b.bottom && y <= b.bottom + b.height) d = Math.max(d, b.depth);
  }
  return d;
}

/** `qty` points on wall w, in its free (bare) parts at height y when there is room. */
function wallPoints(geo: RoomGeo, w: number, qty: number, y: number) {
  const len = geo.walls[w].length;
  const cuts = geo.boxes
    .filter((b) => b.wall === w && y >= b.bottom && y <= b.bottom + b.height)
    .map((b) => boxSpan(geo, w, b))
    .map(({ mid, half }) => [mid - half, mid + half] as const)
    .sort((a, b) => a[0] - b[0]);
  const free: { w: number; start: number; len: number }[] = [];
  let x = 6;
  for (const [a, b] of cuts) {
    if (a - 6 > x) free.push({ w, start: x, len: a - 6 - x });
    x = Math.max(x, b + 6);
  }
  if (len - 6 > x) free.push({ w, start: x, len: len - 6 - x });
  const room = free.reduce((a, s) => a + s.len, 0);
  if (room >= 18 * Math.min(qty, 3)) return spread(free, qty).map((p) => p.along);
  return Array.from({ length: qty }, (_, i) => ((i + 0.5) * len) / qty);
}

function BoxSpace({ b, children }: { b: GeoBox; children: ReactNode }) {
  return (
    <group position={[b.position[0] * I, b.position[1] * I, b.position[2] * I]} rotation-y={b.rotationY}>
      {children}
    </group>
  );
}

/**
 * Things fixed on a wall (glows, fittings) hide with the wall: when the camera
 * is behind a wall, the wall is not drawn and its lights would float in the air.
 */
function WallSide({ wall, children }: { wall: GeoWall; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g?.parent) return;
    v.copy(camera.position);
    g.parent.worldToLocal(v);
    const x = v.x / I - wall.origin[0];
    const z = v.z / I - wall.origin[1];
    g.visible = x * Math.sin(wall.rotationY) + z * Math.cos(wall.rotationY) > -2;
  });
  return <group ref={ref}>{children}</group>;
}

/* ---------- the component ---------- */

export function RoomLights({ lights: list, geo, on }: { lights: RoomLight[] | undefined; geo: RoomGeo; on: boolean }) {
  const lights = list ?? [];
  const ceil = geo.ceiling;
  const g0 = on ? 1 : 0.28; // glow strength by day / in the evening

  const content = useMemo(() => {
    const items: ReactNode[] = [];
    const onWalls: ReactNode[][] = geo.walls.map(() => []);
    const real: { pos: [number, number, number]; tone: LightTone; power: number }[] = [];
    const cove = lights.find((l) => l.kind === 'cove');
    // With a cove the middle of the ceiling is raised (recess) above a border along the walls.
    const recess = coveRecess(lights);
    const top = ceil + recess;
    const out = geo.out;
    const ceilY = top;
    const nWalls = geo.walls.length;
    const runWalls = geo.walls.map((w, i) => (w.run ? i : -1)).filter((i) => i >= 0);

    for (const l of lights) {
      // A lower-watt fitting glows and lights the room less (all fittings are 15 W or less).
      const wf = lightWatts(l) / getLightSpec(l.kind).refWatts;
      const g = g0 * Math.min(1.15, Math.max(0.45, wf));
      const r0 = real.length;
      switch (l.kind) {
        case 'downlight':
        case 'cob-spot':
        case 'panel': {
          const fit = out + (cove ? 4 : 0);
          const pts = pointsAlongRuns(geo, l.qty, fit);
          pts.forEach((p, i) => {
            const pos = onWall(geo, p.w, p.along, fit, top);
            const f = geo.walls[p.w];
            const r = l.kind === 'panel' ? 11 * I : l.kind === 'downlight' ? 3.2 * I : 2 * I;
            items.push(
              <group key={`${l.id}-${i}`} position={pos} rotation-y={f.rotationY}>
                {l.kind === 'panel' ? (
                  <>
                    <mesh position={[0, -18, 0]} material={rimMat}><boxGeometry args={[r * 2 + 30, 34, r * 2 + 30]} /></mesh>
                    <mesh position={[0, -36, 0]} rotation-x={Math.PI / 2} material={lampMat(l.tone, on)}><planeGeometry args={[r * 2, r * 2]} /></mesh>
                  </>
                ) : (
                  <>
                    <mesh position={[0, -4, 0]} material={l.kind === 'cob-spot' ? blackMat : rimMat}><cylinderGeometry args={[r + 14, r + 14, 8, 32]} /></mesh>
                    <mesh position={[0, l.kind === 'cob-spot' ? -40 : -9, 0]} rotation-x={Math.PI / 2} material={lampMat(l.tone, on)}><circleGeometry args={[l.kind === 'cob-spot' ? r * 0.55 : r, 32]} /></mesh>
                    {l.kind === 'cob-spot' && <mesh position={[0, -20, 0]} material={blackMat}><cylinderGeometry args={[r * 0.8, r * 0.7, 40, 24, 1, true]} /></mesh>}
                  </>
                )}
                {/* soft halo on the ceiling around the fitting */}
                <mesh position={[0, -2, 0]} rotation-x={Math.PI / 2} material={glowMat('radial', l.tone, 0.35 * g)}><planeGeometry args={[r * 6, r * 6]} /></mesh>
              </group>,
            );
            // Pool of light on the counter / floor below.
            const pool = onWall(geo, p.w, p.along, geo.poolOut, geo.poolY);
            const size = l.kind === 'cob-spot' ? 26 : l.kind === 'panel' ? 70 : 44;
            items.push(
              <mesh key={`${l.id}-p${i}`} position={pool} rotation-x={-Math.PI / 2} material={glowMat('radial', l.tone, (l.kind === 'cob-spot' ? 0.55 : 0.4) * g)}>
                <planeGeometry args={[size * I, size * I]} />
              </mesh>,
            );
            real.push({ pos: onWall(geo, p.w, p.along, out, top - 10), tone: l.tone, power: l.kind === 'panel' ? 1.4 : l.kind === 'cob-spot' ? 0.7 : 1 });
          });
          break;
        }
        case 'pendant': {
          const pout = geo.pendantOut;
          const drop = geo.pendantDrop;
          pointsAlongRuns(geo, l.qty, pout).forEach((p, i) => {
            const at = onWall(geo, p.w, p.along, pout, ceilY);
            const len = (ceilY - drop) * I;
            items.push(
              <group key={`${l.id}-${i}`} position={at}>
                <mesh position={[0, -len / 2, 0]} material={blackMat}><cylinderGeometry args={[2.5, 2.5, len, 6]} /></mesh>
                <mesh position={[0, -6, 0]} material={blackMat}><cylinderGeometry args={[45, 45, 12, 20]} /></mesh>
                <mesh position={[0, -len - 80, 0]} material={blackMat}><cylinderGeometry args={[40, 150, 170, 40, 1, true]} /></mesh>
                <mesh position={[0, -len - 160, 0]} rotation-x={Math.PI / 2} material={lampMat(l.tone, on)}><circleGeometry args={[140, 40]} /></mesh>
                <mesh position={[0, -len - 120, 0]} material={lampMat(l.tone, on)}><sphereGeometry args={[34, 16, 12]} /></mesh>
              </group>,
            );
            items.push(
              <mesh key={`${l.id}-p${i}`} position={onWall(geo, p.w, p.along, pout - 2, geo.poolY)} rotation-x={-Math.PI / 2} material={glowMat('radial', l.tone, 0.45 * g)}>
                <planeGeometry args={[36 * I, 36 * I]} />
              </mesh>,
            );
            real.push({ pos: [at[0], (drop - 8) * I, at[2]], tone: l.tone, power: 0.9 });
          });
          break;
        }
        case 'track': {
          const ws = runWalls.length ? runWalls : [0];
          const n = ws.length;
          ws.forEach((w, k) => {
            const share = Math.max(0, Math.round(l.qty / n + (k === 0 ? (l.qty % n) * 0.999 : 0)));
            if (!share) return;
            const wall = geo.walls[w];
            const runLen = wall.run?.len ?? wall.length;
            const mid0 = (wall.run?.start ?? 0) + runLen / 2;
            const len = runLen * 0.8;
            const mid = onWall(geo, w, mid0, out, ceilY);
            items.push(
              <group key={`${l.id}-${w}`} position={mid} rotation-y={wall.rotationY}>
                <mesh position={[0, -14, 0]} material={blackMat}><boxGeometry args={[len * I, 28, 36]} /></mesh>
                {Array.from({ length: share }, (_, i) => {
                  const x = (-len / 2 + ((i + 0.5) * len) / share) * I;
                  return (
                    <group key={i} position={[x, -30, 0]} rotation-x={0.45}>
                      <mesh position={[0, -60, 0]} material={blackMat}><cylinderGeometry args={[34, 30, 130, 20]} /></mesh>
                      <mesh position={[0, -126, 0]} rotation-x={Math.PI / 2} material={lampMat(l.tone, on)}><circleGeometry args={[26, 20]} /></mesh>
                    </group>
                  );
                })}
              </group>,
            );
            onWalls[w].push(
              <mesh key={`${l.id}-s${w}`} position={onWall(geo, w, mid0, 0.6 + coveredDepth(geo, w, mid0, ceilY - 40), ceilY - 40)} rotation-y={wall.rotationY} material={glowMat('radial', l.tone, 0.3 * g)}>
                <planeGeometry args={[len * I * 1.1, 60 * I]} />
              </mesh>,
            );
            real.push({ pos: onWall(geo, w, mid0, out - 10, top - 14), tone: l.tone, power: share * 0.5 });
          });
          break;
        }
        case 'cove': {
          // False ceiling border along each of the three walls (4" thick, 18" wide);
          // the LED strip lies on its inner edge and lights the raised middle of the ceiling.
          const band = 18;
          const thick = 4;
          for (let w = 0; w < nWalls; w++) {
            const len = geo.walls[w].length;
            if (len <= 0) continue;
            const f = geo.walls[w];
            const base = onWall(geo, w, len / 2, 0, ceil);
            onWalls[w].push(
              <group key={`${l.id}-${w}`} position={base} rotation-y={f.rotationY}>
                <mesh position={[0, (-thick * I) / 2, (band * I) / 2]} material={ceilingMat} castShadow receiveShadow><boxGeometry args={[len * I, thick * I, band * I]} /></mesh>
                <mesh position={[0, (recess * I) / 2, ((band - 6) * I) / 2]} material={ceilingMat}><boxGeometry args={[len * I, recess * I, (band - 6) * I]} /></mesh>
                <mesh position={[0, 6, (band - 3) * I]} material={lampMat(l.tone, on)}><boxGeometry args={[len * I - 30, 10, 14]} /></mesh>
                <mesh position={[0, recess * I - 3, (band - 6) * I + 260]} rotation={[Math.PI / 2, 0, Math.PI]} material={glowMat('linear', l.tone, 0.8 * g)}>
                  <planeGeometry args={[len * I, 520]} />
                </mesh>
                <mesh position={[0, (recess * I) / 2, (band - 6) * I + 2]} rotation-z={Math.PI} material={glowMat('linear', l.tone, 0.5 * g)}>
                  <planeGeometry args={[len * I, recess * I]} />
                </mesh>
              </group>,
            );
          }
          // A soft wash down the top of each wall from the cove.
          for (let w = 0; w < nWalls; w++) {
            const len = geo.walls[w].length;
            if (len <= 0) continue;
            onWalls[w].push(
              <mesh key={`${l.id}-wash${w}`} position={onWall(geo, w, len / 2, 0.5, ceil - 4 - 14)} rotation-y={geo.walls[w].rotationY} material={glowMat('linear', l.tone, 0.35 * g)}>
                <planeGeometry args={[len * I, 28 * I]} />
              </mesh>,
            );
          }
          if (on) for (let w = 0; w < nWalls; w++) real.push({ pos: onWall(geo, w, geo.walls[w].length / 2, 30, ceil - 2), tone: l.tone, power: 0.35 });
          break;
        }
        case 'under-cabinet': {
          const splash = geo.splash;
          geo.underBoxes.forEach((bx) => {
            const W = bx.width * I;
            items.push(
              <BoxSpace key={`${l.id}-${bx.key}`} b={bx}>
                <mesh position={[0, -4, bx.depth * I - 60]} material={lampMat(l.tone, on)}><boxGeometry args={[W - 2 * T - 30, 6, 16]} /></mesh>
                <mesh position={[0, (-splash * I) / 2, 2]} material={glowMat('linear', l.tone, 0.7 * g)}><planeGeometry args={[W - 20, splash * I]} /></mesh>
                {geo.counterDepth > 0 && (
                  <mesh position={[0, -splash * I + 3, (geo.counterDepth * I) / 2]} rotation-x={-Math.PI / 2} material={glowMat('linear', l.tone, 0.55 * g)}>
                    <planeGeometry args={[W, geo.counterDepth * I]} />
                  </mesh>
                )}
              </BoxSpace>,
            );
          });
          break;
        }
        case 'wall-washer':
        case 'wall-light': {
          const w = Math.min(Math.max(0, l.wall ?? 0), nWalls - 1);
          const f = geo.walls[w];
          if (l.kind === 'wall-washer') {
            wallPoints(geo, w, l.qty, ceilY - 30).forEach((along, i) => {
              const cover = coveredDepth(geo, w, along, ceilY - 30);
              const pos = onWall(geo, w, along, cover + 12, ceilY);
              onWalls[w].push(
                <group key={`${l.id}-${i}`} position={pos} rotation-y={f.rotationY}>
                  <mesh position={[0, -4, 0]} material={rimMat}><cylinderGeometry args={[60, 60, 8, 24]} /></mesh>
                  <mesh position={[0, -9, 0]} rotation-x={Math.PI / 2} material={lampMat(l.tone, on)}><circleGeometry args={[36, 24]} /></mesh>
                </group>,
                // The scallop of light on the wall shows only when the lights are on.
                on ? (
                  <mesh key={`${l.id}-s${i}`} position={onWall(geo, w, along, cover + 0.6, ceilY - 34)} rotation-y={f.rotationY} material={glowMat('scallop', l.tone, 0.55)}>
                    <planeGeometry args={[30 * I, 66 * I]} />
                  </mesh>
                ) : null,
              );
              real.push({ pos: onWall(geo, w, along, cover + 10, top - 8), tone: l.tone, power: 0.5 });
            });
          } else {
            const y = 78;
            wallPoints(geo, w, l.qty, y).forEach((along, i) => {
              const depth = coveredDepth(geo, w, along, y);
              const pos = onWall(geo, w, along, depth + 0.2, y);
              onWalls[w].push(
                <group key={`${l.id}-${i}`} position={pos} rotation-y={f.rotationY}>
                  <mesh position={[0, 0, 12]} material={blackMat}><boxGeometry args={[30, 70, 24]} /></mesh>
                  <mesh position={[0, 0, 60]} material={blackMat}><cylinderGeometry args={[42, 42, 170, 24, 1, true]} /></mesh>
                  <mesh position={[0, 86, 60]} rotation-x={-Math.PI / 2} material={lampMat(l.tone, on)}><circleGeometry args={[40, 24]} /></mesh>
                  <mesh position={[0, -86, 60]} rotation-x={Math.PI / 2} material={lampMat(l.tone, on)}><circleGeometry args={[40, 24]} /></mesh>
                  {/* up and down beams on the wall */}
                  <mesh position={[0, 300, 4]} rotation-z={Math.PI} material={glowMat('linear', l.tone, 0.5 * g)}><planeGeometry args={[150, 520]} /></mesh>
                  <mesh position={[0, -300, 4]} material={glowMat('linear', l.tone, 0.5 * g)}><planeGeometry args={[150, 520]} /></mesh>
                </group>,
              );
              real.push({ pos: onWall(geo, w, along, depth + 6, y), tone: l.tone, power: 0.25 });
            });
          }
          break;
        }
        case 'profile-strip': {
          geo.profileBoxes.forEach((bx) => {
            const W = bx.width * I;
            const H = bx.height * I;
            const D = bx.depth * I;
            items.push(
              <BoxSpace key={`${l.id}-${bx.key}`} b={bx}>
                <mesh position={[0, H - T - 4, D - 40]} material={lampMat(l.tone, on)}><boxGeometry args={[W - 2 * T - 10, 6, 10]} /></mesh>
                <mesh position={[0, H - T - 4 - Math.min(H * 0.8, 500) / 2, 12]} material={glowMat('linear', l.tone, 0.6 * g)}><planeGeometry args={[W - 2 * T - 4, Math.min(H * 0.8, 500)]} /></mesh>
              </BoxSpace>,
            );
          });
          break;
        }
      }
      for (let k = r0; k < real.length; k++) real[k].power *= wf;
    }
    onWalls.forEach((list, w) => {
      if (list.length) items.push(<WallSide key={`wall-${w}`} wall={geo.walls[w]}>{list}</WallSide>);
    });
    return { items, real: real.filter((r) => r.power > 0) };
  }, [lights, geo, ceil, g0, on]);

  // A handful of real lights in the evening view (more would slow the 3D down).
  const realLights = useMemo(() => {
    if (!on) return [];
    const max = 8;
    const all = content.real;
    if (all.length <= max) return all;
    const step = all.length / max;
    return Array.from({ length: max }, (_, i) => all[Math.floor(i * step)]);
  }, [content.real, on]);
  const scaleUp = on ? Math.max(1, content.real.length / Math.max(1, realLights.length)) : 1;

  if (!lights.length) return null;
  return (
    <group name="LIGHTS">
      {content.items}
      {realLights.map((r, i) => (
        <pointLight key={i} position={r.pos} color={toneColor(r.tone)} intensity={1.6 * r.power * Math.min(scaleUp, 2.5)} distance={0} decay={1.2} />
      ))}
    </group>
  );
}
