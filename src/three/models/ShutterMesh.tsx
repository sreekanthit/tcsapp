/**
 * Draws ONE shutter (door) face in its own local space (centred at 0,0,0),
 * including its style (flat / grooved / framed / glass) and its handle.
 * The animation (opening) is handled by the parent – see AnimatedShutter.
 */
import { createContext, memo, useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { HandleType, ShutterStyle } from '../../types';
import { handleSize } from '../../features/handles';

/** Handle size (mm, 0 = full height) for every door below; set by the kitchen and wardrobe models. */
export const HandleSizeContext = createContext<number | undefined>(undefined);
import type { SlotMaterials } from '../materials/useSlotMaterials';
import { panelGeometry } from './geometry';

interface Props {
  w: number;
  h: number;
  t: number;
  style: ShutterStyle;
  handle: HandleType;
  /** Which vertical edge the handle goes on: the edge away from the hinge. */
  handleEdge: 'left' | 'right';
  /** Loft doors get the handle at the bottom edge. */
  isLoft: boolean;
  /** y (local, mm) where the handle centre should sit. */
  handleY: number;
  mats: SlotMaterials;
  /** Horizontal handle at the TOP edge instead of the bottom (kitchen base units, drawers). */
  handleTop?: boolean;
}

function ShutterMeshImpl({ w, h, t, style, handle, handleEdge, isLoft, handleY, mats, handleTop = false }: Props) {
  const savedSize = useContext(HandleSizeContext);
  const size = handleSize(handle, savedSize);
  const ext = mats.external;
  const edgeX = (handleEdge === 'right' ? 1 : -1) * (w / 2 - 45);
  const front = t / 2;

  return (
    <group>
      {/* ---------- Door body by style ---------- */}
      {style === 'flat' && <mesh name="EXT_panel" geometry={panelGeometry(w, h, t)} material={ext} castShadow receiveShadow />}

      {style === 'grooved' && (
        <group>
          <mesh name="EXT_panel" geometry={panelGeometry(w, h, t)} material={ext} castShadow receiveShadow />
          {/* Horizontal V-grooves every ~300 mm */}
          {Array.from({ length: Math.max(0, Math.floor(h / 300) - 1) }).map((_, i, arr) => {
            const y = -h / 2 + (h / (arr.length + 1)) * (i + 1);
            return <mesh key={i} name="GRV_groove" position={[0, y, front + 0.2]} geometry={panelGeometry(w - 2, 4, 1)} material={mats.groove} />;
          })}
        </group>
      )}

      {(style === 'framed' || style === 'glass') && (
        <group>
          {/* Frame: 4 rails. Glass doors use a slim aluminium frame (handle finish). */}
          {(() => {
            const f = style === 'glass' ? 30 : 70;
            const m = style === 'glass' ? mats.handle : ext;
            return (
              <>
                <mesh name={style === 'glass' ? 'HDL_frame' : 'EXT_frame'} position={[-w / 2 + f / 2, 0, 0]} geometry={panelGeometry(f, h, t)} material={m} castShadow />
                <mesh name={style === 'glass' ? 'HDL_frame' : 'EXT_frame'} position={[w / 2 - f / 2, 0, 0]} geometry={panelGeometry(f, h, t)} material={m} castShadow />
                <mesh name={style === 'glass' ? 'HDL_frame' : 'EXT_frame'} position={[0, h / 2 - f / 2, 0]} geometry={panelGeometry(w - 2 * f, f, t)} material={m} castShadow />
                <mesh name={style === 'glass' ? 'HDL_frame' : 'EXT_frame'} position={[0, -h / 2 + f / 2, 0]} geometry={panelGeometry(w - 2 * f, f, t)} material={m} castShadow />
                {style === 'framed' ? (
                  // Recessed centre panel
                  <mesh name="EXT_inset" position={[0, 0, -4]} geometry={panelGeometry(w - 2 * f, h - 2 * f, t - 8)} material={ext} receiveShadow castShadow />
                ) : (
                  <mesh name="GLS_glass" position={[0, 0, 0]} geometry={panelGeometry(w - 2 * f, h - 2 * f, 5)} material={mats.glass} />
                )}
              </>
            );
          })()}
        </group>
      )}

      {/* ---------- Handle ---------- */}
      <group name="HDL_handle">
        <Handle type={handle} x={isLoft ? 0 : edgeX} y={isLoft ? (handleTop ? h / 2 - Math.min(50, h / 4) : -h / 2 + Math.min(50, h / 4)) : handleY} z={front} h={h} w={w} horizontal={isLoft} top={handleTop} mats={mats} size={size} />
      </group>
    </group>
  );
}

interface HandleProps {
  type: HandleType;
  x: number;
  y: number;
  z: number;
  h: number;
  w: number;
  horizontal: boolean;
  top?: boolean;
  mats: SlotMaterials;
  /** Handle size in mm, 0 = full height (from HANDLE_INFO). */
  size: number;
}

/** Handle geometry for every handle type. */
function Handle({ type, x, y, z, h, w, horizontal, top = false, mats, size }: HandleProps) {
  const rot: [number, number, number] = horizontal ? [0, 0, Math.PI / 2] : [0, 0, 0];
  const room = (horizontal ? w : h) - 80;
  const fit = (want: number) => Math.max(60, Math.min(room, want));
  // Keep a long vertical handle on the door.
  const at = (len: number) => (horizontal ? y : Math.max(-(h / 2 - len / 2 - 40), Math.min(h / 2 - len / 2 - 40, y)));
  switch (type) {
    case 'bar': {
      const len = fit(size || 224);
      return (
        <group position={[x, at(len), z]} rotation={rot}>
          <mesh position={[0, 0, 28]} castShadow material={mats.handle}>
            <cylinderGeometry args={[7, 7, len, 20]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, (s * len) / 2.6, 14]} rotation={[Math.PI / 2, 0, 0]} material={mats.handle}>
              <cylinderGeometry args={[5, 5, 28, 12]} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'knob':
      return (
        <group position={[x, y, z]}>
          <mesh position={[0, 0, 22]} castShadow material={mats.handle}>
            <sphereGeometry args={[16, 24, 16]} />
          </mesh>
          <mesh position={[0, 0, 9]} rotation={[Math.PI / 2, 0, 0]} material={mats.handle}>
            <cylinderGeometry args={[6, 8, 18, 12]} />
          </mesh>
        </group>
      );
    case 'profile': {
      // Long slim vertical profile – modern look.
      const len = fit(size === 0 ? room : size);
      return (
        <mesh position={[x, at(len), z + 8]} rotation={rot} geometry={panelGeometry(9, len, 16)} material={mats.handle} castShadow />
      );
    }
    case 'concealed': {
      // Flush pull routed into the shutter: a dark pocket with a slim metal rim, nothing sticks out.
      const len = fit(size || 200);
      return (
        <group position={[x, at(len), z]} rotation={rot}>
          {/* Metal insert, flush with the door face */}
          <SatinInsert len={len} source={mats.handle} />
          {/* The finger slot: a thin shadow line along the insert */}
          <mesh position={[-3, 0, 1.1]} geometry={panelGeometry(7, len - 14, 0.6)} material={mats.groove} />
        </group>
      );
    }
    case 'gola': {
      // Recessed finger-grip channel running the full edge.
      // Horizontal gola: a dark channel along the top (or bottom) edge with a slim aluminium lip.
      const len = horizontal ? w - 4 : h - 10;
      if (horizontal) {
        const edgeY = top ? h / 2 - 18 : -h / 2 + 18;
        return (
          <group position={[0, edgeY, z]}>
            <mesh geometry={panelGeometry(len, 34, 3)} material={mats.groove} />
            <mesh position={[0, top ? 15 : -15, 2]} geometry={panelGeometry(len, 4, 3)} material={mats.handle} />
          </group>
        );
      }
      return (
        <group position={[x + Math.sign(x) * 30, 0, z]} rotation={rot}>
          <mesh geometry={panelGeometry(22, len, 3)} material={mats.groove} />
          <mesh position={[8, 0, 1]} geometry={panelGeometry(4, len, 3)} material={mats.handle} />
        </group>
      );
    }
    case 'none':
    default:
      return null;
  }
}

export const ShutterMesh = memo(ShutterMeshImpl);

/**
 * The flat metal face of a concealed pull. A fully metallic flat face only mirrors
 * the room and reads as black, so it gets a satin version of the handle finish,
 * kept in step with the chosen finish on every frame it is drawn.
 */
function SatinInsert({ len, source }: { len: number; source: THREE.MeshPhysicalMaterial }) {
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ name: 'HDL_concealed' }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  const sync = () => {
    mat.color.copy(source.color);
    mat.metalness = Math.min(0.45, source.metalness);
    mat.roughness = Math.max(0.38, source.roughness);
  };
  return <mesh position={[0, 0, 0.5]} geometry={panelGeometry(24, len, 1)} material={mat} onBeforeRender={sync} />;
}
