/**
 * Drag something in the 3D view with the mouse (or a finger).
 *
 * Call the returned function from an R3F onPointerDown handler with the plane
 * to drag on. The camera stops orbiting while the button is held; after a few
 * pixels of movement each move reports the point on the plane (world metres)
 * and the point where the drag started. A press without movement is left to
 * the normal click handlers (they ignore clicks that moved more than 6 px).
 */
import { useCallback } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';

export interface DragHandlers {
  /** Called once when the pointer has really started to move. */
  begin?: () => void;
  move: (point: THREE.Vector3, start: THREE.Vector3) => void;
  end?: () => void;
}

export function useDragOnPlane() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;

  return useCallback(
    (e: ThreeEvent<PointerEvent>, plane: THREE.Plane, h: DragHandlers) => {
      if (e.button !== 0) return;
      const el = gl.domElement;
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = (cx: number, cy: number) => {
        const r = el.getBoundingClientRect();
        ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const p = new THREE.Vector3();
        return ray.ray.intersectPlane(plane, p) ? p : null;
      };
      const start = hit(e.clientX, e.clientY);
      if (!start) return;
      if (controls) controls.enabled = false;
      const sx = e.clientX;
      const sy = e.clientY;
      let moving = false;
      const onMove = (ev: PointerEvent) => {
        if (!moving) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          moving = true;
          h.begin?.();
        }
        document.body.style.cursor = 'grabbing';
        const p = hit(ev.clientX, ev.clientY);
        if (p) h.move(p, start);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (controls) controls.enabled = true;
        document.body.style.cursor = '';
        if (moving) h.end?.();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [camera, gl, controls],
  );
}
