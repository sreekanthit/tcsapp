/**
 * The spec keeps prices out of design screens: prices live only in Quotations.
 * The older designers (kitchen, wardrobe, floor plan, customer presentation)
 * hide their estimated amount and "Generate quotation" button unless an admin
 * turns them back on in Settings. Saved on this computer.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'tcs.design.showPrices';
const EVT = 'tcs-design-prices';

function read(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setShowDesignPrices(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener('storage', cb); };
}

/** True only when an admin has turned design prices back on. */
export function useShowDesignPrices(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
