/** Input validation used by forms (returns { field: message } for each problem). */

export function validateCustomer(c: { name: string; phone: string; email: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (c.name.trim().length < 2) e.name = 'Enter the customer name';
  // Indian mobile: 10 digits starting 6–9, optional +91 / 0 prefix, spaces allowed.
  const digits = c.phone.replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) e.phone = 'Enter a valid 10-digit mobile number';
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) e.email = 'Enter a valid email';
  return e;
}

/** Parses a number from a text field; returns null if invalid. */
export function parseNumber(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
