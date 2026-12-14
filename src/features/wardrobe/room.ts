/**
 * The room around a wardrobe: a back wall (wall A) with the wardrobe on it and
 * two side walls (B left, C right). Sizes in inches. The room is centred on
 * x = 0; the wardrobe stands on the back wall and can slide along it
 * (room.x is its centre from the middle of the wall).
 */
import type { WardrobeConfig } from '../../types';
import type { RoomWall } from '../kitchen/layout';
import type { StripLengths } from '../lights/lights';
import { finishedCeiling } from '../ceiling';
import { BOARD } from './models';

const MM = 25.4;

type Cfg = Pick<WardrobeConfig, 'width' | 'height' | 'depth' | 'room' | 'lights'>;

export const ROOM_WIDTH = { min: 72, max: 300 };
/** Room depth (back wall to the open side), inches. */
const ROOM_DEPTH = 120;

/** Room width a new wardrobe gets: 12' or the wardrobe plus 2' each side. */
export const defaultRoomWidth = (wardrobeWidthMm: number) => Math.max(144, Math.ceil(wardrobeWidthMm / MM + 48));

/** Back wall width (never narrower than the wardrobe), inches. */
export function roomWidthOf(cfg: Pick<WardrobeConfig, 'width' | 'room'>): number {
  const w = cfg.width / MM;
  const chosen = cfg.room?.width ?? defaultRoomWidth(cfg.width);
  return Math.max(Math.ceil(w), Math.min(ROOM_WIDTH.max, chosen));
}

/** Where the wardrobe is on the back wall, inches. */
export function wardrobePlacement(cfg: Pick<WardrobeConfig, 'width' | 'room'>) {
  const room = roomWidthOf(cfg);
  const w = cfg.width / MM;
  const free = Math.max(0, (room - w) / 2);
  const x = Math.max(-free, Math.min(free, cfg.room?.x ?? 0));
  return { room, x, left: room / 2 + x - w / 2, right: room / 2 - x - w / 2 };
}

/** Clamp and snap a wanted centre position (inches): 1" steps, snaps to a side wall or the middle within 3" (exact: no snapping, for arrow nudges). */
export function snapWardrobeX(cfg: Pick<WardrobeConfig, 'width' | 'room'>, wanted: number, exact = false): number {
  const room = roomWidthOf(cfg);
  const free = Math.max(0, (room - cfg.width / MM) / 2);
  let x = Math.max(-free, Math.min(free, wanted));
  if (exact) return Math.round(x * 2) / 2;
  if (Math.abs(x) < 3) x = 0;
  else if (free - Math.abs(x) < 3) x = Math.sign(x) * free;
  else x = Math.round(x);
  return x;
}

export function wardrobeRoomSize(cfg: Cfg) {
  return {
    width: roomWidthOf(cfg),
    depth: ROOM_DEPTH,
    ceiling: finishedCeiling(cfg.room?.falseCeiling, cfg.lights),
    /** z of the back wall, inches. */
    back: -cfg.depth / 2 / MM,
  };
}

export function wardrobeRoomWalls(cfg: Cfg): RoomWall[] {
  const r = wardrobeRoomSize(cfg);
  const x0 = -r.width / 2;
  return [
    { origin: [x0, r.back], dir: [1, 0], rotationY: 0, length: r.width, units: true, letter: 'A' },
    { origin: [x0, r.back], dir: [0, 1], rotationY: Math.PI / 2, length: r.depth, units: false, letter: 'B' },
    { origin: [-x0, r.back], dir: [0, 1], rotationY: -Math.PI / 2, length: r.depth, units: false, letter: 'C' },
  ];
}

/** Strip lengths for a wardrobe: cove round the room, shelf profile inside every box. */
export function wardrobeStripLengths(cfg: Cfg & Pick<WardrobeConfig, 'sections'>): StripLengths {
  const cove = wardrobeRoomWalls(cfg).reduce((a, w) => a + w.length, 0);
  const inside = cfg.sections.reduce((a, s) => a + s.width, 0) || cfg.width - 2 * BOARD;
  return { cove, 'under-cabinet': 0, 'profile-strip': Math.round((inside / MM) * 2) / 2 };
}
