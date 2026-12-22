/**
 * Redux slice for the Wardrobe Designer.
 *
 * Holds the design being edited plus viewer state (doors open, camera view,
 * presentation mode …). Every reducer validates and clamps its inputs, so the
 * 3D model and the price can never receive impossible values.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { HandleType, LightKind, RoomLight, ShutterStyle, ShutterType, WardrobeConfig, WardrobeSection } from '../../types';
import { getLightSpec, newLight, nextFreeWall, suggestedWardrobeLights, withAllWallsLit, MAX_WATTS } from '../lights/lights';
import { ROOM_WIDTH, roomWidthOf, snapWardrobeX, wardrobeRoomWalls } from './room';
import { configFromModel, getModel, LIMITS, BOARD } from './models';
import { fitSectionsToWidth, widthFromSections } from './layout';
import { uid } from '../../utils/id';

/**
 * Keeps the back wall the width it is shown at when boxes are added or widened, so the
 * space left on it goes down (an unset wall would otherwise grow with the wardrobe).
 */
function pinWall(cfg: WardrobeConfig) {
  if (cfg.room?.width === undefined) cfg.room = { ...(cfg.room ?? {}), width: roomWidthOf(cfg) };
}

export type CameraView = 'perspective' | 'front' | 'side' | 'internal' | 'top';
export type AppMode = 'edit' | 'presentation';

export interface DesignerState {
  config: WardrobeConfig;
  /** Undo / redo stacks of previous configurations. */
  past: WardrobeConfig[];
  future: WardrobeConfig[];
  doorsOpen: boolean;
  drawersOpen: boolean;
  view: CameraView;
  /** Bumped every time a view button is pressed so the same view can be re-applied. */
  viewNonce: number;
  autoRotate: boolean;
  showDimensions: boolean;
  mode: AppMode;
  selectedSectionId: string | null;
  /** Project currently open in the designer (null = unsaved new design). */
  projectId: string | null;
  projectName: string;
  customerId: string | null;
  discountPercent: number;
  dirty: boolean;
  /** Optional uploaded GLB model (object URL) that replaces the parametric model. */
  customGlbUrl: string | null;
  customGlbName: string | null;
  /** Shutters and drawers opened one by one with a click in 3D (their keys). */
  openParts: string[];
  /** A new design starts as an empty room until a wardrobe is chosen. */
  emptyRoom: boolean;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));

const initialConfig = (() => {
  const c = configFromModel(getModel('hinged-3door'));
  return { ...c, sections: fitSectionsToWidth(c.sections, c.width) };
})();

const initialState: DesignerState = {
  config: initialConfig,
  past: [],
  future: [],
  doorsOpen: false,
  drawersOpen: false,
  view: 'perspective',
  viewNonce: 0,
  autoRotate: false,
  showDimensions: true,
  mode: 'edit',
  selectedSectionId: null,
  projectId: null,
  projectName: 'Untitled wardrobe design',
  customerId: null,
  discountPercent: 0,
  dirty: false,
  customGlbUrl: null,
  customGlbName: null,
  openParts: [],
  emptyRoom: false,
};

/** Save the current config on the undo stack before changing it. */
function snapshot(state: DesignerState) {
  state.past.push(JSON.parse(JSON.stringify(state.config)));
  if (state.past.length > 50) state.past.shift();
  state.future = [];
  state.dirty = true;
}

const designerSlice = createSlice({
  name: 'designer',
  initialState,
  reducers: {
    /** Start a new design from a preset model. */
    loadModel(state, action: PayloadAction<string>) {
      snapshot(state);
      const c = configFromModel(getModel(action.payload));
      const { lights, room } = state.config;
      // Keep the room; a wardrobe put into an empty room goes in the middle of the back wall.
      const keptRoom = room ? { ...room, ...(state.emptyRoom ? { x: 0 } : {}) } : undefined;
      state.config = { ...c, sections: fitSectionsToWidth(c.sections, c.width), ...(lights?.length ? { lights } : {}), ...(keptRoom ? { room: keptRoom } : {}) };
      state.emptyRoom = false;
      state.selectedSectionId = null;
      state.customGlbUrl = null;
      state.customGlbName = null;
    },
    /** Open an existing saved project. */
    openDesign(state, action: PayloadAction<{ config: WardrobeConfig; projectId: string | null; projectName: string; customerId: string | null; discountPercent: number }>) {
      state.config = action.payload.config;
      state.projectId = action.payload.projectId;
      state.projectName = action.payload.projectName;
      state.customerId = action.payload.customerId;
      state.discountPercent = action.payload.discountPercent;
      state.past = [];
      state.future = [];
      state.dirty = false;
      state.selectedSectionId = null;
      state.emptyRoom = false;
    },
    /** A new design. Without a preset it starts as an empty room: pick a wardrobe to place it. */
    newDesign(state, action: PayloadAction<{ customerId: string | null; projectName: string; modelId?: string }>) {
      const c = configFromModel(getModel(action.payload.modelId ?? 'hinged-3door'));
      state.config = { ...c, sections: fitSectionsToWidth(c.sections, c.width) };
      state.projectId = null;
      state.projectName = action.payload.projectName;
      state.customerId = action.payload.customerId;
      state.discountPercent = 0;
      state.past = [];
      state.future = [];
      state.dirty = true;
      state.selectedSectionId = null;
      state.emptyRoom = !action.payload.modelId;
    },
    /** Takes the wardrobe out, leaving the empty room. */
    emptyTheRoom(state) {
      state.emptyRoom = true;
      state.selectedSectionId = null;
      state.openParts = [];
    },

    /* ---------------- Room and position ---------------- */
    setRoom(state, action: PayloadAction<{ width?: number; falseCeiling?: boolean }>) {
      snapshot(state);
      const room = (state.config.room ??= {});
      const { width, falseCeiling } = action.payload;
      if (width !== undefined) room.width = clamp(width, Math.max(ROOM_WIDTH.min, Math.ceil(state.config.width / 25.4)), ROOM_WIDTH.max);
      if (falseCeiling !== undefined) room.falseCeiling = falseCeiling;
    },
    /** Slides the wardrobe along the back wall (centre from the middle of the wall, inches). */
    moveWardrobe(state, action: PayloadAction<{ x: number; snapshot?: boolean; exact?: boolean }>) {
      if (action.payload.snapshot) snapshot(state);
      const room = (state.config.room ??= {});
      // Fix the room width while moving, so later size changes don't move the walls.
      room.width ??= roomWidthOf(state.config);
      room.x = snapWardrobeX(state.config, action.payload.x, action.payload.exact);
      state.dirty = true;
    },

    /* ---------------- Dimensions ---------------- */
    setDimension(state, action: PayloadAction<{ key: 'width' | 'height' | 'depth' | 'loftHeight' | 'bodyHeight'; value: number }>) {
      const { key, value } = action.payload;
      if (key === 'bodyHeight') {
        // The wardrobe without its loft; the loft stays as it is on top.
        snapshot(state);
        const loft = state.config.loftHeight;
        const body = clamp(value, 1200, LIMITS.height.max - loft);
        state.config.height = body + loft;
        return;
      }
      const lim = LIMITS[key];
      snapshot(state);
      if (key === 'width') {
        // Overall width must leave at least the minimum width for every bay.
        const minForBays = state.config.sections.length * LIMITS.sectionWidth.min + (state.config.sections.length + 1) * BOARD;
        const maxForBays = state.config.sections.length * LIMITS.sectionWidth.max + (state.config.sections.length + 1) * BOARD;
        const w = clamp(value, Math.max(lim.min, minForBays), Math.min(lim.max, maxForBays));
        state.config.width = w;
        state.config.sections = fitSectionsToWidth(state.config.sections, w);
      } else if (key === 'loftHeight') {
        // The wardrobe below keeps its height; the loft grows or shrinks on top, up to the ceiling.
        const body = state.config.height - state.config.loftHeight;
        let v = clamp(value, lim.min, lim.max);
        // A loft below 250 mm is not useful; treat as "no loft".
        if (v > 0 && v < 250) v = 250;
        v = Math.min(v, LIMITS.height.max - body);
        state.config.loftHeight = Math.max(0, v);
        state.config.height = body + state.config.loftHeight;
      } else {
        state.config[key] = clamp(value, lim.min, lim.max);
        if (key === 'height' && state.config.height - state.config.loftHeight < 1200) {
          state.config.loftHeight = Math.max(0, state.config.height - 1200);
        }
      }
    },

    /* ---------------- Sections (bays) ---------------- */
    setSectionWidth(state, action: PayloadAction<{ id: string; width: number }>) {
      pinWall(state.config);
      snapshot(state);
      const sec = state.config.sections.find((s) => s.id === action.payload.id);
      if (!sec) return;
      sec.width = clamp(action.payload.width, LIMITS.sectionWidth.min, LIMITS.sectionWidth.max);
      state.config.width = Math.min(LIMITS.width.max, widthFromSections(state.config.sections));
    },
    updateSection(state, action: PayloadAction<{ id: string; patch: Partial<Pick<WardrobeSection, 'drawers' | 'shelves' | 'hanging'>> }>) {
      const sec = state.config.sections.find((s) => s.id === action.payload.id);
      if (!sec) return;
      snapshot(state);
      const p = action.payload.patch;
      if (p.drawers !== undefined) sec.drawers = clamp(p.drawers, LIMITS.drawers.min, LIMITS.drawers.max);
      if (p.shelves !== undefined) sec.shelves = clamp(p.shelves, LIMITS.shelves.min, LIMITS.shelves.max);
      if (p.hanging !== undefined) sec.hanging = p.hanging;
    },
    /** Adds a new bay to the right; the wardrobe gets wider. */
    /** Adds a bay (box) on the right. Optional width in mm (default 2 ft). */
    addSection(state, action: PayloadAction<number | undefined>) {
      if (state.config.sections.length >= LIMITS.sections.max) return;
      const wanted = Math.round(action.payload ?? 610);
      const newWidth = Math.min(LIMITS.sectionWidth.max, Math.max(LIMITS.sectionWidth.min, wanted));
      if (state.config.width + newWidth + BOARD > LIMITS.width.max) return;
      snapshot(state);
      pinWall(state.config);
      const sec: WardrobeSection = { id: uid('sec'), width: newWidth, drawers: 0, shelves: 4, hanging: false };
      state.config.sections.push(sec);
      state.config.width = widthFromSections(state.config.sections);
      state.selectedSectionId = sec.id;
    },
    /** Moves a box (bay) to another place in the wardrobe (index from the left). */
    moveSectionTo(state, action: PayloadAction<{ id: string; index: number; snapshot?: boolean }>) {
      const secs = state.config.sections;
      const i = secs.findIndex((s) => s.id === action.payload.id);
      if (i < 0) return;
      const j = Math.max(0, Math.min(secs.length - 1, Math.round(action.payload.index)));
      if (i === j) return;
      if (action.payload.snapshot !== false) snapshot(state);
      else state.dirty = true;
      const [sec] = secs.splice(i, 1);
      secs.splice(j, 0, sec);
      state.openParts = [];
    },
    /** Adds a partition: splits a bay into two, keeping the overall width. */
    splitSection(state, action: PayloadAction<string>) {
      const i = state.config.sections.findIndex((s) => s.id === action.payload);
      if (i < 0 || state.config.sections.length >= LIMITS.sections.max) return;
      const sec = state.config.sections[i];
      const half = Math.floor((sec.width - BOARD) / 2);
      if (half < LIMITS.sectionWidth.min) return;
      snapshot(state);
      const right: WardrobeSection = { id: uid('sec'), width: sec.width - BOARD - half, drawers: 0, shelves: Math.max(1, Math.ceil(sec.shelves / 2)), hanging: false };
      sec.width = half;
      state.config.sections.splice(i + 1, 0, right);
    },
    /** Removes a bay; its width is given to the neighbour so the wardrobe keeps its width. */
    removeSection(state, action: PayloadAction<{ id: string; keepWidth: boolean }>) {
      const secs = state.config.sections;
      if (secs.length <= LIMITS.sections.min) return;
      const i = secs.findIndex((s) => s.id === action.payload.id);
      if (i < 0) return;
      snapshot(state);
      const [removed] = secs.splice(i, 1);
      if (action.payload.keepWidth) {
        const n = secs[Math.max(0, i - 1)];
        n.width = Math.min(LIMITS.sectionWidth.max, n.width + removed.width + BOARD);
      }
      state.config.width = widthFromSections(secs);
      if (state.selectedSectionId === removed.id) state.selectedSectionId = null;
    },
    selectSection(state, action: PayloadAction<string | null>) {
      state.selectedSectionId = action.payload;
    },

    /* ---------------- Shutters, handles, materials ---------------- */
    setShutterType(state, action: PayloadAction<ShutterType>) {
      snapshot(state);
      state.config.shutterType = action.payload;
    },
    setShutterStyle(state, action: PayloadAction<ShutterStyle>) {
      snapshot(state);
      state.config.shutterStyle = action.payload;
    },
    setHandleType(state, action: PayloadAction<HandleType>) {
      snapshot(state);
      state.config.handleType = action.payload;
      state.config.handleLength = undefined;
    },
    setHandleLength(state, action: PayloadAction<number>) {
      snapshot(state);
      state.config.handleLength = Math.max(0, Math.min(2400, Math.round(action.payload)));
    },
    setMaterial(state, action: PayloadAction<{ slot: 'external' | 'internal' | 'handle'; id: string }>) {
      snapshot(state);
      const { slot, id } = action.payload;
      if (slot === 'external') state.config.externalMaterialId = id;
      if (slot === 'internal') state.config.internalMaterialId = id;
      if (slot === 'handle') state.config.handleFinishId = id;
    },
    toggleAccessory(state, action: PayloadAction<string>) {
      snapshot(state);
      const list = state.config.accessories;
      const i = list.indexOf(action.payload);
      if (i >= 0) list.splice(i, 1);
      else list.push(action.payload);
    },

    /* ---------------- Room lights ---------------- */
    addLight(state, action: PayloadAction<LightKind>) {
      snapshot(state);
      const lights = (state.config.lights ??= []);
      const spec = getLightSpec(action.payload);
      const same = lights.find((l) => l.kind === action.payload);
      // Strips are one per room; a second tap on a fitting adds more of the same.
      if (same && (spec.strip || !spec.onWall)) {
        if (!spec.strip) same.qty = Math.min(spec.max, same.qty + 1);
        return;
      }
      const fresh = newLight(action.payload, lights[0]?.tone ?? 'warm');
      if (spec.onWall) fresh.wall = nextFreeWall(lights, action.payload);
      lights.push(fresh);
    },
    addSuggestedLights(state) {
      snapshot(state);
      state.config.lights = suggestedWardrobeLights();
    },
    lightAllWalls(state) {
      snapshot(state);
      state.config.lights = withAllWallsLit(state.config.lights ?? [], wardrobeRoomWalls(state.config).map((w) => w.length));
    },
    updateLight(state, action: PayloadAction<{ id: string; patch: Partial<Pick<RoomLight, 'qty' | 'tone' | 'length' | 'wall' | 'watts'>> }>) {
      const l = state.config.lights?.find((x) => x.id === action.payload.id);
      if (!l) return;
      snapshot(state);
      const p = action.payload.patch;
      const spec = getLightSpec(l.kind);
      if (p.qty !== undefined) l.qty = Math.min(spec.max, Math.max(1, Math.round(p.qty)));
      if (p.tone) l.tone = p.tone;
      if ('length' in p) {
        if (p.length === undefined || p.length <= 0) delete l.length;
        else l.length = Math.min(1200, Math.max(6, Math.round(p.length * 2) / 2));
      }
      if (p.wall !== undefined) l.wall = Math.min(2, Math.max(0, Math.round(p.wall)));
      if (p.watts !== undefined) l.watts = Math.min(MAX_WATTS, Math.max(1, Math.round(p.watts)));
    },
    removeLight(state, action: PayloadAction<string>) {
      snapshot(state);
      state.config.lights = (state.config.lights ?? []).filter((l) => l.id !== action.payload);
    },
    /** Second tap on a light tile: take every light of that kind out. */
    removeLightKind(state, action: PayloadAction<LightKind>) {
      snapshot(state);
      state.config.lights = (state.config.lights ?? []).filter((l) => l.kind !== action.payload);
    },

    /* ---------------- Undo / redo ---------------- */
    undo(state) {
      const prev = state.past.pop();
      if (!prev) return;
      state.future.push(state.config);
      state.config = prev;
      state.dirty = true;
    },
    redo(state) {
      const next = state.future.pop();
      if (!next) return;
      state.past.push(state.config);
      state.config = next;
      state.dirty = true;
    },

    /* ---------------- Viewer ---------------- */
    setDoorsOpen(state, action: PayloadAction<boolean>) {
      state.doorsOpen = action.payload;
      if (!action.payload) state.drawersOpen = false;
      state.openParts = [];
    },
    setDrawersOpen(state, action: PayloadAction<boolean>) {
      state.drawersOpen = action.payload;
      if (action.payload) state.doorsOpen = true;
      state.openParts = [];
    },
    /** Click on a shutter or drawer in 3D: open (swing or slide) or close just that one. */
    togglePart(state, action: PayloadAction<string>) {
      const i = state.openParts.indexOf(action.payload);
      if (i >= 0) state.openParts.splice(i, 1);
      else state.openParts.push(action.payload);
    },
    setView(state, action: PayloadAction<CameraView>) {
      state.view = action.payload;
      state.viewNonce += 1;
      if (action.payload === 'internal' && state.mode === 'presentation') state.doorsOpen = true;
    },
    setAutoRotate(state, action: PayloadAction<boolean>) {
      state.autoRotate = action.payload;
    },
    setShowDimensions(state, action: PayloadAction<boolean>) {
      state.showDimensions = action.payload;
    },
    setMode(state, action: PayloadAction<AppMode>) {
      state.mode = action.payload;
      // Doors and drawers open only in the customer presentation: close them on the way out.
      if (action.payload !== 'presentation') {
        state.doorsOpen = false;
        state.drawersOpen = false;
        state.openParts = [];
        if (state.view === 'internal') {
          state.view = 'perspective';
          state.viewNonce += 1;
        }
      }
    },
    setCustomGlb(state, action: PayloadAction<{ url: string; name: string } | null>) {
      state.customGlbUrl = action.payload?.url ?? null;
      state.customGlbName = action.payload?.name ?? null;
    },

    /* ---------------- Project meta ---------------- */
    setProjectName(state, action: PayloadAction<string>) {
      state.projectName = action.payload.slice(0, 120);
      state.dirty = true;
    },
    setCustomer(state, action: PayloadAction<string | null>) {
      state.customerId = action.payload;
      state.dirty = true;
    },
    setDiscount(state, action: PayloadAction<number>) {
      state.discountPercent = Math.min(100, Math.max(0, Number(action.payload) || 0));
      state.dirty = true;
    },
    markSaved(state, action: PayloadAction<string>) {
      state.projectId = action.payload;
      state.dirty = false;
    },
  },
});

export const designerActions = designerSlice.actions;
export default designerSlice.reducer;
