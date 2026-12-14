/**
 * Builds the quotation PDF in the browser with jsPDF.
 *
 * Contents: logo & company details, customer & project, 3D design screenshot,
 * dimensions, selected materials, hardware, itemised quantities & pricing,
 * GST split (CGST + SGST), total in words and terms & conditions.
 *
 * Note: the standard PDF fonts have no "₹" symbol, so amounts are printed as "Rs.".
 */
import { handleText } from '../features/handles';
import { LOGO_MARK_PNG, LOGO_MARK_RATIO } from '../assets/brand/logoMarkData';
import { BRAND, companyPhone } from '../features/brand';
import { jsPDF } from 'jspdf';
import { autoTable, type RowInput } from 'jspdf-autotable';
import type { Customer, FloorPlan, Material, PricingRules, PlanSide, Project, Quotation } from '../types';
import { formatDate, ftIn, inchesText } from '../utils/format';
import { kitchenSummary } from '../features/kitchen/pricing';
import { ACCESSORY_SPECS, COUNTERTOPS } from '../features/kitchen/models';
import { computeKitchenLayout } from '../features/kitchen/layout';
import { lightsSummary, lightsSummaryFor } from '../features/lights/lights';
import { wardrobeStripLengths } from '../features/wardrobe/room';
import type { KitchenConfig } from '../types';
import { areaSqft, DESIGN_COLOR, DESIGN_DEPTH_IN, hasScale, planAreaSqft, roomInches, roomKindInfo } from '../features/plan/plan';

const C = {
  ink: [29, 28, 26] as [number, number, number],
  muted: [123, 116, 106] as [number, number, number],
  gold: [176, 141, 87] as [number, number, number],
  beige: [243, 237, 227] as [number, number, number],
  line: [231, 223, 210] as [number, number, number],
};

const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`;

/** 152340 → "One Lakh Fifty Two Thousand Three Hundred Forty Rupees Only" */
export function amountInWords(n: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? ' ' + a[x % 10] : ''}`);
  const three = (x: number) => (x >= 100 ? `${a[Math.floor(x / 100)]} Hundred${x % 100 ? ' ' + two(x % 100) : ''}` : two(x));
  let num = Math.round(n);
  if (num === 0) return 'Zero Rupees Only';
  const parts: string[] = [];
  const crore = Math.floor(num / 1e7);
  num %= 1e7;
  const lakh = Math.floor(num / 1e5);
  num %= 1e5;
  const thousand = Math.floor(num / 1e3);
  num %= 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (num) parts.push(three(num));
  return `${parts.join(' ')} Rupees Only`;
}

/** Vector version of the logo mark drawn directly in the PDF. */
function drawLogo(doc: jsPDF, x: number, y: number, s: number) {
  // The gold TCS cube from the company logo.
  const h = s * 1.15;
  doc.addImage(LOGO_MARK_PNG, 'PNG', x, y - s * 0.08, h * LOGO_MARK_RATIO, h);
}

interface Input {
  quotation: Quotation;
  project: Project;
  customer: Customer | undefined;
  materials: Material[];
  rules: PricingRules;
}

/** Logo, company details, title and quotation number (top of page 1). */
function drawTop(doc: jsPDF, q: Quotation, rules: PricingRules, title: string) {
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  const badgeX = doc.getTextWidth(title) + 6;
  /* ---------- Header ---------- */
  drawLogo(doc, M, 12, 14);
  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...C.ink);
  doc.text(rules.company.name, M + 18, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...C.muted);
  doc.text(BRAND.tagline.toUpperCase(), M + 18, 23.5, { charSpace: 0.8 });
  doc.setFontSize(8);
  doc.text([rules.company.address, `${companyPhone(rules.company.phone)} · ${rules.company.email}`, `GSTIN: ${rules.company.gstin}`], W - M, 14, { align: 'right' });

  doc.setDrawColor(...C.gold);
  doc.setLineWidth(0.5);
  doc.line(M, 31, W - M, 31);

  /* ---------- Title band ---------- */
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...C.ink);
  doc.text(title, M, 42);
  const approved = q.status === 'Approved';
  doc.setFillColor(...(approved ? ([77, 124, 90] as [number, number, number]) : ([246, 236, 217] as [number, number, number])));
  doc.roundedRect(M + badgeX, 36.5, approved ? 30 : 40, 7, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...(approved ? ([255, 255, 255] as [number, number, number]) : ([138, 109, 59] as [number, number, number])));
  doc.text(approved ? 'APPROVED' : 'ESTIMATED QUOTE', M + badgeX + (approved ? 15 : 20), 41.2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...C.ink);
  doc.text([`No: ${q.number}`, `Date: ${formatDate(q.createdAt)}`, `Valid until: ${formatDate(q.validUntil)}`], W - M, 37, { align: 'right' });

}

/** Subtotal, installation, discount, GST and the total, plus the amount in words. Returns the next y. */
function drawTotals(doc: jsPDF, q: Quotation, rules: PricingRules, startY: number, discountLabel: string): number {
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const b = q.breakdown;
  let y = startY;
  // Keep the totals block together: start a new page if it would not fit.
  if (y > 230) {
    doc.addPage();
    y = 20;
  }
  const half = rules.gstPercent / 2;
  const totals: [string, string][] = [
    ['Subtotal', rs(b.subtotal)],
    [`Installation & transport (${rules.installationPercent}%)`, rs(b.installation)],
    ...(b.discount > 0 ? ([[discountLabel, `- ${rs(b.discount)}`]] as [string, string][]) : []),
    ['Taxable value', rs(b.taxable)],
    [`CGST @ ${half}%`, rs(b.gst / 2)],
    [`SGST @ ${half}%`, rs(b.gst / 2)],
  ];
  autoTable(doc, {
    startY: y,
    margin: { left: W / 2, right: M },
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.2, textColor: C.ink },
    columnStyles: { 1: { halign: 'right' } },
    body: totals,
    showFoot: 'lastPage',
    pageBreak: 'avoid',
    foot: [[q.status === 'Approved' ? 'TOTAL AMOUNT (APPROVED)' : 'ESTIMATED AMOUNT', rs(b.total)]],
    footStyles: { fillColor: C.beige, textColor: C.ink, fontStyle: 'bold', fontSize: 10, halign: 'left' },
    didParseCell: (data) => {
      if (data.section === 'foot' && data.column.index === 1) data.cell.styles.halign = 'right';
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text(`Amount in words: ${amountInWords(b.total)}`, M, y, { maxWidth: W - 2 * M });
  doc.text(`GST: ${rules.gstPercent}% on taxable value (HSN 9403 – furniture). For inter-state supply IGST @ ${rules.gstPercent}% applies instead of CGST + SGST.`, M, y + 4.5, { maxWidth: W - 2 * M });
  return y;
}

/** Terms, signature lines and the page footer on every page. */
function drawClosing(doc: jsPDF, q: Quotation, rules: PricingRules, startY: number) {
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  let y = startY;
  /* ---------- Terms ---------- */
  y += 12;
  if (y > 250) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.ink);
  doc.setFontSize(9);
  doc.text('Terms & conditions', M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...C.muted);
  y += 4.5;
  rules.quotationTerms.forEach((t, i) => {
    const lines = doc.splitTextToSize(`${i + 1}. ${t}`, W - 2 * M);
    if (y + lines.length * 3.6 > 282) {
      doc.addPage();
      y = 20;
    }
    doc.text(lines, M, y);
    y += lines.length * 3.6 + 0.6;
  });

  /* ---------- Signature + footer on every page ---------- */
  if (y > 262) {
    doc.addPage();
    y = 20;
  }
  doc.setDrawColor(...C.line);
  doc.line(W - M - 55, y + 16, W - M, y + 16);
  doc.setFontSize(8);
  doc.setTextColor(...C.ink);
  doc.text(`For ${rules.company.name}`, W - M, y + 20, { align: 'right' });
  doc.line(M, y + 16, M + 55, y + 16);
  doc.text('Customer acceptance', M, y + 20);

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(...C.muted);
    doc.text(`${rules.company.name} · ${companyPhone(rules.company.phone)} · ${q.number}`, M, 290);
    doc.text(`Page ${i} of ${pages}`, W - M, 290, { align: 'right' });
  }
}

export function buildQuotationPdf({ quotation: q, project, customer, materials, rules }: Input): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const cfg = q.configSnapshot;
  const b = q.breakdown;
  const find = (id: string) => materials.find((m) => m.id === id);

  drawTop(doc, q, rules, 'Quotation');

  /* ---------- Customer & project ---------- */
  let y = 52;
  doc.setFillColor(...C.beige);
  doc.roundedRect(M, y, W - 2 * M, 24, 2, 2, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.muted);
  doc.text('PREPARED FOR', M + 4, y + 6);
  doc.text('PROJECT', W / 2 + 2, y + 6);
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.setFont('helvetica', 'bold');
  doc.text(customer?.name ?? '—', M + 4, y + 12);
  doc.text(project.name, W / 2 + 2, y + 12, { maxWidth: W / 2 - M - 6 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text([customer?.phone ?? '', [customer?.email, customer?.city].filter(Boolean).join(' · ')], M + 4, y + 17);
  doc.text([`Room: ${project.roomType} · Design: ${q.kitchenSnapshot?.name ?? cfg.name}`, customer?.address ? `Site: ${customer.address}` : ''], W / 2 + 2, y + 17, { maxWidth: W / 2 - M - 6 });

  /* ---------- 3D screenshot + specification ---------- */
  y += 30;
  const imgW = 92;
  const imgH = 66;
  if (q.snapshotImage) {
    try {
      doc.addImage(q.snapshotImage, q.snapshotImage.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, y, imgW, imgH, undefined, 'FAST');
      doc.setDrawColor(...C.line);
      doc.rect(M, y, imgW, imgH);
    } catch {
      /* image failed – continue without it */
    }
  }
  autoTable(doc, {
    startY: y,
    margin: { left: M + imgW + 5, right: M },
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: { top: 1.1, bottom: 1.1, left: 1.5, right: 1.5 }, textColor: C.ink },
    columnStyles: { 0: { textColor: C.muted, cellWidth: 30 } },
    head: [[{ content: 'DESIGN SPECIFICATION', colSpan: 2, styles: { fontStyle: 'bold', textColor: C.gold, fontSize: 8 } }]],
    body: q.kitchenSnapshot ? kitchenSpecRows(q.kitchenSnapshot, find, rules.baseMaterialLabel, b.shutterCount) : wardrobeSpecRows(cfg, materials, rules, b.shutterCount),
  });

  /* ---------- Itemised pricing ---------- */
  y = Math.max(y + imgH, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY) + 6;
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    headStyles: { fillColor: C.ink, textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 1.8, lineColor: C.line, lineWidth: 0.1, textColor: C.ink },
    alternateRowStyles: { fillColor: [252, 250, 246] },
    columnStyles: { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 46 }, 3: { halign: 'right', cellWidth: 24 }, 4: { halign: 'right', cellWidth: 22 }, 5: { halign: 'right', fontStyle: 'bold', cellWidth: 26 } },
    rowPageBreak: 'avoid',
    head: [['#', 'Item', 'Description', 'Qty', 'Rate', 'Amount']],
    body: priceRows(b.lines),
  });

  /* ---------- Totals ---------- */
  y = drawTotals(doc, q, rules, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4, `Discount (${project.discountPercent}%)`);

  drawClosing(doc, q, rules, y);
  return doc;
}

/** Item rows: hinges show only their count, accessories get their own heading. */
function priceRows(lines: Quotation['breakdown']['lines'], prefix = ''): RowInput[] {
  const rows: RowInput[] = [];
  let n = 0;
  lines.forEach((l, i) => {
    if (l.group && lines[i - 1]?.group !== l.group) {
      rows.push([{ content: l.group === 'lights' ? 'LIGHTING' : 'ACCESSORIES', colSpan: 6, styles: { fontStyle: 'bold', textColor: C.gold, fillColor: [255, 255, 255] } }]);
    }
    n += 1;
    rows.push([`${prefix}${n}`, l.label, l.detail, `${l.qty} ${l.unit}`, l.included ? '-' : rs(l.rate), l.included ? 'Included' : rs(l.amount)]);
  });
  return rows;
}

/** Specification rows for a kitchen quotation. */
function kitchenSpecRows(k: KitchenConfig, find: (id: string) => { name: string; brand: string; code: string } | undefined, carcass: string, fronts: number): string[][] {
  const lam = (id: string) => {
    const m = find(id);
    return m ? `${m.name} (${m.brand} ${m.code})` : '-';
  };
  const count = (tier: string) => k.cabinets.filter((c) => c.tier === tier && c.type !== 'gap').length;
  const drawers = k.cabinets.reduce((a, c) => a + c.drawers.length, 0);
  const inserts = k.cabinets.reduce((a, c) => a + c.drawers.filter((d) => d.insert !== 'none').length, 0);
  const accs = k.cabinets.flatMap((c) => c.accessories).map((id) => ACCESSORY_SPECS.find((a) => a.id === id)?.name ?? id);
  const accText = accs.length ? Array.from(new Set(accs)).map((n) => `${n}${accs.filter((x) => x === n).length > 1 ? ` x${accs.filter((x) => x === n).length}` : ''}`).join(', ') : 'None';
  const ct = COUNTERTOPS.find((c) => c.id === k.countertopId);
  return [
    ['Layout', kitchenSummary(k)],
    ['Units', `${count('base')} bottom · ${count('wall')} overhead · ${count('loft')} loft`],
    ['Sizes', `Bottom ${inchesText(k.base.height)} high, ${inchesText(k.base.depth)} deep · Overhead ${inchesText(k.wall.height)} high · Loft ${k.loft.height ? inchesText(k.loft.height) : 'none'}`],
    ['Carcass', carcass],
    ['Laminates', `Bottom: ${lam(k.baseMaterialId)} · Overhead: ${lam(k.wallMaterialId)}${k.loft.height ? ` · Loft: ${lam(k.loftMaterialId)}` : ''}`],
    ['Inside', lam(k.internalMaterialId)],
    ['Doors and handles', `${fronts} fronts, ${k.shutterStyle} style · ${handleText(k.handleType, k.handleLength).toLowerCase()}`],
    ['Drawers', `${drawers} drawers (soft-close tandem / baskets) · ${inserts} with trays`],
    ['Accessories', accText],
    ['Counter top', `${ct?.name ?? '-'}${k.includeCountertop ? '' : ' (not included in price)'}`],
    ...(k.lights?.length ? [['Lighting', lightsSummary(k.lights, k, computeKitchenLayout(k))]] : []),
  ];
}

/** Specification rows for a wardrobe quotation. */
function wardrobeSpecRows(cfg: Quotation['configSnapshot'], materials: Material[], rules: PricingRules, shutters: number): string[][] {
  const find = (id: string) => materials.find((m) => m.id === id);
  const ext = find(cfg.externalMaterialId);
  const int = find(cfg.internalMaterialId);
  const hdl = find(cfg.handleFinishId);
  const drawers = cfg.sections.reduce((a, s) => a + s.drawers, 0);
  const shelves = cfg.sections.reduce((a, s) => a + s.shelves, 0);
  const rods = cfg.sections.filter((s) => s.hanging).length;
  return [
    ['Dimensions (W×H×D)', `${ftIn(cfg.width)} × ${ftIn(cfg.height)} × ${ftIn(cfg.depth)}`],
    ['Loft', cfg.loftHeight ? ftIn(cfg.loftHeight) : 'None'],
    ['Carcass', rules.baseMaterialLabel],
    ['External laminate', ext ? `${ext.name} (${ext.brand} ${ext.code}, ${ext.finish})` : '—'],
    ['Internal laminate', int ? `${int.name} (${int.brand} ${int.code})` : '—'],
    ['Shutters', `${shutters} × ${cfg.shutterType}, ${cfg.shutterStyle} style`],
    ['Handles', cfg.handleType === 'none' ? handleText('none') : `${handleText(cfg.handleType, cfg.handleLength)} – ${hdl?.name ?? ''}`],
    ['Hardware', cfg.shutterType === 'hinged' ? 'Auto hinges' + (cfg.accessories.includes('soft-close') ? ', soft-close' : '') : 'Aluminium sliding track with rollers'],
    ['Internal layout', `${cfg.sections.length} sections · ${rods} hanging · ${shelves} shelves · ${drawers} drawers`],
    ...(cfg.lights?.length ? [['Lighting', lightsSummaryFor(cfg.lights, wardrobeStripLengths(cfg))]] : []),
  ];
}

interface HouseInput {
  quotation: Quotation;
  customer: Customer | undefined;
  materials: Material[];
  rules: PricingRules;
  /** The customer's floor plan: adds a page with the rooms and where each design goes. */
  plan?: FloorPlan;
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** A clean, measured drawing of the traced floor plan, with the quoted designs on it. */
function drawPlanPage(doc: jsPDF, plan: FloorPlan, q: Quotation, M: number) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const rooms = plan.rooms;
  if (!rooms.length || !hasScale(plan)) return;
  doc.addPage();
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...C.ink);
  doc.text('Floor plan', M, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C.muted);
  doc.text(`${rooms.length} rooms · ${planAreaSqft(plan).toLocaleString('en-IN')} sft carpet area (rooms marked)`, W - M, 20, { align: 'right' });
  doc.setDrawColor(...C.gold);
  doc.setLineWidth(0.4);
  doc.line(M, 24, W - M, 24);

  const minX = Math.min(...rooms.map((r) => r.x));
  const minY = Math.min(...rooms.map((r) => r.y));
  const maxX = Math.max(...rooms.map((r) => r.x + r.w));
  const maxY = Math.max(...rooms.map((r) => r.y + r.h));
  const boxW = W - 2 * M;
  const boxH = H - 24 - 62;
  const s = Math.min(boxW / (maxX - minX), boxH / (maxY - minY));
  const ox = M + (boxW - (maxX - minX) * s) / 2;
  const oy = 30 + (boxH - (maxY - minY) * s) / 2;
  const X = (x: number) => ox + (x - minX) * s;
  const Y = (y: number) => oy + (y - minY) * s;

  // Which quoted room goes where (numbers match the room pages).
  const order = new Map((q.rooms ?? []).map((r, i) => [r.projectId, i + 1]));

  rooms.forEach((r) => {
    doc.setFillColor(...hexRgb(roomKindInfo(r.kind).tint));
    doc.setDrawColor(...C.ink);
    doc.setLineWidth(0.6);
    doc.rect(X(r.x), Y(r.y), r.w * s, r.h * s, 'FD');
  });

  // Designs as bands along their walls.
  rooms.forEach((r) => {
    r.designs.forEach((d) => {
      const n = order.get(d.projectId);
      if (!n) return;
      const depth = DESIGN_DEPTH_IN[d.kind] * plan.pxPerInch;
      d.walls.forEach((side: PlanSide, i) => {
        const dd = Math.min(depth, (side === 'top' || side === 'bottom' ? r.h : r.w) * 0.45);
        const b =
          side === 'top' ? { x: r.x, y: r.y, w: r.w, h: dd }
          : side === 'bottom' ? { x: r.x, y: r.y + r.h - dd, w: r.w, h: dd }
          : side === 'left' ? { x: r.x, y: r.y, w: dd, h: r.h }
          : { x: r.x + r.w - dd, y: r.y, w: dd, h: r.h };
        doc.setFillColor(...hexRgb(DESIGN_COLOR[d.kind]));
        doc.setDrawColor(...C.ink);
        doc.setLineWidth(0.2);
        doc.rect(X(b.x), Y(b.y), b.w * s, b.h * s, 'FD');
        if (i === 0) {
          // a quarter of the way along, so it stays clear of the size label in the middle
          const along = side === 'top' || side === 'bottom';
          const cx = X(along ? b.x + Math.min(b.w * 0.25, 60 * plan.pxPerInch) : b.x + b.w / 2);
          const cy = Y(along ? b.y + b.h / 2 : b.y + Math.min(b.h * 0.25, 60 * plan.pxPerInch));
          doc.setFillColor(...C.ink);
          doc.circle(cx, cy, 2.6, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.text(String(n), cx, cy + 0.9, { align: 'center' });
        }
      });
    });
  });

  // Names, sizes and dimension lines.
  rooms.forEach((r) => {
    const w = r.w * s;
    const h = r.h * s;
    const size = roomInches(plan, r);
    // Keep labels and dimension lines in the part of the room the bands leave free.
    const inset = { top: 0, right: 0, bottom: 0, left: 0 } as Record<PlanSide, number>;
    r.designs.forEach((d) => {
      if (!order.has(d.projectId)) return;
      d.walls.forEach((side: PlanSide) => {
        const dd = Math.min(DESIGN_DEPTH_IN[d.kind] * plan.pxPerInch, (side === 'top' || side === 'bottom' ? r.h : r.w) * 0.45);
        inset[side] = Math.max(inset[side], dd * s);
      });
    });
    const fx = X(r.x) + inset.left;
    const fy = Y(r.y) + inset.top;
    const fw = w - inset.left - inset.right;
    const fh = h - inset.top - inset.bottom;
    const cx = fx + fw / 2;
    const cy = fy + fh / 2;
    doc.setTextColor(...C.ink);
    doc.setFont('helvetica', 'bold');
    const big = fw > 28 && fh > 16;
    doc.setFontSize(big ? 7.5 : 6);
    const small = !big && fw > 40 ? `${r.name.toUpperCase()}  ·  ${inchesText(size.w)} x ${inchesText(size.h)}` : r.name.toUpperCase();
    doc.text(big ? r.name.toUpperCase() : small, cx, cy - (big ? 1.5 : -0.8), { align: 'center', maxWidth: fw - 2 });
    if (big) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(`${inchesText(size.w)} x ${inchesText(size.h)}`, cx, cy + 2.6, { align: 'center' });
      doc.setTextColor(...C.muted);
      doc.setFontSize(6.2);
      doc.text(`${areaSqft(plan, r)} sft`, cx, cy + 5.8, { align: 'center' });
    }
    if (w > 26 && fh > 14) {
      // width along the top inside edge (below any band on that wall)
      const yy = fy + 3;
      const mx = X(r.x) + w / 2;
      doc.setDrawColor(...C.muted);
      doc.setLineWidth(0.15);
      doc.line(X(r.x) + 1.5, yy, X(r.x) + w - 1.5, yy);
      doc.line(X(r.x) + 1.5, yy - 1, X(r.x) + 1.5, yy + 1);
      doc.line(X(r.x) + w - 1.5, yy - 1, X(r.x) + w - 1.5, yy + 1);
      const t = inchesText(size.w);
      doc.setFontSize(6);
      const tw = doc.getTextWidth(t) + 2.4;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(mx - tw / 2, yy - 1.7, tw, 3.4, 1.2, 1.2, 'F');
      doc.setTextColor(...C.ink);
      doc.text(t, mx, yy + 0.8, { align: 'center' });
    }
    if (h > 26 && fw > 22) {
      const xx = fx + 3;
      const my = Y(r.y) + h / 2;
      doc.setDrawColor(...C.muted);
      doc.setLineWidth(0.15);
      doc.line(xx, Y(r.y) + 1.5, xx, Y(r.y) + h - 1.5);
      doc.line(xx - 1, Y(r.y) + 1.5, xx + 1, Y(r.y) + 1.5);
      doc.line(xx - 1, Y(r.y) + h - 1.5, xx + 1, Y(r.y) + h - 1.5);
      const t = inchesText(size.h);
      doc.setFontSize(6);
      const tw = doc.getTextWidth(t) + 2.4;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(xx - 1.7, my - tw / 2, 3.4, tw, 1.2, 1.2, 'F');
      doc.setTextColor(...C.ink);
      // turned text runs upwards from its start point, so start half its length below the middle
      doc.text(t, xx + 0.8, my + doc.getTextWidth(t) / 2, { angle: 90 });
    }
  });

  // Key
  let ky = H - 28;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.muted);
  doc.text('KEY: the numbered bands show where each quoted design goes. Numbers match the room pages.', M, ky);
  ky += 5;
  let kx = M;
  (q.rooms ?? []).forEach((qr, i) => {
    const d = rooms.flatMap((r) => r.designs).find((x) => x.projectId === qr.projectId);
    const label = `${i + 1}. ${qr.name}`;
    doc.setFontSize(7.5);
    const lw = doc.getTextWidth(label) + 8;
    if (kx + lw > W - M) {
      kx = M;
      ky += 5;
    }
    doc.setFillColor(...hexRgb(d ? DESIGN_COLOR[d.kind] : '#cccccc'));
    doc.rect(kx, ky - 2.6, 3.2, 3.2, 'F');
    doc.setTextColor(...C.ink);
    doc.text(label, kx + 4.5, ky);
    kx += lw + 2;
  });
}

/**
 * Full-house quotation: page 1 lists every room with its amount and the house total,
 * then each room gets its own page with the 3D picture, specification and items.
 */
export function buildHouseQuotationPdf({ quotation: q, customer, materials, rules, plan }: HouseInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const rooms = q.rooms ?? [];
  const find = (id: string) => materials.find((m) => m.id === id);
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  drawTop(doc, q, rules, 'Full house quotation');

  /* ---------- Customer band ---------- */
  let y = 52;
  doc.setFillColor(...C.beige);
  doc.roundedRect(M, y, W - 2 * M, 24, 2, 2, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.muted);
  doc.text('PREPARED FOR', M + 4, y + 6);
  doc.text('SCOPE', W / 2 + 2, y + 6);
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.setFont('helvetica', 'bold');
  doc.text(customer?.name ?? '-', M + 4, y + 12);
  doc.text(`${rooms.length} rooms`, W / 2 + 2, y + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text([customer?.phone ?? '', [customer?.email, customer?.city].filter(Boolean).join(' · ')], M + 4, y + 17);
  doc.text([rooms.map((r) => r.name).join(', '), customer?.address ? `Site: ${customer.address}` : ''], W / 2 + 2, y + 17, { maxWidth: W / 2 - M - 6 });

  /* ---------- Room summary ---------- */
  y += 30;
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    headStyles: { fillColor: C.ink, textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 2, lineColor: C.line, lineWidth: 0.1, textColor: C.ink },
    columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' } },
    head: [['#', 'Room', 'Type', 'Room discount', 'Amount (before GST)']],
    body: rooms.map((r, i) => [String(i + 1), r.name, r.roomType, r.breakdown.discount ? `- ${rs(r.breakdown.discount)}` : '-', rs(r.breakdown.subtotal)]),
  });

  const extra = q.houseDiscountPercent ?? 0;
  y = drawTotals(doc, q, rules, lastY() + 4, extra > 0 ? `Discount (rooms + ${extra}% on the house)` : 'Discount');
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text(plan?.rooms.length && hasScale(plan) ? 'The pages that follow show the floor plan, then each room with its design, specification and items.' : 'The pages that follow show each room with its design, specification and items.', M, y + 11, { maxWidth: W - 2 * M });

  if (plan) drawPlanPage(doc, plan, q, M);

  /* ---------- One page per room ---------- */
  rooms.forEach((r, idx) => {
    doc.addPage();
    let ry = 16;
    doc.setFont('times', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...C.ink);
    doc.text(`${idx + 1}. ${r.name}`, M, ry + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...C.muted);
    doc.text(r.roomType, W - M, ry + 4, { align: 'right' });
    doc.setDrawColor(...C.gold);
    doc.setLineWidth(0.4);
    doc.line(M, ry + 8, W - M, ry + 8);
    ry += 13;

    const imgW = 92;
    const imgH = 62;
    if (r.image) {
      try {
        doc.addImage(r.image, r.image.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, ry, imgW, imgH, undefined, 'FAST');
        doc.setDrawColor(...C.line);
        doc.rect(M, ry, imgW, imgH);
      } catch {
        /* picture failed – the page still has the specification */
      }
    }
    const spec = r.kitchenSnapshot
      ? kitchenSpecRows(r.kitchenSnapshot, find, rules.baseMaterialLabel, r.breakdown.shutterCount)
      : r.configSnapshot
        ? wardrobeSpecRows(r.configSnapshot, materials, rules, r.breakdown.shutterCount)
        : [];
    autoTable(doc, {
      startY: ry,
      margin: { left: M + imgW + 5, right: M },
      theme: 'plain',
      styles: { fontSize: 7.8, cellPadding: { top: 1, bottom: 1, left: 1.5, right: 1.5 }, textColor: C.ink },
      columnStyles: { 0: { textColor: C.muted, cellWidth: 28 } },
      head: [[{ content: 'DESIGN SPECIFICATION', colSpan: 2, styles: { fontStyle: 'bold', textColor: C.gold, fontSize: 8 } }]],
      body: spec,
    });
    ry = Math.max(ry + imgH, lastY()) + 6;
    autoTable(doc, {
      startY: ry,
      margin: { left: M, right: M },
      headStyles: { fillColor: C.ink, textColor: 255, fontSize: 8, fontStyle: 'bold' },
      styles: { fontSize: 7.6, cellPadding: 1.25, lineColor: C.line, lineWidth: 0.1, textColor: C.ink },
      alternateRowStyles: { fillColor: [252, 250, 246] },
      columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 46 }, 3: { halign: 'right', cellWidth: 24 }, 4: { halign: 'right', cellWidth: 22 }, 5: { halign: 'right', fontStyle: 'bold', cellWidth: 26 } },
      rowPageBreak: 'avoid',
      head: [['#', 'Item', 'Description', 'Qty', 'Rate', 'Amount']],
      body: priceRows(r.breakdown.lines, `${idx + 1}.`),
      foot: [[{ content: `${r.name}: room amount before installation and GST`, colSpan: 5 }, rs(r.breakdown.subtotal)]],
      footStyles: { fillColor: C.beige, textColor: C.ink, fontStyle: 'bold', fontSize: 8.5 },
      showFoot: 'lastPage',
      didParseCell: (data) => {
        if (data.section === 'foot' && data.column.index === 5) data.cell.styles.halign = 'right';
      },
    });
  });

  drawClosing(doc, q, rules, lastY() + 10);
  return doc;
}
