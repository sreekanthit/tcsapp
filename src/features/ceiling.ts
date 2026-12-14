/**
 * Ceiling height of the rooms in the designer (inches). The slab is fixed at
 * 9' 6"; a false ceiling hangs 5" below it. A cove strip needs a false
 * ceiling, so it switches the false ceiling on by itself.
 */
import type { RoomLight } from '../types/kitchen';

/** Slab ceiling height, inches (9' 6"). */
export const SLAB_CEILING = 114;
/** How far a false ceiling sits below the slab, inches. */
export const FALSE_CEILING_DROP = 5;

export const hasCove = (lights: RoomLight[] | undefined) => !!lights?.some((l) => l.kind === 'cove');

/** True when the room has a false ceiling (chosen, or needed by a cove strip). */
export const hasFalseCeiling = (falseCeiling: boolean | undefined, lights: RoomLight[] | undefined) => !!falseCeiling || hasCove(lights);

/** Height of the finished ceiling the units and lights work to, inches. */
export function finishedCeiling(falseCeiling: boolean | undefined, lights: RoomLight[] | undefined): number {
  return SLAB_CEILING - (hasFalseCeiling(falseCeiling, lights) ? FALSE_CEILING_DROP : 0);
}
