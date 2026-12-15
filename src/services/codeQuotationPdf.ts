/**
 * Branded PDF for a quotation built from a design code (Quotation Module).
 * Standard PDF fonts have no "₹", so amounts print as "Rs.".
 */
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { LOGO_MARK_PNG, LOGO_MARK_RATIO } from '../assets/brand/logoMarkData';
import { BRAND, companyPhone } from '../features/brand';
import type { CompanyDetails } from '../types';
import type { CodeQuotation } from '../features/journey/types';
import { amountInWords } from './quotationPdf';

const INK: [number, number, number] = [29, 28, 26];
const MUTED: [number, number, number] = [123, 116, 106];
const GOLD: [number, number, number] = [184, 137, 63];
const BEIGE: [number, number, number] = [246, 238, 223];
const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`;
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '-');

export function buildCodeQuotationPdf(q: CodeQuotation, company: CompanyDetails, terms: string[] = []): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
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

  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...INK);
  doc.text('Quotation', M, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text([`No. ${q.number}  ·  Version ${q.version}`, `Design code ${q.code ?? q.designCode?.code ?? ''}`, `Date ${date(q.sharedAt ?? q.updatedAt)}  ·  Valid until ${date(q.validUntil)}`], W - M, 38, { align: 'right' });

  doc.setFillColor(...BEIGE);
  doc.roundedRect(M, 50, W - 2 * M, 20, 2, 2, 'F');
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(lead.name ?? '', M + 4, 57);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text([[lead.bhk, lead.propertyType, lead.location].filter(Boolean).join(' · '), [lead.leadCode ? `Lead ${lead.leadCode}` : '', lead.email ?? ''].filter(Boolean).join(' · ')], M + 4, 62);

  autoTable(doc, {
    startY: 75,
    margin: { left: M, right: M },
    head: [['#', 'Room / Item', 'Size', 'Material & finish', 'Qty', 'Rate', 'Amount']],
    body: q.items.map((it, i) => [
      String(i + 1),
      `${it.room}${it.description ? `\n${it.description}` : ''}${it.scope ? `\n${it.scope}` : ''}`,
      it.size || '-',
      [it.material, it.finish, it.hardware].filter(Boolean).join(', ') || '-',
      `${it.quantity} ${it.unit}`,
      rs(it.rate),
      rs(it.quantity * it.rate),
    ]),
    styles: { fontSize: 8, cellPadding: 2, textColor: INK, lineColor: [231, 223, 210], lineWidth: 0.1 },
    headStyles: { fillColor: [43, 42, 40], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 8 }, 4: { cellWidth: 18 }, 5: { halign: 'right', cellWidth: 24 }, 6: { halign: 'right', cellWidth: 26 } },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let y = ((doc as any).lastAutoTable?.finalY ?? 120) + 6;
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
    if (y > 260) {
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
      if (y + wrapped.length * 4 > 282) {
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

  if (y > 262) {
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
    doc.text(`${company.name || BRAND.name} · ${companyPhone(company.phone)} · ${q.number} v${q.version}`, M, 290);
    doc.text(`Page ${i} of ${pages}`, W - M, 290, { align: 'right' });
  }
  return doc;
}
