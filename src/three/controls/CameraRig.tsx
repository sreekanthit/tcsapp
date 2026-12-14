/**
 * Camera controls: drag to rotate 360°, scroll / pinch to zoom, right-drag to pan.
 * Also moves the camera smoothly to the Front / Side / Internal / Top views.
 */
import { useEffect, useRef } from 'react';
import { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { CameraView } from '../../features/wardrobe/designerSlice';
import { registerViewerApi } from './viewerApi';

interface Props {
  view: CameraView;
  viewNonce: number;
  autoRotate: boolean;
  /** Wardrobe size in metres. */
  width: number;
  height: number;
  depth: number;
  /** Units inside a three-wall room: the 3D view looks in from the open side, a little above eye level. */
  room?: boolean;
  /** How far the room view stands back (1 = kitchen framing; more shows more of the room). */
  roomZoom?: number;
}

export function CameraRig({ view, viewNonce, autoRotate, width, height, depth, room = false, roomZoom = 1 }: Props) {
  const ref = useRef<CameraControls>(null);
  const invalidate = useThree((s) => s.invalidate);
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);

  // Move to a preset view whenever the view (or nonce) changes, or size changes a lot.
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // Distance that fits the whole wardrobe (plus margin for dimension labels)
    // into the camera's field of view (35°), whatever the screen shape.
    const halfFov = (35 / 2) * (Math.PI / 180);
    const fitHeight = Math.max(height + 0.35, (width + 0.6) / aspect);
    const dist = (fitHeight / 2 / Math.tan(halfFov)) * 1.12 + depth / 2;
    const cy = height / 2;
    switch (view) {
      case 'front':
        c.setLookAt(0, cy, dist, 0, cy, 0, true);
        break;
      case 'side': {
        // Seen from the right-hand side: fit height and depth instead of width.
        const fitSide = Math.max(height + 0.35, (depth + 1.2) / aspect);
        const sideDist = (fitSide / 2 / Math.tan(halfFov)) * 1.12;
        c.setLookAt(width / 2 + sideDist * 0.92, cy, depth / 2 + sideDist * 0.4, 0, cy, 0, true);
        break;
      }
      case 'internal':
        c.setLookAt(0, cy, depth / 2 + dist * 0.75, 0, cy, 0, true);
        break;
      case 'top':
        c.setLookAt(0.01, height + dist * 0.9, dist * 0.35, 0, height * 0.4, 0, true);
        break;
      case 'perspective':
      default:
        if (room) {
          c.setLookAt(width * (0.14 + (roomZoom - 1) * 0.6), height * (0.8 + (roomZoom - 1) * 0.15), dist * 1.04 * roomZoom, 0, height * 0.45, 0, true);
          break;
        }
        c.setLookAt(dist * 0.3, cy + height * 0.06, dist * 0.97, 0, cy, 0, true);
    }
  }, [view, viewNonce, width, height, depth, aspect, room, roomZoom]);

  useEffect(() => {
    registerViewerApi({
      zoom: (factor: number) => {
        const c = ref.current;
        if (!c) return;
        c.dolly(factor, true);
        invalidate();
      },
    });
  }, [invalidate]);

  // Slow turntable rotation for presentations.
  useFrame((state, dt) => {
    if (autoRotate && ref.current) {
      ref.current.azimuthAngle += dt * 0.25;
      state.invalidate();
    }
  });

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={0.6}
      maxDistance={14}
      maxPolarAngle={Math.PI / 2 - 0.02}
      smoothTime={0.45}
      dollySpeed={0.6}
    />
  );
}
