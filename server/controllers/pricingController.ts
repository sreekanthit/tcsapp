/** Pricing rules (versioned) + accessories (Hardware table). */
import type { Request, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { pricingSchema } from '../services/schemas.js';
import { pricingToDb, toApiPricing } from '../services/mappers.js';
import { HttpError } from '../middleware/errors.js';
import type { PricingRules } from '../services/shared.js';
import { withKitchenDefaults } from '../services/shared.js';
import type { Prisma } from '@prisma/client';
import { isOwnerCompany } from '../services/tenant.js';
import type { AccessoryItem } from '../services/shared.js';

/** Active pricing rules as used by the pricing engine (throws if the DB was never seeded). */
export async function getActivePricing(): Promise<{ id: string; rules: PricingRules }> {
  const rule = await prisma.pricingRule.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } });
  if (!rule) throw new HttpError(500, 'No pricing rules found. Run "npm run db:seed" in the server folder.');
  // Each company keeps its own accessory prices on its rules; older Cubik rules use the Hardware table.
  if (Array.isArray(rule.accessories)) {
    const rules = toApiPricing(rule, []);
    rules.accessories = rule.accessories as unknown as AccessoryItem[];
    return { id: rule.id, rules };
  }
  const accessories = await prisma.hardware.findMany({ where: { kind: 'accessory', isActive: true }, orderBy: { sortOrder: 'asc' } });
  return { id: rule.id, rules: toApiPricing(rule, accessories) };
}

export async function get(_req: Request, res: Response) {
  res.json((await getActivePricing()).rules);
}

export async function update(req: Request, res: Response) {
  const r = pricingSchema.parse(req.body) as PricingRules;
  r.quotationTerms = r.quotationTerms.map((t) => t.trim()).filter(Boolean);
  // Older screens may not send kitchen rates: keep the ones already saved.
  if (!r.kitchen) {
    const current = await prisma.pricingRule.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } });
    r.kitchen = withKitchenDefaults(current?.kitchen as Partial<PricingRules['kitchen']> | null | undefined);
  }
  await prisma.$transaction(async (tx) => {
    // New version of the rules; the old one is kept for existing quotations.
    await tx.pricingRule.updateMany({ where: { isActive: true }, data: { isActive: false } });
    await tx.pricingRule.create({ data: { ...pricingToDb(r), accessories: r.accessories as unknown as Prisma.InputJsonValue, isActive: true, createdById: req.user?.id } });
    // The shared Hardware table is The Cubik Spaces' list; other companies keep theirs on the rules only.
    if (!isOwnerCompany()) return;
    // Accessories: upsert the ones sent, deactivate the ones removed.
    const ids = r.accessories.map((a) => a.id);
    await tx.hardware.updateMany({ where: { kind: 'accessory', id: { notIn: ids } }, data: { isActive: false } });
    for (const [i, a] of r.accessories.entries()) {
      await tx.hardware.upsert({
        where: { id: a.id },
        create: { id: a.id, name: a.name, price: a.price, per: a.per, kind: 'accessory', sortOrder: i },
        update: { name: a.name, price: a.price, per: a.per, isActive: true, sortOrder: i },
      });
    }
  });
  res.json((await getActivePricing()).rules);
}
