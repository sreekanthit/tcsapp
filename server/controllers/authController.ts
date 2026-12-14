/** Sign in, current user, and user management (admin). */
import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../services/prisma.js';
import { signToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { loginSchema, userCreateSchema } from '../services/schemas.js';

const publicUser = (u: { id: string; name: string; email: string; role: 'admin' | 'designer' }) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

export async function login(req: Request, res: Response) {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Same message for unknown email and wrong password (don't reveal which).
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Incorrect email or password.');
  }
  res.json({ token: signToken(user.id), user: publicUser(user) });
}

export async function me(req: Request, res: Response) {
  res.json({ user: req.user });
}

export async function listUsers(_req: Request, res: Response) {
  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
  res.json(users.map(publicUser));
}

export async function createUser(req: Request, res: Response) {
  const data = userCreateSchema.parse(req.body);
  const user = await prisma.user.create({
    data: { name: data.name, email: data.email, role: data.role, passwordHash: await bcrypt.hash(data.password, 12) },
  });
  res.status(201).json(publicUser(user));
}
