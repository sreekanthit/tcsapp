/** Floor plans: one per customer (the drawing + the rooms traced on it). */
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { floorPlanSchema } from '../services/schemas.js';
import { isDataUrl, saveDataUrl } from '../services/storage.js';
import { HttpError } from '../middleware/errors.js';

type Row = { id: string; customerId: string; name: string; imageUrl: string | null; data: Prisma.JsonValue; createdAt: Date; updatedAt: Date };

const toApi = (r: Row) => {
  const d = (r.data ?? {}) as Record<string, unknown>;
  return {
    imageW: 1600,
    imageH: 1100,
    pxPerInch: 0,
    rooms: [],
    ...d,
    id: r.id,
    customerId: r.customerId,
    name: r.name,
    image: r.imageUrl ?? undefined,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
};

export async function list(_req: Request, res: Response) {
  const rows = await prisma.floorPlan.findMany({ orderBy: { updatedAt: 'desc' } });
  res.json(rows.map(toApi));
}

/** Creates or replaces the customer's plan. */
export async function put(req: Request, res: Response) {
  const customerId = req.params.customerId;
  const input = floorPlanSchema.parse(req.body);
  const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } });
  if (!customer) throw new HttpError(404, 'Customer not found');

  let imageUrl: string | null = null;
  if (isDataUrl(input.image)) imageUrl = (await saveDataUrl('plans', input.image, 'plan')).url;
  else if (input.image) {
    // Only keep a drawing this server stored before.
    const existing = await prisma.floorPlan.findUnique({ where: { customerId }, select: { imageUrl: true } });
    imageUrl = existing?.imageUrl && existing.imageUrl === input.image ? existing.imageUrl : null;
  }

  const data = {
    imageW: input.imageW,
    imageH: input.imageH,
    pxPerInch: input.pxPerInch,
    calibration: input.calibration,
    rooms: input.rooms,
  } as Prisma.InputJsonValue;

  const row = await prisma.floorPlan.upsert({
    where: { customerId },
    create: { id: input.id, customerId, name: input.name, imageUrl, data },
    update: { name: input.name, imageUrl, data },
  });
  res.json(toApi(row));
}

export async function remove(req: Request, res: Response) {
  await prisma.floorPlan.deleteMany({ where: { customerId: req.params.customerId } });
  res.status(204).end();
}
