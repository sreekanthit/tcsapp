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

export function buildCodeQuotationPdf(q: CodeQuotation, company: CompanyDetails, terms: string[] = []): jsPDF {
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
