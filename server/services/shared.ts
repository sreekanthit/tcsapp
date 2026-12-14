/**
 * Code shared with the frontend, so the server and the browser use the SAME
 * pricing engine, default catalogue and preset designs.
 */
export { calculatePrice, DEFAULT_PRICING } from '../../src/features/pricing/engine.ts';
export { DEFAULT_MATERIALS } from '../../src/features/materials/catalogue.ts';
export { WARDROBE_MODELS } from '../../src/features/wardrobe/models.ts';
export { calculateKitchenPrice, withKitchenDefaults, DEFAULT_KITCHEN_PRICING } from '../../src/features/kitchen/pricing.ts';
export { combineRooms, roomFromProject } from '../../src/features/pricing/house.ts';
export type * from '../../src/types/index.ts';
