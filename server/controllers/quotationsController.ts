/**
 * Quotations.
 * The price is RE-CALCULATED on the server with the active pricing rules,
 * so a quotation can never be created with a tampered price.
 */
import type { Request, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { quotationCreateSchema, quotationUpdateSchema } from '../services/schemas.js';
import { materialInclude, projectInclude, quotationInclude, toApiMaterial, toApiProject, toApiQuotation } from '../services/mappers.js';
import { isDataUrl, saveDataUrl, saveFile } from '../services/storage.js';
import { calculateKitchenPrice, calculatePrice, combineRooms, roomFromProject } from '../services/shared.js';
import { getActivePricing } from './pricingController.js';
import { HttpError } from '../middleware/errors.js';

export async function list(_req: Request, res: Response) {
  const rows = await prisma.quotation.findMany({ include: quotationInclude, orderBy: { createdAt: 'desc' } });
  res.json(rows.map(toApiQuotation));
}

/** CS-2026-0001, CS-2026-0002 … (per year). */
async function nextNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const last = await prisma.quotation.findFirst({ where: { number: { startsWith: `CS-${year}-` } }, orderBy: { number: 'desc' } });
  const n = last ? Number(last.number.split('-')[2]) + 1 : 1;
  return `CS-${year}-${String(n).padStart(4, '0')}`;
}

export async function create(req: Request, res: Response) {
  const input = quotationCreateSchema.parse(req.body);
  if (input.projectIds) return createHouse(req, res, input);
  const dbProject = await prisma.project.findUnique({ where: { id: input.projectId }, include: projectInclude });
  if (!dbProject) throw new HttpError(404, 'Project not found');
  const project = toApiProject(dbProject);
  const kitchen = project.kitchen;
  if (!kitchen && !project.config) throw new HttpError(400, 'This project has no design to quote');

  const { id: pricingRuleId, rules } = await getActivePricing();
  const materials = (await prisma.material.findMany({ include: materialInclude })).map(toApiMaterial);
  const breakdown = kitchen
    ? calculateKitchenPrice(kitchen, rules, materials, project.discountPercent)
    : calculatePrice(project.config, rules, materials, project.discountPercent);
  const designJson = (kitchen ?? project.config) as object;

  const image = isDataUrl(input.snapshotImage) ? await saveDataUrl('snapshots', input.snapshotImage, 'quote') : null;

  // Retry once if two people create a quotation at the same moment (unique number).
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const q = await prisma.$transaction(async (tx) => {
        const snapshot = image ? await tx.designSnapshot.create({ data: { projectId: project.id, kind: 'quotation', imageUrl: image.url, configJson: designJson } }) : null;
        return tx.quotation.create({
          data: {
            id: input.id,
            number: await nextNumber(),
            projectId: project.id,
            customerId: project.customerId,
            pricingRuleId,
            snapshotId: snapshot?.id,
            createdById: req.user?.id,
            subtotal: breakdown.subtotal,
            installation: breakdown.installation,
            discount: breakdown.discount,
            taxable: breakdown.taxable,
            gst: breakdown.gst,
            total: breakdown.total,
            breakdown: breakdown as object,
            configSnapshot: (project.config ?? {}) as object,
            kitchenSnapshot: kitchen ? (kitchen as object) : undefined,
            validUntil: new Date(Date.now() + rules.quotationValidityDays * 86400000),
          },
          include: quotationInclude,
        });
      });
      return res.status(201).json(toApiQuotation(q));
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002' || attempt === 2) throw e;
    }
  }
}

/** Full-house quotation: several rooms of one customer, each priced again on the server, then added together. */
async function createHouse(req: Request, res: Response, input: ReturnType<typeof quotationCreateSchema.parse>) {
  const ids = [...new Set(input.projectIds ?? [])];
  if (ids.length < 2) throw new HttpError(400, 'Choose at least two rooms for a full-house quotation');
  const rows = await prisma.project.findMany({ where: { id: { in: ids } }, include: projectInclude });
  if (rows.length !== ids.length) throw new HttpError(404, 'One of the rooms was not found');
  const projects = ids.map((pid) => toApiProject(rows.find((r) => r.id === pid)!));
  const customerId = projects[0].customerId;
  if (projects.some((p) => p.customerId !== customerId)) throw new HttpError(400, 'All rooms must belong to the same customer');

  const { id: pricingRuleId, rules } = await getActivePricing();
  const extra = input.houseDiscountPercent ?? 0;
  if (req.user?.role !== 'admin' && extra > rules.maxDiscountPercent) {
    throw new HttpError(403, `Discounts above ${rules.maxDiscountPercent}% need an administrator`);
  }
  const materials = (await prisma.material.findMany({ include: materialInclude })).map(toApiMaterial);
  const rooms = projects.map((p) => roomFromProject(p, rules, materials));
  const breakdown = combineRooms(rooms, extra);

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const q = await prisma.quotation.create({
        data: {
          id: input.id,
          number: await nextNumber(),
          projectId: projects[0].id,
          customerId,
          pricingRuleId,
          createdById: req.user?.id,
          subtotal: breakdown.subtotal,
          installation: breakdown.installation,
          discount: breakdown.discount,
          taxable: breakdown.taxable,
          gst: breakdown.gst,
          total: breakdown.total,
          breakdown: breakdown as object,
          configSnapshot: {},
          rooms: rooms as unknown as object,
          houseDiscountPercent: extra,
          validUntil: new Date(Date.now() + rules.quotationValidityDays * 86400000),
        },
        include: quotationInclude,
      });
      return res.status(201).json(toApiQuotation(q));
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002' || attempt === 2) throw e;
    }
  }
}

/** Status changes (Approve / Reject) are for administrators only. */
export async function update(req: Request, res: Response) {
  const { status } = quotationUpdateSchema.parse(req.body);
  const current = await prisma.quotation.findUnique({ where: { id: req.params.id } });
  if (!current) throw new HttpError(404, 'Quotation not found');
  if (status !== current.status && req.user?.role !== 'admin') throw new HttpError(403, 'Only administrators can approve or reject quotations');
  const q = await prisma.quotation.update({
    where: { id: req.params.id },
    data: {
      status,
      approvedAt: status === 'Approved' ? current.approvedAt ?? new Date() : null,
      approvedById: status === 'Approved' ? current.approvedById ?? req.user?.id : null,
    },
    include: quotationInclude,
  });
  res.json(toApiQuotation(q));
}

/** POST /api/quotations/:id/pdf – stores the PDF generated in the browser. */
export async function uploadPdf(req: Request, res: Response) {
  const file = req.file;
  if (!file) throw new HttpError(400, 'No file uploaded');
  if (file.mimetype !== 'application/pdf' || file.buffer.subarray(0, 4).toString() !== '%PDF') throw new HttpError(400, 'File is not a PDF');
  const q = await prisma.quotation.findUnique({ where: { id: req.params.id } });
  if (!q) throw new HttpError(404, 'Quotation not found');
  const stored = await saveFile('quotations', file.buffer, 'application/pdf', q.number);
  await prisma.quotation.update({ where: { id: q.id }, data: { pdfUrl: stored.url } });
  res.status(201).json({ url: stored.url });
}

export async function remove(req: Request, res: Response) {
  await prisma.quotation.delete({ where: { id: req.params.id } });
  res.status(204).end();
}
