/**
 * Error handling: every route can `throw new HttpError(404, 'Not found')`
 * and the client receives { error: 'Not found' } with that status code.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { runAsCompany } from '../services/tenant.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Wraps async route handlers so thrown errors reach the error middleware. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    // Enter the signed-in user's company again: file uploads and some body readers
    // call the next step from a stream event, where the company would be lost.
    const run = () => fn(req, res, next).catch(next);
    if (req.user?.companyId) runAsCompany(req.user.companyId, run);
    else run();
  };

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: 'Not found' });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({ error: `Invalid ${first.path.join('.') || 'input'}: ${first.message}`, issues: err.issues });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found' });
    if (err.code === 'P2002') return res.status(409).json({ error: 'A record with this value already exists' });
    if (err.code === 'P2003') return res.status(409).json({ error: 'This record is still used elsewhere' });
    // A table or column is missing: the database step of an update was not run.
    if (err.code === 'P2021' || err.code === 'P2022') {
      console.error(err);
      return res.status(503).json({ error: 'The database needs the update step. Close the app, run "npm --prefix server run db:deploy" in the project folder, then open the app again.' });
    }
  }
  if ((err as { type?: string })?.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
}
