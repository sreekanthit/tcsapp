/** Sign in, company sign-up, current user, and team members (admin). */
import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma, prismaAll } from '../services/prisma.js';
import { signToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { loginSchema, userCreateSchema } from '../services/schemas.js';
import { checkSeat, companyOut, createCompany } from '../services/saas.js';

type U = { id: string; name: string; email: string; role: 'admin' | 'designer'; companyId: string; platformAdmin: boolean; isActive?: boolean; createdAt?: Date };
const publicUser = (u: U) => ({ id: u.id, name: u.name, email: u.email, role: u.role, companyId: u.companyId, platformAdmin: u.platformAdmin, isActive: u.isActive ?? true, createdAt: u.createdAt?.toISOString() });

export async function login(req: Request, res: Response) {
  const { email, password } = loginSchema.parse(req.body);
  // Sign-in looks across every company: an email belongs to one person only.
  // Emails are matched without caring about capital letters (an account saved as "Srikanth@..."
  // signs in with "srikanth@..." too).
  const user = await prismaAll.user.findFirst({ where: { email: { equals: email.trim(), mode: 'insensitive' } } });
  // Same message for unknown email and wrong password (don't reveal which).
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Incorrect email or password.');
  }
  const company = await prismaAll.company.findUnique({ where: { id: user.companyId } });
  if (company && (company.status === 'suspended' || company.status === 'cancelled') && !user.platformAdmin) {
    throw new HttpError(403, 'This company account is paused. Please contact The Cubik Spaces.');
  }
  res.json({ token: signToken(user.id), user: publicUser(user), company: company ? companyOut(company) : null });
}

const signupSchema = z.object({
  companyName: z.string().trim().min(2, 'Please enter your company name').max(120),
  city: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  name: z.string().trim().min(2, 'Please enter your name').max(100),
  email: z.string().trim().toLowerCase().email('Please enter a valid email').max(200),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
});

/** A new interior company signs up: its own space, a 14 day free trial, the first admin. */
export async function signup(req: Request, res: Response) {
  const input = signupSchema.parse(req.body);
  const { company, user } = await createCompany(input);
  res.status(201).json({ token: signToken(user.id), user: publicUser(user), company: companyOut(company) });
}

export async function me(req: Request, res: Response) {
  const company = await prismaAll.company.findUnique({ where: { id: req.user!.companyId } });
  res.json({ user: req.user, company: company ? companyOut(company) : null });
}

export async function listUsers(_req: Request, res: Response) {
  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
  res.json(users.map(publicUser));
}

export async function createUser(req: Request, res: Response) {
  const data = userCreateSchema.parse(req.body);
  await checkSeat(req.user!.companyId);
  if (await prismaAll.user.findUnique({ where: { email: data.email } })) throw new HttpError(409, 'This email already has an account.');
  const user = await prisma.user.create({
    data: { name: data.name, email: data.email, role: data.role, passwordHash: await bcrypt.hash(data.password, 12) },
  });
  res.status(201).json(publicUser(user));
}

const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['admin', 'designer']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(200).optional(),
});

/** Change a team member's role, turn them off or on, or set a new password. */
export async function updateUser(req: Request, res: Response) {
  const id = String(req.params.id);
  const b = userUpdateSchema.parse(req.body);
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) throw new HttpError(404, 'Team member not found');
  if (id === req.user!.id && (b.isActive === false || b.role === 'designer')) throw new HttpError(400, 'You cannot turn off or lower your own account.');
  if (u.role === 'admin' && (b.isActive === false || b.role === 'designer')) {
    const admins = await prisma.user.count({ where: { role: 'admin', isActive: true } });
    if (admins <= 1) throw new HttpError(400, 'Keep at least one administrator.');
  }
  if (b.isActive === true && !u.isActive) await checkSeat(req.user!.companyId);
  const saved = await prisma.user.update({
    where: { id },
    data: { ...(b.name ? { name: b.name } : {}), ...(b.role ? { role: b.role } : {}), ...(b.isActive !== undefined ? { isActive: b.isActive } : {}), ...(b.password ? { passwordHash: await bcrypt.hash(b.password, 12) } : {}) },
  });
  res.json(publicUser(saved));
}
