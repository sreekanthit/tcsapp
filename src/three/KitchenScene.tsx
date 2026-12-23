/**
 * Everything inside the kitchen's 3D canvas: lighting, camera and the
 * parametric kitchen. Reads its data from Redux (the kitchen slice).
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { computeKitchenLayout, kitchenCeiling, runInfo, runStart, tierDepth, wallFrame, type PlacedBox } from '../features/kitchen/layout';
import { wallCount } from '../features/kitchen/models';
import { useDragOnPlane } from './controls/useDragOnPlane';
import { useKitchenMaterials } from './materials/useKitchenMaterials';
import { ParametricKitchen } from './models/ParametricKitchen';
import { StudioFloor, STUDIO_BG } from './lighting/StudioFloor';
import { StudioLighting } from './lighting/StudioLighting';
import { CameraRig } from './controls/CameraRig';
import { registerViewerApi } from './controls/viewerApi';
import { SketchOutlines } from './lighting/SketchOutlines';

const I = 25.4;

interface Props {
  /** Hide labels and selection (presentation and quotation screenshots). */
  clean?: boolean;
  interactive?: boolean;
  /** Doors and drawers open with a click. Only in the customer presentation. */
  openable?: boolean;
}

export function KitchenScene({ clean = false, interactive = true, openable = false }: Props) {
  const dispatch = useAppDispatch();
  const k = useAppSelector((s) => s.kitchen);
  const catalogue = useAppSelector((s) => s.materials.items);
  const { config } = k;
  const look = useAppSelector((s) => s.view);
  const hasLights = !!config.lights?.length;
  const evening = look.lightsOn && hasLights;
  const dark = look.dark && !look.sketch;
  const bg = look.sketch ? '#f4f4f2' : dark ? STUDIO_BG : evening ? '#cdc6bb' : '#e7e2da';
  const mats = useKitchenMaterials(config, catalogue);
  const layout = useMemo(() => computeKitchenLayout(config), [config]);

  const root = useRef<THREE.Group>(null);
  const bgRef = useRef(bg);
  bgRef.current = bg;
  const { gl, scene, camera, invalidate } = useThree();

  useEffect(() => {
    registerViewerApi({
      screenshot: (opts = {}) => {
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

  useEffect(() => invalidate(), [config, k.doorsOpen, k.drawersOpen, k.selectedId, k.showDimensions, k.openParts, look, invalidate]);

  // Centre the plan on x = 0, z = 0 so the camera presets frame it.
  const b = layout.bounds;
  const cx = ((b.minX + b.maxX) / 2) * I;
  const cz = ((b.minZ + b.maxZ) / 2) * I;
  const W = ((b.maxX - b.minX) * I) / 1000;
  const D = ((b.maxZ - b.minZ) * I) / 1000;
  // The room goes up to the ceiling; frame a little below it so the units stay large.
  const H = (Math.max(b.height, kitchenCeiling(config) * 0.92) * I) / 1000;

  // Drag the selected box to another place in its run, or onto another wall.
  const drag = useDragOnPlane();
  const live = useRef({ config, selected: k.selectedId, cx, cz });
  live.current = { config, selected: k.selectedId, cx, cz };
  const onBoxPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>, box: PlacedBox) => {
      const { config: cfg0, selected, cx: ox, cz: oz } = live.current;
      if (box.cab.id !== selected) return;
      e.stopPropagation();
      const id = box.cab.id;
      const tier = box.cab.tier;
      const toPlan = (p: THREE.Vector3): [number, number] => [(p.x * 1000 + ox) / I, (p.z * 1000 + oz) / I];
      const f0 = wallFrame(cfg0, box.cab.wall);
      const [gx, gz] = toPlan(e.point);
      // Where on the box it was grabbed, along the wall (so it doesn't jump).
      const grab = (gx - f0.origin[0]) * f0.dir[0] + (gz - f0.origin[1]) * f0.dir[1] - (runStart(cfg0, box.cab.wall, tier) + box.offset + box.width / 2);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -((box.bottom + box.height / 2) * I) / 1000);
      let first = true;
      drag(e, plane, {
        move: (p) => {
          const cfg = live.current.config;
          const [px, pz] = toPlan(p);
          const me = cfg.cabinets.find((c) => c.id === id);
          if (!me) return;
          const depth = tierDepth(cfg, tier);
          // Distance from the pointer to each wall's band of boxes. A box only
          // jumps to another wall when the pointer is clearly over that wall's
          // band and the box fits there; otherwise it slides along its own wall.
          let best = { wall: me.wall, along: 0, d: Infinity };
          for (let w = 0; w < wallCount(cfg.shape); w++) {
            const f = wallFrame(cfg, w);
            const start = runStart(cfg, w, tier);
            const len = cfg.walls[w] ?? 0;
            const rx = px - f.origin[0];
            const rz = pz - f.origin[1];
            const along = rx * f.dir[0] + rz * f.dir[1];
            const perp = Math.abs(rx * f.dir[1] - rz * f.dir[0]);
            const outA = along < start ? start - along : along > len ? along - len : 0;
            const outP = perp > depth ? perp - depth : 0;
            let d = Math.hypot(outA, outP);
            if (w !== me.wall) {
              if (runInfo(cfg, w, tier).remaining < me.width) continue;
              d += 6;
            }
            if (d < best.d) best = { wall: w, along, d };
          }
          const centre = best.along - runStart(cfg, best.wall, tier) - (best.wall === box.cab.wall ? grab : 0);
          let acc = 0;
          let index = 0;
          for (const c of cfg.cabinets) {
            if (c.wall !== best.wall || c.tier !== tier || c.id === id) continue;
            if (acc + c.width / 2 < centre) index++;
            acc += c.width;
          }
          const nowIndex = cfg.cabinets.filter((c) => c.wall === me.wall && c.tier === tier).indexOf(me);
          if (best.wall === me.wall && index === nowIndex) return;
          dispatch(kitchenActions.moveBoxTo({ id, wall: best.wall, index, snapshot: first }));
          first = false;
        },
      });
    },
    [drag, dispatch],
  );

  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 14, 34]} />
      {dark && <StudioFloor />}
      <StudioLighting width={W} height={H} depth={D} bare evening={evening} sketch={look.sketch} />
      <CameraRig view={k.view} viewNonce={k.viewNonce} autoRotate={k.autoRotate} width={W} height={H} depth={D} room />
      <group ref={root} scale={0.001} position={[-cx / 1000, 0, -cz / 1000]}>
        <ParametricKitchen
          config={config}
          mats={mats}
          doorsOpen={k.doorsOpen}
          drawersOpen={k.drawersOpen}
          selectedId={clean ? null : k.selectedId}
          showLabels={k.showDimensions}
          onSelect={interactive && !clean ? (id) => dispatch(kitchenActions.selectBox(id)) : undefined}
          onTogglePart={openable ? (key) => dispatch(kitchenActions.togglePart(key)) : undefined}
          onBoxPointerDown={interactive && !clean ? onBoxPointerDown : undefined}
          openParts={k.openParts}
          lightsOn={evening}
          sketch={look.sketch}
        />
      </group>
      <SketchOutlines root={root} enabled={look.sketch} deps={[config, k.selectedId, k.showDimensions, evening]} />
    </>
  );
}
