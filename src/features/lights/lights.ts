/**
 * Ceiling and wall lights for a room design.
 *
 * Each light is a kind (downlight, cove strip, wall washer …), a quantity and a
 * colour tone. Strips are priced per running ft; their length is worked out
 * from the design unless it is typed in. Rates are editable in
 * Price Management → Kitchen → Lighting, and the lights are quoted under their
 * own "Lighting" heading.
 */
import type { KitchenConfig, LightKind, LightRate, LightTone, PriceLine, RoomLight, UnitKind } from '../../types';
import { inchesText } from '../../utils/format';
import { uid } from '../../utils/id';
import { roomWalls, type KitchenLayout } from '../kitchen/layout';

export interface LightSpec {
  id: LightKind;
  place: 'ceiling' | 'wall';
  name: string;
  short: string;
  /** Running-ft strip (one per room, length instead of qty). */
  strip?: boolean;
  /** The light can be put on one wall. */
  onWall?: boolean;
  hint: string;
  /** Default power, worked out from defaultWatts (per fitting, or per metre for strips). */
  watt: string;
  /** Power choices for one fitting (per metre for strips). Never above 15 W. */
  wattChoices: number[];
  defaultWatts: number;
  /** Power the 3D glow was tuned for; the glow scales with watts / this. */
  refWatts: number;
  defaultQty: number;
  max: number;
}

export const LIGHT_SPECS: LightSpec[] = [
  { id: 'downlight', place: 'ceiling', name: 'Recessed downlight', short: 'Downlight', hint: 'Round LED in the false ceiling, the main light of the room', watt: '9 W', wattChoices: [6, 9, 12, 15], defaultWatts: 9, refWatts: 12, defaultQty: 4, max: 24 },
  { id: 'cob-spot', place: 'ceiling', name: 'COB spot light', short: 'COB spot', hint: 'Narrow beam over the counter or a feature', watt: '5 W', wattChoices: [3, 5, 7, 10], defaultWatts: 5, refWatts: 7, defaultQty: 3, max: 24 },
  { id: 'panel', place: 'ceiling', name: 'Surface panel light', short: 'Panel', hint: 'Square light fixed on the ceiling, no false ceiling needed', watt: '12 W', wattChoices: [6, 9, 12, 15], defaultWatts: 12, refWatts: 18, defaultQty: 2, max: 12 },
  { id: 'pendant', place: 'ceiling', name: 'Pendant light', short: 'Pendant', hint: 'Hanging light over the counter or a dining table', watt: '7 W', wattChoices: [5, 7, 9, 12], defaultWatts: 7, refWatts: 9, defaultQty: 2, max: 8 },
  { id: 'track', place: 'ceiling', name: 'Track light (per spot)', short: 'Track', hint: 'Spots on a ceiling track, priced per spot with the track', watt: '7 W', wattChoices: [5, 7, 10, 12], defaultWatts: 7, refWatts: 10, defaultQty: 4, max: 12 },
  { id: 'cove', place: 'ceiling', name: 'Cove LED strip', short: 'Cove strip', strip: true, hint: 'Hidden strip along the false ceiling edge, a soft glow', watt: '8 W / m', wattChoices: [5, 8, 10, 12], defaultWatts: 8, refWatts: 12, defaultQty: 1, max: 1 },
  { id: 'under-cabinet', place: 'wall', name: 'Under-cabinet LED profile', short: 'Under-cabinet', strip: true, hint: 'Aluminium profile under the overhead units, lights the counter', watt: '8 W / m', wattChoices: [5, 8, 10], defaultWatts: 8, refWatts: 10, defaultQty: 1, max: 1 },
  { id: 'wall-light', place: 'wall', name: 'Wall light', short: 'Wall light', onWall: true, hint: 'Decorative up and down light on the wall', watt: '5 W', wattChoices: [3, 5, 6, 9], defaultWatts: 5, refWatts: 6, defaultQty: 2, max: 12 },
  { id: 'wall-washer', place: 'wall', name: 'Wall washer', short: 'Wall washer', onWall: true, hint: 'Spot near the ceiling that washes the wall with light', watt: '7 W', wattChoices: [5, 7, 9, 12], defaultWatts: 7, refWatts: 7, defaultQty: 3, max: 12 },
  { id: 'profile-strip', place: 'wall', name: 'Shelf and niche profile light', short: 'Shelf profile', strip: true, hint: 'LED profile in open shelves, glass units and niches', watt: '8 W / m', wattChoices: [5, 8, 10], defaultWatts: 8, refWatts: 10, defaultQty: 1, max: 1 },
];

export const getLightSpec = (k: LightKind): LightSpec => LIGHT_SPECS.find((s) => s.id === k) ?? LIGHT_SPECS[0];

/** No light fitting goes above this (per fitting, or per metre for strips). */
export const MAX_WATTS = 15;
/** The power a light uses: its own choice, or its kind's default; never above 15 W. */
export const lightWatts = (l: Pick<RoomLight, 'kind' | 'watts'>): number => Math.min(MAX_WATTS, Math.max(1, l.watts ?? getLightSpec(l.kind).defaultWatts));
export const wattText = (l: Pick<RoomLight, 'kind' | 'watts'>): string => `${lightWatts(l)} W${getLightSpec(l.kind).strip ? ' / m' : ''}`;
/** A rate name without a wattage in it (old saved rates said "12 W"). */
const plainName = (n: string) => n.replace(/\s*\d+(\.\d+)?\s*W\b/g, '').trim();

export const DEFAULT_LIGHT_RATES: LightRate[] = [
  { id: 'downlight', name: 'Recessed downlight', price: 650 },
  { id: 'cob-spot', name: 'COB spot light', price: 850 },
  { id: 'panel', name: 'Surface panel light', price: 1200 },
  { id: 'pendant', name: 'Pendant light', price: 3500 },
  { id: 'track', name: 'Track light (per spot, with track)', price: 1800 },
  { id: 'cove', name: 'Cove LED strip with driver (per rft)', price: 180 },
  { id: 'under-cabinet', name: 'Under-cabinet LED profile (per rft)', price: 450 },
  { id: 'wall-light', name: 'Wall light', price: 1800 },
  { id: 'wall-washer', name: 'Wall washer', price: 1500 },
  { id: 'profile-strip', name: 'Shelf and niche LED profile (per rft)', price: 400 },
];

export const TONES: { id: LightTone; label: string; kelvin: string; color: string }[] = [
  { id: 'warm', label: 'Warm', kelvin: '3000K', color: '#ffc98a' },
  { id: 'neutral', label: 'Neutral', kelvin: '4000K', color: '#fff0d8' },
  { id: 'cool', label: 'Cool', kelvin: '6000K', color: '#e6efff' },
];
export const toneColor = (t: LightTone) => (TONES.find((x) => x.id === t) ?? TONES[0]).color;

/** Merges saved rates with the defaults (new light kinds get a default rate). */
export function withLightDefaults(saved?: Partial<LightRate>[] | null): LightRate[] {
  return DEFAULT_LIGHT_RATES.map((d) => {
    const s = saved?.find((r) => r.id === d.id);
    return { ...d, ...(s ?? {}), id: d.id };
  });
}

export function newLight(kind: LightKind, tone: LightTone = 'warm'): RoomLight {
  const spec = getLightSpec(kind);
  return { id: uid('lgt'), kind, qty: spec.strip ? 1 : spec.defaultQty, tone, watts: spec.defaultWatts, ...(spec.onWall ? { wall: 0 } : {}) };
}

/** Strip lengths (inches) a design gives when none is typed in. */
export type StripLengths = Record<'cove' | 'under-cabinet' | 'profile-strip', number>;

/** Strip lengths for a kitchen, TV unit or other wall unit design. */
export function kitchenStripLengths(cfg: KitchenConfig, layout: KitchenLayout): StripLengths {
  // Cove: along the false ceiling edge of all three walls of the room.
  const cove = roomWalls(cfg).reduce((a, w) => a + w.length, 0);
  const underCabinet = layout.boxes.filter((b) => b.cab.tier === 'wall' && b.cab.type !== 'gap').reduce((a, b) => a + b.width, 0);
  // Shelf profile: the open and glass boxes, else 4 ft.
  const lit = layout.boxes.filter((b) => b.cab.type === 'open' || b.cab.accessories.includes('profile-door'));
  const len = lit.reduce((a, b) => a + b.width, 0);
  return { cove, 'under-cabinet': underCabinet, 'profile-strip': len > 0 ? len : 48 };
}

/** Length a strip gets when none is typed in, inches. */
export function autoStripLength(kind: LightKind, cfg: KitchenConfig, layout: KitchenLayout): number {
  return kitchenStripLengths(cfg, layout)[kind as keyof StripLengths] ?? 0;
}

export function stripLength(l: RoomLight, cfg: KitchenConfig, layout: KitchenLayout): number {
  return l.length && l.length > 0 ? l.length : autoStripLength(l.kind, cfg, layout);
}

const stripLen = (l: RoomLight, strips: StripLengths) => (l.length && l.length > 0 ? l.length : strips[l.kind as keyof StripLengths] ?? 0);

/** Lights a new design gets with "Suggested lights", by unit kind. */
export function suggestedLights(kind: UnitKind): RoomLight[] {
  const set: Record<UnitKind, [LightKind, number?][]> = {
    kitchen: [['downlight', 4], ['under-cabinet']],
    utility: [['panel', 1], ['under-cabinet']],
    'tv-unit': [['cove'], ['wall-washer', 3], ['profile-strip']],
    crockery: [['downlight', 2], ['profile-strip']],
    'puja-unit': [['cob-spot', 2], ['profile-strip']],
  };
  return (set[kind] ?? set.kitchen).map(([k, q]) => ({ ...newLight(k), ...(q ? { qty: q } : {}) }));
}

/** One line per light kind and tone, under the "Lighting" heading. */
export function lightPriceLinesFor(lights: RoomLight[] | undefined, rates: LightRate[], strips: StripLengths): PriceLine[] {
  if (!lights?.length) return [];
  const out: PriceLine[] = [];
  const names = ['A', 'B', 'C'];
  for (const l of lights) {
    const spec = getLightSpec(l.kind);
    const rate = rates.find((r) => r.id === l.kind)?.price ?? 0;
    const tone = TONES.find((t) => t.id === l.tone) ?? TONES[0];
    if (spec.strip) {
      const len = stripLen(l, strips);
      const rft = Math.round((len / 12) * 100) / 100;
      const amount = Math.round(rft * rate);
      if (rft > 0 && amount > 0) out.push({ label: plainName(rates.find((r) => r.id === l.kind)?.name.replace(/ \(per rft\)/, '') ?? spec.name), detail: `${inchesText(len)} long, ${wattText(l)}, ${tone.label.toLowerCase()} white ${tone.kelvin}`, qty: rft, unit: 'rft', rate, amount, group: 'lights' });
    } else {
      const qty = Math.max(0, Math.round(l.qty));
      const where = spec.onWall ? `, wall ${names[Math.min(2, l.wall ?? 0)]}` : '';
      if (qty > 0 && rate > 0) out.push({ label: plainName(rates.find((r) => r.id === l.kind)?.name ?? spec.name), detail: `${wattText(l)}, ${tone.label.toLowerCase()} white ${tone.kelvin}${where}`, qty, unit: 'pc', rate, amount: qty * rate, group: 'lights' });
    }
  }
  return out;
}

export function lightPriceLines(lights: RoomLight[] | undefined, rates: LightRate[], cfg: KitchenConfig, layout: KitchenLayout): PriceLine[] {
  if (!lights?.length) return [];
  return lightPriceLinesFor(lights, rates, kitchenStripLengths(cfg, layout));
}

/** Short text for specifications, e.g. "4 downlights, under-cabinet profile 10'". */
export function lightsSummaryFor(lights: RoomLight[] | undefined, strips: StripLengths): string {
  if (!lights?.length) return '';
  return lights
    .map((l) => {
      const s = getLightSpec(l.kind);
      return s.strip ? `${s.short} ${inchesText(stripLen(l, strips))}` : `${l.qty} × ${lightWatts(l)} W ${s.short.toLowerCase()}${s.onWall ? ` (wall ${['A', 'B', 'C'][Math.min(2, l.wall ?? 0)]})` : ''}`;
    })
    .join(', ');
}

export function lightsSummary(lights: RoomLight[] | undefined, cfg: KitchenConfig, layout: KitchenLayout): string {
  if (!lights?.length) return '';
  return lightsSummaryFor(lights, kitchenStripLengths(cfg, layout));
}

/** Light kinds that make sense for a wardrobe (no pendants or under-cabinet strips). */
export const WARDROBE_LIGHT_KINDS: LightKind[] = ['downlight', 'cob-spot', 'panel', 'track', 'cove', 'wall-light', 'wall-washer', 'profile-strip'];

/** Lights a wardrobe gets with "Suggested lights". */
export function suggestedWardrobeLights(): RoomLight[] {
  return [{ ...newLight('downlight'), qty: 3 }, newLight('profile-strip'), { ...newLight('wall-washer'), qty: 2, wall: 0 }];
}

/** The wall a new wall fitting goes on: the first of A, B, C without one of that kind. */
export function nextFreeWall(lights: RoomLight[], kind: LightKind): number {
  for (let w = 0; w < 3; w++) if (!lights.some((l) => l.kind === kind && (l.wall ?? 0) === w)) return w;
  return 0;
}

/**
 * "Light all 3 walls": one wall washer line per wall, about one fitting every
 * 3 ft of wall (2 to 6). Other lights are kept.
 */
export function withAllWallsLit(lights: RoomLight[], wallLengths: number[]): RoomLight[] {
  const tone = lights[0]?.tone ?? 'warm';
  const kept = lights.filter((l) => l.kind !== 'wall-washer');
  const washers = wallLengths.slice(0, 3).map((len, w) => ({ ...newLight('wall-washer', tone), wall: w, qty: Math.min(6, Math.max(2, Math.round(len / 36))) }));
  return [...kept, ...washers];
}
