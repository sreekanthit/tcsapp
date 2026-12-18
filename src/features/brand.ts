/**
 * The company shown on screens and printed on PDFs.
 *
 * The Cubik Spaces is the default (and the only company in the online demo).
 * When another company signs in, applyBrand() swaps in its name, logo and
 * colours, so every screen and PDF reads as that company's own.
 * Server-safe: no image imports here.
 */
export interface BrandInfo {
  name: string;
  tagline: string;
  /** The company number printed on the logo. */
  phone: string;
  /** A company's own logo as a data URL. Null means use The Cubik Spaces mark. */
  logo: string | null;
  /** Main colour (sidebar, buttons). */
  primary: string;
  /** Highlight colour (active menu item, badges). */
  accent: string;
  /** Short code used in initials and document numbers (TCS, GNH...). */
  code: string;
  /** True for The Cubik Spaces itself. */
  isOwner: boolean;
}

export const CUBIK_BRAND: Readonly<BrandInfo> = {
  name: 'The Cubik Spaces',
  tagline: 'Interiors & Architecture',
  phone: '+91-8074553374',
  logo: null,
  primary: '#252525',
  accent: '#C6A77B',
  code: 'TCS',
  isOwner: true,
};

/** Live brand. Modules read BRAND.name etc. at the moment they draw, so changes show at once. */
export const BRAND: BrandInfo = { ...CUBIK_BRAND };

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;

/** For React: re-render when the brand changes. */
export function subscribeBrand(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const brandVersion = () => version;

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Switch to a company's look. Pass null to go back to The Cubik Spaces. */
export function applyBrand(company: { name: string; tagline?: string; phone?: string; logo?: string | null; primaryColor?: string; accentColor?: string; code?: string; isOwner?: boolean } | null) {
  if (!company || company.isOwner) {
    Object.assign(BRAND, CUBIK_BRAND);
    // The owner can still set its own colours and logo, but keeps the Cubik mark by default.
    if (company) {
      if (company.logo) BRAND.logo = company.logo;
      if (company.primaryColor && HEX.test(company.primaryColor)) BRAND.primary = company.primaryColor;
      if (company.accentColor && HEX.test(company.accentColor)) BRAND.accent = company.accentColor;
    }
  } else {
    Object.assign(BRAND, {
      name: company.name || 'Your company',
      tagline: company.tagline ?? '',
      phone: company.phone ?? '',
      logo: company.logo ?? null,
      primary: company.primaryColor && HEX.test(company.primaryColor) ? company.primaryColor : CUBIK_BRAND.primary,
      accent: company.accentColor && HEX.test(company.accentColor) ? company.accentColor : CUBIK_BRAND.accent,
      code: company.code || initials(company.name),
      isOwner: false,
    } satisfies BrandInfo);
  }
  version += 1;
  listeners.forEach((l) => l());
}

/** "Green Nest Homes" -> "GN" */
export function initials(name: string): string {
  const words = name.replace(/^the\s+/i, '').split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? 'C').slice(0, 2)).toUpperCase();
}

const PLACEHOLDER_PHONES = ['', '+91 00000 00000'];

/** The phone to print: the one saved in Price Management, or the brand's number if none was saved. */
export function companyPhone(saved: string | undefined): string {
  const p = (saved ?? '').trim();
  return PLACEHOLDER_PHONES.includes(p) ? BRAND.phone : p;
}

/** "#C6A77B" + 0.16 -> "rgba(198,167,123,0.16)" */
export function alpha(hex: string, a: number): string {
  const m = HEX.test(hex) ? hex : '#C6A77B';
  const n = parseInt(m.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
