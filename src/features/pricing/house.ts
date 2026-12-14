/**
 * Full-house quotations: several rooms (kitchen, wardrobes …) priced on their own,
 * then combined into one quote with an optional extra discount on the whole house.
 * Shared by the browser and the server, so both always agree on the total.
 */
import type { Material, PriceBreakdown, PricingRules, Project, QuotationRoom } from '../../types';
import { calculatePrice } from './engine';
import { calculateKitchenPrice } from '../kitchen/pricing';
import { kindLabel } from '../kitchen/models';

/** Price of one room, using its own saved discount. */
export function roomBreakdown(project: Project, rules: PricingRules, materials: Material[]): PriceBreakdown {
  return project.kitchen
    ? calculateKitchenPrice(project.kitchen, rules, materials, project.discountPercent)
    : calculatePrice(project.config, rules, materials, project.discountPercent);
}

export function roomFromProject(project: Project, rules: PricingRules, materials: Material[]): QuotationRoom {
  return {
    projectId: project.id,
    name: project.name,
    roomType: project.kitchen ? kindLabel(project.kitchen) : project.roomType || 'Wardrobe',
    breakdown: roomBreakdown(project, rules, materials),
    image: project.thumbnail,
    ...(project.kitchen ? { kitchenSnapshot: project.kitchen } : { configSnapshot: project.config }),
  };
}

/**
 * Adds the rooms together. Each room keeps its own discount; `extraDiscountPercent`
 * is taken off the house total (before GST) on top of that.
 */
export function combineRooms(rooms: QuotationRoom[], extraDiscountPercent = 0): PriceBreakdown {
  const sum = (f: (b: PriceBreakdown) => number) => rooms.reduce((a, r) => a + f(r.breakdown), 0);
  const subtotal = sum((b) => b.subtotal);
  const installation = sum((b) => b.installation);
  const roomDiscount = sum((b) => b.discount);
  const extraPct = Math.min(100, Math.max(0, extraDiscountPercent));
  const extra = Math.round(((subtotal + installation - roomDiscount) * extraPct) / 100);
  const discount = roomDiscount + extra;
  const taxable = subtotal + installation - discount;
  const roomTaxable = sum((b) => b.taxable);
  const roomGst = sum((b) => b.gst);
  // Same GST rate the rooms used (all rooms share the active pricing rules).
  const gst = roomTaxable > 0 ? Math.round((taxable * roomGst) / roomTaxable) : 0;
  return {
    lines: rooms.map((r) => ({
      label: r.name,
      detail: r.roomType,
      qty: 1,
      unit: 'room',
      rate: r.breakdown.subtotal,
      amount: r.breakdown.subtotal,
    })),
    frontAreaSqft: Math.round(sum((b) => b.frontAreaSqft) * 100) / 100,
    shutterCount: sum((b) => b.shutterCount),
    subtotal,
    installation,
    discount,
    taxable,
    gst,
    total: taxable + gst,
  };
}
