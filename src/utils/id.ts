/** Short random id, e.g. uid('sec') → "sec_k3j9x2a1". Good enough for client-side ids. */
export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
