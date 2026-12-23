/**
 * Redux slice for the Kitchen Designer. Same ideas as the wardrobe designer:
 * every reducer clamps its inputs, and every change can be undone.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RoomSide, WallMark, WallMarkKind,
  BacksideUnit,
  BacksideUse,
  CabinetType,
  KitchenBackside,
  DrawerKind,
  DrawerInsert,
  GapUse,
  HandleType,
  KitchenAccessoryId,
  KitchenCabinet,
  KitchenConfig,
  KitchenShape,
  KitchenTier,
  LightKind,
  RoomLight,
  ShutterStyle,
  UnitKind,
} from '../../types';
import type { AppMode, CameraView } from '../wardrobe/designerSlice';
import { uid } from '../../utils/id';
import { accessorySize, applyTypeDefaults, buildPreset, copyTier as copyTierCfg, KIND_INFO, getAccessorySpec, KITCHEN_LIMITS, newCabinet, newDrawer, splitIntoBoxes, wallCount, MARK_DEFAULTS } from './models';
export { MARK_DEFAULTS } from './models';
import { kitchenCeiling, roomWalls, runInfo } from './layout';
import { SLAB_CEILING } from '../ceiling';
import { getLightSpec, newLight, nextFreeWall, suggestedLights, withAllWallsLit, MAX_WATTS } from '../lights/lights';

export interface KitchenState {
  config: KitchenConfig;
  past: KitchenConfig[];
  future: KitchenConfig[];
  selectedId: string | null;
  activeWall: number;
  activeTier: KitchenTier;
  doorsOpen: boolean;
  drawersOpen: boolean;
  view: CameraView;
  viewNonce: number;
  autoRotate: boolean;
  showDimensions: boolean;
  mode: AppMode;
  projectId: string | null;
  projectName: string;
  customerId: string | null;
  discountPercent: number;
  dirty: boolean;
  /** Doors and drawers opened one by one with a click in 3D ("<boxId>" = its doors, "<boxId>:<drawerId>"). */
  openParts: string[];
}

const half = (v: number) => Math.round((Number.isFinite(v) ? v : 0) * 2) / 2;
/** Sizes are kept to a thousandth of an inch, so a size typed in mm stays exact (700 mm shows 700).
 *  Feet-and-inch entries are already rounded to ½" where they are typed. */
const fine = (v: number) => Math.round((Number.isFinite(v) ? v : 0) * 1000) / 1000;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, fine(v)));

const initialState: KitchenState = {
  config: buildPreset('l-10x4'),
  past: [],
  future: [],
  selectedId: null,
  activeWall: 0,
  activeTier: 'base',
  doorsOpen: false,
  drawersOpen: false,
  view: 'perspective',
  viewNonce: 0,
  autoRotate: false,
  showDimensions: false,
  mode: 'edit',
  projectId: null,
  projectName: 'Untitled kitchen',
  customerId: null,
  discountPercent: 0,
  dirty: false,
  openParts: [],
};

function snapshot(s: KitchenState) {
  s.past.push(JSON.parse(JSON.stringify(s.config)));
  if (s.past.length > 60) s.past.shift();
  s.future = [];
  s.dirty = true;
}

function find(s: KitchenState, id: string): KitchenCabinet | undefined {
  return s.config.cabinets.find((c) => c.id === id);
}

/** Drops accessories that no longer fit after a size / type change. */
function cleanAccessories(cab: KitchenCabinet) {
  cab.accessories = cab.accessories.filter((a) => accessorySize(a, cab) !== null);
}

/** Copies the box widths of one tier to another on the same wall. */
function copyTier(s: KitchenState, wall: number, from: KitchenTier, to: KitchenTier) {
  copyTierCfg(s.config, s.config.cabinets, wall, from, to);
}

const slice = createSlice({
  name: 'kitchen',
  initialState,
  reducers: {
    loadPreset(s, a: PayloadAction<string>) {
      snapshot(s);
      s.config = buildPreset(a.payload);
      s.selectedId = null;
      s.activeWall = 0;
      s.activeTier = 'base';
    },
    newDesign(s, a: PayloadAction<{ presetId?: string; kind?: UnitKind; config?: KitchenConfig; name?: string; customerId?: string | null } | undefined>) {
      Object.assign(s, initialState);
      const kind = a.payload?.kind ?? 'kitchen';
      s.config = a.payload?.config ? { ...a.payload.config, ceiling: SLAB_CEILING } : buildPreset(a.payload?.presetId ?? KIND_INFO[kind].defaultPreset);
      s.projectName = a.payload?.name || `Untitled ${KIND_INFO[s.config.kind ?? 'kitchen'].short.toLowerCase()}`;
      s.customerId = a.payload?.customerId ?? null;
    },
    openDesign(s, a: PayloadAction<{ config: KitchenConfig; projectId: string; projectName: string; customerId: string | null; discountPercent: number }>) {
      Object.assign(s, initialState);
      // The slab ceiling is fixed at 9' 6" (older designs kept their own height).
      s.config = { ...a.payload.config, ceiling: SLAB_CEILING };
      s.projectId = a.payload.projectId;
      s.projectName = a.payload.projectName;
      s.customerId = a.payload.customerId;
      s.discountPercent = a.payload.discountPercent;
    },
    setShape(s, a: PayloadAction<KitchenShape>) {
      snapshot(s);
      const cfg = s.config;
      cfg.shape = a.payload;
      const n = wallCount(a.payload);
      const defaults = [120, 72, 72];
      cfg.walls = Array.from({ length: n }, (_, i) => cfg.walls[i] ?? defaults[i]);
      cfg.cabinets = cfg.cabinets.filter((c) => c.wall < n);
      if (s.activeWall >= n) s.activeWall = 0;
    },
    /** L / U kitchens: start the layout from the left or the right corner (mirrors it). */
    setCorner(s, a: PayloadAction<'left' | 'right'>) {
      snapshot(s);
      s.config.corner = a.payload;
    },
    /**
     * The room's inside size. The kitchen's walls are filled to the room (they can be changed after):
     * wall A takes the room length, the side walls the room width; a parallel kitchen's walking space
     * is what is left between the two runs.
     */
    setRoom(s, a: PayloadAction<{ length: number; width: number } | null>) {
      snapshot(s);
      const cfg = s.config;
      if (!a.payload) {
        delete cfg.room;
        return;
      }
      const L = KITCHEN_LIMITS;
      const length = clamp(a.payload.length, 48, 480);
      const width = clamp(a.payload.width, 48, 480);
      cfg.room = { length, width };
      const fit = (v: number) => clamp(v, L.wall.min, L.wall.max);
      cfg.walls[0] = fit(length);
      if (cfg.shape === 'l-shape') cfg.walls[1] = fit(width);
      if (cfg.shape === 'u-shape') {
        cfg.walls[1] = fit(width);
        cfg.walls[2] = fit(width);
      }
      if (cfg.shape === 'parallel') {
        cfg.walls[1] = fit(length);
        cfg.aisle = clamp(width - 2 * cfg.base.depth, L.aisle.min, L.aisle.max);
      }
    },
    addMark(s, a: PayloadAction<{ kind: WallMarkKind; side: RoomSide; from?: number }>) {
      snapshot(s);
      const spec = MARK_DEFAULTS[a.payload.kind];
      const mark: WallMark = { id: uid('mark'), kind: a.payload.kind, side: a.payload.side, from: Math.max(0, half(a.payload.from ?? 12)), width: spec.width, height: spec.height, bottom: spec.bottom };
      s.config.marks = [...(s.config.marks ?? []), mark];
    },
    updateMark(s, a: PayloadAction<{ id: string; patch: Partial<Omit<WallMark, 'id'>> }>) {
      const m = s.config.marks?.find((x) => x.id === a.payload.id);
      if (!m) return;
      snapshot(s);
      const p = a.payload.patch;
      if (p.kind) m.kind = p.kind;
      if (p.side) m.side = p.side;
      if (p.from !== undefined) m.from = clamp(p.from, 0, 480);
      if (p.width !== undefined) m.width = clamp(p.width, 2, 144);
      if (p.height !== undefined) m.height = clamp(p.height, 2, 120);
      if (p.bottom !== undefined) m.bottom = clamp(p.bottom, 0, 110);
    },
    removeMark(s, a: PayloadAction<string>) {
      snapshot(s);
      s.config.marks = (s.config.marks ?? []).filter((m) => m.id !== a.payload);
    },
    /** Puts an empty space of this width just before a box, so the box (and the ones after it) move clear of something on the wall. */
    insertGapBefore(s, a: PayloadAction<{ id: string; width: number }>) {
      const c = find(s, a.payload.id);
      if (!c) return;
      snapshot(s);
      const gap = newCabinet(c.wall, c.tier, clamp(half(a.payload.width), KITCHEN_LIMITS.boxWidth.min, KITCHEN_LIMITS.boxWidth.max), 'gap');
      gap.gapUse = 'space';
      const i = s.config.cabinets.indexOf(c);
      s.config.cabinets.splice(i, 0, gap);
      s.selectedId = c.id;
    },
    setWallLength(s, a: PayloadAction<{ wall: number; length: number }>) {
      snapshot(s);
      s.config.walls[a.payload.wall] = clamp(a.payload.length, KITCHEN_LIMITS.wall.min, KITCHEN_LIMITS.wall.max);
    },
    setSize(s, a: PayloadAction<{ key: 'base.height' | 'base.depth' | 'base.legs' | 'wall.height' | 'wall.depth' | 'wall.bottom' | 'loft.height' | 'loft.depth' | 'ceiling' | 'aisle'; value: number }>) {
      snapshot(s);
      const cfg = s.config;
      const v = a.payload.value;
      const L = KITCHEN_LIMITS;
      switch (a.payload.key) {
        case 'base.height': cfg.base.height = clamp(v, L.baseHeight.min, L.baseHeight.max); break;
        case 'base.depth': cfg.base.depth = clamp(v, L.baseDepth.min, L.baseDepth.max); break;
        case 'base.legs': cfg.base.legs = clamp(v, 0, 8); break;
        case 'wall.height': cfg.wall.height = clamp(v, L.wallHeight.min, L.wallHeight.max); break;
        case 'wall.depth': cfg.wall.depth = clamp(v, L.wallDepth.min, L.wallDepth.max); break;
        case 'wall.bottom': cfg.wall.bottom = clamp(v, L.wallBottom.min, L.wallBottom.max); break;
        case 'loft.height': cfg.loft.height = clamp(v, L.loftHeight.min, L.loftHeight.max); break;
        case 'loft.depth': cfg.loft.depth = clamp(v, L.loftDepth.min, L.loftDepth.max); break;
        case 'ceiling': cfg.ceiling = clamp(v, L.ceiling.min, L.ceiling.max); break;
        case 'aisle': cfg.aisle = clamp(v, L.aisle.min, L.aisle.max); break;
      }
      // Loft can't go above the ceiling.
      const room = kitchenCeiling(cfg) - (cfg.wall.bottom + cfg.wall.height);
      if (cfg.loft.height > room) cfg.loft.height = Math.max(0, half(room));
    },
    /** Fits the loft exactly up to the ceiling. */
    loftToCeiling(s) {
      snapshot(s);
      const cfg = s.config;
      cfg.loft.height = clamp(kitchenCeiling(cfg) - (cfg.wall.bottom + cfg.wall.height), 0, KITCHEN_LIMITS.loftHeight.max);
    },
    /** A false ceiling 5" below the 9' 6" slab; a loft that no longer fits gets lower. */
    setFalseCeiling(s, a: PayloadAction<boolean>) {
      snapshot(s);
      const cfg = s.config;
      cfg.falseCeiling = a.payload || undefined;
      const room = kitchenCeiling(cfg) - (cfg.wall.bottom + cfg.wall.height);
      if (cfg.loft.height > room) cfg.loft.height = Math.max(0, half(room));
    },
    setActive(s, a: PayloadAction<{ wall?: number; tier?: KitchenTier }>) {
      if (a.payload.wall !== undefined) s.activeWall = a.payload.wall;
      if (a.payload.tier) s.activeTier = a.payload.tier;
    },
    /** Adds a box of the given width at the end of a run (next to the last box). */
    addBox(s, a: PayloadAction<{ wall: number; tier: KitchenTier; width: number; type?: CabinetType }>) {
      const { wall, tier } = a.payload;
      const width = clamp(a.payload.width, KITCHEN_LIMITS.boxWidth.min, KITCHEN_LIMITS.boxWidth.max);
      snapshot(s);
      const box = newCabinet(wall, tier, width, a.payload.type ?? (tier === 'base' ? 'shutter' : 'shutter'));
      s.config.cabinets.push(box);
      s.selectedId = box.id;
      s.activeWall = wall;
      s.activeTier = tier;
    },
    /** Adds a ready module (door unit, bottle pull-out, fridge space ...) at the end of a run. */
    addModule(s, a: PayloadAction<{ wall: number; tier: KitchenTier; width: number; type: CabinetType; gapUse?: GapUse; accessory?: KitchenAccessoryId; shelves?: number; doorOnly?: boolean }>) {
      const { wall, tier, type } = a.payload;
      const width = clamp(a.payload.width, KITCHEN_LIMITS.boxWidth.min, KITCHEN_LIMITS.boxWidth.max);
      snapshot(s);
      const box = newCabinet(wall, tier, width, type);
      if (a.payload.gapUse) box.gapUse = a.payload.gapUse;
      if (a.payload.shelves !== undefined) box.shelves = a.payload.shelves;
      if (a.payload.doorOnly) {
        box.doorOnly = true;
        box.shelves = 0;
        box.drawers = [];
      }
      if (a.payload.accessory && accessorySize(a.payload.accessory, box) !== null) {
        box.accessories = [a.payload.accessory];
        // The dish rack comes with glass doors and one shelf above the rack.
        if (a.payload.accessory === 'dish-rack') {
          box.accessories = ['dish-rack', 'profile-door'];
          box.shelves = 1;
        } else if (getAccessorySpec(a.payload.accessory).group === 'inner') {
          box.drawers = [];
          box.shelves = 0;
        }
      }
      s.config.cabinets.push(box);
      s.selectedId = box.id;
      s.activeWall = wall;
      s.activeTier = tier;
    },
    /** Fills the free space of a run with standard boxes (2 ft, then what is left). */
    fillRemaining(s, a: PayloadAction<{ wall: number; tier: KitchenTier }>) {
      const { wall, tier } = a.payload;
      const info = runInfo(s.config, wall, tier);
      const widths = splitIntoBoxes(info.remaining);
      if (!widths.length) return;
      snapshot(s);
      for (const w of widths) s.config.cabinets.push(newCabinet(wall, tier, w, 'shutter'));
    },
    copyBaseToOverhead(s, a: PayloadAction<number>) {
      snapshot(s);
      copyTier(s, a.payload, 'base', 'wall');
    },
    copyOverheadToLoft(s, a: PayloadAction<number>) {
      snapshot(s);
      if (s.config.loft.height === 0) s.config.loft.height = 22;
      copyTier(s, a.payload, 'wall', 'loft');
    },
    /**
     * Turns a whole section (base, overhead or loft) on or off on every wall.
     * Off takes its boxes away; on fills each wall with standard boxes.
     */
    setSection(s, a: PayloadAction<{ tier: KitchenTier; on: boolean }>) {
      const { tier, on } = a.payload;
      const n = wallCount(s.config.shape);
      snapshot(s);
      if (!on) {
        s.config.cabinets = s.config.cabinets.filter((c) => c.tier !== tier);
        if (tier === 'loft') s.config.loft.height = 0;
        if (s.selectedId && !find(s, s.selectedId)) s.selectedId = null;
        if (s.activeTier === tier) s.activeTier = tier === 'base' ? 'wall' : 'base';
        return;
      }
      if (tier === 'loft' && s.config.loft.height === 0) s.config.loft.height = 24;
      for (let w = 0; w < n; w++) {
        const info = runInfo(s.config, w, tier);
        for (const width of splitIntoBoxes(info.remaining)) s.config.cabinets.push(newCabinet(w, tier, width, 'shutter'));
      }
      s.activeTier = tier;
    },
    /** Backside storage: add, change, move or take away a unit; walking gap and facing. */
    addBacksideUnit(s, a: PayloadAction<{ use: BacksideUse; width: number; height: number; depth: number }>) {
      snapshot(s);
      const bs = s.config.backside ?? { gap: 42, start: 0, facing: 'kitchen' as const, units: [] };
      bs.units.push({ id: uid('bk'), ...a.payload });
      s.config.backside = bs;
    },
    updateBacksideUnit(s, a: PayloadAction<{ id: string; patch: Partial<Omit<BacksideUnit, 'id'>> }>) {
      const u = s.config.backside?.units.find((x) => x.id === a.payload.id);
      if (!u) return;
      snapshot(s);
      Object.assign(u, a.payload.patch);
      u.width = Math.max(12, Math.min(96, u.width));
      u.depth = Math.max(12, Math.min(30, u.depth));
      u.height = Math.max(24, Math.min(120, u.height));
    },
    moveBacksideUnit(s, a: PayloadAction<{ id: string; dir: -1 | 1 }>) {
      const list = s.config.backside?.units;
      if (!list) return;
      const i = list.findIndex((x) => x.id === a.payload.id);
      const j = i + a.payload.dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      snapshot(s);
      [list[i], list[j]] = [list[j], list[i]];
    },
    removeBacksideUnit(s, a: PayloadAction<string>) {
      if (!s.config.backside) return;
      snapshot(s);
      s.config.backside.units = s.config.backside.units.filter((x) => x.id !== a.payload);
      if (!s.config.backside.units.length) delete s.config.backside;
    },
    setBackside(s, a: PayloadAction<Partial<Pick<KitchenBackside, 'gap' | 'start' | 'facing'>>>) {
      if (!s.config.backside) return;
      snapshot(s);
      Object.assign(s.config.backside, a.payload);
      s.config.backside.gap = Math.max(18, Math.min(120, s.config.backside.gap));
      s.config.backside.start = Math.max(0, Math.min(600, s.config.backside.start));
    },
    clearRun(s, a: PayloadAction<{ wall: number; tier: KitchenTier }>) {
      snapshot(s);
      s.config.cabinets = s.config.cabinets.filter((c) => !(c.wall === a.payload.wall && c.tier === a.payload.tier));
      s.selectedId = null;
    },
    selectBox(s, a: PayloadAction<string | null>) {
      s.selectedId = a.payload;
      const c = a.payload ? find(s, a.payload) : undefined;
      if (c) {
        s.activeWall = c.wall;
        s.activeTier = c.tier;
      }
    },
    setBoxWidth(s, a: PayloadAction<{ id: string; width: number }>) {
      const c = find(s, a.payload.id);
      if (!c) return;
      snapshot(s);
      c.width = clamp(a.payload.width, KITCHEN_LIMITS.boxWidth.min, KITCHEN_LIMITS.boxWidth.max);
      cleanAccessories(c);
    },
    setBoxType(s, a: PayloadAction<{ id: string; type: CabinetType }>) {
      const c = find(s, a.payload.id);
      if (!c || c.type === a.payload.type) return;
      snapshot(s);
      applyTypeDefaults(c, a.payload.type);
    },
    updateBox(s, a: PayloadAction<{ id: string; patch: Partial<Pick<KitchenCabinet, 'gapUse' | 'shelves' | 'height' | 'depth' | 'materialId' | 'doorOnly' | 'hinge' | 'doorRows'>> }>) {
      const c = find(s, a.payload.id);
      if (!c) return;
      snapshot(s);
      const p = a.payload.patch;
      if ('hinge' in p) c.hinge = p.hinge;
      if ('doorRows' in p) c.doorRows = p.doorRows === 2 ? 2 : undefined;
      if ('gapUse' in p) c.gapUse = p.gapUse;
      if (p.shelves !== undefined) c.shelves = Math.round(clamp(p.shelves, 0, c.type === 'tall' ? 8 : KITCHEN_LIMITS.shelves.max));
      if ('height' in p) c.height = p.height === undefined ? undefined : clamp(p.height, 6, 48);
      if ('depth' in p) c.depth = p.depth === undefined ? undefined : clamp(p.depth, 8, 26);
      if ('materialId' in p) c.materialId = p.materialId || undefined;
      if ('doorOnly' in p) {
        const can = c.type === 'shutter' || (c.type === 'gap' && c.gapUse === 'chimney');
        c.doorOnly = can && p.doorOnly ? true : undefined;
        if (c.doorOnly && c.type === 'shutter') {
          c.drawers = [];
          c.shelves = 0;
          c.accessories = [];
        }
      }
      if ('gapUse' in p && c.gapUse !== 'chimney' && c.type === 'gap') c.doorOnly = undefined;
    },
    moveBox(s, a: PayloadAction<{ id: string; dir: -1 | 1 }>) {
      const list = s.config.cabinets;
      const i = list.findIndex((c) => c.id === a.payload.id);
      if (i < 0) return;
      const me = list[i];
      // Find the neighbour in the same run.
      let j = i + a.payload.dir;
      while (j >= 0 && j < list.length && !(list[j].wall === me.wall && list[j].tier === me.tier)) j += a.payload.dir;
      if (j < 0 || j >= list.length) return;
      snapshot(s);
      [list[i], list[j]] = [list[j], list[i]];
    },
    /**
     * Moves a box to another place: a position (index) in the run of its tier
     * on a wall, which may be another wall of the kitchen.
     */
    moveBoxTo(s, a: PayloadAction<{ id: string; wall: number; index: number; snapshot?: boolean }>) {
      const list = s.config.cabinets;
      const i = list.findIndex((c) => c.id === a.payload.id);
      if (i < 0) return;
      const me = list[i];
      const wall = Math.max(0, Math.min(wallCount(s.config.shape) - 1, Math.round(a.payload.wall)));
      const run = list.filter((c) => c.wall === wall && c.tier === me.tier && c.id !== me.id);
      const index = Math.max(0, Math.min(run.length, Math.round(a.payload.index)));
      const nowRun = list.filter((c) => c.wall === me.wall && c.tier === me.tier);
      if (me.wall === wall && nowRun.indexOf(me) === index) return;
      if (a.payload.snapshot !== false) snapshot(s);
      list.splice(i, 1);
      me.wall = wall;
      // Insert before the box now at that place in the run, or after the run's last box.
      const before = run[index];
      if (before) list.splice(list.indexOf(before), 0, me);
      else if (run.length) list.splice(list.indexOf(run[run.length - 1]) + 1, 0, me);
      else list.push(me);
      s.selectedId = me.id;
    },
    duplicateBox(s, a: PayloadAction<string>) {
      const i = s.config.cabinets.findIndex((c) => c.id === a.payload);
      if (i < 0) return;
      snapshot(s);
      const copy: KitchenCabinet = JSON.parse(JSON.stringify(s.config.cabinets[i]));
      copy.id = uid('cab');
      copy.drawers.forEach((d) => (d.id = uid('drw')));
      s.config.cabinets.splice(i + 1, 0, copy);
      s.selectedId = copy.id;
    },
    removeBox(s, a: PayloadAction<string>) {
      snapshot(s);
      s.config.cabinets = s.config.cabinets.filter((c) => c.id !== a.payload);
      if (s.selectedId === a.payload) s.selectedId = null;
    },
    addDrawer(s, a: PayloadAction<{ id: string; height?: number }>) {
      const c = find(s, a.payload.id);
      if (!c || c.drawers.length >= KITCHEN_LIMITS.drawers.max) return;
      snapshot(s);
      if (c.type === 'open' || c.type === 'gap' || c.type === 'corner' || c.type === 'tall' || c.type === 'sink') c.type = 'shutter';
      c.drawers.push(newDrawer(clamp(a.payload.height ?? 6, KITCHEN_LIMITS.drawerHeight.min, KITCHEN_LIMITS.drawerHeight.max)));
      c.accessories = c.accessories.filter((x) => getAccessorySpec(x).group !== 'inner');
    },
    removeDrawer(s, a: PayloadAction<{ id: string; drawerId: string }>) {
      const c = find(s, a.payload.id);
      if (!c) return;
      snapshot(s);
      c.drawers = c.drawers.filter((d) => d.id !== a.payload.drawerId);
      if (c.type === 'drawers' && c.drawers.length === 0) c.type = 'shutter';
    },
    updateDrawer(s, a: PayloadAction<{ id: string; drawerId: string; patch: { height?: number; kind?: DrawerKind; insert?: DrawerInsert } }>) {
      const c = find(s, a.payload.id);
      const d = c?.drawers.find((x) => x.id === a.payload.drawerId);
      if (!d) return;
      snapshot(s);
      const p = a.payload.patch;
      if (p.height !== undefined) d.height = clamp(p.height, KITCHEN_LIMITS.drawerHeight.min, KITCHEN_LIMITS.drawerHeight.max);
      if (p.kind) d.kind = p.kind;
      if (p.insert) d.insert = p.insert;
    },
    toggleAccessory(s, a: PayloadAction<{ id: string; acc: KitchenAccessoryId }>) {
      const c = find(s, a.payload.id);
      if (!c) return;
      const has = c.accessories.includes(a.payload.acc);
      if (!has && accessorySize(a.payload.acc, c) === null) return;
      snapshot(s);
      if (has) {
        c.accessories = c.accessories.filter((x) => x !== a.payload.acc);
        return;
      }
      const group = getAccessorySpec(a.payload.acc).group;
      c.accessories = [...c.accessories.filter((x) => getAccessorySpec(x).group !== group), a.payload.acc];
      if (group === 'inner' && c.type === 'shutter' && a.payload.acc !== 'dish-rack') {
        c.drawers = [];
        c.shelves = 0;
      }
    },
    setMaterial(s, a: PayloadAction<{ slot: 'base' | 'wall' | 'loft' | 'internal' | 'handle' | 'all'; id: string }>) {
      snapshot(s);
      const cfg = s.config;
      const id = a.payload.id;
      switch (a.payload.slot) {
        case 'base': cfg.baseMaterialId = id; break;
        case 'wall': cfg.wallMaterialId = id; break;
        case 'loft': cfg.loftMaterialId = id; break;
        case 'internal': cfg.internalMaterialId = id; break;
        case 'handle': cfg.handleFinishId = id; break;
        case 'all':
          cfg.baseMaterialId = id;
          cfg.wallMaterialId = id;
          cfg.loftMaterialId = id;
          break;
      }
    },
    setHandleType(s, a: PayloadAction<HandleType>) {
      snapshot(s);
      s.config.handleType = a.payload;
      s.config.handleLength = undefined;
    },
    setHandleLength(s, a: PayloadAction<number>) {
      snapshot(s);
      s.config.handleLength = Math.max(0, Math.min(2400, Math.round(a.payload)));
    },
    setLoftHandle(s, a: PayloadAction<'knob' | 'none'>) {
      snapshot(s);
      s.config.loftHandle = a.payload;
    },
    setShutterStyle(s, a: PayloadAction<ShutterStyle>) {
      snapshot(s);
      s.config.shutterStyle = a.payload;
    },
    setCountertop(s, a: PayloadAction<{ id?: string; include?: boolean }>) {
      snapshot(s);
      if (a.payload.id) s.config.countertopId = a.payload.id;
      if (a.payload.include !== undefined) s.config.includeCountertop = a.payload.include;
    },
    setDesignName(s, a: PayloadAction<string>) {
      s.config.name = a.payload.slice(0, 120);
      s.dirty = true;
    },
    undo(s) {
      const prev = s.past.pop();
      if (!prev) return;
      s.future.push(s.config);
      s.config = prev;
      s.dirty = true;
      if (s.selectedId && !find(s, s.selectedId)) s.selectedId = null;
    },
    redo(s) {
      const next = s.future.pop();
      if (!next) return;
      s.past.push(s.config);
      s.config = next;
      s.dirty = true;
    },
    toggleDoors(s) {
      s.doorsOpen = !s.doorsOpen;
      s.openParts = [];
    },
    toggleDrawers(s) {
      s.drawersOpen = !s.drawersOpen;
      s.openParts = [];
    },
    /** Click on a door or drawer in 3D: open it (or close it) by itself. */
    togglePart(s, a: PayloadAction<string>) {
      const i = s.openParts.indexOf(a.payload);
      if (i >= 0) s.openParts.splice(i, 1);
      else s.openParts.push(a.payload);
    },
    addLight(s, a: PayloadAction<LightKind>) {
      snapshot(s);
      const lights = (s.config.lights ??= []);
      const spec = getLightSpec(a.payload);
      const same = lights.find((l) => l.kind === a.payload);
      // Strips are one per room; a second tap on a fitting adds more of the same.
      if (same && (spec.strip || !spec.onWall)) {
        if (!spec.strip) same.qty = Math.min(spec.max, same.qty + 1);
        return;
      }
      const fresh = newLight(a.payload, lights[0]?.tone ?? 'warm');
      if (spec.onWall) fresh.wall = nextFreeWall(lights, a.payload);
      lights.push(fresh);
    },
    lightAllWalls(s) {
      snapshot(s);
      s.config.lights = withAllWallsLit(s.config.lights ?? [], roomWalls(s.config).map((w) => w.length));
    },
    addSuggestedLights(s) {
      snapshot(s);
      s.config.lights = suggestedLights(s.config.kind ?? 'kitchen');
    },
    updateLight(s, a: PayloadAction<{ id: string; patch: Partial<Pick<RoomLight, 'qty' | 'tone' | 'length' | 'wall' | 'watts'>> }>) {
      const l = s.config.lights?.find((x) => x.id === a.payload.id);
      if (!l) return;
      snapshot(s);
      const p = a.payload.patch;
      const spec = getLightSpec(l.kind);
      if (p.qty !== undefined) l.qty = Math.min(spec.max, Math.max(1, Math.round(p.qty)));
      if (p.tone) l.tone = p.tone;
      if ('length' in p) {
        if (p.length === undefined || p.length <= 0) delete l.length;
        else l.length = Math.min(1200, Math.max(6, half(p.length)));
      }
      if (p.wall !== undefined) l.wall = Math.min(2, Math.max(0, Math.round(p.wall)));
      if (p.watts !== undefined) l.watts = Math.min(MAX_WATTS, Math.max(1, Math.round(p.watts)));
    },
    setAllLightTones(s, a: PayloadAction<RoomLight['tone']>) {
      if (!s.config.lights?.length) return;
      snapshot(s);
      s.config.lights.forEach((l) => (l.tone = a.payload));
    },
    removeLight(s, a: PayloadAction<string>) {
      snapshot(s);
      s.config.lights = (s.config.lights ?? []).filter((l) => l.id !== a.payload);
    },
    /** Second tap on a light tile: take every light of that kind out. */
    removeLightKind(s, a: PayloadAction<LightKind>) {
      snapshot(s);
      s.config.lights = (s.config.lights ?? []).filter((l) => l.kind !== a.payload);
    },
    setView(s, a: PayloadAction<CameraView>) {
      s.view = a.payload;
      s.viewNonce += 1;
      s.autoRotate = false;
    },
    toggleAutoRotate(s) {
      s.autoRotate = !s.autoRotate;
    },
    toggleDimensions(s) {
      s.showDimensions = !s.showDimensions;
    },
    setMode(s, a: PayloadAction<AppMode>) {
      s.mode = a.payload;
      if (a.payload === 'presentation') s.selectedId = null;
      // Doors and drawers open only in the customer presentation: close them on the way out.
      else {
        s.doorsOpen = false;
        s.drawersOpen = false;
        s.openParts = [];
      }
    },
    setProjectName(s, a: PayloadAction<string>) {
      s.projectName = a.payload.slice(0, 120);
      s.dirty = true;
    },
    setCustomer(s, a: PayloadAction<string | null>) {
      s.customerId = a.payload;
      s.dirty = true;
    },
    setDiscount(s, a: PayloadAction<number>) {
      s.discountPercent = Math.min(100, Math.max(0, Number.isFinite(a.payload) ? a.payload : 0));
      s.dirty = true;
    },
    markSaved(s, a: PayloadAction<{ projectId: string }>) {
      s.projectId = a.payload.projectId;
      s.dirty = false;
    },
  },
});

export const kitchenActions = slice.actions;
export default slice.reducer;
