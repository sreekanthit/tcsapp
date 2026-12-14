/**
 * The 3D wardrobe, built from the configuration (parametric model).
 *
 * Every board, shelf, drawer, rod and shutter comes from computeLayout(),
 * so any change to dimensions or sections re-builds the shape instantly.
 * Materials are NOT recreated here – meshes only reference the shared slot
 * materials, which is why laminate changes are instant.
 *
 * Every mesh is named with a slot prefix (EXT_, INT_, HDL_). The same names
 * are used for real Blender GLB models (see GlbWardrobe.tsx) and for the
 * "Download GLB" export, so both paths stay compatible.
 */
import { useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import type { WardrobeConfig } from '../../types';
import { computeLayout } from '../../features/wardrobe/layout';
import type { SlotMaterials } from '../materials/useSlotMaterials';
import { panelGeometry } from './geometry';
import { HandleSizeContext, ShutterMesh } from './ShutterMesh';
import { AnimatedDrawer, AnimatedShutter } from '../animations/AnimatedShutter';

interface Props {
  config: WardrobeConfig;
  mats: SlotMaterials;
  doorsOpen: boolean;
  drawersOpen: boolean;
  selectedSectionId: string | null;
  onSelectSection?: (id: string) => void;
  /** Shutters and drawers opened one by one with a click. */
  openParts?: string[];
  onTogglePart?: (key: string) => void;
}

const PREFIX = { external: 'EXT', internal: 'INT', handle: 'HDL' } as const;

export function ParametricWardrobe({ config, mats, doorsOpen, drawersOpen, selectedSectionId, onSelectSection, openParts = [], onTogglePart }: Props) {
  const layout = useMemo(() => computeLayout(config), [config]);
  const selectedIndex = config.sections.findIndex((s) => s.id === selectedSectionId);
  // A click on a shutter swings it open (hinged) or slides it (sliding); a click on a drawer pulls it out.
  const part = (key: string, sectionIndex: number) =>
    onTogglePart
      ? {
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            onTogglePart(key);
            const sec = config.sections[sectionIndex];
            if (sec) onSelectSection?.(sec.id);
          },
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          },
          onPointerOut: () => (document.body.style.cursor = 'auto'),
        }
      : {};
  const bayOf = (x: number) => Math.max(0, layout.bays.findIndex((b) => x >= b.x0 && x <= b.x1));

  return (
    <group name="WARDROBE">
      {/* ---------- Carcass boards, shelves, rods ---------- */}
      {layout.parts.map((p) => {
        if (p.kind === 'drawer') return null;
        const mat = mats[p.slot];
        if (p.kind === 'rod' && p.key.startsWith('rod-')) {
          // Round hanging rod
          return (
            <mesh key={p.key} name={`HDL_${p.key}`} position={p.center} rotation={[0, 0, Math.PI / 2]} material={mat} castShadow>
              <cylinderGeometry args={[12, 12, p.size[0], 20]} />
            </mesh>
          );
        }
        return (
          <mesh
            key={p.key}
            name={`${PREFIX[p.slot]}_${p.key}`}
            position={p.center}
            geometry={panelGeometry(p.size[0], p.size[1], p.size[2])}
            material={mat}
            castShadow
            receiveShadow
          />
        );
      })}

      {/* ---------- Drawers (slide out when "drawers open") ---------- */}
      {layout.parts
        .filter((p) => p.kind === 'drawer')
        .map((p) => {
          const [w, h, d] = p.size;
          return (
            <group key={p.key} {...part(p.key, bayOf(p.center[0]))}>
            <AnimatedDrawer position={p.center} travel={d * 0.55} open={drawersOpen || openParts.includes(p.key)}>
              {/* Drawer front */}
              <mesh name={`INT_${p.key}_front`} position={[0, 0, d / 2 - 9]} geometry={panelGeometry(w, h, 18)} material={mats.internal} castShadow receiveShadow />
              {/* Drawer box sides and bottom */}
              <mesh name={`INT_${p.key}_l`} position={[-w / 2 + 20, -h / 2 + (h - 40) / 2 + 10, 0]} geometry={panelGeometry(12, h - 40, d - 20)} material={mats.internal} />
              <mesh name={`INT_${p.key}_r`} position={[w / 2 - 20, -h / 2 + (h - 40) / 2 + 10, 0]} geometry={panelGeometry(12, h - 40, d - 20)} material={mats.internal} />
              <mesh name={`INT_${p.key}_b`} position={[0, -h / 2 + 12, 0]} geometry={panelGeometry(w - 40, 8, d - 20)} material={mats.internal} receiveShadow />
              {/* Finger-pull slot */}
              <mesh position={[0, h / 2 - 25, d / 2 + 0.5]} geometry={panelGeometry(Math.min(220, w * 0.4), 14, 1)} material={mats.handle} />
            </AnimatedDrawer>
            </group>
          );
        })}

      {/* ---------- Shutters (doors) ---------- */}
      <HandleSizeContext.Provider value={config.handleLength}>
      {layout.shutters.map((s) => {
        const type = s.isLoft ? 'hinged' : config.shutterType;
        const [w, h, t] = s.size;
        // Handle on the free edge, at a comfortable height (~1050 mm from floor).
        const handleEdge = type === 'sliding' ? (s.track === 0 ? 'right' : 'left') : s.hingeSide === 'left' ? 'right' : 'left';
        const handleY = Math.min(h / 2 - 150, Math.max(-h / 2 + 150, 1050 - s.center[1]));
        return (
          <group key={s.key} {...part(s.key, s.sectionIndex >= 0 ? s.sectionIndex : bayOf(s.center[0]))}>
            <AnimatedShutter shutter={s} type={type} open={doorsOpen || openParts.includes(s.key)} slide={!doorsOpen && openParts.includes(s.key) ? s.pushBy : undefined}>
              <group name={`EXT_${s.key}`}>
                <ShutterMesh w={w} h={h} t={t} style={config.shutterStyle} handle={config.handleType} handleEdge={handleEdge} isLoft={s.isLoft} handleY={handleY} mats={mats} />
              </group>
            </AnimatedShutter>
          </group>
        );
      })}
      </HandleSizeContext.Provider>

      {/* ---------- Clickable bay hit-boxes + selection highlight ---------- */}
      {layout.bays.map((b) => {
        const sec = config.sections[b.index];
        const w = b.x1 - b.x0;
        const h = b.y1 - b.y0;
        const selected = b.index === selectedIndex;
        return (
          <mesh
            key={`hit-${sec.id}`}
            name={`HIT_${sec.id}`}
            position={[(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0]}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 6) return;
              onSelectSection?.(sec.id);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = onSelectSection ? 'pointer' : 'auto';
            }}
            onPointerOut={() => (document.body.style.cursor = 'auto')}
          >
            <boxGeometry args={[w, h, config.depth * 0.6]} />
            <meshBasicMaterial color="#c8a96a" transparent opacity={selected && doorsOpen ? 0.12 : 0} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

