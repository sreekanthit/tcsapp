/**
 * Turns quotation line items into the rows of the "Pricing Quotation"
 * document: reference (K1, W1…), category, width / depth / height, shutter and
 * carcass finishes. Shared by the quotation screen, its PDF, CSV and Excel.
 */
import type { QuoteItem } from './types';

export type QuoteKind = 'kitchen' | 'wardrobe' | 'tv' | 'bed' | 'storage' | 'study' | 'ceiling' | 'other';

const KINDS: [QuoteKind, RegExp, string, string][] = [
  ['kitchen', /kitchen|pantry|crockery|utility/i, 'K', 'Modular kitchen'],
  ['wardrobe', /wardrobe|closet|walk.?in|loft/i, 'W', 'Wardrobe'],
  ['tv', /tv|entertainment|media/i, 'T', 'TV unit'],
  ['bed', /bed|cot/i, 'B', 'Bed'],
  ['study', /study|desk|office|work/i, 'S', 'Study'],
  ['ceiling', /ceiling|light|false/i, 'L', 'Ceiling & lights'],
  ['storage', /storage|shoe|vanity|cabinet|shelf|book|pooja|bar|console/i, 'C', 'Storage'],
];

export function kindOf(it: Pick<QuoteItem, 'room' | 'description' | 'scope'>): QuoteKind {
  const text = `${it.room} ${it.description} ${it.scope}`;
  for (const [k, re] of KINDS) if (re.test(text)) return k;
  return 'other';
}
const meta = (k: QuoteKind) => KINDS.find((x) => x[0] === k);
export const categoryLabel = (k: QuoteKind) => meta(k)?.[3] ?? 'Other';

/** "2500 × 2400 × 600 mm" → { w, h, d, unit }. Size is width × height × depth. */
export function parseSize(size: string): { w: string; h: string; d: string; unit: string } {
  const nums = (size.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 3);
  const unit = (size.match(/(mm|cm|in|ft|m)\s*$/i)?.[1] ?? '').toLowerCase();
  return { w: nums[0] ?? '', h: nums[1] ?? '', d: nums[2] ?? '', unit };
}
export function joinSize(p: { w: string; h: string; d: string; unit: string }): string {
  const parts = [p.w, p.h, p.d].filter((x) => x !== '');
  return parts.length ? `${parts.join(' × ')}${p.unit ? ` ${p.unit}` : ''}` : '';
}

export interface QuoteRow {
  index: number;
  ref: string;
  kind: QuoteKind;
  name: string;
  group: string;
  model: string;
  w: string;
  d: string;
  h: string;
  unit: string;
  shutter: string;
  carcass: string;
  accessories: string;
  quantity: number;
  qtyUnit: string;
  unitPrice: number;
  price: number;
  category: string;
}

export function quoteRows(items: QuoteItem[]): QuoteRow[] {
  const seen: Record<string, number> = {};
  return items.map((it, i) => {
    const kind = kindOf(it);
    const letter = meta(kind)?.[2] ?? 'X';
    seen[letter] = (seen[letter] ?? 0) + 1;
    const s = parseSize(it.size);
    const qty = Number(it.quantity) || 0;
    const rate = Number(it.rate) || 0;
    return {
      index: i + 1,
      ref: `${letter}${seen[letter]}`,
      kind,
      name: it.room || categoryLabel(kind),
      group: categoryLabel(kind),
      model: it.description,
      w: s.w,
      d: s.d,
      h: s.h,
      unit: s.unit,
      shutter: it.finish,
      carcass: it.material,
      accessories: it.hardware,
      quantity: qty,
      qtyUnit: it.unit,
      unitPrice: rate,
      price: qty * rate,
      category: it.scope || categoryLabel(kind),
    };
  });
}

export const QUOTE_COLUMNS = ['ref', 'item', 'dimensions', 'finishes', 'accessories', 'quantity', 'price', 'category', 'unitPrice'] as const;
export type QuoteColumn = (typeof QUOTE_COLUMNS)[number];
export const QUOTE_COLUMN_LABEL: Record<QuoteColumn, string> = {
  ref: 'Reference',
  item: 'Item',
  dimensions: 'Dimensions',
  finishes: 'Finishes',
  accessories: 'Accessories',
  quantity: 'Quantity',
  price: 'Price (INR)',
  category: 'Category',
  unitPrice: 'Unit Price (INR)',
};

const numOr = (v: string) => (v !== '' && Number.isFinite(Number(v)) ? Number(v) : v);

/** Rows for CSV and Excel, with a header row first. */
export function quoteTable(items: QuoteItem[]): (string | number)[][] {
  return [
    ['Sr. No', 'Reference', 'Item', 'Group', 'Model', 'Width', 'Depth', 'Height', 'Unit', 'Shutter finish', 'Carcass material', 'Accessories', 'Quantity', 'Qty unit', 'Unit Price (INR)', 'Price (INR)', 'Category'],
    ...quoteRows(items).map((r) => [r.index, r.ref, r.name, r.group, r.model, numOr(r.w), numOr(r.d), numOr(r.h), r.unit, r.shutter, r.carcass, r.accessories, r.quantity, r.qtyUnit, r.unitPrice, r.price, r.category]),
  ];
}
