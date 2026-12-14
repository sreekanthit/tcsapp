/** Material catalogue + texture uploads. */
import type { Request, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { materialSchema } from '../services/schemas.js';
import { materialInclude, toApiMaterial } from '../services/mappers.js';
import { saveFile } from '../services/storage.js';
import { HttpError } from '../middleware/errors.js';

export async function list(_req: Request, res: Response) {
  const rows = await prisma.material.findMany({ include: materialInclude, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  res.json(rows.map(toApiMaterial));
}

/** Creates/updates the material and keeps its primary texture in the MaterialTextures table. */
async function upsert(id: string | undefined, body: unknown, isNew: boolean) {
  const { textureUrl, id: bodyId, ...d } = materialSchema.parse(body);
  const data = { ...d, accent: d.accent ?? null, metalness: d.metalness ?? null, clearcoat: d.clearcoat ?? null };
  return prisma.$transaction(async (tx) => {
    const m = isNew ? await tx.material.create({ data: { ...data, id: bodyId } }) : await tx.material.update({ where: { id: id! }, data });
    const current = await tx.materialTexture.findFirst({ where: { materialId: m.id, isPrimary: true } });
    if (textureUrl && textureUrl !== current?.url) {
      await tx.materialTexture.updateMany({ where: { materialId: m.id }, data: { isPrimary: false } });
      await tx.materialTexture.create({ data: { materialId: m.id, url: textureUrl, isPrimary: true } });
    } else if (!textureUrl && current) {
      await tx.materialTexture.updateMany({ where: { materialId: m.id }, data: { isPrimary: false } });
    }
    return tx.material.findUniqueOrThrow({ where: { id: m.id }, include: materialInclude });
  });
}

export async function create(req: Request, res: Response) {
  res.status(201).json(toApiMaterial(await upsert(undefined, req.body, true)));
}

export async function update(req: Request, res: Response) {
  res.json(toApiMaterial(await upsert(req.params.id, req.body, false)));
}

export async function remove(req: Request, res: Response) {
  await prisma.material.delete({ where: { id: req.params.id } });
  res.status(204).end();
}

/** POST /api/uploads/texture (multipart "file") → { url } */
export async function uploadTexture(req: Request, res: Response) {
  const file = req.file;
  if (!file) throw new HttpError(400, 'No file uploaded');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) throw new HttpError(400, 'Please upload a PNG, JPG or WEBP image');
  const stored = await saveFile('textures', file.buffer, file.mimetype, file.originalname.replace(/\.\w+$/, ''));
  res.status(201).json({ url: stored.url });
}
