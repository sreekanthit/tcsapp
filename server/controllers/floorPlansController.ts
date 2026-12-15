/** Floor plans: one per customer (the drawing + the rooms traced on it). */
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { floorPlanSchema } from '../services/schemas.js';
import { isDataUrl, saveDataUrl } from '../services/storage.js';
import { HttpError } from '../middleware/errors.js';
import { llmAvailable, visionJson } from '../calling/providers/llm.js';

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
    items: input.items ?? [],
    openings: input.openings ?? [],
    ceiling: input.ceiling,
    extracted: input.extracted,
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

/**
 * Reads the words printed on a scanned floor plan (room names, sizes,
 * wardrobe, door and window labels) with the configured AI model, so the
 * designer can place wardrobes from a photo or scan. Only runs when asked,
 * and only returns words and where they are: the app does the geometry and
 * the designer confirms every suggestion.
 */
export async function analyze(req: Request, res: Response) {
  if (!llmAvailable()) throw new HttpError(503, 'Reading scanned plans needs an AI model. Set AI_LLM_PROVIDER and its key in server/.env.');
  const image = typeof req.body?.image === 'string' ? req.body.image : '';
  const w = Number(req.body?.imageW);
  const h = Number(req.body?.imageH);
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(image) || image.length > 12_000_000 || !(w > 0 && h > 0)) throw new HttpError(400, 'Send the plan picture as a PNG or JPEG.');
  const system = 'You read architectural floor plans. Reply with JSON only.';
  const prompt =
    `This floor plan picture is ${Math.round(w)} x ${Math.round(h)} pixels. List every word or label printed on it: room names, room sizes like 12'0" x 11'0", ` +
    'and wardrobe, door and window marks (like WARDROBE, W/R, D, D1, W1, V). For each give its text and the centre of the text as fractions of the picture width and height. ' +
    'Reply as {"labels":[{"text":"BEDROOM","cx":0.31,"cy":0.42}]}. Do not guess words you cannot read.';
  const out = await visionJson(system, prompt, image);
  const raw = Array.isArray(out.labels) ? out.labels : [];
  const labels = raw
    .slice(0, 400)
    .map((l) => l as { text?: unknown; cx?: unknown; cy?: unknown })
    .filter((l) => typeof l.text === 'string' && l.text.trim() && Number.isFinite(Number(l.cx)) && Number.isFinite(Number(l.cy)))
    .map((l) => {
      const text = String(l.text).trim().slice(0, 60);
      const cx = Math.min(1, Math.max(0, Number(l.cx))) * w;
      const cy = Math.min(1, Math.max(0, Number(l.cy))) * h;
      const tw = Math.max(12, text.length * h * 0.009);
      const th = h * 0.016;
      return { text, x: cx - tw / 2, y: cy - th / 2, w: tw, h: th };
    });
  res.json({ labels, method: 'ai' });
}
