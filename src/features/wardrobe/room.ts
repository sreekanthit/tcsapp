/**
 * The room around a wardrobe, for its lights: a back wall behind the wardrobe
 * (wall A) and two side walls (B left, C right). Sizes in inches; the wardrobe
 * is centred on x = 0 with its back on the back wall.
 */
import type { WardrobeConfig } from '../../types';
import type { RoomWall } from '../kitchen/layout';
import type { StripLengths } from '../lights/lights';
import { BOARD } from './models';

const MM = 25.4;

export function wardrobeRoomSize(cfg: Pick<WardrobeConfig, 'width' | 'height' | 'depth'>) {
  const w = cfg.width / MM;
  return {
    /** Room width: the wardrobe plus 2' 6" each side, at least 10'. */
    width: Math.max(120, Math.round(w + 60)),
    depth: 120,
    ceiling: Math.max(108, Math.ceil(cfg.height / MM + 12)),
    /** z of the back wall, inches. */
    back: -cfg.depth / 2 / MM,
  };
}

export function wardrobeRoomWalls(cfg: Pick<WardrobeConfig, 'width' | 'height' | 'depth'>): RoomWall[] {
  const r = wardrobeRoomSize(cfg);
  const x0 = -r.width / 2;
  return [
    { origin: [x0, r.back], dir: [1, 0], rotationY: 0, length: r.width, units: true, letter: 'A' },
    { origin: [x0, r.back], dir: [0, 1], rotationY: Math.PI / 2, length: r.depth, units: false, letter: 'B' },
    { origin: [-x0, r.back], dir: [0, 1], rotationY: -Math.PI / 2, length: r.depth, units: false, letter: 'C' },
  ];
}

/** Strip lengths for a wardrobe: cove round the room, shelf profile inside every box. */
export function wardrobeStripLengths(cfg: Pick<WardrobeConfig, 'width' | 'height' | 'depth' | 'sections'>): StripLengths {
  const cove = wardrobeRoomWalls(cfg).reduce((a, w) => a + w.length, 0);
  const inside = cfg.sections.reduce((a, s) => a + s.width, 0) || cfg.width - 2 * BOARD;
  return { cove, 'under-cabinet': 0, 'profile-strip': Math.round((inside / MM) * 2) / 2 };
}
