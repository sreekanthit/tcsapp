/** Design Agent: saved room plans, one per client and project name. The plan itself is
 *  worked out in the browser from the saved input, so only the input is stored. */
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../services/prisma.js';

const body = z.object({
  clientName: z.string().trim().min(1, "Please enter the client's name").max(120),
  projectName: z.string().trim().min(1, 'Please enter the project name').max(160),
  roomType: z.string().trim().max(40).default(''),
  input: z.record(z.unknown()).default({}),
});

const out = (d: { id: string; clientName: string; projectName: string; roomType: string; input: Prisma.JsonValue; createdBy: string | null; createdAt: Date; updatedAt: Date }) => ({
  id: d.id,
  clientName: d.clientName,
  projectName: d.projectName,
  roomType: d.roomType,
  input: d.input,
  createdBy: d.createdBy,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

export async function list(_req: Request, res: Response) {
  const rows = await prisma.agentDesign.findMany({ orderBy: { updatedAt: 'desc' }, take: 500 });
  res.json(rows.map(out));
}

export async function create(req: Request, res: Response) {
  const b = body.parse(req.body);
  const made = await prisma.agentDesign.create({ data: { ...b, input: b.input as Prisma.InputJsonValue, createdBy: req.user?.name ?? null } });
  res.status(201).json(out(made));
}

export async function update(req: Request, res: Response) {
  const b = body.parse(req.body);
  const made = await prisma.agentDesign.update({ where: { id: String(req.params.id) }, data: { ...b, input: b.input as Prisma.InputJsonValue } });
  res.json(out(made));
}

export async function remove(req: Request, res: Response) {
  await prisma.agentDesign.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
}
