/**
 * Branded "Pricing Quotation" PDF for a quotation built from a design code,
 * laid out like the quotation screen: info grid, then one row per item with
 * reference, item, dimensions, finishes, accessories, quantity and prices.
 * Landscape A4 so every column fits. Standard PDF fonts have no "₹", so
 * amounts print as "Rs.".
 */
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { LOGO_MARK_PNG, LOGO_MARK_RATIO } from '../assets/brand/logoMarkData';
import { BRAND, companyPhone } from '../features/brand';
import type { CompanyDetails } from '../types';
import type { CodeQuotation } from '../features/journey/types';
import { amountInWords } from './quotationPdf';
import { quoteRows } from '../features/journey/quoteRows';

const INK: [number, number, number] = [29, 28, 26];
const MUTED: [number, number, number] = [123, 116, 106];
const GOLD: [number, number, number] = [184, 137, 63];
const BEIGE: [number, number, number] = [246, 238, 223];
const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`;
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '-');

export function buildPricingTablePdf(q: CodeQuotation, company: CompanyDetails, terms: string[] = []): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const H = doc.internal.pageSize.getHeight();
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const lead = q.designCode?.design.lead ?? {};

  doc.addImage(LOGO_MARK_PNG, 'PNG', M, 10.5, 16 * LOGO_MARK_RATIO, 16);
  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...INK);
  doc.text(company.name || BRAND.name, M + 18, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(BRAND.tagline.toUpperCase(), M + 18, 23.5, { charSpace: 0.8 });
  doc.setFontSize(8);
  doc.text([company.address, `${companyPhone(company.phone)} · ${company.email}`, company.gstin ? `GSTIN: ${company.gstin}` : ''].filter(Boolean), W - M, 14, { align: 'right' });
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.line(M, 31, W - M, 31);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...INK);
  doc.text('Pricing Quotation', M, 41);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`No. ${q.number}  ·  Version ${q.version}  ·  ${q.status}`, W - M, 41, { align: 'right' });

  const info = (k: string) => ({ content: k, styles: { fillColor: BEIGE, textColor: MUTED, fontStyle: 'bold' as const } });
  autoTable(doc, {
    startY: 45,
    margin: { left: M, right: M },
    theme: 'grid',
    body: [
      [info('Project ID'), lead.leadCode ?? '-', info('Quotation Date'), date(q.sharedAt ?? q.createdAt)],
      [info('Customer'), [lead.name, lead.location].filter(Boolean).join(', ') || '-', info('Price Expiry Date'), date(q.validUntil)],
      [info('Design ID'), q.code ?? q.designCode?.code ?? '-', info('Total No. of Items'), String(q.items.length)],
      [info('Designer'), q.createdBy ?? '-', info('Total Amount'), rs(q.grandTotal)],
    ],
    styles: { fontSize: 8.5, cellPadding: 1.8, textColor: INK, lineColor: [226, 216, 200], lineWidth: 0.15, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 38 }, 2: { cellWidth: 38 } },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const infoEnd = (doc as any).lastAutoTable?.finalY ?? 70;
  const lines = (pairs: [string, string][]) => pairs.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n') || '-';
  autoTable(doc, {
    startY: infoEnd + 5,
    margin: { left: M, right: M },
    head: [['Sr. No', 'Reference', 'Item', 'Dimensions', 'Finishes', 'Accessories', 'Quantity', 'Price (INR)', 'Category', 'Unit Price (INR)']],
    body: quoteRows(q.items).map((r) => [
      String(r.index),
      r.ref,
      `${r.name}\n${lines([['Group', r.group], ['Model', r.model]])}`,
      lines([['Width', r.w], ['Depth', r.d], ['Height', r.h]]) + (r.unit ? `\n(${r.unit})` : ''),
      lines([['Shutter finish', r.shutter], ['Carcass material', r.carcass]]),
      r.accessories ? r.accessories.split(',').map((a) => `• ${a.trim()}`).filter((a) => a.length > 2).join('\n') : '-',
      `${r.quantity} ${r.qtyUnit}`,
      rs(r.price),
      r.category,
      rs(r.unitPrice),
    ]),
    styles: { fontSize: 7.8, cellPadding: 2, textColor: INK, lineColor: [231, 223, 210], lineWidth: 0.1, valign: 'top' },
    headStyles: { fillColor: [243, 238, 230], textColor: INK, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 12 }, 1: { cellWidth: 17, fontStyle: 'bold' }, 2: { cellWidth: 52 }, 3: { cellWidth: 24 }, 4: { cellWidth: 40 }, 5: { cellWidth: 36 }, 6: { cellWidth: 16 }, 7: { halign: 'right', cellWidth: 24 }, 8: { cellWidth: 24 }, 9: { halign: 'right', cellWidth: 24 } },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let y = ((doc as any).lastAutoTable?.finalY ?? 120) + 6;
  if (y > H - 62) {
    doc.addPage();
    y = 20;
  }
  const rows: [string, string][] = [
    ['Items', rs(q.items.reduce((s, it) => s + it.quantity * it.rate, 0))],
    ...(q.labour ? [['Labour', rs(q.labour)] as [string, string]] : []),
    ...(q.installation ? [['Installation', rs(q.installation)] as [string, string]] : []),
    ...(q.transport ? [['Transport', rs(q.transport)] as [string, string]] : []),
    ...(q.discount ? [['Discount', `- ${rs(q.discount)}`] as [string, string]] : []),
    ['Subtotal', rs(q.subtotal)],
    [`GST ${q.taxPercent}%`, rs(q.tax)],
  ];
  doc.setFontSize(9);
  for (const [k, v] of rows) {
    doc.setTextColor(...MUTED);
    doc.text(k, W - M - 60, y);
    doc.setTextColor(...INK);
    doc.text(v, W - M, y, { align: 'right' });
    y += 5;
  }
  doc.setFillColor(...GOLD);
  doc.roundedRect(W - M - 64, y - 3, 64, 9, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Grand total', W - M - 61, y + 3);
  doc.text(rs(q.grandTotal), W - M - 3, y + 3, { align: 'right' });
  y += 11;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(amountInWords(q.grandTotal), W - M, y, { align: 'right', maxWidth: 120 });
  y += 8;

  const section = (title: string, text: string | string[]) => {
    const lines = (Array.isArray(text) ? text : text.split('\n')).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    if (y > H - 30) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(title, M, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    for (const l of lines) {
      const wrapped = doc.splitTextToSize(`• ${l}`, W - 2 * M);
      if (y + wrapped.length * 4 > H - 14) {
        doc.addPage();
        y = 20;
      }
      doc.text(wrapped, M, y);
      y += wrapped.length * 4;
    }
    y += 3;
  };
  section('Payment milestones', q.milestones.map((m) => `${m.label}: ${m.percent}% (${rs((q.grandTotal * m.percent) / 100)})`));
  section('Inclusions', q.inclusions);
  section('Exclusions', q.exclusions);
  section('Assumptions', q.assumptions);
  if (q.deliveryTimeline) section('Delivery timeline', q.deliveryTimeline);
  section('Terms & conditions', terms);

  if (y > H - 34) {
    doc.addPage();
    y = 20;
  }
  doc.setDrawColor(231, 223, 210);
  doc.line(M, y + 14, M + 55, y + 14);
  doc.line(W - M - 55, y + 14, W - M, y + 14);
  doc.setFontSize(8);
  doc.setTextColor(...INK);
  doc.text('Customer acceptance', M, y + 18);
  doc.text(`For ${company.name || BRAND.name}`, W - M, y + 18, { align: 'right' });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(`${company.name || BRAND.name} · ${companyPhone(company.phone)} · ${q.number} v${q.version}`, M, H - 7);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 7, { align: 'right' });
  }
  return doc;
}

/* ------------------------------------------------------------------ */
/* Premium customer quotation (portrait A4)                             */
/* ------------------------------------------------------------------ */

const CHAR: [number, number, number] = [37, 37, 37];
const GREY: [number, number, number] = [119, 119, 119];
const SAND: [number, number, number] = [198, 167, 123];
const SAND_PALE: [number, number, number] = [250, 246, 240];
const RULE: [number, number, number] = [236, 231, 223];
const UNIT: Record<string, string> = { sqft: 'SFT', rft: 'RFT', nos: 'NOS', ls: 'LS', unit: 'NOS' };
const TYPE: Record<string, string> = { full_home: 'Full Home Interior', kitchen: 'Kitchen', wardrobe: 'Wardrobe', custom: 'Custom Work' };

/**
 * The quotation the customer receives: white page, charcoal type, warm beige
 * highlights, room-wise tables, totals, payment schedule, inclusions,
 * exclusions, terms, signature and acceptance, and page numbers.
 */
export function buildCodeQuotationPdf(q: CodeQuotation, company: CompanyDetails, terms: string[] = []): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  const lead = q.designCode?.design.lead ?? {};
  const customer = q.customerName || lead.name || '-';
  const items = q.items.filter((i) => i.name || i.description || i.rate);
  const itemsTotal = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0);
  const charges = (+q.labour || 0) + (+q.installation || 0) + (+q.transport || 0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lastY = () => ((doc as any).lastAutoTable?.finalY as number) ?? 60;

  // Header
  doc.addImage(LOGO_MARK_PNG, 'PNG', M, 13, 14 * LOGO_MARK_RATIO, 14);
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...CHAR);
  doc.text(company.name || BRAND.name, M + 16, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...GREY);
  doc.text(BRAND.tagline.toUpperCase(), M + 16, 24.5, { charSpace: 0.7 });
  doc.setFontSize(8);
  doc.text([company.address, [companyPhone(company.phone), company.email].filter(Boolean).join('  ·  '), company.gstin && !/not set/i.test(company.gstin) ? `GSTIN ${company.gstin}` : ''].filter(Boolean), W - M, 15, { align: 'right' });
  doc.setDrawColor(...SAND);
  doc.setLineWidth(0.6);
  doc.line(M, 31, W - M, 31);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...CHAR);
  doc.text('Quotation', M, 43);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...GREY);
  doc.text(`${q.number}${q.version > 1 ? `  ·  Revision ${q.version}` : ''}`, M, 49);
  doc.text([`Date: ${date(q.sharedAt ?? q.createdAt)}`, `Valid until: ${date(q.validUntil)}`], W - M, 42, { align: 'right' });

  // Customer and project box
  doc.setFillColor(...SAND_PALE);
  doc.roundedRect(M, 54, W - 2 * M, 24, 2.5, 2.5, 'F');
  const col = (x: number, label: string, main: string, sub: string) => {
    doc.setFontSize(7);
    doc.setTextColor(...GREY);
    doc.text(label.toUpperCase(), x, 61, { charSpace: 0.5 });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...CHAR);
    doc.text(doc.splitTextToSize(main, 80)[0] ?? '', x, 67.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY);
    doc.text(doc.splitTextToSize(sub, 82).slice(0, 2), x, 72.5);
  };
  col(M + 5, 'Prepared for', customer, [q.customerPhone || lead.phone, q.customerEmail || lead.email].filter(Boolean).join('  ·  '));
  col(W / 2 + 3, 'Project', q.projectName || TYPE[q.projectType] || 'Interior work', [TYPE[q.projectType], q.bhk, q.projectLocation || lead.location].filter(Boolean).join('  ·  '));

  // Room-wise tables
  let y = 86;
  const rooms: string[] = [];
  for (const i of items) if (!rooms.includes(i.room || 'Other')) rooms.push(i.room || 'Other');
  for (const room of rooms) {
    const rows = items.filter((i) => (i.room || 'Other') === room);
    const sum = rows.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0);
    if (y > H - 50) {
      doc.addPage();
      y = 22;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...CHAR);
    doc.text(room, M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...GREY);
    doc.text(rs(sum), W - M, y, { align: 'right' });
    autoTable(doc, {
      startY: y + 2.5,
      margin: { left: M, right: M, top: 20, bottom: 18 },
      theme: 'plain',
      head: [['#', 'Item', 'Qty', 'Rate', 'Amount']],
      body: rows.map((i, n) => [
        String(n + 1),
        [i.name || i.description || 'Item', i.name && i.description ? i.description : '', [i.material, i.finish].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
        `${Number(i.quantity) || 0} ${UNIT[i.unit.toLowerCase()] ?? i.unit.toUpperCase()}`,
        rs(i.rate),
        rs((Number(i.quantity) || 0) * (Number(i.rate) || 0)),
      ]),
      headStyles: { fillColor: [251, 250, 248], textColor: GREY, fontStyle: 'bold', fontSize: 7.8 },
      styles: { fontSize: 8.6, textColor: CHAR, cellPadding: { top: 2, bottom: 2, left: 2, right: 2 }, lineColor: RULE, lineWidth: { bottom: 0.2 } },
      columnStyles: { 0: { cellWidth: 9, textColor: GREY }, 2: { cellWidth: 24, halign: 'right' }, 3: { cellWidth: 28, halign: 'right' }, 4: { cellWidth: 30, halign: 'right', fontStyle: 'bold' } },
      didParseCell: (h) => {
        if (h.section === 'head' && h.column.index >= 2) h.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 9;
  }

  // Totals
  if (y > H - 70) {
    doc.addPage();
    y = 22;
  }
  const tx = W - M - 78;
  const totalRow = (label: string, value: string, bold = false, color: [number, number, number] = CHAR) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11.5 : 9);
    doc.setTextColor(...color);
    doc.text(label, tx, y);
    doc.text(value, W - M, y, { align: 'right' });
    y += bold ? 7 : 5.5;
  };
  totalRow('Items', rs(itemsTotal));
  if (charges > 0) totalRow('Labour, installation and transport', rs(charges));
  totalRow('Subtotal', rs(+q.subtotal), false);
  if (+q.discount > 0) totalRow('Discount', `- ${rs(+q.discount)}`, false, [79, 122, 90]);
  totalRow(`GST ${q.taxPercent}%${q.gstMode === 'inclusive' ? ' (included)' : ''}`, rs(+q.tax));
  doc.setDrawColor(...CHAR);
  doc.setLineWidth(0.5);
  doc.line(tx, y - 2.5, W - M, y - 2.5);
  y += 3;
  totalRow('Grand total', rs(+q.grandTotal), true);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...GREY);
  doc.text(amountInWords(+q.grandTotal), W - M, y - 2, { align: 'right', maxWidth: 110 });
  y += 6;

  const section = (title: string, body: string[] | string[][], numbered = false) => {
    if (!body.length) return;
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, top: 20, bottom: 18 },
      theme: 'plain',
      head: [[{ content: title.toUpperCase(), colSpan: Array.isArray(body[0]) ? (body[0] as string[]).length : 1 }]],
      body: (body as (string | string[])[]).map((b, i) => (Array.isArray(b) ? b : [numbered ? `${i + 1}. ${b}` : `•  ${b}`])),
      headStyles: { textColor: GREY, fontStyle: 'bold', fontSize: 7.5, cellPadding: { top: 1, bottom: 1.5, left: 0, right: 0 } },
      styles: { fontSize: 8.6, textColor: CHAR, cellPadding: { top: 1.1, bottom: 1.1, left: 0, right: 0 } },
    });
    y = lastY() + 6;
  };

  if (q.packages?.length) {
    section('Package options', q.packages.map((p) => [p.name, [p.materials, p.work, p.services].filter(Boolean).join(' · '), rs(p.price)]));
  }
  const m = q.materials ?? {};
  if (m.include) {
    const rowsM = ([['Plywood', m.plywood], ['Laminate', [m.laminateBrand, m.laminateThickness].filter(Boolean).join(', ')], ['Hardware', m.hardwareBrand], ['Finish', m.finish], ['Accessories', m.accessories], ['Labour', m.labourNote], ['Installation', m.installationNote]] as [string, string | undefined][]).filter(([, v]) => v) as [string, string][];
    section('Materials', rowsM);
  }
  if (q.milestones.length) section('Payment schedule', q.milestones.map((ms) => [ms.label, `${ms.percent}%`, rs((+q.grandTotal * (Number(ms.percent) || 0)) / 100)]));
  const split = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  section('Inclusions', split(q.inclusions));
  section('Exclusions', split(q.exclusions));
  if (q.deliveryTimeline) section('Delivery', [q.deliveryTimeline]);
  section('Terms and conditions', terms, true);

  // Signatures
  if (y > H - 40) {
    doc.addPage();
    y = 18;
  }
  y += 16;
  doc.setDrawColor(...CHAR);
  doc.setLineWidth(0.3);
  const half = (W - 2 * M - 16) / 2;
  doc.line(M, y, M + half, y);
  doc.line(W - M - half, y, W - M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GREY);
  doc.text('Authorised signature', M, y + 5);
  doc.text('Customer acceptance', W - M - half, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...CHAR);
  doc.text(company.name || BRAND.name, M, y + 10);
  doc.text(customer, W - M - half, y + 10);

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GREY);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.2);
    doc.line(M, H - 12, W - M, H - 12);
    doc.text(`${company.name || BRAND.name}  ·  ${q.number}`, M, H - 7.5);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 7.5, { align: 'right' });
  }
  return doc;
}
