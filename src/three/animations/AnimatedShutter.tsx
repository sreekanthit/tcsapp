/**
 * Open / close animation for shutters and drawers.
 *
 * Instead of keyframes we "damp" (ease) the current value towards the target
 * every frame. That gives smooth motion and lets the user click open/close
 * at any moment without the animation jumping.
 */
import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import type * as THREE from 'three';
import type { Shutter } from '../../features/wardrobe/layout';

const OPEN_ANGLE = (100 * Math.PI) / 180;

interface ShutterProps {
  shutter: Shutter;
  type: 'hinged' | 'sliding';
  open: boolean;
  /** Sliding only: how far to slide when open, if not the shutter's own slideBy. */
  slide?: number;
  children: ReactNode;
}

export function AnimatedShutter({ shutter, type, open, slide, children }: ShutterProps) {
  const pivot = useRef<THREE.Group>(null);
  const [cx, cy, cz] = shutter.center;
  const w = shutter.size[0];

  useFrame((state, dt) => {
    const g = pivot.current;
    if (!g) return;
    let moving = false;
    if (type === 'hinged') {
      // Left-hinged doors rotate negative, right-hinged positive (both swing towards the viewer).
      const target = open ? (shutter.hingeSide === 'left' ? -OPEN_ANGLE : OPEN_ANGLE) : 0;
      moving = easing.damp(g.rotation, 'y', target, 0.35, dt);
    } else {
      const target = open ? (slide ?? shutter.slideBy) : 0;
      moving = easing.damp(g.position, 'x', cx + target, 0.35, dt);
    }
    // Keep rendering while moving (the canvas renders on demand to save battery).
    if (moving) state.invalidate();
  });

  if (type === 'hinged') {
    // Pivot sits on the hinge edge; the door is offset from it by half its width.
    const hingeX = shutter.hingeSide === 'left' ? cx - w / 2 : cx + w / 2;
    const offset = shutter.hingeSide === 'left' ? w / 2 : -w / 2;
    return (
      // Named DOOR_L_/DOOR_R_ so exported GLB files keep working door animations.
      <group ref={pivot} name={`DOOR_${shutter.hingeSide === 'left' ? 'L' : 'R'}_${shutter.key}`} position={[hingeX, cy, cz]}>
        <group position={[offset, 0, 0]}>{children}</group>
      </group>
    );
  }
  return (
    <group ref={pivot} position={[cx, cy, cz]}>
      {children}
    </group>
  );
}

interface DrawerProps {
  position: [number, number, number];
  travel: number;
  open: boolean;
  children: ReactNode;
}

/** Slides a drawer forward along z. */
export function AnimatedDrawer({ position, travel, open, children }: DrawerProps) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    if (!ref.current) return;
    if (easing.damp(ref.current.position, 'z', position[2] + (open ? travel : 0), 0.3, dt)) state.invalidate();
  });
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  );
}
