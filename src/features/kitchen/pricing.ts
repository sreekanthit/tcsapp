/**
 * Modular kitchen pricing (all rates editable in Price Management → Kitchen).
 *
 *  1. Boxes: ₹ / sq.ft of front area (width × height), separate rates for base,
 *     overhead, loft and tall units. Open boxes cost a % of the rate.
 *  2. Shutter laminate upgrade × door area, internal laminate upgrade × front area.
 *  3. Shutter style surcharge, handles per door / drawer. Hinges are counted
 *     (2, 3 or 4 per door by door height) and their cost goes inside the box price.
 *  4. Drawers: tandem box or tandem basket, plus the insert (cutlery, plate tray …).
 *  5. Shelves, sink unit extra (sink cut-out, tray), accessories sized to the box.
 *  6. Optional counter top per running ft.
 *  6b. Ceiling and wall lights, under their own "Lighting" heading.
 *  7. Installation %, discount, GST (same as wardrobes).
 */
import type { KitchenAccessoryId, KitchenConfig, KitchenPricingRules, Material, PriceBreakdown, PriceLine, PricingRules } from '../../types';
import { inchesText } from '../../utils/format';
import { BACKSIDE_WALL, computeKitchenLayout, frontSqft, type PlacedBox } from './layout';
import { ACCESSORY_SPECS, accessorySize, COUNTERTOPS, INSERTS, KIND_INFO, wallCount } from './models';
import { HANDLE_INFO, handlePrice, handleSizeText } from '../handles';
import { DEFAULT_LIGHT_RATES, lightPriceLines, withLightDefaults } from '../lights/lights';

export const DEFAULT_KITCHEN_PRICING: KitchenPricingRules = {
  baseRatePerSqft: 1450,
  wallRatePerSqft: 1350,
  loftRatePerSqft: 1100,
  tallRatePerSqft: 1450,
  openUnitPercent: 75,
  doorOnlyRatePerSqft: 650,
  tandemDrawerPrice: 3200,
  basketDrawerPrice: 2600,
  insertPrices: { cutlery: 1800, 'plate-6': 2200, 'plate-8': 2600, 'cup-saucer': 2000, thali: 2400 },
  shelfPrice: 450,
  hingePrice: 190,
  sinkUnitExtra: 1500,
  countertopPerRft: 1800,
  accessories: [
    { id: 'bottle-pullout', name: 'Bottle pull-out', basePrice: 3500, perInch: 300, perSqft: 0 },
    { id: 'waste-bin', name: 'Waste bin pull-out', basePrice: 2800, perInch: 60, perSqft: 0 },
    { id: 'pantry', name: 'Pantry pull-out unit', basePrice: 18000, perInch: 900, perSqft: 0 },
    { id: 'magic-corner', name: 'Magic corner', basePrice: 22000, perInch: 200, perSqft: 0 },
    { id: 'corner-carousel', name: 'Corner carousel (lazy susan)', basePrice: 9000, perInch: 150, perSqft: 0 },
    { id: 'blind-corner', name: 'Corner space unit (blind corner pull-out)', basePrice: 12000, perInch: 150, perSqft: 0 },
    { id: 'rolling-shutter', name: 'Rolling shutter', basePrice: 4000, perInch: 0, perSqft: 900 },
    { id: 'profile-door', name: 'Aluminium profile glass door', basePrice: 0, perInch: 0, perSqft: 1250 },
    { id: 'lift-up', name: 'Lift-up door mechanism', basePrice: 6500, perInch: 0, perSqft: 0 },
    { id: 'dish-rack', name: 'Dish drainer rack (SS, plates and bowls)', basePrice: 2400, perInch: 90, perSqft: 0 },
  ],
  lights: DEFAULT_LIGHT_RATES,
};

/** Fills in anything missing (older saved rules) with the defaults. */
export function withKitchenDefaults(k?: Partial<KitchenPricingRules> | null): KitchenPricingRules {
  const d = DEFAULT_KITCHEN_PRICING;
  if (!k) return structuredCloneSafe(d);
  const accessories = d.accessories.map((def) => ({ ...def, ...(k.accessories?.find((a) => a.id === def.id) ?? {}) }));
  // Rates saved before hinges were counted per hinge carried "hingePerDoor"; it is no longer used.
  const { hingePerDoor: _old, ...rest } = k as Partial<KitchenPricingRules> & { hingePerDoor?: number };
  void _old;
  return { ...d, ...rest, insertPrices: { ...d.insertPrices, ...(k.insertPrices ?? {}) }, accessories, lights: withLightDefaults(k.lights) };
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Price of one accessory in one box. */
export function accessoryPrice(rules: KitchenPricingRules, id: KitchenAccessoryId, sizeIn: number, doorSqft: number): number {
  const r = rules.accessories.find((a) => a.id === id);
  if (!r) return 0;
  return Math.round(r.basePrice + r.perInch * sizeIn + r.perSqft * doorSqft);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Soft-close hinges a door needs, by door height in inches. */
export function hingesPerDoor(h: number): number {
  return h <= 36 ? 2 : h <= 60 ? 3 : 4;
}

export function calculateKitchenPrice(cfg: KitchenConfig, rules: PricingRules, materials: Material[], discountPercent = 0): PriceBreakdown {
  const k = withKitchenDefaults(rules.kitchen);
  const layout = computeKitchenLayout(cfg);
  const lines: PriceLine[] = [];
  const line = (label: string, detail: string, qty: number, unit: string, rate: number, group?: PriceLine['group']) => {
    const amount = Math.round(qty * rate);
    if (qty > 0 && amount !== 0) lines.push({ label, detail, qty: round2(qty), unit, rate, amount, ...(group ? { group } : {}) });
  };
  const info = KIND_INFO[cfg.kind] ?? KIND_INFO.kitchen;
  const overhead = info.counter ? 'Overhead units' : 'Wall units';
  const unitLineFor = (b: PlacedBox) =>
    b.cab.wall === BACKSIDE_WALL ? 'Backside storage' : b.cab.type === 'tall' ? 'Tall units' : b.cab.tier === 'base' ? 'Base units' : b.cab.tier === 'wall' ? overhead : 'Loft units';

  // Boxes with a carcass. Door-only panels and chimney doors have a door and no box.
  const isPanel = (b: PlacedBox) => (b.cab.type === 'shutter' && !!b.cab.doorOnly) || (b.cab.type === 'gap' && !!b.door);
  const boxes = layout.boxes.filter((b) => b.cab.type !== 'gap' && !isPanel(b));
  const withFronts = layout.boxes.filter((b) => b.cab.type !== 'gap' || !!b.door);
  const area = (pred: (t: (typeof boxes)[number]) => boolean) => boxes.filter(pred).reduce((a, b) => a + frontSqft(b), 0);

  // 1. Boxes
  const closed = (b: (typeof boxes)[number]) => b.cab.type !== 'open';
  line('Base units', `Floor boxes, BWP plywood, ${inchesText(cfg.base.height)} high, ${inchesText(cfg.base.depth)} deep`, area((b) => b.cab.tier === 'base' && b.cab.type !== 'tall' && closed(b)), 'sq.ft', k.baseRatePerSqft);
  line('Tall units', 'Floor to top of overhead units', area((b) => b.cab.type === 'tall' && b.cab.wall !== BACKSIDE_WALL), 'sq.ft', k.tallRatePerSqft);
  if (cfg.backside?.units.length) {
    const uses = [...new Set(cfg.backside.units.map((u) => u.use))].join(', ');
    line('Backside storage', `Full-height units on the wall behind the cook (${uses})`, area((b) => b.cab.wall === BACKSIDE_WALL), 'sq.ft', k.tallRatePerSqft);
  }
  line(overhead, `${inchesText(cfg.wall.depth)} deep`, area((b) => b.cab.tier === 'wall' && closed(b)), 'sq.ft', k.wallRatePerSqft);
  line('Loft units', `${inchesText(cfg.loft.depth)} deep`, area((b) => b.cab.tier === 'loft' && closed(b)), 'sq.ft', k.loftRatePerSqft);
  const openArea = area((b) => !closed(b) && b.cab.tier !== 'loft');
  const openLoft = area((b) => !closed(b) && b.cab.tier === 'loft');
  const tvPanel = layout.boxes.filter((b) => b.cab.type === 'gap' && b.cab.gapUse === 'tv').reduce((a, b) => a + frontSqft(b), 0);
  line('TV back panel', 'Laminated panel behind the TV, with wire cut-outs', tvPanel, 'sq.ft', Math.round(k.wallRatePerSqft * 0.55));
  line('Open shelf units', `${k.openUnitPercent}% of the box rate`, openArea, 'sq.ft', Math.round((k.wallRatePerSqft * k.openUnitPercent) / 100));
  line('Open loft units', `${k.openUnitPercent}% of the loft rate`, openLoft, 'sq.ft', Math.round((k.loftRatePerSqft * k.openUnitPercent) / 100));
  const panels = layout.boxes.filter(isPanel);
  const panelArea = panels.reduce((a, b) => a + (b.door ? ((b.door.x1 - b.door.x0) * b.door.h) / 144 : 0), 0);
  const chimneyDoors = panels.filter((b) => b.cab.type === 'gap').length;
  line('Door-only shutters', `Shutter panels with no box behind${chimneyDoors ? `, ${chimneyDoors} over the chimney` : ''}`, panelArea, 'sq.ft', k.doorOnlyRatePerSqft);

  // 2–3. Finishes and door hardware
  let doorCount = 0;
  let loftDoors = 0;
  let drawerCount = 0;
  let hinges = 0;
  const hingeCostByLine = new Map<string, number>();
  const areaByMaterial = new Map<string, number>();
  let doorArea = 0;
  for (const b of withFronts) {
    const matId = b.cab.materialId ?? (b.cab.tier === 'base' ? cfg.baseMaterialId : b.cab.tier === 'wall' ? cfg.wallMaterialId : cfg.loftMaterialId);
    let fronts = 0;
    if (b.door) {
      const front = b.cab.accessories.find((a) => a === 'profile-door' || a === 'rolling-shutter');
      const a = ((b.door.x1 - b.door.x0) * b.door.h) / 144;
      const rows = b.door.rows ?? 1;
      const leaves = b.door.count * rows;
      if (!front) {
        fronts += a;
        doorCount += leaves;
        if (b.cab.tier === 'loft') loftDoors += leaves;
      } else if (front === 'profile-door') doorCount += leaves;
      doorArea += front ? 0 : a;
      if (front !== 'rolling-shutter') {
        const n = hingesPerDoor(b.door.h / rows) * leaves;
        hinges += n;
        const host = isPanel(b) ? 'Door-only shutters' : unitLineFor(b);
        hingeCostByLine.set(host, (hingeCostByLine.get(host) ?? 0) + n * k.hingePrice);
      }
    }
    for (const f of b.drawerFronts) fronts += (b.width * f.h) / 144;
    drawerCount += b.drawerFronts.length;
    if (fronts > 0) areaByMaterial.set(matId, (areaByMaterial.get(matId) ?? 0) + fronts);
  }
  // Hinge cost goes inside the box lines, so the quotation shows only the hinge count.
  for (const [label, cost] of hingeCostByLine) {
    const host = lines.find((l) => l.label === label) ?? lines[0];
    if (!host || cost <= 0) continue;
    host.amount += Math.round(cost);
    host.rate = Math.round(host.amount / Math.max(host.qty, 0.01));
    host.detail = `${host.detail}, with soft-close hinges`;
  }
  for (const [id, a] of areaByMaterial) {
    const m = materials.find((x) => x.id === id);
    if (m) line(`Shutter laminate – ${m.name}`, `${m.brand} ${m.code} (${m.finish})`, a, 'sq.ft', m.pricePerSqft);
  }
  const int = materials.find((m) => m.id === cfg.internalMaterialId);
  if (int) line(`Internal laminate – ${int.name}`, `${int.brand} ${int.code}`, area(() => true), 'sq.ft', int.pricePerSqft);
  line(`Shutter style – ${cfg.shutterStyle}`, 'Style surcharge on door area', doorArea, 'sq.ft', rules.shutterStyleSurcharge[cfg.shutterStyle]);
  if (hinges > 0) lines.push({ label: 'Hinges (soft close)', detail: '2 to 4 per door by door height, included in the unit price', qty: hinges, unit: 'pc', rate: 0, amount: 0, included: true });
  if (cfg.handleType === 'gola') {
    const loftKnobs = (cfg.loftHandle ?? 'knob') === 'knob' ? loftDoors : 0;
    line('Handles – gola profile', 'Aluminium gola channel at the top of each door and drawer', doorCount - loftDoors + drawerCount, 'pc', handlePrice(rules, 'gola'));
    line('Handles – knob (loft)', 'Knobs on the loft doors', loftKnobs, 'pc', handlePrice(rules, 'knob'));
  } else {
    const size = handleSizeText(cfg.handleType, cfg.handleLength);
    line(`Handles – ${HANDLE_INFO[cfg.handleType].label.toLowerCase()}`, `Per door and drawer${size ? `, ${size.toLowerCase()}` : ''}`, cfg.handleType === 'none' ? 0 : doorCount + drawerCount, 'pc', handlePrice(rules, cfg.handleType, cfg.handleLength, 720));
  }

  // 4. Drawers and inserts
  const drawers = boxes.flatMap((b) => (b.drawerFronts.length ? b.cab.drawers : []));
  line('Tandem drawers', 'Solid tandem box, soft close', drawers.filter((d) => d.kind === 'tandem').length, 'pc', k.tandemDrawerPrice);
  line('Tandem baskets', 'SS wire basket on tandem runners, sized to the box', drawers.filter((d) => d.kind === 'basket').length, 'pc', k.basketDrawerPrice);
  for (const ins of Object.keys(k.insertPrices) as (keyof KitchenPricingRules['insertPrices'])[]) {
    line(INSERTS[ins].label, 'Drawer insert', drawers.filter((d) => d.insert === ins).length, 'pc', k.insertPrices[ins], 'accessories');
  }

  // 5. Shelves, sink, accessories
  line('Shelves', 'Internal shelves, edge banded', boxes.reduce((a, b) => a + (b.cab.type === 'gap' ? 0 : b.cab.shelves), 0), 'pc', k.shelfPrice);
  line('Sink unit extra', 'Sink cut-out, aluminium tray, plumbing gap', boxes.filter((b) => b.cab.type === 'sink').length, 'unit', k.sinkUnitExtra);
  for (const spec of ACCESSORY_SPECS) {
    const used = boxes.filter((b) => b.cab.accessories.includes(spec.id));
    if (!used.length) continue;
    let total = 0;
    const sizes: string[] = [];
    for (const b of used) {
      const size = accessorySize(spec.id, b.cab);
      if (size === null) continue;
      const dSqft = b.door ? ((b.door.x1 - b.door.x0) * b.door.h) / 144 : frontSqft(b);
      total += accessoryPrice(k, spec.id, size, dSqft);
      sizes.push(inchesText(size));
    }
    if (sizes.length) lines.push({ label: k.accessories.find((a) => a.id === spec.id)?.name ?? spec.name, detail: `Size ${sizes.join(', ')}`, qty: sizes.length, unit: 'pc', rate: Math.round(total / sizes.length), amount: total, group: 'accessories' });
  }

  // 6. Counter top
  if (cfg.includeCountertop && info.counter) {
    const top = COUNTERTOPS.find((c) => c.id === cfg.countertopId);
    const rft = layout.boxes.filter((b) => b.cab.tier === 'base' && b.cab.type !== 'tall' && !(b.cab.type === 'gap' && b.cab.gapUse === 'fridge')).reduce((a, b) => a + b.width, 0) / 12;
    line(`Counter top – ${top?.name ?? 'stone'}`, 'Per running ft, with edge polish', rft, 'rft', k.countertopPerRft);
  }

  // 6b. Lights
  lines.push(...lightPriceLines(cfg.lights, k.lights, cfg, layout));

  // 7. Totals (accessories, then lights, are listed last under their own headings)
  const order = (l: PriceLine) => (l.group === 'accessories' ? 1 : l.group === 'lights' ? 2 : 0);
  lines.sort((a, b) => order(a) - order(b));
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const installation = Math.round((subtotal * rules.installationPercent) / 100);
  const safeDiscount = Math.min(Math.max(discountPercent, 0), 100);
  const discount = Math.round(((subtotal + installation) * safeDiscount) / 100);
  const taxable = subtotal + installation - discount;
  const gst = Math.round((taxable * rules.gstPercent) / 100);

  return {
    lines,
    frontAreaSqft: round2(area(() => true)),
    shutterCount: doorCount,
    subtotal,
    installation,
    discount,
    taxable,
    gst,
    total: taxable + gst,
  };
}

/** One-line summary, e.g. "L-shape · Wall A 10' · Wall B 4'". */
export function kitchenSummary(cfg: KitchenConfig): string {
  if (cfg.kind && cfg.kind !== 'kitchen' && cfg.shape === 'straight') return `${KIND_INFO[cfg.kind]?.label ?? 'Unit'} · ${inchesText(cfg.walls[0])} wide`;
  const names = ['A', 'B', 'C'];
  const walls = cfg.walls.slice(0, wallCount(cfg.shape)).map((w, i) => `Wall ${names[i]} ${inchesText(w)}`);
  const shape = cfg.shape === 'l-shape' ? 'L-shape' : cfg.shape === 'u-shape' ? 'U-shape' : cfg.shape === 'parallel' ? 'Parallel' : 'Straight';
  return `${shape} · ${walls.join(' · ')}`;
}
