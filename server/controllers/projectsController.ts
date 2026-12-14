/** Projects with their wardrobe configuration (or kitchen design), sections and thumbnail. */
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { projectSchema } from '../services/schemas.js';
import { projectInclude, statusToDb, toApiProject } from '../services/mappers.js';
import { isDataUrl, saveDataUrl } from '../services/storage.js';
import type { z } from 'zod';

type ProjectInput = z.infer<typeof projectSchema>;

/** Material ids that don't exist are stored as null instead of failing the save. */
async function existingMaterialIds(ids: string[]) {
  const rows = await prisma.material.findMany({ where: { id: { in: ids.filter(Boolean) } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

async function save(id: string | undefined, input: ProjectInput, userId: string | undefined) {
  const c = input.config;
  const valid = await existingMaterialIds([c.externalMaterialId, c.internalMaterialId, c.handleFinishId]);
  const model = await prisma.wardrobeModel.findUnique({ where: { id: c.modelId } });
  const roomType = await prisma.roomType.upsert({ where: { name: input.roomType }, update: {}, create: { name: input.roomType, isActive: input.roomType !== 'Bedroom' } });

  // Store the screenshot outside the database (S3 / disk) before the transaction.
  const thumb = isDataUrl(input.thumbnail) ? await saveDataUrl('snapshots', input.thumbnail, 'thumb') : null;

  const projectId = await prisma.$transaction(async (tx) => {
    const data = {
      name: input.name,
      customerId: input.customerId,
      roomTypeId: roomType.id,
      status: statusToDb(input.status),
      discountPercent: input.discountPercent,
      notes: input.notes,
    };
    const p = id ? await tx.project.update({ where: { id }, data }) : await tx.project.create({ data: { ...data, id: input.id, createdById: userId } });

    const configData = {
      name: c.name,
      width: c.width,
      height: c.height,
      depth: c.depth,
      loftHeight: c.loftHeight,
      shutterType: c.shutterType,
      shutterStyle: c.shutterStyle,
      handleType: c.handleType,
      handleLength: c.handleLength ?? null,
      accessories: c.accessories,
      lights: c.lights?.length ? (c.lights as Prisma.InputJsonValue) : Prisma.JsonNull,
      room: c.room ? (c.room as Prisma.InputJsonValue) : Prisma.JsonNull,
      modelId: model ? model.id : null,
      externalMaterialId: valid.has(c.externalMaterialId) ? c.externalMaterialId : null,
      internalMaterialId: valid.has(c.internalMaterialId) ? c.internalMaterialId : null,
      handleFinishId: valid.has(c.handleFinishId) ? c.handleFinishId : null,
    };
    const cfg = await tx.wardrobeConfiguration.upsert({ where: { projectId: p.id }, create: { ...configData, projectId: p.id }, update: configData });
    // Sections are replaced as a whole (simple and always consistent).
    await tx.wardrobeSection.deleteMany({ where: { configurationId: cfg.id } });
    await tx.wardrobeSection.createMany({
      data: c.sections.map((s, i) => ({ configurationId: cfg.id, position: i, width: s.width, drawers: s.drawers, shelves: s.shelves, hanging: s.hanging })),
    });
    // Kitchen projects keep their whole design as one JSON document (sizes in inches).
    const k = input.kitchen;
    if (k) {
      const kitchenData = { name: k.name, shape: k.shape, data: k };
      await tx.kitchenConfiguration.upsert({ where: { projectId: p.id }, create: { ...kitchenData, projectId: p.id }, update: kitchenData });
    }
    if (thumb) {
      await tx.designSnapshot.create({ data: { projectId: p.id, kind: 'thumbnail', imageUrl: thumb.url, configJson: k ?? c } });
    }
    return p.id;
  });
  return prisma.project.findUniqueOrThrow({ where: { id: projectId }, include: projectInclude });
}

export async function list(_req: Request, res: Response) {
  const rows = await prisma.project.findMany({ include: projectInclude, orderBy: { updatedAt: 'desc' } });
  res.json(rows.map(toApiProject));
}

export async function create(req: Request, res: Response) {
  res.status(201).json(toApiProject(await save(undefined, projectSchema.parse(req.body), req.user?.id)));
}

export async function update(req: Request, res: Response) {
  res.json(toApiProject(await save(req.params.id, projectSchema.parse(req.body), req.user?.id)));
}

export async function remove(req: Request, res: Response) {
  await prisma.project.delete({ where: { id: req.params.id } });
  res.status(204).end();
}
