/**
 * Printable pages for the client: the invoice of each payment and the agreement.
 * Plain HTML with no scripts (the server's security rules block scripts), so it
 * opens on any phone; "Print → Save as PDF" in the browser makes the PDF.
 * Rupee sign, Telugu and Hindi names all print correctly this way.
 */
import type { Agreement, BillingOrder, Customer, Payment, PaymentInstalment, Quotation } from '@prisma/client';
import type { KnowledgeBase } from './knowledge.js';
import { allocate, amountInWords, dayLabel, inr, num } from './billing.js';

export interface Company {
  name: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  state?: string;
}

export interface Section {
  title: string;
  body: string;
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const METHOD: Record<string, string> = { upi: 'UPI', bank: 'Bank transfer', cash: 'Cash', cheque: 'Cheque', card: 'Card', other: 'Other' };
export const methodLabel = (m: string) => METHOD[m] ?? m;

const STYLE = `
  *{box-sizing:border-box} body{font-family:"Segoe UI",Roboto,"Noto Sans","Noto Sans Telugu","Noto Sans Devanagari",Arial,sans-serif;color:#222;margin:0;background:#f3f1ec}
  .page{max-width:820px;margin:24px auto;background:#fff;padding:40px 44px;box-shadow:0 1px 6px rgba(0,0,0,.12);position:relative}
  h1{font-size:22px;margin:0 0 4px;letter-spacing:.5px} h2{font-size:15px;margin:22px 0 8px;color:#8a6d1f;text-transform:uppercase;letter-spacing:.6px}
  .top{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #b8932f;padding-bottom:14px}
  .brand{font-size:20px;font-weight:700;color:#8a6d1f} .muted{color:#666;font-size:13px;line-height:1.5}
  .meta{text-align:right;font-size:13px;line-height:1.6} .meta b{display:inline-block;min-width:110px;text-align:left;color:#555;font-weight:600}
  table{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:6px} th,td{border:1px solid #ddd;padding:7px 9px;text-align:left;vertical-align:top}
  th{background:#f7f3e8;font-weight:600} td.r,th.r{text-align:right;white-space:nowrap}
  .totals td{font-size:14px} .totals tr.big td{font-weight:700;font-size:15.5px;background:#fbf8ef}
  .words{font-size:13px;margin-top:8px;color:#444} .note{font-size:12.5px;color:#555;margin-top:18px;line-height:1.5}
  .tag{display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;font-weight:600}
  .paid{background:#e3f4e5;color:#21692b} .part{background:#fff3d6;color:#8a5a00} .pending{background:#eee;color:#555} .late{background:#fde4e1;color:#a52714}
  .sec{margin:14px 0} .sec h3{font-size:14.5px;margin:0 0 4px} .sec p{white-space:pre-wrap;margin:0;font-size:13.5px;line-height:1.6}
  .sign{display:flex;gap:40px;margin-top:46px} .sign div{flex:1;border-top:1px solid #333;padding-top:6px;font-size:13px}
  .draft{position:absolute;top:150px;left:0;right:0;text-align:center;font-size:84px;font-weight:800;color:rgba(184,147,47,.10);transform:rotate(-18deg);pointer-events:none}
  .hint{max-width:820px;margin:0 auto 24px;font-size:12.5px;color:#666;text-align:center}
  @media print{body{background:#fff}.page{box-shadow:none;margin:0;max-width:none;padding:18px 8px}.hint{display:none}}
`;

function shell(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}<p class="hint">To save as PDF: press Ctrl+P (or Share → Print on a phone) and choose "Save as PDF".</p></body></html>`;
}

function companyBlock(c: Company) {
  return `<div><div class="brand">${esc(c.name || 'The Cubik Spaces')}</div><div class="muted">${[c.address, c.phone && `Phone: ${c.phone}`, c.email && `Email: ${c.email}`, c.gstin && `GSTIN: ${c.gstin}`].filter(Boolean).map(esc).join('<br>')}</div></div>`;
}

function clientBlock(cust: Customer, order: BillingOrder) {
  const lines = [cust.name, cust.phone && `Phone: ${cust.phone}`, cust.email && `Email: ${cust.email}`, order.siteAddress ? `Site: ${order.siteAddress}` : cust.address || cust.city].filter(Boolean);
  return lines.map(esc).join('<br>');
}

/** The invoice for one payment: amount received, date, received so far, pending balance. */
export function invoiceHtml(input: { company: Company; order: BillingOrder & { customer: Customer; instalments: PaymentInstalment[]; quotation: Quotation | null }; payment: Payment }) {
  const { company, order, payment: p } = input;
  const total = num(order.total);
  const amount = num(p.amount);
  const toDate = num(p.receivedToDate);
  const before = Math.round((toDate - amount) * 100) / 100;
  const balance = num(p.balanceAfter);
  const schedule = allocate(order.instalments, toDate, p.receivedAt.toISOString().slice(0, 10));
  const rows = schedule.map((i) => `<tr><td>${esc(i.label)}</td><td>${i.dueDate ? esc(dayLabel(i.dueDate)) : '—'}</td><td class="r">${inr(i.amount)}</td><td class="r">${inr(i.paid)}</td><td><span class="tag ${i.status}">${i.status === 'paid' ? 'Paid' : i.status === 'part' ? `Part paid, ${inr(i.remaining)} left` : 'Pending'}</span></td></tr>`).join('');
  const body = `<div class="page">
  <div class="top">${companyBlock(company)}<div class="meta"><h1>INVOICE</h1><div>Payment received</div>
    <div><b>Invoice no.</b>${esc(p.invoiceNumber)}</div><div><b>Date</b>${esc(dayLabel(p.receivedAt))}</div><div><b>Order no.</b>${esc(order.number)}</div>${order.quotation ? `<div><b>Quotation</b>${esc(order.quotation.number)}</div>` : ''}</div></div>
  <h2>Bill to</h2><div class="muted" style="font-size:14px;color:#333">${clientBlock(order.customer, order)}</div>
  <h2>Work</h2><div style="font-size:14px">${esc(order.title)}</div>
  <h2>This payment</h2>
  <table><tr><th>Received on</th><th>Mode</th><th>Reference</th><th class="r">Amount received</th></tr>
  <tr><td>${esc(dayLabel(p.receivedAt))}</td><td>${esc(methodLabel(p.method))}</td><td>${esc(p.reference || '—')}</td><td class="r"><b>${inr(amount)}</b></td></tr></table>
  <div class="words">Amount received in words: ${esc(amountInWords(amount))}</div>
  <h2>Account</h2>
  <table class="totals">
    <tr><td>Total contract value${order.gstIncluded ? ' (including GST)' : ''}</td><td class="r">${inr(total)}</td></tr>
    <tr><td>Received before this payment</td><td class="r">${inr(before)}</td></tr>
    <tr><td>This payment (${esc(dayLabel(p.receivedAt))})</td><td class="r">${inr(amount)}</td></tr>
    <tr><td>Total received to date</td><td class="r">${inr(toDate)}</td></tr>
    <tr class="big"><td>${balance <= 0.005 ? 'Pending balance (fully paid)' : 'Pending balance'}</td><td class="r">${inr(Math.max(0, balance))}</td></tr>
  </table>
  ${rows ? `<h2>Payment schedule</h2><table><tr><th>Step</th><th>Due date</th><th class="r">Amount</th><th class="r">Paid</th><th>Status</th></tr>${rows}</table>` : ''}
  ${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}
  <p class="note">Thank you for your payment. ${order.gstIncluded ? 'All amounts include GST. ' : ''}For any question about this invoice, please call ${esc(company.phone || 'us')}.</p>
  <div class="sign"><div style="flex:0 0 45%;margin-left:auto">For ${esc(company.name || 'The Cubik Spaces')}<br><span class="muted">Authorised signatory</span></div></div>
</div>`;
  return shell(`Invoice ${p.invoiceNumber} – ${company.name || 'The Cubik Spaces'}`, body);
}

/** The agreement page. Shows "DRAFT" until it is marked as signed by both sides. */
export function agreementHtml(input: { company: Company; order: BillingOrder & { customer: Customer }; agreement: Agreement }) {
  const { company, order, agreement: a } = input;
  const sections = (Array.isArray(a.sections) ? a.sections : []) as unknown as Section[];
  const draft = a.status !== 'signed';
  const body = `<div class="page">${draft ? '<div class="draft">DRAFT</div>' : ''}
  <div class="top">${companyBlock(company)}<div class="meta"><h1>AGREEMENT</h1><div>Home interior works</div>
    <div><b>Agreement no.</b>${esc(a.number)}</div><div><b>Order no.</b>${esc(order.number)}</div><div><b>Date</b>${esc(dayLabel(a.createdAt.toISOString().slice(0, 10)))}</div>
    ${a.status === 'signed' && a.signedAt ? `<div><b>Signed on</b>${esc(dayLabel(a.signedAt.toISOString().slice(0, 10)))}</div>` : '<div><b>Status</b>Draft for review</div>'}</div></div>
  ${sections.map((s, i) => `<div class="sec"><h3>${i + 1}. ${esc(s.title)}</h3><p>${esc(s.body)}</p></div>`).join('')}
  <div class="sign"><div>For ${esc(company.name || 'The Cubik Spaces')}<br><span class="muted">Name, signature and date</span></div><div>Client: ${esc(order.customer.name)}<br><span class="muted">Signature and date</span></div></div>
</div>`;
  return shell(`Agreement ${a.number} – ${company.name || 'The Cubik Spaces'}`, body);
}

const fill = (what: string) => `[Fill in: ${what}]`;

/** The starting text of an agreement, built from the order, the quotation and the knowledge base. Everything is editable. */
export function defaultAgreementSections(input: { company: Company; order: BillingOrder & { customer: Customer; instalments: PaymentInstalment[]; quotation: Quotation | null }; kb: KnowledgeBase }): Section[] {
  const { company, order, kb } = input;
  const c = order.customer;
  const q = order.quotation;
  const total = num(order.total);
  const name = company.name || 'The Cubik Spaces';
  const rooms = Array.isArray(q?.rooms) ? (q!.rooms as { name?: string; roomType?: string }[]).map((r) => r.name || r.roomType).filter(Boolean) : [];
  const schedule = [...order.instalments].sort((x, y) => x.position - y.position)
    .map((i) => `- ${i.label}: ${inr(num(i.amount))}${total ? ` (${Math.round((num(i.amount) / total) * 1000) / 10}%)` : ''}${i.dueDate ? `, due on ${dayLabel(i.dueDate)}` : ''}`).join('\n');
  return [
    {
      title: 'Parties',
      body: `This agreement is between ${name}${company.address ? `, ${company.address}` : ''}${company.gstin ? ` (GSTIN ${company.gstin})` : ''} ("the Company"), and ${c.name}${c.address ? `, ${c.address}` : c.city ? `, ${c.city}` : ''}, phone ${c.phone} ("the Client").\n\nSite address: ${order.siteAddress || c.address || fill('site address')}.`,
    },
    {
      title: 'Scope of work',
      body: `The Company will design, make and install the interiors described in ${q ? `quotation ${q.number} dated ${dayLabel(q.createdAt.toISOString().slice(0, 10))}` : fill('quotation number and date')} and the designs approved by the Client.${rooms.length ? `\n\nRooms and units: ${rooms.join(', ')}.` : ''}\n\nWork that is not in the quotation (for example civil work, painting, electrical or plumbing changes) is not included unless both sides agree to it in writing.`,
    },
    {
      title: 'Contract value',
      body: `The total contract value is ${inr(total)} (${amountInWords(total)})${order.gstIncluded ? ', including GST' : ', plus GST as applicable'}. This price is for the scope above. Changes asked for by the Client are priced separately (see "Changes to the design").`,
    },
    {
      title: 'Payment schedule',
      body: `${schedule || fill('payment steps and amounts')}\n\nPayments can be made by UPI, bank transfer or cheque in the name of ${name}. The Client gets an invoice for every payment, showing the amount received, the date and the pending balance. Production or installation may wait until the payment due at that stage is received.`,
    },
    {
      title: 'Timeline',
      body: `${kb.executionTimeline || fill('how many days or weeks the work takes after the design is approved and the advance is received')}${order.startDate ? `\n\nPlanned start: ${dayLabel(order.startDate)}.` : ''}\n\nThe timeline moves if the site is not ready, the Client changes the design, approvals are delayed, or a payment is late.`,
    },
    {
      title: 'Materials',
      body: [kb.plywood && `Plywood: ${kb.plywood}`, `Laminates and finishes: ${kb.laminates || 'as chosen by the Client and listed in the quotation.'}`, `Hardware: ${kb.hardware || 'as listed in the quotation.'}`].filter(Boolean).join('\n') + '\n\nIf a chosen material is not available, the Company will offer an equal or better one and use it only after the Client agrees.',
    },
    {
      title: "Client's responsibilities",
      body: '- Give access to the site on working days and arrange any permission needed from the apartment association.\n- Provide electricity and water at the site during the work.\n- Approve designs, colours and materials on time.\n- Keep valuables away from the work area.',
    },
    {
      title: 'Changes to the design',
      body: 'Any change after the design is approved is agreed in writing (WhatsApp or email is enough), with its extra cost and any change to the timeline, before the work is done.',
    },
    {
      title: 'Warranty',
      body: kb.warranty || fill('warranty on workmanship, plywood and hardware, and what it does not cover'),
    },
    {
      title: 'Cancellation',
      body: fill('what happens to payments already made if the order is cancelled after design approval, and after production has started'),
    },
    {
      title: 'Disputes',
      body: `Both sides will first try to settle any disagreement by talking to each other. ${fill('how unresolved disputes are settled, e.g. courts in Hyderabad or arbitration – check this with your lawyer')}`,
    },
    {
      title: 'Acceptance',
      body: 'Both sides have read this agreement and agree to it. It is signed by the Company and the Client below.',
    },
  ];
}
