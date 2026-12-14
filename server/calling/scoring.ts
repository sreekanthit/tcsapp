/**
 * Lead scoring: HOT / WARM / COLD plus a 0–100 number for sorting.
 *
 * HOT  – ready to start, budget shared, site available, wants a consultation.
 * WARM – interested, comparing companies, or starting within 1–3 months.
 * COLD – first enquiry, no confirmed project, or a future requirement.
 */
export interface ScoreInput {
  startTimeline?: string | null;
  budgetRange?: string | null;
  siteAvailable?: boolean | null;
  wantsConsultation?: boolean | null;
  comparing?: boolean | null;
  services?: string[] | null;
  bhk?: string | null;
  sizeSqft?: number | null;
  location?: string | null;
  hasAppointment?: boolean;
  notInterested?: boolean;
}

export function scoreLead(l: ScoreInput): { score: 'HOT' | 'WARM' | 'COLD'; value: number; reasons: string[] } {
  if (l.notInterested) return { score: 'COLD', value: 0, reasons: ['Not interested right now'] };
  let v = 10;
  const reasons: string[] = [];
  const t = l.startTimeline ?? 'unknown';
  if (t === 'immediate') { v += 30; reasons.push('Ready to start'); }
  else if (t === '1_3_months') { v += 18; reasons.push('Starting in 1–3 months'); }
  else if (t === '3_6_months') v += 6;
  const budgetShared = !!l.budgetRange && l.budgetRange !== 'not_decided';
  if (budgetShared) { v += 15; reasons.push('Budget shared'); }
  if (l.siteAvailable) { v += 15; reasons.push('Site available'); }
  if (l.wantsConsultation || l.hasAppointment) { v += 20; reasons.push(l.hasAppointment ? 'Consultation booked' : 'Wants a consultation'); }
  if (l.comparing) { v += 4; reasons.push('Comparing companies'); }
  if (l.services?.length) v += 4;
  if (l.bhk || l.sizeSqft) v += 3;
  if (l.location) v += 3;
  v = Math.min(100, v);

  const hotSignals = [t === 'immediate', budgetShared, !!l.siteAvailable, !!(l.wantsConsultation || l.hasAppointment)].filter(Boolean).length;
  let score: 'HOT' | 'WARM' | 'COLD';
  if (hotSignals >= 3 || (l.hasAppointment && t !== 'later')) score = 'HOT';
  else if (t === 'immediate' || t === '1_3_months' || l.comparing || l.wantsConsultation || hotSignals >= 2) score = 'WARM';
  else score = 'COLD';
  if (score === 'COLD' && !reasons.length) reasons.push(t === 'later' ? 'Future requirement' : 'First enquiry');
  return { score, value: v, reasons };
}
