/** Plain words for the codes the AI saves. */
import type { Lang, Score } from './types';

export const LANG_LABEL: Record<string, string> = { en: 'English', te: 'Telugu', hi: 'Hindi', unknown: 'Not known' };

export const VALUE_LABEL: Record<string, string> = {
  new_apartment: 'New apartment', existing_house: 'Existing house', villa: 'Villa', independent_house: 'Independent house', other: 'Other',
  immediate: 'Ready to start', '1_3_months': '1–3 months', '3_6_months': '3–6 months', later: 'Later', unknown: 'Not known',
  below_5L: 'Below ₹5L', '5_10L': '₹5–10L', '10_15L': '₹10–15L', '15_20L': '₹15–20L', above_20L: 'Above ₹20L', not_decided: 'Not decided',
  complete_home: 'Complete home', kitchen: 'Kitchen', wardrobes: 'Wardrobes', bedrooms: 'Bedrooms', tv_unit: 'TV unit', pooja_unit: 'Pooja unit', turnkey: 'Turnkey', living_room: 'Living room', false_ceiling: 'False ceiling', lighting: 'Lighting',
};
export const v = (k?: string | null) => (k ? VALUE_LABEL[k] ?? k : '—');

export const SOURCE_LABEL: Record<string, string> = { facebook: 'Facebook Ads', instagram: 'Instagram', google: 'Google Ads', website: 'Website / Form', referral: 'Referral', walkin: 'Walk-in', other: 'Other', whatsapp: 'WhatsApp', manual: 'Added by hand', customer: 'Customer', inbound_call: 'Called us', import: 'Import' };

export const STATUS_LABEL: Record<string, string> = { New: 'New', Contacted: 'Contacted', Qualified: 'Qualified', Appointment: 'Appointment', Converted: 'Converted', NotInterested: 'Not interested', DoNotCall: 'Do not call' };

export const OUTCOME_LABEL: Record<string, string> = {
  qualified: 'Details collected', callback: 'Callback asked', appointment: 'Consultation booked', not_interested: 'Not interested', opted_out: 'Opted out', handover: 'Wanted a person',
  no_answer: 'Not answered', incomplete: 'Ended early', message_sent: 'Message', message_received: 'Customer replied', blocked: 'Blocked by checks', in_progress: 'In progress',
};

export const FOLLOW_UP_LABEL: Record<string, string> = {
  callback: 'Callback asked', no_answer_retry: 'Retry (no answer)', after_consultation: 'After consultation', warm: 'Warm follow-up', cold: 'Cold follow-up', new_lead: 'First call',
  human_callback: 'Team to call back', hot_human: 'Hot lead – team to call',
};

export const SCORE_COLOR: Record<Score, 'error' | 'warning' | 'info'> = { HOT: 'error', WARM: 'warning', COLD: 'info' };

export const SPEECH_LANG: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

export const fmtDateTime = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)) : '—';

export const fmtDuration = (s?: number | null) => (s == null ? '—' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);

export const KIND_LABEL: Record<string, string> = {
  first_message: 'First message', follow_up: 'Follow-up message', appointment: 'Consultation confirmation', call_summary: 'Call summary', site_update: 'Site update', offer: 'Offer',
  payment_reminder: 'Payment reminder', payment_receipt: 'Invoice (payment received)', agreement: 'Agreement draft',
};

export const CHANNEL_LABEL: Record<string, string> = { voice: 'Call', whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' };

export const MESSAGE_STATUS_LABEL: Record<string, string> = {
  sent: 'Sent', test: 'Test only (not sent)', blocked: 'Not sent (checks)', not_sent: 'Saved, no message', failed: 'Failed',
};
