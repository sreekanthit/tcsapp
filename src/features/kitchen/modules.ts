/**
 * Ready modules for the kitchen designer's "Add a unit" grid.
 * Each module is a box type plus (optionally) an accessory or a space use,
 * with the width it usually comes in. The width can be changed after adding.
 */
import type { CabinetType, GapUse, KitchenAccessoryId, KitchenTier } from '../../types';

export type ModuleIcon =
  | 'door'
  | 'drawers'
  | 'sink'
  | 'hob'
  | 'corner'
  | 'bottle'
  | 'bin'
  | 'tall'
  | 'pantry'
  | 'open'
  | 'fridge'
  | 'dishwasher'
  | 'space'
  | 'glass'
  | 'liftup'
  | 'rolling'
  | 'chimney'
  | 'window'
  | 'tv'
  | 'washer'
  | 'panel'
  | 'cooker'
  | 'dishrack';

export interface KitchenModule {
  id: string;
  label: string;
  hint: string;
  tier: KitchenTier;
  type: CabinetType;
  width: number;
  icon: ModuleIcon;
  gapUse?: GapUse;
  accessory?: KitchenAccessoryId;
  /** A shutter panel with no box behind it. */
  doorOnly?: boolean;
}

export const KITCHEN_MODULES: KitchenModule[] = [
  // Bottom units
  { id: 'b-door', tier: 'base', type: 'shutter', width: 24, icon: 'door', label: 'Door unit', hint: 'Shutter with a shelf inside' },
  { id: 'b-drawers', tier: 'base', type: 'drawers', width: 18, icon: 'drawers', label: 'Drawer unit', hint: '3 tandem drawers' },
  { id: 'b-sink', tier: 'base', type: 'sink', width: 30, icon: 'sink', label: 'Sink unit', hint: 'Doors under the sink' },
  { id: 'b-hob', tier: 'base', type: 'hob', width: 30, icon: 'hob', label: 'Hob unit', hint: 'Drawers under the hob' },
  { id: 'b-bottle', tier: 'base', type: 'shutter', width: 9, icon: 'bottle', label: 'Bottle pull-out', hint: '6" to 15" wide', accessory: 'bottle-pullout' },
  { id: 'b-corner', tier: 'base', type: 'corner', width: 36, icon: 'corner', label: 'Corner unit', hint: 'Magic corner or carousel', accessory: 'magic-corner' },
  { id: 'b-bin', tier: 'base', type: 'shutter', width: 15, icon: 'bin', label: 'Waste bin', hint: 'Bin pull-out', accessory: 'waste-bin' },
  { id: 'b-tall', tier: 'base', type: 'tall', width: 24, icon: 'tall', label: 'Tall unit', hint: 'Floor to loft, shelves' },
  { id: 'b-pantry', tier: 'base', type: 'tall', width: 18, icon: 'pantry', label: 'Pantry unit', hint: 'Tall pull-out baskets', accessory: 'pantry' },
  { id: 'b-panel', tier: 'base', type: 'shutter', width: 18, icon: 'panel', label: 'Door only', hint: 'Shutter panel, no box', doorOnly: true },
  { id: 'b-open', tier: 'base', type: 'open', width: 12, icon: 'open', label: 'Open shelf', hint: 'No door' },
  { id: 'b-fridge', tier: 'base', type: 'gap', width: 33, icon: 'fridge', label: 'Fridge space', hint: 'Left empty', gapUse: 'fridge' },
  { id: 'b-dish', tier: 'base', type: 'gap', width: 24, icon: 'dishwasher', label: 'Dishwasher', hint: 'Left empty', gapUse: 'dishwasher' },
  { id: 'b-cooker', tier: 'base', type: 'gap', width: 23.5, icon: 'cooker', label: 'Cooking range', hint: 'Stove with oven, 600 mm', gapUse: 'cooker' },
  { id: 'b-washer', tier: 'base', type: 'gap', width: 24, icon: 'washer', label: 'Washing machine', hint: 'Space under the counter', gapUse: 'washer' },
  // Overhead units
  { id: 'w-door', tier: 'wall', type: 'shutter', width: 24, icon: 'door', label: 'Door unit', hint: 'Shutter with a shelf' },
  { id: 'w-glass', tier: 'wall', type: 'shutter', width: 24, icon: 'glass', label: 'Glass door', hint: 'Aluminium profile glass', accessory: 'profile-door' },
  { id: 'w-dishrack', tier: 'wall', type: 'shutter', width: 27.5, icon: 'dishrack', label: 'Glass + dish rack', hint: 'Glass doors, plate drainer', accessory: 'dish-rack' },
  { id: 'w-lift', tier: 'wall', type: 'shutter', width: 30, icon: 'liftup', label: 'Lift-up door', hint: 'Opens upwards', accessory: 'lift-up' },
  { id: 'w-rolling', tier: 'wall', type: 'shutter', width: 24, icon: 'rolling', label: 'Rolling shutter', hint: 'Appliance garage', accessory: 'rolling-shutter' },
  { id: 'w-corner', tier: 'wall', type: 'corner', width: 24, icon: 'corner', label: 'Corner unit', hint: 'Overhead corner' },
  { id: 'w-panel', tier: 'wall', type: 'shutter', width: 24, icon: 'panel', label: 'Door only', hint: 'Shutter panel, no box', doorOnly: true },
  { id: 'w-open', tier: 'wall', type: 'open', width: 12, icon: 'open', label: 'Open shelf', hint: 'No door' },
  { id: 'w-chimney', tier: 'wall', type: 'gap', width: 30, icon: 'chimney', label: 'Chimney space', hint: 'Left empty', gapUse: 'chimney' },
  { id: 'w-chimney-door', tier: 'wall', type: 'gap', width: 30, icon: 'chimney', label: 'Chimney + door', hint: 'Door over the hood', gapUse: 'chimney', doorOnly: true },
  { id: 'w-window', tier: 'wall', type: 'gap', width: 36, icon: 'window', label: 'Window', hint: 'Left empty', gapUse: 'window' },
  { id: 'w-tv', tier: 'wall', type: 'gap', width: 48, icon: 'tv', label: 'TV panel', hint: 'Back panel with the TV', gapUse: 'tv' },
  // Loft
  { id: 'l-door', tier: 'loft', type: 'shutter', width: 24, icon: 'door', label: 'Loft door', hint: 'Storage above' },
  { id: 'l-panel', tier: 'loft', type: 'shutter', width: 24, icon: 'panel', label: 'Door only', hint: 'Shutter panel, no box', doorOnly: true },
  { id: 'l-open', tier: 'loft', type: 'open', width: 24, icon: 'open', label: 'Open loft', hint: 'No door' },
  { id: 'l-space', tier: 'loft', type: 'gap', width: 12, icon: 'space', label: 'Empty', hint: 'Left empty', gapUse: 'space' },
];

/** The icon that best describes a placed box (used in the elevation strip and inspector). */
export function iconForBox(c: { type: CabinetType; gapUse?: GapUse; accessories: KitchenAccessoryId[]; drawers: unknown[]; doorOnly?: boolean }): ModuleIcon {
  const acc = c.accessories;
  if (c.doorOnly && c.type === 'shutter') return 'panel';
  if (acc.includes('bottle-pullout')) return 'bottle';
  if (acc.includes('waste-bin')) return 'bin';
  if (acc.includes('pantry')) return 'pantry';
  if (acc.includes('dish-rack')) return 'dishrack';
  if (acc.includes('profile-door')) return 'glass';
  if (acc.includes('lift-up')) return 'liftup';
  if (acc.includes('rolling-shutter')) return 'rolling';
  switch (c.type) {
    case 'drawers':
      return 'drawers';
    case 'sink':
      return 'sink';
    case 'hob':
      return 'hob';
    case 'corner':
      return 'corner';
    case 'tall':
      return 'tall';
    case 'open':
      return 'open';
    case 'gap':
      return c.gapUse === 'fridge' ? 'fridge' : c.gapUse === 'dishwasher' ? 'dishwasher' : c.gapUse === 'chimney' ? 'chimney' : c.gapUse === 'window' ? 'window' : c.gapUse === 'tv' ? 'tv' : c.gapUse === 'washer' ? 'washer' : c.gapUse === 'cooker' ? 'cooker' : 'space';
    default:
      return c.drawers.length ? 'drawers' : 'door';
  }
}

/** Short everyday name for a placed box. */
export function boxName(c: { type: CabinetType; gapUse?: GapUse; accessories: KitchenAccessoryId[]; drawers: unknown[]; tier: KitchenTier; doorOnly?: boolean }): string {
  const icon = iconForBox(c);
  if (c.type === 'gap' && c.gapUse === 'chimney' && c.doorOnly) return 'Chimney + door';
  const m = KITCHEN_MODULES.find((x) => x.icon === icon && x.tier === c.tier) ?? KITCHEN_MODULES.find((x) => x.icon === icon);
  if (c.type === 'corner') return 'Corner unit';
  return m?.label ?? 'Unit';
}

/** Box tints for the elevation strip, by what the box is. */
export const STRIP_TINT: Record<ModuleIcon, string> = {
  door: '#e8efe6',
  drawers: '#e6ecf3',
  sink: '#e3eef1',
  hob: '#f3e8e1',
  corner: '#eee8f3',
  bottle: '#f4efdc',
  bin: '#ececec',
  tall: '#e9e6df',
  pantry: '#f1ead9',
  open: '#f6f3ee',
  fridge: '#ffffff',
  dishwasher: '#ffffff',
  space: '#ffffff',
  glass: '#e5f0f4',
  liftup: '#e8efe6',
  rolling: '#ececec',
  chimney: '#ffffff',
  window: '#ffffff',
  tv: '#e9e9ec',
  washer: '#ffffff',
  panel: '#f1ece2',
  cooker: '#eeeeee',
  dishrack: '#e5f0f4',
};

/** Ready units that make sense for each kind of design (kitchens see them all). */
export function modulesFor(kind: import('../../types').UnitKind | undefined): KitchenModule[] {
  const hide: Record<string, string[]> = {
    kitchen: ['w-tv'],
    utility: ['b-hob', 'b-cooker', 'w-dishrack', 'b-corner', 'w-tv', 'w-chimney', 'b-fridge'],
    'tv-unit': ['b-sink', 'b-cooker', 'w-dishrack', 'b-hob', 'b-corner', 'b-bottle', 'b-bin', 'b-fridge', 'b-dish', 'b-washer', 'b-pantry', 'w-chimney', 'w-corner', 'w-rolling'],
    crockery: ['b-sink', 'b-cooker', 'w-dishrack', 'b-hob', 'b-corner', 'b-bottle', 'b-bin', 'b-fridge', 'b-dish', 'b-washer', 'b-pantry', 'w-chimney', 'w-corner', 'w-tv', 'w-rolling'],
    'puja-unit': ['b-sink', 'b-cooker', 'w-dishrack', 'b-hob', 'b-corner', 'b-bottle', 'b-bin', 'b-fridge', 'b-dish', 'b-washer', 'b-pantry', 'w-chimney', 'w-corner', 'w-tv', 'w-rolling', 'w-window'],
  };
  const h = hide[kind ?? 'kitchen'] ?? [];
  return KITCHEN_MODULES.filter((m) => !h.includes(m.id));
}
