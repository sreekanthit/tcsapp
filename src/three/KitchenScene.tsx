/**
 * Everything inside the kitchen's 3D canvas: lighting, camera and the
 * parametric kitchen. Reads its data from Redux (the kitchen slice).
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { computeKitchenLayout } from '../features/kitchen/layout';
import { useKitchenMaterials } from './materials/useKitchenMaterials';
import { ParametricKitchen } from './models/ParametricKitchen';
import { StudioLighting } from './lighting/StudioLighting';
import { CameraRig } from './controls/CameraRig';
import { registerViewerApi } from './controls/viewerApi';
import { SketchOutlines } from './lighting/SketchOutlines';

const I = 25.4;

interface Props {
  /** Hide labels and selection (presentation and quotation screenshots). */
  clean?: boolean;
  interactive?: boolean;
}

export function KitchenScene({ clean = false, interactive = true }: Props) {
  const dispatch = useAppDispatch();
  const k = useAppSelector((s) => s.kitchen);
  const catalogue = useAppSelector((s) => s.materials.items);
  const { config } = k;
  const look = useAppSelector((s) => s.view);
  const hasLights = !!config.lights?.length;
  const evening = look.lightsOn && hasLights;
  const bg = look.sketch ? '#f4f4f2' : evening ? '#cdc6bb' : '#e7e2da';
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
  const H = (Math.max(b.height, config.ceiling * 0.92) * I) / 1000;

  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 14, 34]} />
      <StudioLighting width={W} height={H} depth={D} bare evening={evening} sketch={look.sketch} />
      <CameraRig view={k.view} viewNonce={k.viewNonce} autoRotate={k.autoRotate} width={W} height={H} depth={D} room />
      <group ref={root} scale={0.001} position={[-cx / 1000, 0, -cz / 1000]}>
        <ParametricKitchen
          config={config}
          mats={mats}
          doorsOpen={k.doorsOpen}
          drawersOpen={k.drawersOpen}
          selectedId={clean ? null : k.selectedId}
          showLabels={!clean && k.showDimensions}
          onSelect={interactive && !clean ? (id) => dispatch(kitchenActions.selectBox(id)) : undefined}
          onTogglePart={interactive ? (key) => dispatch(kitchenActions.togglePart(key)) : undefined}
          openParts={k.openParts}
          lightsOn={evening}
          sketch={look.sketch}
        />
      </group>
      <SketchOutlines root={root} enabled={look.sketch} deps={[config, k.selectedId, k.showDimensions, evening]} />
    </>
  );
}
