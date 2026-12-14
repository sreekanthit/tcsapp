/**
 * Pricing engine.
 *
 * HOW THE ESTIMATE IS BUILT (all numbers editable in Price Management):
 *  1. Carcass + shutters: base rate (₹1,450 / sq.ft, BWP 303 plywood) × front area
 *     (width × body height). This is how most Indian modular firms quote wardrobes.
 *  2. Loft: loft rate × loft front area.
 *  3. External laminate upgrade: laminate's ₹/sq.ft × shutter area.
 *  4. Internal laminate upgrade: laminate's ₹/sq.ft × front area.
 *  5. Shutter style surcharge (grooved / framed / glass) × shutter area.
 *  6. Hardware: hinges per hinged shutter, or sliding track per running foot; handles.
 *  7. Internal fittings: drawers, shelves, hanging rods, partitions.
 *  8. Accessories (soft-close, LED profile, trouser rack …).
 *  9. Installation & transport %, discount, then GST.
 *
 * The function is pure (no side effects), so the same code can run on the server.
 */
import { DEFAULT_HANDLE_PRICES, HANDLE_INFO, handlePrice, handleSizeText } from '../handles';
import type { Material, PriceBreakdown, PriceLine, PricingRules, WardrobeConfig } from '../../types';
import { computeLayout } from '../wardrobe/layout';
import { ftIn, sqft } from '../../utils/format';
import { DEFAULT_KITCHEN_PRICING, withKitchenDefaults } from '../kitchen/pricing';
import { lightPriceLinesFor } from '../lights/lights';
import { wardrobeStripLengths } from '../wardrobe/room';

export const DEFAULT_PRICING: PricingRules = {
  baseRatePerSqft: 1450,
  baseMaterialLabel: 'BWP 303 Grade Plywood (18 mm) with 1 mm laminate',
  drawerPrice: 3500,
  shelfPrice: 650,
  hangingRodPrice: 850,
  partitionPrice: 1200,
  hingeSetPrice: 600,
  slidingSystemPerFt: 1100,
  loftRatePerSqft: 1100,
  handlePrices: { ...DEFAULT_HANDLE_PRICES },
  shutterStyleSurcharge: { flat: 0, grooved: 120, framed: 180, glass: 350 },
  accessories: [
    { id: 'soft-close', name: 'Soft-close hinges / dampers', price: 450, per: 'shutter' },
    { id: 'led-profile', name: 'LED strip light with sensor', price: 2200, per: 'section' },
    { id: 'trouser-rack', name: 'Pull-out trouser rack', price: 3800, per: 'unit' },
    { id: 'jewellery-tray', name: 'Velvet jewellery tray', price: 2500, per: 'unit' },
    { id: 'tie-rack', name: 'Tie & belt organiser', price: 1800, per: 'unit' },
    { id: 'mirror', name: 'Full-length pull-out mirror', price: 4500, per: 'unit' },
    { id: 'pull-down', name: 'Pull-down hanger (lift)', price: 6500, per: 'unit' },
    { id: 'locker', name: 'Internal locker with lock', price: 3200, per: 'unit' },
  ],
  installationPercent: 5,
  gstPercent: 18,
  maxDiscountPercent: 10,
  // Replace with your real details in Price Management → Company & quotation.
  company: {
    name: 'The Cubik Spaces',
    address: 'Your studio address, City – PIN',
    phone: '+91-8074553374',
    email: 'hello@cubikspaces.in',
    gstin: 'GSTIN not set',
    state: 'Telangana',
  },
  quotationTerms: [
    'This is an estimate based on the design shown. Final price is confirmed after site measurement.',
    '50% advance to confirm the order, 40% before dispatch, 10% after installation.',
    'Delivery and installation within 30–45 working days from design sign-off and advance.',
    'Laminate shades may vary slightly from screen colours and samples.',
    'Civil, electrical and painting work are not included unless mentioned.',
    'Warranty: 10 years on BWP plywood carcass, as per manufacturer on hardware.',
  ],
  quotationValidityDays: 15,
  kitchen: DEFAULT_KITCHEN_PRICING,
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function calculatePrice(
  cfg: WardrobeConfig,
  rules: PricingRules,
  materials: Material[],
  discountPercent = 0,
): PriceBreakdown {
  const layout = computeLayout(cfg);
  const lines: PriceLine[] = [];
  const line = (label: string, detail: string, qty: number, unit: string, rate: number) => {
    const amount = Math.round(qty * rate);
    if (qty > 0 && amount !== 0) lines.push({ label, detail, qty: round2(qty), unit, rate, amount });
  };

  const bodyH = layout.bodyHeight;
  const frontArea = sqft(cfg.width, bodyH);
  const loftArea = cfg.loftHeight > 0 ? sqft(cfg.width, cfg.loftHeight) : 0;
  const shutterArea = layout.shutters.reduce((a, s) => a + sqft(s.size[0], s.size[1]), 0);
  const shutterCount = layout.shutters.length;
  const hingedCount = cfg.shutterType === 'hinged' ? shutterCount : layout.shutters.filter((s) => s.isLoft).length;

  const ext = materials.find((m) => m.id === cfg.externalMaterialId);
  const int = materials.find((m) => m.id === cfg.internalMaterialId);

  // 1–2. Carcass & loft
  line('Wardrobe carcass & shutters', rules.baseMaterialLabel, frontArea, 'sq.ft', rules.baseRatePerSqft);
  line('Loft unit', `${ftIn(cfg.loftHeight)} loft with shutters`, loftArea, 'sq.ft', rules.loftRatePerSqft);

  // 3–5. Finishes
  if (ext) line(`External laminate – ${ext.name}`, `${ext.brand} ${ext.code} (${ext.finish})`, shutterArea, 'sq.ft', ext.pricePerSqft);
  if (int) line(`Internal laminate – ${int.name}`, `${int.brand} ${int.code}`, frontArea + loftArea, 'sq.ft', int.pricePerSqft);
  line(`Shutter style – ${cfg.shutterStyle}`, 'Style surcharge on shutter area', shutterArea, 'sq.ft', rules.shutterStyleSurcharge[cfg.shutterStyle]);

  // 6. Hardware
  // Hinges: the quotation shows only how many; their cost goes inside the carcass line.
  if (hingedCount > 0) {
    const perShutter = (s: (typeof layout.shutters)[number]) => (s.size[1] > 1800 ? 4 : s.size[1] > 1000 ? 3 : 2);
    const hinged = cfg.shutterType === 'hinged' ? layout.shutters : layout.shutters.filter((s) => s.isLoft);
    const count = hinged.reduce((a, s) => a + perShutter(s), 0);
    const host = lines[0];
    if (host) {
      host.amount += Math.round(hingedCount * rules.hingeSetPrice);
      host.rate = Math.round(host.amount / Math.max(host.qty, 0.01));
      host.detail = `${host.detail}, with auto hinges`;
    }
    lines.push({ label: 'Hinges', detail: 'Auto-close hinges, included in the carcass price', qty: count, unit: 'pc', rate: 0, amount: 0, included: true });
  }
  if (cfg.shutterType === 'sliding') {
    line('Sliding track system', 'Top & bottom aluminium track with rollers', cfg.width / 304.8, 'running ft', rules.slidingSystemPerFt);
  }
  line(`Handles – ${HANDLE_INFO[cfg.handleType].label.toLowerCase()}`, `Per shutter${handleSizeText(cfg.handleType, cfg.handleLength) ? `, ${handleSizeText(cfg.handleType, cfg.handleLength).toLowerCase()}` : ''}`, cfg.handleType === 'none' ? 0 : shutterCount, 'pc', handlePrice(rules, cfg.handleType, cfg.handleLength, cfg.height));

  // 7. Internal fittings
  const drawers = cfg.sections.reduce((a, s) => a + s.drawers, 0);
  const shelves = cfg.sections.reduce((a, s) => a + s.shelves, 0);
  const rods = cfg.sections.filter((s) => s.hanging).length;
  line('Drawers', 'Internal drawer with telescopic channels', drawers, 'pc', rules.drawerPrice);
  line('Shelves', 'Loose shelves, edge-banded', shelves, 'pc', rules.shelfPrice);
  line('Hanging rods', 'Oval SS rod with supports', rods, 'pc', rules.hangingRodPrice);
  line('Partitions', 'Vertical partition panels', Math.max(0, cfg.sections.length - 1), 'pc', rules.partitionPrice);

  // 8. Accessories
  for (const id of cfg.accessories) {
    const acc = rules.accessories.find((a) => a.id === id);
    if (!acc) continue;
    const qty = acc.per === 'shutter' ? shutterCount : acc.per === 'section' ? cfg.sections.length : 1;
    const amount = Math.round(qty * acc.price);
    if (qty > 0 && amount !== 0) lines.push({ label: acc.name, detail: acc.per === 'unit' ? 'Accessory' : `Per ${acc.per}`, qty, unit: 'pc', rate: acc.price, amount, group: 'accessories' });
  }

  // 9. Room lights (rates from Price Management → Kitchen → Lighting)
  if (cfg.lights?.length) lines.push(...lightPriceLinesFor(cfg.lights, withKitchenDefaults(rules.kitchen).lights, wardrobeStripLengths(cfg)));

  // 10. Totals
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const installation = Math.round((subtotal * rules.installationPercent) / 100);
  const safeDiscount = Math.min(Math.max(discountPercent, 0), 100);
  const discount = Math.round(((subtotal + installation) * safeDiscount) / 100);
  const taxable = subtotal + installation - discount;
  const gst = Math.round((taxable * rules.gstPercent) / 100);

  return {
    lines,
    frontAreaSqft: round2(frontArea + loftArea),
    shutterCount,
    subtotal,
    installation,
    discount,
    taxable,
    gst,
    total: taxable + gst,
  };
}
