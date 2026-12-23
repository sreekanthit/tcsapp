/**
 * Everything inside the 3D canvas: lighting, camera, the wardrobe model and
 * the dimension lines. Reads its data from Redux.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { designerActions } from '../features/wardrobe/designerSlice';
import { useSlotMaterials } from './materials/useSlotMaterials';
import { ParametricWardrobe } from './models/ParametricWardrobe';
import { GlbWardrobe } from './models/GlbWardrobe';
import { DimensionLines } from './models/DimensionLines';
import { StudioFloor, STUDIO_BG } from './lighting/StudioFloor';
import { StudioLighting } from './lighting/StudioLighting';
import { CameraRig } from './controls/CameraRig';
import { registerViewerApi } from './controls/viewerApi';
import { SketchOutlines } from './lighting/SketchOutlines';
import { getModel } from '../features/wardrobe/models';
import { computeLayout } from '../features/wardrobe/layout';
import { wardrobePlacement, wardrobeRoomSize, wardrobeRoomWalls } from '../features/wardrobe/room';
import { useDragOnPlane } from './controls/useDragOnPlane';
import { coveRecess, RoomLights, type GeoBox, type RoomGeo } from './models/RoomLights';
import { RoomShell } from './models/RoomShell';
import type { WardrobeConfig } from '../types';

const MM = 25.4;

/** The room around the wardrobe, as the lights see it (inches). */
function wardrobeRoomGeo(cfg: WardrobeConfig): RoomGeo {
  const r = wardrobeRoomSize(cfg);
  const { x } = wardrobePlacement(cfg);
  const w = cfg.width / MM;
  const d = cfg.depth / MM;
  const walls = wardrobeRoomWalls(cfg).map((wall, i) => ({ ...wall, run: i === 0 ? { start: (r.width - w) / 2 + x, len: w, cornerAtStart: false } : undefined }));
  const body: GeoBox = { key: 'wardrobe', position: [x, 0, r.back], rotationY: 0, width: w, height: cfg.height / MM, depth: d, bottom: 0, wall: 0 };
  const carcass = (cfg.depth - (cfg.shutterType === 'sliding' ? 70 : 22)) / MM;
  // One shelf profile inside each box, at the top (drawn 1 board below the box top).
  const bays: GeoBox[] = computeLayout(cfg).bays.map((b) => ({
    key: `bay-${b.index}`,
    position: [((b.x0 + b.x1) / 2) / MM + x, b.y0 / MM, r.back],
    rotationY: 0,
    width: (b.x1 - b.x0 + 36) / MM,
    height: (b.y1 - b.y0 + 18) / MM,
    depth: carcass,
    bottom: b.y0 / MM,
    wall: 0,
  }));
  const out = d + 20;
  return { walls, ceiling: r.ceiling, out, poolY: 0.3, poolOut: out, pendantOut: out, pendantDrop: r.ceiling - 36, boxes: [body], underBoxes: [], profileBoxes: bays, splash: 0, counterDepth: 0 };
}

interface Props {
  /** Hide dimension lines / selection (presentation & quotation screenshots). */
  clean?: boolean;
  interactive?: boolean;
  /** Doors and drawers open with a click. Only in the customer presentation. */
  openable?: boolean;
}

export function WardrobeScene({ clean = false, interactive = true, openable = false }: Props) {
  const dispatch = useAppDispatch();
  const d = useAppSelector((s) => s.designer);
  const materials = useAppSelector((s) => s.materials.items);
  const { config } = d;
  const sketch = useAppSelector((s) => s.view.sketch);
  const lightsOn = useAppSelector((s) => s.view.lightsOn);
  const evening = lightsOn && !!config.lights?.length;
  const dark = useAppSelector((st) => st.view.dark) && !sketch;
  const bg = sketch ? '#f4f4f2' : dark ? STUDIO_BG : evening ? '#cdc6bb' : '#e7e2da';
  const geo = useMemo(() => wardrobeRoomGeo(config), [config]);
  const roomWalls = useMemo(() => wardrobeRoomWalls(config), [config]);

  const ext = materials.find((m) => m.id === config.externalMaterialId);
  const int = materials.find((m) => m.id === config.internalMaterialId);
  const hdl = materials.find((m) => m.id === config.handleFinishId);
  const mats = useSlotMaterials(ext, int, hdl);

  const root = useRef<THREE.Group>(null);
  const bgRef = useRef(bg);
  bgRef.current = bg;
  const { gl, scene, camera, invalidate } = useThree();

  // Register screenshot + export helpers for the toolbar / quotation.
  useEffect(() => {
    registerViewerApi({
      screenshot: (opts = {}) => {
        // Render a fresh frame then read the canvas immediately.
        gl.render(scene, camera);
        const src = gl.domElement;
        const width = opts.width ?? src.width;
        const scale = width / src.width;
        const out = document.createElement('canvas');
        out.width = Math.round(src.width * scale);
        out.height = Math.round(src.height * scale);
        const ctx = out.getContext('2d')!;
        ctx.fillStyle = bgRef.current;
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(src, 0, 0, out.width, out.height);
        return out.toDataURL(opts.type ?? 'image/jpeg', opts.quality ?? 0.9);
      },
      getModelRoot: () => root.current,
    });
  }, [gl, scene, camera]);

  // Re-render when anything visible changes (canvas renders on demand).
  useEffect(() => invalidate(), [config, d.emptyRoom, d.doorsOpen, d.drawersOpen, d.openParts, sketch, evening, invalidate]);

  const glbUrl = d.customGlbUrl ?? getModel(config.modelId).glbUrl ?? null;

  // Where the wardrobe stands on the back wall (inches from the middle of the wall).
  const placeX = wardrobePlacement(config).x;
  const empty = d.emptyRoom;

  // Drag the wardrobe along the wall; drag the selected box to move it among the boxes.
  const drag = useDragOnPlane();
  const live = useRef({ config, selected: d.selectedSectionId });
  live.current = { config, selected: d.selectedSectionId };
  const onPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (!interactive || clean || glbUrl) return;
      e.stopPropagation();
      const cfg = live.current.config;
      const x0 = wardrobePlacement(cfg).x;
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -cfg.depth / 2000);
      const bays = computeLayout(cfg).bays;
      const localX = (p: THREE.Vector3) => p.x * 1000 - x0 * MM;
      const bayAt = (lx: number) => {
        let best = 0;
        let dist = Infinity;
        bays.forEach((b, i) => {
          const dd = lx < b.x0 ? b.x0 - lx : lx > b.x1 ? lx - b.x1 : 0;
          if (dd < dist) {
            dist = dd;
            best = i;
          }
        });
        return bays[best]?.index ?? 0;
      };
      const grabbed = cfg.sections[bayAt(localX(e.point))];
      let first = true;
      if (grabbed && grabbed.id === live.current.selected && cfg.sections.length > 1) {
        // Move this box to where the pointer is.
        drag(e, plane, {
          move: (p) => {
            const cur = live.current.config;
            const to = bayAt(localX(p));
            const from = cur.sections.findIndex((sec) => sec.id === grabbed.id);
            if (to === from) return;
            dispatch(designerActions.moveSectionTo({ id: grabbed.id, index: to, snapshot: first }));
            first = false;
          },
        });
      } else {
        drag(e, plane, {
          move: (p, start) => {
            dispatch(designerActions.moveWardrobe({ x: x0 + ((p.x - start.x) * 1000) / MM, snapshot: first }));
            first = false;
          },
        });
      }
    },
    [interactive, clean, glbUrl, drag, dispatch],
  );

  // Scene units are metres; the wardrobe is described in mm → scale 0.001.
  const W = config.width / 1000;
  const H = config.height / 1000;
  const D = config.depth / 1000;

  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 9, 22]} />
      {dark && <StudioFloor />}
      <StudioLighting width={W} height={H} depth={D} bare evening={evening} sketch={sketch} />
      <CameraRig view={d.view} viewNonce={d.viewNonce} autoRotate={d.autoRotate} width={W} height={H} depth={D} room roomZoom={1.45} />

      <group ref={root} scale={0.001}>
        <RoomShell walls={roomWalls} ceiling={geo.ceiling + coveRecess(config.lights)} windowWall={2} floor="wood" evening={evening} sketch={sketch} />
        {!empty && <RoomLights lights={config.lights} geo={geo} on={evening} />}
        {empty ? null : glbUrl ? (
          <Suspense fallback={<Loading text="Loading 3D model…" />}>
            <GlbWardrobe url={glbUrl} mats={mats} doorsOpen={d.doorsOpen} targetHeight={config.height} />
          </Suspense>
        ) : (
          <group
            position={[placeX * MM, 0, 0]}
            onPointerDown={onPointerDown}
            onPointerOver={interactive && !clean ? () => { document.body.style.cursor = 'grab'; } : undefined}
            onPointerOut={interactive && !clean ? () => { document.body.style.cursor = ''; } : undefined}
          >
          <ParametricWardrobe
            config={config}
            mats={mats}
            doorsOpen={d.doorsOpen}
            drawersOpen={d.drawersOpen}
            selectedSectionId={clean ? null : d.selectedSectionId}
            onSelectSection={interactive && !clean ? (id) => dispatch(designerActions.selectSection(id)) : undefined}
            openParts={d.openParts}
            onTogglePart={openable ? (key) => dispatch(designerActions.togglePart(key)) : undefined}
          />
          {!clean && d.showDimensions && <DimensionLines width={config.width} height={config.height} depth={config.depth} />}
          </group>
        )}
      </group>
      <SketchOutlines root={root} enabled={sketch} deps={[config, glbUrl, d.selectedSectionId, d.showDimensions, evening, d.emptyRoom]} />
    </>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <Html center>
      <div className="viewer-loading">{text}</div>
    </Html>
  );
}
