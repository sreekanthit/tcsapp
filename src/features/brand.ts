/** Company details taken from The Cubik Spaces logo. Server-safe (no images). */
export const BRAND = {
  name: 'The Cubik Spaces',
  tagline: 'Interiors & Architecture',
  /** The company number printed on the logo. */
  phone: '+91-8074553374',
};

const PLACEHOLDER_PHONES = ['', '+91 00000 00000'];

/** The phone to print: the one saved in Price Management, or the logo's number if none was saved. */
export function companyPhone(saved: string | undefined): string {
  const p = (saved ?? '').trim();
  return PLACEHOLDER_PHONES.includes(p) ? BRAND.phone : p;
}
