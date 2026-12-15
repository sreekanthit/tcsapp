/**
 * Preset wardrobe designs ("Wardrobe models").
 *
 * Each preset is a starting configuration. The 3D model is built from these
 * numbers parametrically (see three/models/ParametricWardrobe.tsx), so every
 * dimension remains editable.
 *
 * When real Blender models are ready, set `glbUrl` on a preset
 * (e.g. '/models/sliding-3door.glb') and the viewer will load that GLB file
 * instead and still apply the selected laminates by mesh name.
 */
import type { WardrobeConfig, WardrobeModel, WardrobeSection } from '../../types';
import { uid } from '../../utils/id';

const s = (width: number, drawers: number, shelves: number, hanging: boolean): Omit<WardrobeSection, 'id'> => ({
  width,
  drawers,
  shelves,
  hanging,
});

type PresetSection = Omit<WardrobeSection, 'id'>;

function preset(
  id: string,
  name: string,
  description: string,
  base: Omit<WardrobeModel['config'], 'sections'> & { sections: PresetSection[] },
): WardrobeModel {
  return { id, name, description, config: { ...base, sections: base.sections.map((x) => ({ ...x, id: '' })) } };
}

/** Standard wardrobe: 7 ft body with a 2 ft loft on top (total 9 ft, under the 9' 6" ceiling). */
export const STD_BODY = 2134;
export const STD_LOFT = 610;
const STD_HEIGHT = STD_BODY + STD_LOFT;

export const WARDROBE_MODELS: WardrobeModel[] = [
  preset('hinged-2door', '2-Door Hinged', 'Compact wardrobe for kids or guest rooms, with one hanging bay, one shelf bay and a loft.', {
    width: 1200, height: STD_HEIGHT, depth: 600, loftHeight: STD_LOFT,
    sections: [s(580, 0, 1, true), s(580, 2, 4, false)],
    shutterType: 'hinged', shutterStyle: 'flat', handleType: 'bar',
    externalMaterialId: 'mt-ivory', internalMaterialId: 'in-frost', handleFinishId: 'hf-gold',
    accessories: ['soft-close'],
  }),
  preset('hinged-3door', '3-Door Hinged with Loft', 'The classic master-bedroom wardrobe with a loft for suitcases.', {
    width: 1800, height: STD_HEIGHT, depth: 600, loftHeight: STD_LOFT,
    sections: [s(580, 0, 5, false), s(580, 0, 1, true), s(580, 3, 2, false)],
    shutterType: 'hinged', shutterStyle: 'grooved', handleType: 'profile',
    externalMaterialId: 'wd-oak', internalMaterialId: 'in-frost', handleFinishId: 'hf-black',
    accessories: ['soft-close', 'led-profile'],
  }),
  preset('sliding-2door', '2-Door Sliding', 'Space-saving sliding wardrobe — ideal when the room is narrow.', {
    width: 1800, height: STD_HEIGHT, depth: 620, loftHeight: STD_LOFT,
    sections: [s(880, 2, 2, true), s(880, 0, 6, false)],
    shutterType: 'sliding', shutterStyle: 'framed', handleType: 'gola',
    externalMaterialId: 'gl-cappuccino', internalMaterialId: 'in-maple', handleFinishId: 'hf-steel',
    accessories: ['soft-close'],
  }),
  preset('sliding-3door', '3-Door Sliding Premium', 'Wide sliding wardrobe with glass shutters and premium internal fittings.', {
    width: 2400, height: STD_HEIGHT, depth: 650, loftHeight: STD_LOFT,
    sections: [s(780, 0, 6, false), s(780, 2, 1, true), s(780, 3, 2, true)],
    shutterType: 'sliding', shutterStyle: 'glass', handleType: 'profile',
    externalMaterialId: 'ac-taupe', internalMaterialId: 'in-oak', handleFinishId: 'hf-gold',
    accessories: ['soft-close', 'led-profile', 'trouser-rack'],
  }),
  preset('walkin-4bay', '4-Bay Walk-in Style', 'Large 4-bay wardrobe for a dressing area with drawers and long hanging.', {
    width: 2700, height: STD_HEIGHT, depth: 600, loftHeight: STD_LOFT,
    sections: [s(650, 0, 1, true), s(650, 4, 3, false), s(650, 2, 1, true), s(650, 0, 7, false)],
    shutterType: 'hinged', shutterStyle: 'framed', handleType: 'knob',
    externalMaterialId: 'mt-sage', internalMaterialId: 'in-maple', handleFinishId: 'hf-gold',
    accessories: ['soft-close', 'led-profile', 'jewellery-tray', 'mirror'],
  }),
];

/** Board thickness used everywhere (18 mm plywood). */
export const BOARD = 18;

/** Allowed range for every user-editable dimension (mm). Used for validation. */
export const LIMITS = {
  width: { min: 600, max: 4800 },
  height: { min: 900, max: 2896 },
  depth: { min: 350, max: 750 },
  loftHeight: { min: 0, max: 900 },
  sectionWidth: { min: 300, max: 1200 },
  drawers: { min: 0, max: 4 },
  shelves: { min: 0, max: 8 },
  sections: { min: 1, max: 8 },
};

/** Build a fresh, editable configuration from a preset (gives sections real ids). */
export function configFromModel(model: WardrobeModel): WardrobeConfig {
  return {
    ...model.config,
    modelId: model.id,
    name: model.name,
    sections: model.config.sections.map((sec) => ({ ...sec, id: uid('sec') })),
  };
}

export function getModel(id: string): WardrobeModel {
  return WARDROBE_MODELS.find((m) => m.id === id) ?? WARDROBE_MODELS[1];
}
