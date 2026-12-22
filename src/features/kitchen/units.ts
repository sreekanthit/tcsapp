/**
 * How sizes are written in the kitchen designer: feet and inches (the Indian
 * carpenter's way) or millimetres (the way furniture CAD programs and factory
 * cutting lists write them). Sizes are always stored in inches; this only
 * changes how they are shown and typed. The choice is remembered on this device.
 */
import { useSyncExternalStore } from 'react';
import { inchesText } from '../../utils/format';

export type DimUnit = 'ft-in' | 'mm';

const KEY = 'cubik.kitchen.dimUnit';
let unit: DimUnit = (() => {
  try {
    return localStorage.getItem(KEY) === 'ft-in' ? 'ft-in' : 'mm';
  } catch {
    return 'mm';
  }
})();
const subs = new Set<() => void>();

export function getDimUnit(): DimUnit {
  return unit;
}

export function setDimUnit(u: DimUnit) {
  unit = u;
  try {
    localStorage.setItem(KEY, u);
  } catch {
    /* private mode: keep it for this session only */
  }
  subs.forEach((f) => f());
}

export function useDimUnit(): DimUnit {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => unit,
  );
}

/** Inches to whole millimetres. */
export const toMm = (inches: number) => Math.round(inches * 25.4);
/** Millimetres to inches. */
export const fromMm = (mm: number) => mm / 25.4;

/** A size in the chosen unit: "700" (mm) or "2' 3½"". */
export function lengthText(inches: number, u: DimUnit = unit): string {
  return u === 'mm' ? String(toMm(inches)) : inchesText(inches);
}

/** Same as lengthText, with "mm" after millimetre sizes (for labels that stand alone). */
export function lengthLabel(inches: number, u: DimUnit = unit): string {
  return u === 'mm' ? `${toMm(inches)} mm` : inchesText(inches);
}
