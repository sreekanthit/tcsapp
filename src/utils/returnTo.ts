/**
 * Where the designer's back arrow goes. The Full house page sets it before opening a room,
 * so the arrow brings the designer back to that customer's house.
 */
const KEY = 'cubik.returnTo';

export function setReturnTo(path: string) {
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    /* storage unavailable: the arrow goes to the dashboard */
  }
}

/** Reads and clears the saved place; the dashboard when none was saved. */
export function takeReturnTo(): string {
  try {
    const p = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return p && p.startsWith('/') ? p : '/';
  } catch {
    return '/';
  }
}
