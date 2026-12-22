/** Formatting helpers (Indian number format, units). */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** ₹1,45,000 style formatting. */
export function formatINR(value: number): string {
  return inr.format(Math.round(value || 0));
}

export const MM_PER_INCH = 25.4;

/** mm → whole inches (rounded to the nearest ½ inch). */
export function mmToIn(mm: number): number {
  return Math.round((mm / MM_PER_INCH) * 2) / 2;
}

/** inches → mm (rounded to whole mm). */
export function inToMm(inches: number): number {
  return Math.round(inches * MM_PER_INCH);
}

/** Inches → 7' 6" style text. Half inches are shown as ½. */
export function inchesText(inches: number): string {
  const neg = inches < 0;
  const total = Math.round(Math.abs(inches) * 2) / 2;
  let ft = Math.floor(total / 12);
  let inch = total - ft * 12;
  if (inch >= 12) {
    ft += 1;
    inch -= 12;
  }
  const whole = Math.floor(inch);
  const half = inch - whole >= 0.5 ? '½' : '';
  const inchPart = `${whole || !half ? whole : ''}${half}"`;
  let out: string;
  if (ft === 0) out = inchPart;
  else if (inch === 0) out = `${ft}'`;
  else out = `${ft}' ${inchPart}`;
  return neg ? `-${out}` : out;
}

/** mm → 7' 6" style text (the app shows every size in feet and inches). */
export function ftIn(mm: number): string {
  return inchesText(mm / MM_PER_INCH);
}

/** Kept for older callers: now returns feet-inches only. */
export function mmWithFeet(mm: number): string {
  return ftIn(mm);
}

/**
 * Reads a size typed in feet / inches and returns INCHES, or null.
 * Accepts: 7'6"  7' 6  7 6  7.5  7.5ft  7ft 6in  90in  90"  2'  6"
 * A bare number is read as FEET (7.5 → 7' 6"), unless it ends in in / ".
 */
export function parseFeetInches(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/feet|foot/g, 'ft').replace(/inches|inch/g, 'in').replace(/”|″/g, '"').replace(/’|′/g, "'");
  if (!s) return null;
  // Millimetres ("700mm", "700 mm") and centimetres ("70cm").
  let m = s.match(/^(\d+(?:\.\d+)?)\s*mm$/);
  if (m) return Number(m[1]) / 25.4;
  m = s.match(/^(\d+(?:\.\d+)?)\s*cm$/);
  if (m) return (Number(m[1]) * 10) / 25.4;
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/);
  if (m) return Number(m[1]) * 12 + (m[2] ? Number(m[2]) : 0);
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|in)$/);
  if (m) return Number(m[1]);
  m = s.match(/^(\d+)\s*[\s-]\s*(\d+(?:\.\d+)?)$/);
  if (m) return Number(m[1]) * 12 + Number(m[2]);
  m = s.match(/^(\d+(?:\.\d+)?)$/);
  if (m) return Number(m[1]) * 12;
  return null;
}

/** mm × mm → square feet. 1 sq.ft = 92,903.04 mm². */
export function sqft(wMm: number, hMm: number): number {
  return (wMm * hMm) / 92903.04;
}

/** inches × inches → square feet. */
export function sqftIn(wIn: number, hIn: number): number {
  return (wIn * hIn) / 144;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
