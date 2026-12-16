/**
 * Shared helpers for the quotation module: labels, the room list, units,
 * quantity from dimensions, a live total that mirrors the server, and the
 * links a person opens themselves to call or message a customer.
 */
import type { CodeQuotation, ProjectType, QuoteItem, QuoteStatus } from '../journey/types';

export const PALETTE = {
  charcoal: '#252525',
  offWhite: '#F8F7F4',
  beige: '#C6A77B',
  beigeSoft: '#F3ECE1',
  beigePale: '#FAF6F0',
  surface: '#FFFFFF',
  grey: '#777777',
  line: '#ECE7DF',
  green: '#4F7A5A',
  greenSoft: '#E7F0E9',
  amber: '#A97A2B',
  amberSoft: '#F7EEDC',
  red: '#A2483D',
  redSoft: '#F6E4E1',
};

export const PROJECT_TYPES: { id: ProjectType; label: string; text: string }[] = [
  { id: 'full_home', label: 'Full Home Interior', text: 'Every room, from living to kitchen' },
  { id: 'kitchen', label: 'Kitchen', text: 'Modular kitchen only' },
  { id: 'wardrobe', label: 'Wardrobe', text: 'One or more wardrobes' },
  { id: 'custom', label: 'Custom Work', text: 'Pick the rooms yourself' },
];
export const projectTypeLabel = (t?: string) => PROJECT_TYPES.find((p) => p.id === t)?.label ?? 'Custom Work';
export const BHK_OPTIONS = ['1BHK', '2BHK', '3BHK', '4BHK', 'Villa', 'Other'];

export const ROOMS = ['Living Room', 'Master Bedroom', "Children's Bedroom", 'Guest Bedroom', 'Kitchen', 'TV Unit', 'Wardrobe', 'Pooja', 'Dining', 'Other'];
export const roomsFor = (t: ProjectType, bhk: string): string[] => {
  if (t === 'kitchen') return ['Kitchen'];
  if (t === 'wardrobe') return ['Wardrobe'];
  if (t === 'custom') return [];
  const beds = bhk === '1BHK' ? ['Master Bedroom'] : bhk === '2BHK' ? ['Master Bedroom', 'Guest Bedroom'] : ['Master Bedroom', "Children's Bedroom", 'Guest Bedroom'];
  return ['Living Room', ...beds, 'Kitchen', 'Pooja'];
};

export const UNITS = [
  { id: 'sqft', label: 'SFT' },
  { id: 'rft', label: 'RFT' },
  { id: 'nos', label: 'NOS' },
  { id: 'ls', label: 'LS' },
];
export const unitLabel = (u: string) => UNITS.find((x) => x.id === u.toLowerCase())?.label ?? (u === 'unit' ? 'NOS' : u.toUpperCase());

/** Quantity from the sizes in feet: SFT is length × height (or width), RFT is the length. NOS and LS keep the count typed. */
export function qtyFromDims(it: Pick<QuoteItem, 'length' | 'width' | 'height' | 'unit' | 'quantity'>): number | null {
  const l = Number(it.length) || 0;
  const other = Number(it.height) || Number(it.width) || 0;
  const u = it.unit.toLowerCase();
  if (u === 'sqft' && l && other) return Math.round(l * other * 100) / 100;
  if (u === 'rft' && l) return Math.round(l * 100) / 100;
  return null;
}

export const STATUSES: QuoteStatus[] = ['Draft', 'Sent', 'Viewed', 'Negotiation', 'Approved', 'Rejected', 'Expired'];
export const OPEN: QuoteStatus[] = ['Sent', 'Viewed', 'Negotiation'];

export type Money = Pick<CodeQuotation, 'items' | 'labour' | 'installation' | 'transport' | 'discount' | 'taxPercent' | 'gstMode'>;
/** The same sums the server makes, for the live preview while typing. */
export function liveTotals(d: Money) {
  const itemsTotal = d.items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.rate) || 0), 0);
  const charges = (+d.labour || 0) + (+d.installation || 0) + (+d.transport || 0);
  const subtotal = itemsTotal + charges;
  const taxable = Math.max(0, subtotal - (+d.discount || 0));
  const p = +d.taxPercent || 0;
  const tax = d.gstMode === 'inclusive' ? (taxable * p) / (100 + p) : (taxable * p) / 100;
  const grandTotal = d.gstMode === 'inclusive' ? taxable : taxable + tax;
  const r = (n: number) => Math.round(n * 100) / 100;
  return { itemsTotal: r(itemsTotal), charges: r(charges), subtotal: r(subtotal), taxable: r(taxable), tax: r(tax), grandTotal: r(grandTotal) };
}

export const blankItem = (room: string, unit = 'sqft'): QuoteItem => ({ room, name: '', description: '', size: '', material: '', hardware: '', finish: '', scope: '', length: null, width: null, height: null, quantity: 1, unit, rate: 0 });

/** Groups the items by room, keeping the order the rooms first appear in. */
export function byRoom(items: QuoteItem[]): { room: string; rows: { item: QuoteItem; index: number }[] }[] {
  const out: { room: string; rows: { item: QuoteItem; index: number }[] }[] = [];
  items.forEach((item, index) => {
    const room = item.room || 'Other';
    let g = out.find((x) => x.room === room);
    if (!g) out.push((g = { room, rows: [] }));
    g.rows.push({ item, index });
  });
  return out;
}

/** India mobile number in the form wa.me and tel: links need. */
export function intlPhone(phone: string) {
  const d = phone.replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith('91')) return d;
  return d;
}
/** Opens WhatsApp with a message ready; the person presses send there themselves. */
export const whatsappLink = (phone: string, text: string) => `https://wa.me/${intlPhone(phone)}?text=${encodeURIComponent(text)}`;
export const telLink = (phone: string) => `tel:+${intlPhone(phone)}`;

export const isoDay = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
