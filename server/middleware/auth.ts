/**
 * Authentication middleware (JWT in the Authorization header).
 *   requireAuth  – any signed-in user
 *   requireAdmin – administrators only
 */
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../services/config.js';
import { prisma } from '../services/prisma.js';
import { HttpError } from './errors.js';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'designer';
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export function signToken(userId: string) {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as jwt.SignOptions);
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new HttpError(401, 'Please sign in');
    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    } catch {
      throw new HttpError(401, 'Your session has expired. Please sign in again.');
    }
    const user = await prisma.user.findUnique({ where: { id: String(payload.sub) } });
    if (!user || !user.isActive) throw new HttpError(401, 'Account not found or disabled');
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    next();
  } catch (e) {
    next(e);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Only administrators can do this'));
  next();
}

/** Very small in-memory rate limiter for the login route (10 tries / 15 min per IP). */
const attempts = new Map<string, { count: number; until: number }>();
export function loginRateLimit(req: Request, _res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const a = attempts.get(key);
  if (a && a.until > now && a.count >= 10) return next(new HttpError(429, 'Too many sign-in attempts. Try again in 15 minutes.'));
  if (!a || a.until <= now) attempts.set(key, { count: 1, until: now + 15 * 60 * 1000 });
  else a.count += 1;
  next();
}
