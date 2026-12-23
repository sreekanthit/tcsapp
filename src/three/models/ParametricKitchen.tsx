/**
 * The parametric 3D kitchen. Built from the layout (features/kitchen/layout.ts):
 * every box is a carcass with doors, drawers, shelves and accessories, placed
 * on its wall. Counter top, sink, hob, wall tiles, appliances and the room
 * are added around them. Sizes come in inches and are drawn in mm.
 */
import { memo, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { easing } from 'maath';
import type { KitchenConfig, KitchenDrawer } from '../../types';
import { markPlacement } from '../../features/kitchen/checks';
import { BACKSIDE_WALL, computeKitchenLayout, kitchenCeiling, roomWalls, wallFrame, type KitchenLayout, type PlacedBox } from '../../features/kitchen/layout';
import { basketWidthFor, drawerDepthFor, INSERTS, KIND_INFO, wallCount, WALL_NAMES } from '../../features/kitchen/models';
import type { KitchenMaterials } from '../materials/useKitchenMaterials';
import type { SlotMaterials } from '../materials/useSlotMaterials';
import { panelGeometry } from './geometry';
import { HandleSizeContext, ShutterMesh } from './ShutterMesh';
import { AnimatedDrawer, AnimatedShutter } from '../animations/AnimatedShutter';
import type { Shutter } from '../../features/wardrobe/layout';
import { subwayTileTexture } from '../materials/roomTextures';
import { coveRecess, kitchenRoomGeo, RoomLights } from './RoomLights';
import { RoomShell } from './RoomShell';
import { KitchenDimensions } from './KitchenDimensions';
import { lengthLabel, useDimUnit } from '../../features/kitchen/units';

/** inches → mm */
const I = 25.4;
/** Board thickness, mm. */
const T = 18;
/** Gap between doors / drawer fronts, mm. */
const GAP = 3;

interface Props {
  config: KitchenConfig;
  mats: KitchenMaterials;
  doorsOpen: boolean;
  drawersOpen: boolean;
  selectedId: string | null;
  showLabels: boolean;
  onSelect?: (id: string) => void;
  /** Pointer pressed on a box (to drag it to another place). */
  onBoxPointerDown?: (e: ThreeEvent<PointerEvent>, b: PlacedBox) => void;
  /** Evening view: room lights switched on. */
  lightsOn?: boolean;
  /** SketchUp look: plain white room. */
  sketch?: boolean;
  /** Doors and drawers opened one by one ("<boxId>" or "<boxId>:<drawerId>"). */
  openParts?: string[];
  /** Click on a door or drawer: open or close just that one. */
  onTogglePart?: (key: string) => void;
}

export function ParametricKitchen({ config, mats, doorsOpen, drawersOpen, selectedId, showLabels, onSelect, onBoxPointerDown, lightsOn = false, sketch = false, openParts = [], onTogglePart }: Props) {
  const layout = useMemo(() => computeKitchenLayout(config), [config]);
  const geo = useMemo(() => kitchenRoomGeo(config, layout), [config, layout]);
  return (
    <HandleSizeContext.Provider value={config.handleLength}>
    <group name="KITCHEN">
      <Room config={config} layout={layout} evening={lightsOn} sketch={sketch} />
      <RoomLights lights={config.lights} geo={geo} on={lightsOn} />
      {layout.boxes.map((b) => (
        <group key={b.cab.id} position={[b.position[0] * I, b.position[1] * I, b.position[2] * I]} rotation-y={b.rotationY} onPointerDown={onBoxPointerDown && b.cab.wall !== BACKSIDE_WALL ? (e) => onBoxPointerDown(e, b) : undefined}>
          <KitchenBox
            b={b}
            config={config}
            mats={mats}
            doorsOpen={doorsOpen}
            drawersOpen={drawersOpen}
            selected={b.cab.id === selectedId}
            showLabel={showLabels || b.cab.id === selectedId}
            cadDims={showLabels}
            onSelect={b.cab.wall === BACKSIDE_WALL ? undefined : onSelect}
            openKey={openParts.filter((p) => p === b.cab.id || p.startsWith(`${b.cab.id}:`)).join(',')}
            onTogglePart={onTogglePart}
          />
        </group>
      ))}
      {(KIND_INFO[config.kind] ?? KIND_INFO.kitchen).counter && <CounterTops config={config} layout={layout} mats={mats} />}
      {showLabels && <KitchenDimensions config={config} layout={layout} />}
    </group>
    </HandleSizeContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* One box                                                             */
/* ------------------------------------------------------------------ */

interface BoxProps {
  b: PlacedBox;
  config: KitchenConfig;
  mats: KitchenMaterials;
  doorsOpen: boolean;
  drawersOpen: boolean;
  selected: boolean;
  showLabel: boolean;
  /** The CAD size lines are on, so the small width tag is not needed. */
  cadDims?: boolean;
  onSelect?: (id: string) => void;
  /** Parts of this box opened by a click (comma separated keys). */
  openKey: string;
  onTogglePart?: (key: string) => void;
}

/** Click handler that opens or closes one door or drawer (ignores drags of the view). */
function partClick(key: string, boxId: string, onTogglePart?: (key: string) => void, onSelect?: (id: string) => void) {
  if (!onTogglePart) return undefined;
  return (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    onTogglePart(key);
    onSelect?.(boxId);
  };
}
const pointer = {
  onPointerOver: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
  },
  onPointerOut: () => {
    document.body.style.cursor = '';
  },
};

const KitchenBox = memo(function KitchenBox({ b, config, mats, doorsOpen, drawersOpen, selected, showLabel, cadDims = false, onSelect, openKey, onTogglePart }: BoxProps) {
  const unit = useDimUnit();
  const opened = openKey ? openKey.split(',') : [];
  const doorOpenByClick = opened.includes(b.cab.id);
  const { cab } = b;
  const W = b.width * I;
  const H = b.height * I;
  const D = b.depth * I;
  const laminateId = cab.materialId ?? (cab.tier === 'base' ? config.baseMaterialId : cab.tier === 'wall' ? config.wallMaterialId : config.loftMaterialId);
  const slot = mats.forLaminate(laminateId);
  const isGap = cab.type === 'gap';
  const isOpen = cab.type === 'open';
  // Door only: a shutter panel with no box behind it.
  const panelOnly = !!cab.doorOnly && cab.type === 'shutter';
  const carcassMat = isOpen ? slot.external : mats.shared.internal;
  const click = onSelect
    ? (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.delta > 6) return;
        onSelect(cab.id);
      }
    : undefined;

  const front = cab.accessories.find((a) => a === 'rolling-shutter' || a === 'profile-door' || a === 'lift-up');
  const pullout = cab.accessories.find((a) => a === 'bottle-pullout' || a === 'pantry' || a === 'waste-bin');
  const style = front === 'profile-door' ? 'glass' : config.shutterStyle;
  // Gola: a channel at the top of base doors and drawers (bottom edge of overhead doors);
  // lofts then get a knob or nothing (push to open).
  const handle: KitchenConfig['handleType'] = config.handleType === 'gola' && cab.tier === 'loft' ? (config.loftHandle ?? 'knob') : config.handleType;

  return (
    <group onClick={click}>
      {isGap ? (
        <>
          <GapItem b={b} config={config} mats={mats} />
          {/* Door over the chimney: a shutter on the space above the hood */}
          {b.door && (
            <group onClick={partClick(cab.id, cab.id, onTogglePart, onSelect)} {...(onTogglePart ? pointer : {})}>
              <Doors b={b} slot={slot} mats={mats} style={config.shutterStyle} handle={handle} open={doorOpenByClick || doorsOpen} />
            </group>
          )}
        </>
      ) : (
        <>
          {/* Carcass (none behind a door-only panel) */}
          {!panelOnly && (<>
          <mesh position={[-W / 2 + T / 2, H / 2, D / 2]} geometry={panelGeometry(T, H, D)} material={cab.tier === 'base' ? mats.shared.internal : slot.external} castShadow receiveShadow />
          <mesh position={[W / 2 - T / 2, H / 2, D / 2]} geometry={panelGeometry(T, H, D)} material={cab.tier === 'base' ? mats.shared.internal : slot.external} castShadow receiveShadow />
          <mesh position={[0, T / 2, D / 2]} geometry={panelGeometry(W - 2 * T, T, D)} material={carcassMat} receiveShadow castShadow />
          <mesh position={[0, H - T / 2, D / 2]} geometry={panelGeometry(W - 2 * T, T, D)} material={carcassMat} receiveShadow castShadow />
          <mesh position={[0, H / 2, 4]} geometry={panelGeometry(W - 2 * T, H - 2 * T, 8)} material={carcassMat} receiveShadow />
          </>)}

          {/* Shelves in the door area */}
          {cab.shelves > 0 && !pullout && !panelOnly &&
            Array.from({ length: cab.shelves }).map((_, i) => {
              const area = b.door ?? { y: 0, h: b.height };
              const y = (area.y + (area.h * (i + 1)) / (cab.shelves + 1)) * I;
              return <mesh key={i} position={[0, y, D / 2 - 10]} geometry={panelGeometry(W - 2 * T - 2, T, D - 40)} material={carcassMat} receiveShadow castShadow />;
            })}

          {/* Blind corner: closed panel behind the other wall's boxes + a filler beside the door */}
          {b.cornerSide && (
            <>
              <mesh position={[(b.cornerSide === 'left' ? -1 : 1) * (W / 2 - (b.blind * I) / 2), H / 2, D - 10]} geometry={panelGeometry(b.blind * I, H - 2 * T, T)} material={mats.shared.internal} />
              <mesh position={[(b.cornerSide === 'left' ? -1 : 1) * (W / 2 - b.blind * I - 1.5 * I), H / 2, D + T / 2]} geometry={panelGeometry(3 * I - GAP, H - GAP, T)} material={slot.external} castShadow />
            </>
          )}

          {/* Plinth (kick board) under base units */}
          {cab.tier === 'base' && config.base.legs > 0 && (
            <mesh position={[0, (-config.base.legs * I) / 2, D - 60]} geometry={panelGeometry(W, config.base.legs * I - 4, 16)} material={slot.external} receiveShadow />
          )}

          {/* LED strip along the bottom of the plinth, glowing onto the floor */}
          {cab.tier === 'base' && cab.type !== 'tall' && !panelOnly && config.base.legs > 0 && (
            <>
              <mesh position={[0, -config.base.legs * I + 6, D - 50]} geometry={panelGeometry(W - 4, 5, 8)} material={mats.led} />
              <mesh position={[0, -config.base.legs * I + 1.5, D + 20]} rotation-x={-Math.PI / 2} material={floorGlow}>
                <planeGeometry args={[W, 150]} />
              </mesh>
            </>
          )}

          {/* Puja niche: a warm, lit back panel */}
          {isOpen && config.kind === 'puja-unit' && cab.tier !== 'loft' && (
            <>
              <mesh position={[0, H / 2, 10]} geometry={panelGeometry(W - 2 * T - 4, H - 2 * T - 4, 4)} material={pujaBack} />
              <pointLight position={[0, H * 0.6, D * 0.6]} color="#ffbe6b" intensity={0.9} distance={2200} decay={1.6} />
            </>
          )}

          {/* Glass display unit: warm light inside and a few glasses on the shelves */}
          {front === 'profile-door' && <Showcase W={W} H={H} D={D} shelves={cab.shelves} area={b.door ?? { y: 0, h: b.height }} mats={mats} skipBottom={cab.accessories.includes('dish-rack')} />}

          {/* Dish drainer rack on the bottom of an overhead box */}
          {cab.accessories.includes('dish-rack') && <DishRack W={W} D={D} mats={mats} />}

          {/* LED strip under overhead units */}
          {cab.tier === 'wall' && !panelOnly && <mesh position={[0, -3, D - 45]} geometry={panelGeometry(W - 2 * T - 20, 4, 12)} material={mats.led} />}

          {/* Corner mechanisms (fixed inside) */}
          <CornerMechanism b={b} mats={mats} />

          {/* Doors */}
          {b.door && (
            <group onClick={partClick(cab.id, cab.id, onTogglePart, onSelect)} {...(onTogglePart ? pointer : {})}>
              <Doors b={b} slot={slot} mats={mats} style={style} handle={handle} front={front} pullout={pullout} open={doorOpenByClick || (pullout ? drawersOpen || doorsOpen : doorsOpen)} />
            </group>
          )}

          {/* Drawers: each one opens on its own with a click */}
          {b.drawerFronts.map((f) => {
            const drawer = cab.drawers.find((d) => d.id === f.id)!;
            const key = `${cab.id}:${f.id}`;
            const open = drawersOpen || opened.includes(key);
            return (
              <group key={f.id} onClick={partClick(key, cab.id, onTogglePart, onSelect)} {...(onTogglePart ? pointer : {})}>
                <KitchenDrawerMesh b={b} drawer={drawer} y={f.y * I} h={f.h * I} slot={slot} mats={mats} handle={handle} style={config.shutterStyle === 'glass' ? 'flat' : config.shutterStyle} open={open} label={showLabel && open} />
              </group>
            );
          })}
        </>
      )}

      {/* Selection outline / overflow warning */}
      {(selected || b.overflow) && (
        <mesh position={[0, H / 2, D / 2 + 4]}>
          <boxGeometry args={[W + 12, H + 12, D + 12]} />
          <meshBasicMaterial color={b.overflow ? '#d64545' : '#d9a441'} transparent opacity={b.overflow ? 0.22 : 0.16} depthWrite={false} />
        </mesh>
      )}

      {showLabel && !cadDims && (
        <Html position={[0, cab.tier === 'base' ? H + config.base.counter * I + 60 : cab.tier === 'wall' ? -70 : H + 60, D + 20]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`dim-label${selected ? ' dim-label-active' : ''}`}>{lengthLabel(b.width, unit)}</div>
        </Html>
      )}
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* Glass display unit contents                                         */
/* ------------------------------------------------------------------ */

const floorGlow = new THREE.MeshBasicMaterial({ name: 'LED_floor', color: '#ffd9a0', transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, alphaMap: (() => {
  // Soft fade away from the plinth.
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#000');
  grad.addColorStop(0.45, '#fff');
  grad.addColorStop(1, '#000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
})() });
const glassware = new THREE.MeshPhysicalMaterial({ name: 'GLS_ware', color: '#eef6f6', roughness: 0.04, transparent: true, opacity: 0.55, clearcoat: 1, metalness: 0.1 });
const pujaBack = new THREE.MeshStandardMaterial({ name: 'PUJA_back', color: '#f6dfb4', emissive: '#ffb347', emissiveIntensity: 0.55, roughness: 0.7 });
const tvScreen = new THREE.MeshPhysicalMaterial({ name: 'TV_screen', color: '#0c0f14', emissive: '#1d2a3a', emissiveIntensity: 0.35, roughness: 0.08, clearcoat: 1, metalness: 0.2 });
const tvBody = new THREE.MeshStandardMaterial({ name: 'TV_body', color: '#17181a', roughness: 0.4, metalness: 0.5 });
const washerBody = new THREE.MeshStandardMaterial({ name: 'WASHER', color: '#f4f4f2', roughness: 0.3, metalness: 0.05 });
const warmBack = new THREE.MeshStandardMaterial({ name: 'SHOW_back', color: '#f3e7d3', emissive: '#ffcf8a', emissiveIntensity: 0.32, roughness: 0.8 });

function Showcase({ W, H, D, shelves, area, mats, skipBottom = false }: { W: number; H: number; D: number; shelves: number; area: { y: number; h: number }; mats: KitchenMaterials; skipBottom?: boolean }) {
  const levels = [...(skipBottom ? [] : [T]), ...Array.from({ length: shelves }).map((_, i) => (area.y + (area.h * (i + 1)) / (shelves + 1)) * I + T / 2)];
  const inner = W - 2 * T;
  const n = Math.max(2, Math.floor(inner / 90));
  return (
    <group>
      {/* Warm back panel and an LED strip under the top */}
      <mesh position={[0, H / 2, 9]} geometry={panelGeometry(inner, H - 2 * T, 2)} material={warmBack} />
      <mesh position={[0, H - T - 3, D - 60]} geometry={panelGeometry(inner - 20, 4, 10)} material={mats.led} />
      <pointLight position={[0, H - T - 40, D * 0.55]} color="#ffc27a" intensity={0.35} distance={0.9} decay={2} />
      {levels.map((y, li) => (
        <group key={li} position={[0, y + T / 2, D * 0.45]}>
          {Array.from({ length: n }).map((_, i) => {
            const x = -inner / 2 + (inner / n) * (i + 0.5);
            const wine = (i + li) % 2 === 0;
            return wine ? (
              <group key={i} position={[x, 0, 0]}>
                <mesh position={[0, 3, 0]} material={glassware}><cylinderGeometry args={[28, 30, 6, 20]} /></mesh>
                <mesh position={[0, 55, 0]} material={glassware}><cylinderGeometry args={[3, 3, 100, 8]} /></mesh>
                <mesh position={[0, 135, 0]} material={glassware}><cylinderGeometry args={[34, 16, 70, 20, 1, true]} /></mesh>
              </group>
            ) : (
              <mesh key={i} position={[x, 50, 0]} material={glassware}><cylinderGeometry args={[30, 26, 100, 20, 1, true]} /></mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

const plateMat = new THREE.MeshStandardMaterial({ name: 'PLATE', color: '#f7f5f0', roughness: 0.25 });

/** Stainless dish drainer: a wire frame with plates standing up and a drip tray. */
function DishRack({ W, D, mats }: { W: number; D: number; mats: KitchenMaterials }) {
  const inner = W - 2 * T - 30;
  const depth = Math.min(D - 60, 260);
  const z0 = D / 2 - 10;
  const y0 = T + 25;
  const wires = Math.max(6, Math.floor(inner / 28));
  const plates = Math.max(3, Math.floor(wires * 0.6));
  return (
    <group position={[0, 0, z0]}>
      {/* Drip tray */}
      <mesh position={[0, T + 6, 0]} geometry={panelGeometry(inner, 8, depth)} material={mats.steel} receiveShadow />
      {/* Frame rails, front and back */}
      {[-depth / 2 + 10, depth / 2 - 10].map((z) => (
        <group key={z}>
          <mesh position={[0, y0 + 8, z]} geometry={panelGeometry(inner, 5, 5)} material={mats.steel} />
          <mesh position={[0, y0 + 90, z]} geometry={panelGeometry(inner, 4, 4)} material={mats.steel} />
        </group>
      ))}
      {/* Wire dividers */}
      {Array.from({ length: wires }).map((_, i) => {
        const x = -inner / 2 + (inner / (wires - 1)) * i;
        return <mesh key={i} position={[x, y0 + 50, -depth / 2 + 10]} geometry={panelGeometry(3, 90, 3)} material={mats.steel} />;
      })}
      {/* Plates standing in the rack */}
      {Array.from({ length: plates }).map((_, i) => {
        const x = -inner / 2 + 40 + ((inner - 80) / Math.max(1, plates - 1)) * i;
        return (
          <mesh key={i} position={[x, y0 + 95, 0]} rotation-z={Math.PI / 2} material={plateMat} castShadow>
            <cylinderGeometry args={[105, 105, 6, 28]} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Doors, rolling shutter, lift-up, pull-out fronts                    */
/* ------------------------------------------------------------------ */

interface DoorsProps {
  b: PlacedBox;
  slot: SlotMaterials;
  mats: KitchenMaterials;
  style: KitchenConfig['shutterStyle'];
  handle: KitchenConfig['handleType'];
  front?: string;
  pullout?: string;
  open: boolean;
}

function Doors({ b, slot, mats, style, handle, front, pullout, open }: DoorsProps) {
  const door = b.door!;
  const D = b.depth * I;
  const x0 = door.x0 * I;
  const x1 = door.x1 * I;
  const y0 = door.y * I;
  const h = door.h * I - GAP;
  const totalW = x1 - x0;
  const isBase = b.cab.tier === 'base';
  const horizontalHandle = !isBase || b.cab.type === 'tall' ? b.cab.tier !== 'base' : false;

  if (front === 'rolling-shutter') {
    return <RollingShutter x={(x0 + x1) / 2} y={y0 + h / 2} w={totalW - GAP} h={h} z={D + 10} mats={mats} slot={slot} open={open} />;
  }
  if (front === 'lift-up') {
    return (
      <LiftUpDoor y={y0 + h + GAP / 2} z={D} open={open}>
        <group position={[(x0 + x1) / 2, -h / 2, T / 2]}>
          <ShutterMesh w={totalW - GAP} h={h} t={T} style={style} handle={handle} handleEdge="right" isLoft handleY={0} mats={slot} />
        </group>
      </LiftUpDoor>
    );
  }
  if (pullout) {
    // One front that slides out, carrying the rack behind it.
    const depth = Math.max(300, D - 60);
    return (
      <AnimatedDrawer position={[0, 0, 0]} travel={depth * 0.85} open={open}>
        <group position={[(x0 + x1) / 2, y0 + h / 2, D + T / 2]}>
          <ShutterMesh w={totalW - GAP} h={h} t={T} style={style} handle={handle} handleEdge="right" isLoft={(isBase && b.cab.type !== 'tall') || handle === 'gola'} handleTop handleY={h / 2 - 80} mats={slot} />
        </group>
        <PullOutRack kind={pullout} x={(x0 + x1) / 2} y={y0} w={totalW - 2 * T - 10} h={h} depth={depth} mats={mats} />
      </AnimatedDrawer>
    );
  }

  const count = door.count;
  const rows = door.rows ?? 1;
  const each = totalW / count;
  const rowH = (door.h * I) / rows;
  const doors: Shutter[] = [];
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < count; i++) {
      const cx = x0 + each * i + each / 2;
      let hingeSide: 'left' | 'right' = count === 2 ? (i === 0 ? 'left' : 'right') : b.cab.hinge ?? 'left';
      if (count === 1 && !b.cab.hinge && b.cornerSide === 'left') hingeSide = 'right';
      const hh = rowH - GAP;
      const cy = y0 + rowH * r + hh / 2 + GAP / 2;
      doors.push({ key: `${b.cab.id}_${r}_${i}`, center: [cx, cy, D + T / 2], size: [each - GAP, hh, T], hingeSide, track: 0, slideBy: 0, isLoft: false, sectionIndex: 0 });
    }
  }
  return (
    <>
      {doors.map((s) => (
        <AnimatedShutter key={s.key} shutter={s} type="hinged" open={open}>
          <ShutterMesh
            w={s.size[0]}
            h={s.size[1]}
            t={T}
            style={style}
            handle={handle}
            handleEdge={s.hingeSide === 'left' ? 'right' : 'left'}
            isLoft={horizontalHandle || handle === 'gola'}
            handleTop={isBase}
            handleY={isBase ? s.size[1] / 2 - 90 : -s.size[1] / 2 + 90}
            mats={slot}
          />
        </AnimatedShutter>
      ))}
    </>
  );
}

function RollingShutter({ x, y, w, h, z, mats, slot, open }: { x: number; y: number; w: number; h: number; z: number; mats: KitchenMaterials; slot: SlotMaterials; open: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const slats = Math.max(4, Math.round(h / 28));
  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const target = open ? 0.06 : 1;
    const a = easing.damp(g.scale, 'y', target, 0.3, dt);
    g.position.y = y + (h / 2) * (1 - g.scale.y);
    if (a) state.invalidate();
  });
  return (
    <group ref={ref} position={[x, y, z]}>
      {Array.from({ length: slats }).map((_, i) => (
        <mesh key={i} position={[0, -h / 2 + (h / slats) * (i + 0.5), 0]} geometry={panelGeometry(w, h / slats - 3, 10)} material={slot.external} castShadow />
      ))}
      <mesh position={[0, -h / 2 + 12, 10]} geometry={panelGeometry(w * 0.3, 10, 12)} material={mats.shared.handle} />
    </group>
  );
}

function LiftUpDoor({ y, z, open, children }: { y: number; z: number; open: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    if (ref.current && easing.damp(ref.current.rotation, 'x', open ? -1.45 : 0, 0.35, dt)) state.invalidate();
  });
  return (
    <group ref={ref} position={[0, y, z]}>
      {children}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Drawers with inserts                                                */
/* ------------------------------------------------------------------ */

interface DrawerMeshProps {
  b: PlacedBox;
  drawer: KitchenDrawer;
  y: number;
  h: number;
  slot: SlotMaterials;
  mats: KitchenMaterials;
  handle: KitchenConfig['handleType'];
  style: KitchenConfig['shutterStyle'];
  open: boolean;
  label: boolean;
}

function KitchenDrawerMesh({ b, drawer, y, h, slot, mats, handle, style, open, label }: DrawerMeshProps) {
  const W = b.width * I;
  const D = b.depth * I;
  const basket = basketWidthFor(b.width);
  const innerW = drawer.kind === 'basket' && basket ? basket * I : W - 2 * T - 26;
  const depth = drawerDepthFor(b.depth) * I;
  const boxH = Math.max(70, Math.min(h - 50, 260));
  const zBack = D - depth;
  return (
    <AnimatedDrawer position={[0, y, 0]} travel={depth * 0.8} open={open}>
      {/* Front */}
      <group position={[0, h / 2, D + T / 2]}>
        <ShutterMesh w={W - GAP} h={h - GAP} t={T} style={style} handle={handle} handleEdge="right" isLoft handleTop handleY={0} mats={slot} />
      </group>
      {/* Body */}
      {drawer.kind === 'tandem' ? (
        <group position={[0, 25, zBack]}>
          <mesh position={[-innerW / 2, boxH / 2, depth / 2]} geometry={panelGeometry(12, boxH, depth)} material={mats.steel} />
          <mesh position={[innerW / 2, boxH / 2, depth / 2]} geometry={panelGeometry(12, boxH, depth)} material={mats.steel} />
          <mesh position={[0, 4, depth / 2]} geometry={panelGeometry(innerW, 8, depth)} material={mats.shared.internal} />
          <mesh position={[0, boxH / 2, 6]} geometry={panelGeometry(innerW, boxH, 12)} material={mats.shared.internal} />
        </group>
      ) : (
        <WireBasket w={innerW} h={boxH} d={depth} z={zBack} mats={mats} />
      )}
      <Insert kind={drawer.insert} w={innerW - 30} d={depth - 30} z={zBack + 15} y={30} h={boxH} mats={mats} />
      {label && (
        <Html position={[0, h + 10, D + 80]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="dim-label">
            {drawer.kind === 'basket' && basket ? `${basket}" basket` : 'Tandem box'}
            {drawer.insert !== 'none' ? ` · ${INSERTS[drawer.insert].label}` : ''}
          </div>
        </Html>
      )}
    </AnimatedDrawer>
  );
}

function WireBasket({ w, h, d, z, mats }: { w: number; h: number; d: number; z: number; mats: KitchenMaterials }) {
  const rods = Math.max(4, Math.round(w / 40));
  return (
    <group position={[0, 25, z]}>
      {/* Top and bottom frame */}
      {[4, h].map((yy) => (
        <group key={yy}>
          <mesh position={[-w / 2, yy, d / 2]} geometry={panelGeometry(6, 6, d)} material={mats.steel} />
          <mesh position={[w / 2, yy, d / 2]} geometry={panelGeometry(6, 6, d)} material={mats.steel} />
          <mesh position={[0, yy, 3]} geometry={panelGeometry(w, 6, 6)} material={mats.steel} />
        </group>
      ))}
      {/* Bottom rods */}
      {Array.from({ length: rods }).map((_, i) => (
        <mesh key={i} position={[-w / 2 + (w / (rods - 1)) * i, 4, d / 2]} geometry={panelGeometry(3, 3, d)} material={mats.steel} />
      ))}
      {/* Side uprights */}
      {Array.from({ length: 6 }).map((_, i) => (
        <group key={i}>
          <mesh position={[-w / 2, h / 2, (d / 5) * i]} geometry={panelGeometry(3, h, 3)} material={mats.steel} />
          <mesh position={[w / 2, h / 2, (d / 5) * i]} geometry={panelGeometry(3, h, 3)} material={mats.steel} />
        </group>
      ))}
    </group>
  );
}

function Insert({ kind, w, d, y, z, h, mats }: { kind: KitchenDrawer['insert']; w: number; d: number; y: number; z: number; h: number; mats: KitchenMaterials }) {
  if (kind === 'none') return null;
  if (kind === 'cutlery') {
    // Grey tray with compartments
    const cols = Math.max(3, Math.round(w / 90));
    return (
      <group position={[0, y, z]}>
        <mesh position={[0, 3, d / 2]} geometry={panelGeometry(w, 6, d)} material={mats.plastic} />
        {Array.from({ length: cols + 1 }).map((_, i) => (
          <mesh key={i} position={[-w / 2 + (w / cols) * i, 30, d / 2]} geometry={panelGeometry(5, 55, d)} material={mats.plastic} />
        ))}
        <mesh position={[0, 30, d * 0.3]} geometry={panelGeometry(w, 55, 5)} material={mats.plastic} />
      </group>
    );
  }
  if (kind === 'plate-6' || kind === 'plate-8') {
    // Rows of plates standing between pegs. 6" plates ≈ 150 mm, 8" ≈ 200 mm.
    const plate = kind === 'plate-6' ? 150 : 200;
    const n = Math.max(4, Math.floor((d * 0.5) / 30));
    const showH = Math.min(plate, h + 40);
    return (
      <group position={[0, y, z]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (w / 2 - 20), 40, d / 2]} geometry={panelGeometry(8, 80, d * 0.7)} material={mats.steel} />
        ))}
        {Array.from({ length: n }).map((_, i) => (
          <mesh key={i} position={[0, showH / 2, d * 0.2 + i * 30]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[showH / 2, showH / 2, 6, 28]} />
            <meshStandardMaterial color="#f7f5f0" roughness={0.3} />
          </mesh>
        ))}
      </group>
    );
  }
  if (kind === 'cup-saucer') {
    const cols = Math.max(2, Math.floor(w / 110));
    const rows = Math.max(2, Math.floor(d / 120));
    return (
      <group position={[0, y, z]}>
        {Array.from({ length: cols * rows }).map((_, k) => {
          const cx = -w / 2 + (w / cols) * ((k % cols) + 0.5);
          const cz = (d / rows) * (Math.floor(k / cols) + 0.5);
          return (
            <group key={k} position={[cx, 0, cz]}>
              <mesh position={[0, 4, 0]}>
                <cylinderGeometry args={[60, 55, 8, 24]} />
                <meshStandardMaterial color="#f5f2ea" roughness={0.3} />
              </mesh>
              <mesh position={[0, 45, 0]}>
                <cylinderGeometry args={[38, 30, 70, 20, 1, true]} />
                <meshStandardMaterial color="#f5f2ea" roughness={0.3} side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }
  // thali: steel plates standing upright
  const n = Math.max(4, Math.floor((d * 0.6) / 35));
  return (
    <group position={[0, y, z]}>
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[0, Math.min(140, h) / 2 + 10, d * 0.2 + i * 35]} rotation-x={Math.PI / 2} material={mats.steel}>
          <cylinderGeometry args={[Math.min(140, h) / 2, Math.min(140, h) / 2, 4, 32]} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Pull-out racks and corner mechanisms                                */
/* ------------------------------------------------------------------ */

function PullOutRack({ kind, x, y, w, h, depth, mats }: { kind: string; x: number; y: number; w: number; h: number; depth: number; mats: KitchenMaterials }) {
  const z0 = (depth + 60) - depth; // racks sit just behind the front
  if (kind === 'waste-bin') {
    return (
      <group position={[x, y + 40, z0 + depth / 2]}>
        <mesh position={[0, 170, 0]} castShadow>
          <cylinderGeometry args={[Math.min(w, depth) * 0.32, Math.min(w, depth) * 0.28, 340, 28]} />
          <meshStandardMaterial color="#5f6468" roughness={0.5} />
        </mesh>
      </group>
    );
  }
  const levels = kind === 'pantry' ? Math.max(4, Math.floor(h / 330)) : 2;
  return (
    <group position={[x, y, z0]}>
      {/* Uprights */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, h / 2, s > 0 ? depth - 10 : 10]} geometry={panelGeometry(Math.max(20, w * 0.1), h - 40, 10)} material={mats.steel} />
      ))}
      {Array.from({ length: levels }).map((_, i) => {
        const yy = 60 + ((h - 160) / Math.max(1, levels - 1)) * i;
        return (
          <group key={i} position={[0, yy, depth / 2]}>
            <mesh geometry={panelGeometry(w, 6, depth - 20)} material={mats.steel} />
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * (w / 2), 40, 0]} geometry={panelGeometry(4, 80, depth - 20)} material={mats.steel} />
            ))}
            {/* Bottles / jars */}
            {Array.from({ length: Math.max(1, Math.floor((depth - 40) / 95)) }).map((_, k) => (
              <mesh key={k} position={[0, kind === 'bottle-pullout' ? 120 : 80, -depth / 2 + 60 + k * 95]} castShadow>
                <cylinderGeometry args={[Math.min(38, w / 2 - 6), Math.min(38, w / 2 - 6), kind === 'bottle-pullout' ? 230 : 150, 18]} />
                <meshPhysicalMaterial color={k % 3 === 0 ? '#9db48a' : k % 3 === 1 ? '#d8b26a' : '#c66b4f'} roughness={0.1} transmission={0.3} transparent opacity={0.85} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function CornerMechanism({ b, mats }: { b: PlacedBox; mats: KitchenMaterials }) {
  const acc = b.cab.accessories.find((a) => a === 'magic-corner' || a === 'corner-carousel' || a === 'blind-corner');
  if (!acc) return null;
  const W = b.width * I;
  const D = b.depth * I;
  const H = b.height * I;
  if (acc === 'corner-carousel') {
    const r = Math.min(W, D) * 0.42;
    const cx = b.cornerSide === 'right' ? W / 2 - r - 40 : -W / 2 + r + 40;
    return (
      <group position={[cx, 0, D / 2]}>
        <mesh position={[0, H / 2, 0]} material={mats.steel}>
          <cylinderGeometry args={[10, 10, H - 40, 12]} />
        </mesh>
        {[0.25, 0.68].map((f) => (
          <group key={f} position={[0, H * f, 0]}>
            <mesh material={mats.steel}>
              <cylinderGeometry args={[r, r, 6, 40, 1, false, 0, Math.PI * 1.5]} />
            </mesh>
            <mesh position={[0, 30, 0]} material={mats.steel}>
              <torusGeometry args={[r, 3, 6, 40, Math.PI * 1.5]} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }
  // Magic corner / blind corner pull-out: wire trays, two levels, front pair and back pair.
  const trayW = Math.max(250, W - b.blind * I - 3 * I - 2 * T - 30);
  const trayD = D * 0.42;
  const sign = b.cornerSide === 'right' ? 1 : -1;
  const frontX = sign * -(W / 2 - trayW / 2 - T - 10);
  const backX = sign * (W / 2 - (b.blind * I) / 2 - T);
  return (
    <group>
      {[0.2, 0.6].map((f) => (
        <group key={f} position={[0, H * f, 0]}>
          <Tray x={frontX} z={D - trayD / 2 - 30} w={trayW} d={trayD} mats={mats} />
          {acc === 'magic-corner' && <Tray x={backX} z={D * 0.3} w={Math.max(200, b.blind * I - 60)} d={trayD} mats={mats} />}
          {acc === 'blind-corner' && <Tray x={frontX} z={D * 0.25} w={trayW} d={trayD * 0.8} mats={mats} />}
        </group>
      ))}
    </group>
  );
}

function Tray({ x, z, w, d, mats }: { x: number; z: number; w: number; d: number; mats: KitchenMaterials }) {
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={panelGeometry(w, 5, d)} material={mats.steel} />
      <mesh position={[0, 45, d / 2]} geometry={panelGeometry(w, 4, 4)} material={mats.steel} />
      <mesh position={[0, 45, -d / 2]} geometry={panelGeometry(w, 4, 4)} material={mats.steel} />
      <mesh position={[w / 2, 45, 0]} geometry={panelGeometry(4, 4, d)} material={mats.steel} />
      <mesh position={[-w / 2, 45, 0]} geometry={panelGeometry(4, 4, d)} material={mats.steel} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Empty spaces: fridge, dishwasher, chimney, window                   */
/* ------------------------------------------------------------------ */

function GapItem({ b, config, mats }: { b: PlacedBox; config: KitchenConfig; mats: KitchenMaterials }) {
  const W = b.width * I;
  const D = b.depth * I;
  const H = b.height * I;
  switch (b.cab.gapUse) {
    case 'cooker': {
      // Freestanding cooking range: 4 burners on top, oven below, standing on the floor.
      const cw = Math.min(W - 10, 24 * I);
      const ch = (config.base.legs + config.base.height + config.base.counter) * I - 10;
      const cd = Math.min(D - 20, 23 * I);
      const top = ch;
      return (
        <group position={[0, -config.base.legs * I, 0]}>
          <mesh position={[0, ch / 2, cd / 2 + 10]} geometry={panelGeometry(cw, ch, cd)} material={mats.steel} castShadow receiveShadow />
          {/* Control panel with knobs */}
          <mesh position={[0, ch - 60, cd + 12]} geometry={panelGeometry(cw - 20, 80, 4)} material={mats.appliance} />
          {[-0.3, -0.1, 0.1, 0.3].map((f) => (
            <mesh key={f} position={[cw * f, ch - 60, cd + 22]} rotation-x={Math.PI / 2} material={mats.blackGlass}>
              <cylinderGeometry args={[18, 18, 16, 16]} />
            </mesh>
          ))}
          {/* Oven door with glass and a bar handle */}
          <mesh position={[0, ch * 0.42, cd + 12]} geometry={panelGeometry(cw - 40, ch * 0.5, 6)} material={mats.appliance} />
          <mesh position={[0, ch * 0.42, cd + 16]} geometry={panelGeometry(cw - 140, ch * 0.32, 2)} material={mats.blackGlass} />
          <mesh position={[0, ch * 0.7, cd + 40]} geometry={panelGeometry(cw - 120, 14, 14)} material={mats.steel} />
          {/* Drawer at the bottom */}
          <mesh position={[0, 70, cd + 12]} geometry={panelGeometry(cw - 40, 90, 4)} material={mats.appliance} />
          {/* Burners and grates on top */}
          <mesh position={[0, top + 2, cd / 2 + 10]} geometry={panelGeometry(cw - 20, 4, cd - 40)} material={mats.blackGlass} />
          {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
            <group key={`${sx}${sz}`} position={[sx * cw * 0.23, top + 8, cd / 2 + 10 + sz * cd * 0.22]}>
              <mesh material={mats.blackGlass}><cylinderGeometry args={[42, 46, 10, 20]} /></mesh>
              <mesh position={[0, 10, 0]} geometry={panelGeometry(150, 8, 10)} material={mats.blackGlass} />
              <mesh position={[0, 10, 0]} geometry={panelGeometry(10, 8, 150)} material={mats.blackGlass} />
            </group>
          ))}
        </group>
      );
    }
    case 'fridge': {
      const fw = Math.min(W - 40, 30 * I);
      const fh = (b.applianceTop ?? Math.min(68, config.wall.bottom + config.wall.height - 2)) * I - 20;
      const fd = Math.min(D + 2 * I, 28 * I);
      return (
        <group position={[0, -config.base.legs * I, 0]}>
          <mesh position={[0, fh / 2 + 20, fd / 2 + 20]} geometry={panelGeometry(fw, fh, fd)} material={mats.appliance} castShadow receiveShadow />
          <mesh position={[0, fh * 0.68, fd + 21]} geometry={panelGeometry(fw - 6, 4, 2)} material={mats.blackGlass} />
          {[0.82, 0.4].map((f) => (
            <mesh key={f} position={[fw / 2 - 60, fh * f, fd + 45]} geometry={panelGeometry(14, 260, 16)} material={mats.steel} />
          ))}
        </group>
      );
    }
    case 'dishwasher':
      return (
        <group>
          <mesh position={[0, H / 2, D - 10]} geometry={panelGeometry(W - GAP, H - GAP, 20)} material={mats.appliance} castShadow />
          <mesh position={[0, H - 60, D + 2]} geometry={panelGeometry(W - 40, 50, 4)} material={mats.blackGlass} />
        </group>
      );
    case 'chimney': {
      const hoodD = Math.min(20 * I, Math.max(D, 18 * I));
      return (
        <group>
          <mesh position={[0, 60, hoodD / 2]} geometry={panelGeometry(Math.min(W - 20, 36 * I), 120, hoodD)} material={mats.blackGlass} castShadow />
          <mesh position={[0, 120 + (H + config.loft.height * I) / 2, 140]} geometry={panelGeometry(Math.min(W * 0.35, 280), H + config.loft.height * I, 260)} material={mats.steel} castShadow />
          <mesh position={[0, 1, hoodD / 2]} geometry={panelGeometry(Math.min(W - 60, 34 * I), 2, hoodD - 40)} material={mats.led} />
        </group>
      );
    }
    case 'tv': {
      // Laminated back panel with a wall-mounted TV (16:9) in the middle.
      const panel = mats.forLaminate(config.wallMaterialId).external;
      const tw = Math.min(W - 80, 55 * I);
      const th = (tw * 9) / 16;
      const ty = Math.min(H - th / 2 - 60, Math.max(th / 2 + 60, H * 0.45));
      return (
        <group>
          <mesh position={[0, H / 2, 9]} geometry={panelGeometry(W - 4, H, 18)} material={panel} receiveShadow castShadow />
          {[0.18, 0.5, 0.82].map((f) => (
            <mesh key={f} position={[-W / 2 + W * f, H / 2, 19]} geometry={panelGeometry(4, H - 10, 2)} material={mats.shared.internal} />
          ))}
          <mesh position={[0, ty, 40]} geometry={panelGeometry(tw, th, 26)} material={tvBody} castShadow />
          <mesh position={[0, ty, 54]} geometry={panelGeometry(tw - 14, th - 14, 2)} material={tvScreen} />
        </group>
      );
    }
    case 'washer': {
      // Front-loading washing machine standing on the floor.
      const ww = Math.min(W - 30, 24 * I);
      const wh = Math.min(34 * I, (config.base.legs + config.base.height) * I - 10);
      const wd = Math.min(D - 20, 22 * I);
      return (
        <group position={[0, -config.base.legs * I, 0]}>
          <mesh position={[0, wh / 2, wd / 2 + 10]} geometry={panelGeometry(ww, wh, wd)} material={washerBody} castShadow receiveShadow />
          <mesh position={[0, wh * 0.48, wd + 14]} rotation-x={Math.PI / 2} material={mats.steel}>
            <torusGeometry args={[ww * 0.3, 14, 12, 40]} />
          </mesh>
          <mesh position={[0, wh * 0.48, wd + 12]} rotation-x={Math.PI / 2} material={mats.blackGlass}>
            <cylinderGeometry args={[ww * 0.27, ww * 0.27, 6, 40]} />
          </mesh>
          <mesh position={[0, wh - 50, wd + 12]} geometry={panelGeometry(ww - 30, 60, 4)} material={mats.appliance} />
        </group>
      );
    }
    case 'window':
      return (
        <group>
          <mesh position={[0, H / 2, 2]} geometry={panelGeometry(W - 60, H - 60, 2)} material={mats.window} />
          <mesh position={[0, H / 2, 10]} geometry={panelGeometry(W - 60, 30, 20)} material={mats.appliance} />
          <mesh position={[0, H / 2, 10]} geometry={panelGeometry(30, H - 60, 20)} material={mats.appliance} />
        </group>
      );
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Counter tops, sink, hob                                             */
/* ------------------------------------------------------------------ */

function CounterTops({ config, layout, mats }: { config: KitchenConfig; layout: KitchenLayout; mats: KitchenMaterials }) {
  const items: ReactNode[] = [];
  const n = wallCount(config.shape);
  const ct = config.base.counter * I;
  for (let w = 0; w < n; w++) {
    const run = layout.boxes.filter((b) => b.cab.wall === w && b.cab.tier === 'base');
    // Group neighbouring boxes that get a counter.
    let group: PlacedBox[] = [];
    const flush = () => {
      if (!group.length) return;
      const first = group[0];
      const len = group.reduce((a, b) => a + b.width, 0) * I;
      const D = (config.base.depth + 1) * I;
      // Walls B/C start right after wall A's counter overhang.
      const trimStart = w > 0 && config.shape !== 'parallel' && first.offset === 0 ? 1 * I : 0;
      // The run may go either way along the box's own x (a mirrored kitchen's wall A runs to the left).
      const dir = wallFrame(config, w).dir;
      const sgn = dir[0] * Math.cos(first.rotationY) - dir[1] * Math.sin(first.rotationY) < 0 ? -1 : 1;
      const cx = sgn * (len / 2 - (first.width * I) / 2 + trimStart / 2);
      const top = (first.height) * I;
      items.push(
        <group key={`ct-${w}-${first.cab.id}`} position={[first.position[0] * I, first.position[1] * I, first.position[2] * I]} rotation-y={first.rotationY}>
          <mesh position={[cx, top + ct / 2, D / 2]} geometry={panelGeometry(len - trimStart, ct, D)} material={mats.counter} castShadow receiveShadow />
          {/* Skirting / backsplash strip */}
          <mesh position={[cx, top + ct + 40, 6]} geometry={panelGeometry(len - trimStart, 80, 12)} material={mats.counter} />
        </group>,
      );
      group = [];
    };
    for (const b of run) {
      const gets = b.cab.type !== 'tall' && !(b.cab.type === 'gap' && (b.cab.gapUse === 'fridge' || b.cab.gapUse === 'space' || b.cab.gapUse === 'cooker'));
      if (gets) group.push(b);
      else flush();
    }
    flush();

    // Sink and hob on top of their boxes
    for (const b of run) {
      if (b.cab.type !== 'sink' && b.cab.type !== 'hob') continue;
      const top = b.height * I + ct;
      const D = b.depth * I;
      const W = b.width * I;
      items.push(
        <group key={`fx-${b.cab.id}`} position={[b.position[0] * I, b.position[1] * I, b.position[2] * I]} rotation-y={b.rotationY}>
          {b.cab.type === 'sink' ? (
            <group position={[0, top, D * 0.55]}>
              <mesh position={[0, 1, 0]} geometry={panelGeometry(Math.min(W - 120, 24 * I), 3, Math.min(D - 150, 18 * I))} material={mats.steel} />
              <mesh position={[0, -100, 0]} geometry={panelGeometry(Math.min(W - 180, 22 * I), 200, Math.min(D - 210, 16 * I))} material={mats.blackGlass} />
              <group position={[0, 0, -Math.min(D - 150, 18 * I) / 2 - 40]}>
                <mesh position={[0, 160, 0]} material={mats.steel}>
                  <cylinderGeometry args={[14, 18, 320, 16]} />
                </mesh>
                <mesh position={[0, 320, 90]} rotation-x={Math.PI / 2} material={mats.steel}>
                  <cylinderGeometry args={[10, 10, 180, 12]} />
                </mesh>
              </group>
            </group>
          ) : (
            <group position={[0, top + 3, D * 0.5]}>
              <mesh geometry={panelGeometry(Math.min(W - 60, 30 * I), 6, Math.min(D - 120, 20 * I))} material={mats.blackGlass} />
              {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
                <mesh key={i} position={[sx * Math.min(W - 60, 30 * I) * 0.24, 6, sz * Math.min(D - 120, 20 * I) * 0.22]} rotation-x={-Math.PI / 2}>
                  <torusGeometry args={[i % 2 ? 55 : 75, 6, 8, 32]} />
                  <meshStandardMaterial color="#2a2a2c" roughness={0.5} metalness={0.6} />
                </mesh>
              ))}
            </group>
          )}
        </group>,
      );
    }
  }
  return <>{items}</>;
}

/* ------------------------------------------------------------------ */
/* Room: three walls, ceiling, window, floor, wall tiles               */
/* ------------------------------------------------------------------ */

function Room({ config, layout, evening, sketch }: { config: KitchenConfig; layout: KitchenLayout; evening: boolean; sketch: boolean }) {
  const unit = useDimUnit();
  const tileMat = useMemo(() => {
    const t = subwayTileTexture().clone();
    t.needsUpdate = true;
    return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.18, clearcoat: 0.5 });
  }, []);
  const room = useMemo(() => roomWalls(config), [config]);
  const n = wallCount(config.shape);
  const splashH = (config.wall.bottom - layout.counterTop) * I;
  // A window on the first plain side wall (C, then B).
  // A window on the first plain side wall (C, then B), unless the designer marked the real windows.
  const markedWindow = (config.marks ?? []).some((m) => m.kind === 'window');
  const windowWall = markedWindow ? undefined : [2, 1].find((i) => room[i] && !room[i].units);

  const walls: ReactNode[] = [];
  for (let w = 0; w < n; w++) {
    const f = wallFrame(config, w);
    const len = config.walls[w] * I;
    const along = len / 2;
    const pos: [number, number, number] = [f.origin[0] * I + f.dir[0] * along, 0, f.origin[1] * I + f.dir[1] * along];
    const tileT = (tileMat.map as THREE.Texture).clone();
    tileT.needsUpdate = true;
    tileT.repeat.set(len / (24 * I), Math.max(0.2, splashH / (12 * I)));
    const wallTileMat = tileMat.clone();
    wallTileMat.map = tileT;
    walls.push(
      <group key={w} position={pos} rotation-y={f.rotationY}>
        {splashH > 0 && (KIND_INFO[config.kind] ?? KIND_INFO.kitchen).counter && !sketch && (
          <mesh position={[0, layout.counterTop * I + splashH / 2, 1]} receiveShadow material={wallTileMat}>
            <planeGeometry args={[len, splashH]} />
          </mesh>
        )}
        <Html position={[0, 20, (config.base.depth + 14) * I]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="dim-label dim-label-wall">{`${WALL_NAMES[w]} · ${lengthLabel(config.walls[w], unit)}`}</div>
        </Html>
      </group>,
    );
  }

  return (
    <>
      <RoomShell walls={room} ceiling={kitchenCeiling(config) + coveRecess(config.lights)} windowWall={windowWall} floor="tile" evening={evening} sketch={sketch} />
      <group name="WALL_TILES">{walls}</group>
      <WallMarks config={config} />
      {config.room && (
        <Html position={[(room[0].length * I) / 2, 10, (Math.max(...room.slice(1).map((w) => w.length)) + 6) * I]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="dim-label dim-label-wall">{`Room ${lengthLabel(config.room.length, unit)} x ${lengthLabel(config.room.width, unit)}`}</div>
        </Html>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Doors, windows, switchboards, gas and water points on the walls     */
/* ------------------------------------------------------------------ */

const markMats = {
  frame: new THREE.MeshStandardMaterial({ name: 'MARK_frame', color: '#efe9df', roughness: 0.5 }),
  leaf: new THREE.MeshStandardMaterial({ name: 'MARK_door', color: '#8a6a4a', roughness: 0.55 }),
  glass: new THREE.MeshStandardMaterial({ name: 'MARK_glass', color: '#cfe3f1', emissive: '#e3f0f9', emissiveIntensity: 0.7, roughness: 0.05, metalness: 0.2 }),
  plate: new THREE.MeshStandardMaterial({ name: 'MARK_switch', color: '#fbfbf9', roughness: 0.35 }),
  key: new THREE.MeshStandardMaterial({ name: 'MARK_switch_key', color: '#3a3f46', roughness: 0.5 }),
  gas: new THREE.MeshStandardMaterial({ name: 'MARK_gas', color: '#e0b400', roughness: 0.4, metalness: 0.3 }),
  chrome: new THREE.MeshStandardMaterial({ name: 'MARK_tap', color: '#d9dde2', roughness: 0.15, metalness: 0.9 }),
};

function WallMarks({ config }: { config: KitchenConfig }) {
  const marks = config.marks ?? [];
  if (!marks.length) return null;
  return (
    <group name="WALL_MARKS">
      {marks.map((m) => {
        if (config.shape === 'parallel' && m.side !== 'back') return null;
        const p = markPlacement(config, m);
        const w = m.width * I;
        const h = m.height * I;
        const y = (m.bottom + m.height / 2) * I;
        const t = 2.5 * I;
        let body: ReactNode = null;
        if (m.kind === 'door' || m.kind === 'window') {
          const bar = (k: string, x: number, yy: number, bw: number, bh: number) => (
            <mesh key={k} position={[x, yy, 12]} material={markMats.frame} castShadow>
              <boxGeometry args={[bw, bh, 24]} />
            </mesh>
          );
          body = (
            <>
              {bar('l', -w / 2 - t / 2, y, t, h + (m.kind === 'window' ? 2 * t : t))}
              {bar('r', w / 2 + t / 2, y, t, h + (m.kind === 'window' ? 2 * t : t))}
              {bar('t', 0, y + h / 2 + t / 2, w + 2 * t, t)}
              {m.kind === 'window' && bar('b', 0, y - h / 2 - t / 2, w + 2 * t, t)}
              <mesh position={[0, y, 3]} material={m.kind === 'door' ? markMats.leaf : markMats.glass}>
                <boxGeometry args={[w, h, 6]} />
              </mesh>
            </>
          );
        } else if (m.kind === 'switch') {
          body = (
            <>
              <mesh position={[0, y, 5]} material={markMats.plate} castShadow>
                <boxGeometry args={[w, h, 10]} />
              </mesh>
              {Array.from({ length: Math.max(1, Math.min(8, Math.round(m.width / 1.6))) }).map((_, i, all) => (
                <mesh key={i} position={[-w / 2 + ((i + 0.5) * w) / all.length, y + h * 0.12, 11]} material={markMats.key}>
                  <boxGeometry args={[Math.min(24, (w / all.length) * 0.55), h * 0.35, 3]} />
                </mesh>
              ))}
            </>
          );
        } else if (m.kind === 'gas') {
          body = (
            <>
              <mesh position={[0, y, 30]} material={markMats.gas}>
                <cylinderGeometry args={[9, 9, h, 16]} />
              </mesh>
              <mesh position={[0, y, 15]} rotation-x={Math.PI / 2} material={markMats.gas}>
                <cylinderGeometry args={[9, 9, 30, 16]} />
              </mesh>
              <mesh position={[0, y + h / 2, 30]} material={markMats.key}>
                <boxGeometry args={[40, 12, 14]} />
              </mesh>
            </>
          );
        } else {
          body = (
            <>
              <mesh position={[0, y, 25]} rotation-x={Math.PI / 2} material={markMats.chrome}>
                <cylinderGeometry args={[10, 10, 50, 16]} />
              </mesh>
              <mesh position={[0, y, 4]} rotation-x={Math.PI / 2} material={markMats.chrome}>
                <cylinderGeometry args={[25, 25, 8, 24]} />
              </mesh>
            </>
          );
        }
        return (
          <group key={m.id} position={[p.x * I, 0, p.z * I]} rotation-y={p.rotationY}>
            {body}
          </group>
        );
      })}
    </group>
  );
}
