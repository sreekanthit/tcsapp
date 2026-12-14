/**
 * Creating quotations and producing their PDF (shared by the designer and the Quotations page).
 */
import type { Customer, FloorPlan, Material, PricingRules, Project, Quotation } from '../../types';
import { calculatePrice } from '../../features/pricing/engine';
import { calculateKitchenPrice } from '../../features/kitchen/pricing';
import { buildHouseQuotationPdf, buildQuotationPdf } from '../../services/quotationPdf';
import { combineRooms, roomFromProject } from '../../features/pricing/house';
import { api, fileToDataUrl } from '../../services/api';
import { uid } from '../../utils/id';
import { saveFile } from '../../utils/download';

/** Next quotation number, e.g. CS-2026-0007. */
export function nextQuotationNumber(existing: Quotation[]): string {
  const year = new Date().getFullYear();
  const nums = existing.filter((q) => q.number.startsWith(`CS-${year}-`)).map((q) => Number(q.number.split('-')[2]) || 0);
  return `CS-${year}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
}

export function createQuotation(project: Project, rules: PricingRules, materials: Material[], existing: Quotation[], snapshotImage?: string): Quotation {
  const now = new Date();
  const valid = new Date(now.getTime() + rules.quotationValidityDays * 86400000);
  return {
    id: uid('quo'),
    number: nextQuotationNumber(existing),
    projectId: project.id,
    customerId: project.customerId,
    status: 'Estimated',
    breakdown: project.kitchen
      ? calculateKitchenPrice(project.kitchen, rules, materials, project.discountPercent)
      : calculatePrice(project.config, rules, materials, project.discountPercent),
    configSnapshot: project.config,
    ...(project.kitchen ? { kitchenSnapshot: project.kitchen } : {}),
    snapshotImage,
    validUntil: valid.toISOString(),
    createdAt: now.toISOString(),
  };
}

/** One quotation for several rooms of the same customer (the first room is the quotation's main project). */
export function createHouseQuotation(projects: Project[], rules: PricingRules, materials: Material[], existing: Quotation[], extraDiscountPercent: number): Quotation {
  const now = new Date();
  const valid = new Date(now.getTime() + rules.quotationValidityDays * 86400000);
  const rooms = projects.map((p) => roomFromProject(p, rules, materials));
  return {
    id: uid('quo'),
    number: nextQuotationNumber(existing),
    projectId: projects[0].id,
    customerId: projects[0].customerId,
    status: 'Estimated',
    breakdown: combineRooms(rooms, extraDiscountPercent),
    configSnapshot: projects[0].config,
    rooms,
    houseDiscountPercent: extraDiscountPercent,
    projectIds: projects.map((p) => p.id),
    validUntil: valid.toISOString(),
    createdAt: now.toISOString(),
  };
}

/** Image data for the PDF: stored files (server mode) are fetched and turned into data URLs. */
async function asDataUrl(src?: string): Promise<string | undefined> {
  if (!src || src.startsWith('data:')) return src;
  try {
    return await fileToDataUrl(await (await fetch(src)).blob());
  } catch {
    return undefined; // the PDF is still produced, without that picture
  }
}

/** Builds the PDF, downloads it, and (in server mode) stores it in S3 / server disk. Returns the stored URL. */
export async function downloadQuotationPdf(q: Quotation, project: Project, customer: Customer | undefined, materials: Material[], rules: PricingRules, plan?: FloorPlan): Promise<string | undefined> {
  // In server mode the screenshot is a stored file URL; the PDF library needs the image data.
  q = { ...q, snapshotImage: await asDataUrl(q.snapshotImage) };
  if (q.rooms?.length) {
    q = { ...q, rooms: await Promise.all(q.rooms.map(async (r) => ({ ...r, image: await asDataUrl(r.image) }))) };
  }
  const doc = q.rooms?.length
    ? buildHouseQuotationPdf({ quotation: q, customer, materials, rules, plan })
    : buildQuotationPdf({ quotation: q, project, customer, materials, rules });
  const blob = doc.output('blob');
  // Store first (server mode), then hand the file to the user.
  let url: string | undefined;
  try {
    url = await api.uploadQuotationPdf(q.id, blob);
  } catch {
    url = undefined; // storage is best-effort; the download below still happens
  }
  await saveFile(`${q.number}_${(customer?.name ?? 'customer').replace(/[^\w]+/g, '_')}.pdf`, blob);
  return url;
}
