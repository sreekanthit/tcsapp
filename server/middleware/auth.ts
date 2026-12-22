/**
 * Authentication middleware (JWT in the Authorization header).
 *   requireAuth  – any signed-in user
 *   requireAdmin – administrators only
 */
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../services/config.js';
import { prismaAll } from '../services/prisma.js';
import { rememberCompanyName, runAsCompany } from '../services/tenant.js';
import { companyAccess } from '../services/saas.js';
import { HttpError } from './errors.js';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'designer';
  companyId: string;
  /** The Cubik Spaces team: can see and manage every company */
  platformAdmin: boolean;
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
    const user = await prismaAll.user.findUnique({ where: { id: String(payload.sub) } });
    if (!user || !user.isActive) throw new HttpError(401, 'Account not found or disabled');
    const company = await prismaAll.company.findUnique({ where: { id: user.companyId } });
    if (!company) throw new HttpError(401, 'Account not found or disabled');
    rememberCompanyName(company.id, company.name);
    const access = companyAccess(company);
    // A paused company cannot sign in; after a trial or plan ends the work can still be
    // read and the plan renewed, but nothing new can be saved.
    if (access.state === 'paused' && !user.platformAdmin) throw new HttpError(403, access.message);
    const renewing = /^\/(auth|company|subscription)(\/|$)/.test(req.path);
    if (!access.canWrite && !renewing && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) throw new HttpError(402, access.message);
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role, companyId: user.companyId, platformAdmin: user.platformAdmin };
    runAsCompany(user.companyId, () => next());
  } catch (e) {
    next(e);
  }
}

/** The Cubik Spaces team only (super admin screens, shared catalogue). */
export function requirePlatformAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.platformAdmin) return next(new HttpError(403, 'Only The Cubik Spaces team can do this'));
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Only administrators can do this'));
  next();
}

/**
 * Very small in-memory rate limiter for the login route: 10 WRONG tries in 15 minutes per IP.
 * Only failed sign-ins count, and a successful sign-in clears the count, so people signing in
 * on the same office computer or network never lock each other out.
 */
const attempts = new Map<string, { count: number; until: number }>();
export function loginRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const a = attempts.get(key);
  if (a && a.until > now && a.count >= 10) return next(new HttpError(429, 'Too many wrong sign-in attempts. Try again in 15 minutes, or close and open the app.'));
  res.on('finish', () => {
    if (res.statusCode === 200) {
      attempts.delete(key);
      return;
    }
    if (res.statusCode !== 401) return;
    const cur = attempts.get(key);
    const t = Date.now();
    if (!cur || cur.until <= t) attempts.set(key, { count: 1, until: t + 15 * 60 * 1000 });
    else cur.count += 1;
  });
  next();
}
