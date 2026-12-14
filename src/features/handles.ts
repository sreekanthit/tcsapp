/**
 * Handle styles and sizes, shared by the wardrobe and kitchen designers,
 * the 3D models, pricing and the quotation. Server-safe (no images).
 *
 * Lengths are in mm, centre to centre for bars, overall for profiles and
 * concealed pulls. 0 means "full height of the door" (profiles only).
 */
import type { HandleType, PricingRules } from '../types';

export interface HandleInfo {
  label: string;
  hint: string;
  /** Sizes the shop stocks. Empty: one size only. */
  lengths: number[];
  /** Size used until one is picked. */
  defaultLength: number;
  /** The size the price list rate is for; longer or shorter handles scale from it. */
  refLength: number;
}

export const HANDLE_INFO: Record<HandleType, HandleInfo> = {
  bar: { label: 'Bar', hint: 'Steel bar handle on the door', lengths: [128, 160, 224, 320, 450, 600], defaultLength: 224, refLength: 224 },
  profile: { label: 'Profile', hint: 'Slim aluminium profile along the edge', lengths: [300, 450, 600, 900, 1200, 0], defaultLength: 900, refLength: 900 },
  concealed: { label: 'Concealed', hint: 'Flush pull set into the shutter, nothing sticks out', lengths: [150, 200, 300, 450], defaultLength: 200, refLength: 200 },
  gola: { label: 'Gola', hint: 'Finger channel along the full door edge', lengths: [], defaultLength: 0, refLength: 0 },
  knob: { label: 'Knob', hint: 'Small round knob', lengths: [], defaultLength: 0, refLength: 0 },
  none: { label: 'None', hint: 'Push to open, no handle', lengths: [], defaultLength: 0, refLength: 0 },
};

export const HANDLE_ORDER: HandleType[] = ['bar', 'profile', 'concealed', 'gola', 'knob', 'none'];

export const DEFAULT_HANDLE_PRICES: Record<HandleType, number> = { none: 0, bar: 450, knob: 250, profile: 900, gola: 700, concealed: 1100 };

/** The handle size in mm (0 = full height) for a style, from what was saved. */
export function handleSize(type: HandleType, saved?: number): number {
  const info = HANDLE_INFO[type];
  if (!info.lengths.length) return 0;
  if (saved !== undefined && info.lengths.includes(saved)) return saved;
  return info.defaultLength;
}

/** "224 mm", "Full height" or "" for styles with one size. */
export function handleSizeText(type: HandleType, saved?: number): string {
  if (!HANDLE_INFO[type].lengths.length) return '';
  const s = handleSize(type, saved);
  return s === 0 ? 'Full height' : `${s} mm`;
}

/** Plain words for the quotation: "Concealed handle, 300 mm". */
export function handleText(type: HandleType, saved?: number): string {
  if (type === 'none') return 'Handle-less (push to open)';
  const size = handleSizeText(type, saved);
  return `${HANDLE_INFO[type].label} handle${size ? `, ${size}` : ''}`;
}

/** Price of one handle, scaled by size from the price list rate. */
export function handlePrice(rules: Pick<PricingRules, 'handlePrices'>, type: HandleType, saved?: number, doorMm = 2100): number {
  const base = rules.handlePrices?.[type] ?? DEFAULT_HANDLE_PRICES[type] ?? 0;
  const info = HANDLE_INFO[type];
  if (!info.lengths.length || !info.refLength) return base;
  const size = handleSize(type, saved) || doorMm;
  const f = Math.min(3, Math.max(0.6, size / info.refLength));
  return Math.round((base * f) / 10) * 10;
}
