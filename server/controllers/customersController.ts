/** Customers CRUD. */
import type { Request, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { customerSchema } from '../services/schemas.js';

const toApi = (c: { id: string; name: string; phone: string; email: string | null; city: string | null; address: string | null; createdAt: Date }) => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  email: c.email ?? '',
  city: c.city ?? '',
  address: c.address ?? '',
  createdAt: c.createdAt.toISOString(),
});

export async function list(_req: Request, res: Response) {
  const rows = await prisma.customer.findMany({ orderBy: { createdAt: 'desc' } });
  res.json(rows.map(toApi));
}

export async function create(req: Request, res: Response) {
  const d = customerSchema.parse(req.body);
  const row = await prisma.customer.create({ data: { id: d.id, name: d.name, phone: d.phone, email: d.email || null, city: d.city || null, address: d.address || null } });
  res.status(201).json(toApi(row));
}

export async function update(req: Request, res: Response) {
  const d = customerSchema.parse(req.body);
  const row = await prisma.customer.update({ where: { id: req.params.id }, data: { name: d.name, phone: d.phone, email: d.email || null, city: d.city || null, address: d.address || null } });
  res.json(toApi(row));
}

export async function remove(req: Request, res: Response) {
  await prisma.customer.delete({ where: { id: req.params.id } });
  res.status(204).end();
}
