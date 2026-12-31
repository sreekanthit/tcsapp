/**
 * Fills a new database with starting data:
 *   - the first admin user (from .env SEED_ADMIN_*)
 *   - room types, preset wardrobe designs
 *   - the sample laminate catalogue
 *   - hardware & accessories
 *   - default pricing rules (₹1,450 / sq.ft BWP 303 base rate)
 *
 * Safe to run more than once: existing rows are left as they are.
 * Run with:  npm run db:seed
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
// The app's own client: every new row is stamped with the owner company (The Cubik Spaces).
import { prisma, prismaAll } from '../services/prisma.js';
import { DEFAULT_KITCHEN_PRICING, DEFAULT_MATERIALS, DEFAULT_PRICING, WARDROBE_MODELS } from '../services/shared.js';
import { pricingToDb } from '../services/mappers.js';

async function main() {
  // ---------- Admin user ----------
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@cubikspaces.in').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe@123';
  const existing = await prismaAll.user.findUnique({ where: { email } });
  if (!existing) {
    await prisma.user.create({ data: { email, name: process.env.SEED_ADMIN_NAME ?? 'Cubik Admin', role: 'admin', passwordHash: await bcrypt.hash(password, 12) } });
    console.log(`✔ Admin user created: ${email}`);
  }

  // ---------- Room types ----------
  for (const name of ['Wardrobe', 'Kitchen', 'Bedroom', 'TV Unit', 'Pooja Unit']) {
    const isActive = name === 'Wardrobe' || name === 'Kitchen'; // designers that exist today
    await prisma.roomType.upsert({ where: { name }, update: isActive ? { isActive } : {}, create: { name, isActive } });
  }

  // ---------- Wardrobe models ----------
  for (const m of WARDROBE_MODELS) {
    await prisma.wardrobeModel.upsert({
      where: { id: m.id },
      update: {},
      create: { id: m.id, name: m.name, description: m.description, glbUrl: m.glbUrl ?? null, defaultConfig: m.config as object },
    });
  }

  // ---------- Materials (new pastel and digital laminates are added, existing ones are left as they are) ----------
  for (const m of DEFAULT_MATERIALS) {
    const { textureUrl: _t, ...d } = m;
    void _t;
    await prisma.material.upsert({
      where: { id: m.id },
      update: {},
      create: { ...d, accent: d.accent ?? null, metalness: d.metalness ?? null, clearcoat: d.clearcoat ?? null },
    });
  }

  // ---------- Hardware (reference list) + accessories ----------
  const hardware = [
    { id: 'hw-hinge', name: 'Auto-close hinge (set of 3)', brand: 'Hettich', kind: 'hinge', unit: 'per shutter', price: DEFAULT_PRICING.hingeSetPrice },
    { id: 'hw-channel', name: 'Telescopic drawer channel (pair)', brand: 'Hettich', kind: 'channel', unit: 'per drawer', price: 900 },
    { id: 'hw-sliding', name: 'Aluminium sliding track system', brand: 'Hafele', kind: 'sliding-system', unit: 'per running ft', price: DEFAULT_PRICING.slidingSystemPerFt },
  ];
  for (const h of hardware) await prisma.hardware.upsert({ where: { id: h.id }, update: {}, create: h });
  for (const [i, a] of DEFAULT_PRICING.accessories.entries()) {
    await prisma.hardware.upsert({ where: { id: a.id }, update: {}, create: { id: a.id, name: a.name, price: a.price, per: a.per, kind: 'accessory', sortOrder: i } });
  }

  // ---------- Pricing rules ----------
  const active = await prisma.pricingRule.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } });
  if (!active) {
    await prisma.pricingRule.create({ data: { ...pricingToDb(DEFAULT_PRICING), isActive: true } });
    console.log(`✔ Pricing rules created (base rate ₹${DEFAULT_PRICING.baseRatePerSqft}/sq.ft)`);
  } else if (active.kitchen == null) {
    // Existing database from before the kitchen designer: add the default kitchen rates.
    await prisma.pricingRule.update({ where: { id: active.id }, data: { kitchen: DEFAULT_KITCHEN_PRICING as unknown as object } });
    console.log('✔ Modular kitchen rates added to the active pricing rules');
  }

  console.log('✔ Seed complete');
}

main()
  .catch((e) => {
    const code = (e as { code?: string; errorCode?: string }).code ?? (e as { errorCode?: string }).errorCode;
    const msg = String((e as Error)?.message ?? e);
    if (!process.env.DATABASE_URL) {
      console.error('✖ DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in, then run the seed again.');
    } else if (code === 'P1001' || code === 'P1000' || /Can't reach database server|ECONNREFUSED|Authentication failed/i.test(msg)) {
      console.error('✖ Could not connect to PostgreSQL. Start the database first (for example: docker compose up -d db),');
      console.error('  check DATABASE_URL in server/.env, then run: npx prisma migrate deploy && npm run db:seed');
    } else if (code === 'P2021' || code === 'P2022' || /does not exist in the current database/i.test(msg)) {
      console.error('✖ The database tables are missing or out of date. Run: npx prisma migrate deploy, then run the seed again.');
    } else {
      console.error(e);
    }
    process.exit(1);
  })
  .finally(() => prismaAll.$disconnect());
