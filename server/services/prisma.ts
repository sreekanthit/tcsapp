/**
 * One shared Prisma client for the whole server.
 *
 * Every company only ever sees and changes its own rows: for each table that has a
 * companyId, this client adds the current company (services/tenant.ts) to every read,
 * update and delete, and stamps it on every new row, also rows created inside another
 * write (a lead with its follow-ups, an order with its payment schedule).
 * Shared tables (materials, hardware, wardrobe models, room types) are not touched.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { currentCompanyId, isUnscoped } from './tenant.js';

const base = new PrismaClient();

type Rel = Record<string, string>; // relation field -> target model
const models = Prisma.dmmf.datamodel.models;
/** Tables whose rows belong to one company (SaasInvoice is handled by hand). */
export const TENANT_MODELS = new Set(models.filter((m) => m.name !== 'SaasInvoice' && m.fields.some((f) => f.name === 'companyId')).map((m) => m.name));
const relations: Record<string, Rel> = Object.fromEntries(
  models.map((m) => [m.name, Object.fromEntries(m.fields.filter((f) => f.kind === 'object').map((f) => [f.name, f.type]))]),
);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof Prisma.Decimal);
const each = (v: unknown, fn: (o: Obj) => unknown) => (Array.isArray(v) ? v.map((x) => (isObj(x) ? fn(x) : x)) : isObj(v) ? fn(v) : v);

function scopeWhere(model: string, where: unknown, cid: string): Obj {
  return TENANT_MODELS.has(model) ? { ...(isObj(where) ? where : {}), companyId: cid } : (where as Obj);
}

/** A new row: stamp the company, then look inside its relation fields. */
function createData(model: string, data: Obj, cid: string): Obj {
  const out: Obj = TENANT_MODELS.has(model) ? { ...data, companyId: cid } : { ...data };
  return nested(model, out, cid);
}

/** Relation fields inside a create or update: nested creates get the company too. */
function nested(model: string, data: Obj, cid: string): Obj {
  const rel = relations[model] ?? {};
  for (const [field, target] of Object.entries(rel)) {
    const op = data[field];
    if (!isObj(op)) continue;
    const o: Obj = { ...op };
    if (o.create !== undefined) o.create = each(o.create, (x) => createData(target, x, cid));
    if (isObj(o.createMany) && o.createMany.data !== undefined) o.createMany = { ...o.createMany, data: each(o.createMany.data, (x) => createData(target, x, cid)) };
    if (o.connectOrCreate !== undefined) o.connectOrCreate = each(o.connectOrCreate, (x) => ({ ...x, where: scopeWhere(target, x.where, cid), create: isObj(x.create) ? createData(target, x.create, cid) : x.create }));
    if (o.connect !== undefined) o.connect = each(o.connect, (x) => scopeWhere(target, x, cid));
    if (o.upsert !== undefined) o.upsert = each(o.upsert, (x) => ({ ...x, ...(x.where ? { where: scopeWhere(target, x.where, cid) } : {}), create: isObj(x.create) ? createData(target, x.create, cid) : x.create, update: isObj(x.update) ? nested(target, x.update, cid) : x.update }));
    if (o.update !== undefined) o.update = each(o.update, (x) => (isObj(x.data) ? { ...x, data: nested(target, x.data, cid) } : nested(target, x, cid)));
    data[field] = o;
  }
  return data;
}

const READS = new Set(['findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy', 'deleteMany', 'delete']);

const extended = base.$extends({
  name: 'company-scope',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (isUnscoped()) return query(args);
        const cid = currentCompanyId();
        const a = { ...(args as Obj) };
        if (READS.has(operation)) a.where = scopeWhere(model, a.where, cid);
        else if (operation === 'create') a.data = createData(model, (a.data ?? {}) as Obj, cid);
        else if (operation === 'createMany' || operation === 'createManyAndReturn') a.data = each(a.data, (x) => createData(model, x, cid));
        else if (operation === 'update' || operation === 'updateMany' || operation === 'updateManyAndReturn') {
          a.where = scopeWhere(model, a.where, cid);
          if (isObj(a.data)) a.data = nested(model, a.data, cid);
        } else if (operation === 'upsert') {
          a.where = scopeWhere(model, a.where, cid);
          a.create = createData(model, (a.create ?? {}) as Obj, cid);
          if (isObj(a.update)) a.update = nested(model, a.update, cid);
        }
        return query(a as typeof args);
      },
    },
  },
});

/** Typed as the plain client: the extension only changes the query arguments, never the results. */
export const prisma = extended as unknown as PrismaClient;

/** The client without the company filter (super admin, sign-in). */
export const prismaAll = base;
