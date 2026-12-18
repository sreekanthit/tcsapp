/**
 * Which company (tenant) the current request works for.
 *
 * Every signed-in request runs inside `runAsCompany(user.companyId, ...)`, and the
 * Prisma client (services/prisma.ts) adds that company to every query. Work that is
 * not started by a person (follow-up engine, payment reminders, webhooks from the
 * website, Exotel and Meta) belongs to The Cubik Spaces, the company that owns the app,
 * so when no company is set the owner company is used.
 *
 * `unscoped(...)` is only for the super admin screens and sign-in, which must see
 * every company.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

/** The Cubik Spaces: the first company and the owner of the app. */
export const OWNER_COMPANY_ID = 'tcs';

interface TenantContext {
  companyId: string;
  /** true = no company filter at all (super admin, sign-in) */
  all?: boolean;
}

const store = new AsyncLocalStorage<TenantContext>();

export function runAsCompany<T>(companyId: string, fn: () => T): T {
  return store.run({ companyId }, fn);
}

export function unscoped<T>(fn: () => T): T {
  return store.run({ companyId: OWNER_COMPANY_ID, all: true }, fn);
}

/** The company of the current request (the owner company when none is set). */
export function currentCompanyId(): string {
  return store.getStore()?.companyId ?? OWNER_COMPANY_ID;
}

export function isUnscoped(): boolean {
  return store.getStore()?.all === true;
}

export const isOwnerCompany = (companyId = currentCompanyId()) => companyId === OWNER_COMPANY_ID;

/* ---------- Company names in customer-facing text ---------- */

const OWNER_NAME = 'The Cubik Spaces';
const names = new Map<string, string>();

/** Remember a company's name (called whenever a company row is read). */
export function rememberCompanyName(companyId: string, name: string) {
  if (companyId && name) names.set(companyId, name);
}

/** The current company's name for messages, AI prompts and pages. */
export function companyDisplayName(companyId = currentCompanyId()): string {
  if (companyId === OWNER_COMPANY_ID) return OWNER_NAME;
  return names.get(companyId) ?? 'our team';
}

/**
 * Message, email and AI call texts are written for The Cubik Spaces. For any other
 * company the name is swapped, so nothing says "The Cubik Spaces" on their behalf.
 */
export function brandText(text: string, companyId = currentCompanyId()): string {
  if (companyId === OWNER_COMPANY_ID || !text) return text;
  return text.split(OWNER_NAME).join(companyDisplayName(companyId));
}
