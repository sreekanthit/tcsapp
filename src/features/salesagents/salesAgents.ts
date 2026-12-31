/**
 * SALES AGENTS: the rules behind the Sales Agents screen.
 * Five agents work on one customer, one after the other, and write drafts.
 * Built-in rules only: no AI key, no server call, and nothing here can send a message.
 */

export interface SalesInput {
  name: string;
  phone: string;
  flatSize: string;
  budget: string;
  requirement: string;
}
export const EMPTY_INPUT: SalesInput = { name: '', phone: '', flatSize: '', budget: '', requirement: '' };

export type SalesAgentId = 'lead' | 'followup' | 'quotation' | 'visit' | 'closing';

export interface SalesDraft {
  id: 'first' | 'visit' | 'followup';
  title: string;
  text: string;
}

export interface SalesPlan {
  /** In the order they are shown: first message, visit invitation, follow-up. */
  drafts: SalesDraft[];
  /** For the quotation: only what the customer told us, never a price. */
  brief: string;
  nextStep: { date: Date; label: string };
  /** True when the customer agreed to this visit on the AI call. */
  visitFixed: boolean;
}

export type SalesQuestions = Partial<Record<keyof SalesInput, string>>;

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * The number in the form WhatsApp needs (country code, digits only), or null when it is not a full
 * number. Indian mobiles may be typed with or without +91, 91 or 0; other countries need the +.
 */
export function whatsappNumber(raw: string): string | null {
  const abroad = /^\s*(\+|00)/.test(raw);
  const d = raw.replace(/\D/g, '').replace(/^0+/, '');
  const local = d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
  if (/^[6-9]\d{9}$/.test(local) && !(abroad && d.length === 10)) return `91${local}`;
  return abroad && !d.startsWith('91') && d.length >= 8 && d.length <= 15 ? d : null;
}

/** Opens the chat with the draft typed in; takes a number from whatsappNumber(), which already has its country code. */
export const whatsappDraftLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

const FLAT_SIZE = /\d(\.\d)?\s*-?\s*(bhk|rk|bed)|\d{3,}|\b(studio|villa|duplex|triplex|penthouse)\b/i;
const MONEY_UNIT = /\d\s*(l|lac|lacs|lakh|lakhs|k|cr|crore|crores|thousand)\b/i;

/** What must be asked before the agents start. Nothing is guessed. Phone is only needed to open WhatsApp. */
export function questionsFor(raw: SalesInput): SalesQuestions {
  const q: SalesQuestions = {};
  const budget = clean(raw.budget);
  const digits = budget.replace(/[^\d.]/g, '');
  if (!clean(raw.name)) q.name = "What is the customer's name?";
  if (raw.phone.trim() && !whatsappNumber(raw.phone)) q.phone = 'This number does not look complete. Please check it, or leave it empty.';
  if (!clean(raw.flatSize)) q.flatSize = 'What is the flat size? For example 2BHK, 3BHK or 1450 sq.ft.';
  else if (!FLAT_SIZE.test(raw.flatSize)) q.flatSize = 'Please give the size as BHK or sq.ft, for example 3BHK or 1450 sq.ft.';
  if (!budget) q.budget = 'What is the budget? For example 10 lakhs.';
  else if (!digits || !(Number.parseFloat(digits) > 0)) q.budget = 'Please give the budget as an amount, for example 10 lakhs.';
  else if (!MONEY_UNIT.test(budget) && Number.parseFloat(digits) < 1000) q.budget = `Is that ${budget} lakhs? Please write it in full, for example 10 lakhs.`;
  if (!clean(raw.requirement)) q.requirement = 'What does the customer need? For example kitchen + wardrobe.';
  return q;
}

/** Day of the visit: two days from now, or Monday when that is a Sunday. */
export function nextStepDate(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d;
}

export const longDay = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** A visit the customer already agreed to on the AI phone call. */
export interface FixedVisit {
  startsAt: string;
  place: 'site' | 'office' | null;
}
/** "Friday, 2 January 2026, 11:00 am" */
export const visitWhen = (v: FixedVisit) => {
  const d = new Date(v.startsAt);
  const day = d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  return `${day}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })}`;
};
export const visitPlaceText = (v: FixedVisit) => (v.place === 'site' ? "Our designer goes to the customer's home" : v.place === 'office' ? 'The customer comes to our office' : 'Place not fixed yet');

/** What the AI phone call learned, as form fields. A field stays empty when the customer did not say it. */
export function answersFromLead(l: { bhk: string | null; sizeSqft: number | null; budgetRange: string | null; services: string[] }): Pick<SalesInput, 'flatSize' | 'budget' | 'requirement'> {
  const BUDGET: Record<string, string> = { below_5L: 'Below 5 lakhs', '5_10L': '5 to 10 lakhs', '10_15L': '10 to 15 lakhs', '15_20L': '15 to 20 lakhs', above_20L: 'Above 20 lakhs' };
  const NEED: Record<string, string> = {
    complete_home: 'complete home', kitchen: 'kitchen', wardrobes: 'wardrobe', bedrooms: 'bedrooms', tv_unit: 'TV unit', pooja_unit: 'pooja unit', turnkey: 'turnkey work', living_room: 'living room', false_ceiling: 'false ceiling', lighting: 'lighting',
  };
  const need = l.services.map((s) => NEED[s] ?? s).join(' + ');
  return {
    flatSize: [l.bhk, l.sizeSqft ? `${l.sizeSqft} sq.ft` : ''].filter(Boolean).join(', '),
    budget: BUDGET[l.budgetRange ?? ''] ?? '',
    requirement: need && need[0].toUpperCase() + need.slice(1),
  };
}

/** Writes the drafts from the customer's own details. Call only when questionsFor() is empty. */
export function buildSalesPlan(raw: SalesInput, firm: { name: string; phone: string; address?: string }, now = new Date(), visit?: FixedVisit): SalesPlan {
  const name = clean(raw.name);
  const size = clean(raw.flatSize);
  const budget = clean(raw.budget);
  const need = clean(raw.requirement);
  const date = visit ? new Date(visit.startsAt) : nextStepDate(now);
  const day = longDay(date);
  const when = visit ? visitWhen(visit) : '';
  const where = visit?.place === 'site' ? 'Our designer will come to your home. Please send us the full address or the location.'
    : visit?.place === 'office' ? (firm.address ? `Please come to our office: ${firm.address}` : 'Please come to our office. We will share the location before the visit.')
    : 'Would you like us to come to your home, or will you visit our office?';
  const sign = [firm.name, firm.phone].filter(Boolean).join('\n');
  const office = firm.address ? `Our office: ${firm.address}` : 'I will share our office location once you confirm.';

  return {
    drafts: [
      {
        id: 'first',
        title: 'WhatsApp first message',
        text: `Hello ${name},\n\nThank you for contacting ${firm.name}. We have noted your details:\n\nHome: ${size}\nWork needed: ${need}\nBudget: ${budget}\n\nIs this correct? If you have a floor plan or photos of the space, please share them here so that we can suggest the right design for you.\n\n${sign}`,
      },
      {
        id: 'visit',
        title: visit ? 'Visit confirmation' : 'Office / site visit invitation',
        text: visit ? `Hello ${name},\n\nThank you for speaking with us. Your visit with our designer is fixed for ${when}.\n\n${where}\n\nIf you need another time, please reply here.\n\n${sign}` : `Hello ${name},\n\nWe would like to meet you to discuss the ${need} for your ${size}. You can visit our office to see materials and designs, or we can come to your site and take measurements.\n\nWould ${day} suit you? Please tell us whether you prefer the office or your site, and a time that is convenient.\n\n${office}\n\n${sign}`,
      },
      {
        id: 'followup',
        title: visit ? 'Reminder before the visit' : 'Follow-up message for tomorrow',
        text: visit ? `Hello ${name},\n\nA short reminder of your visit with our designer on ${when}, about the ${need} for your ${size}.\n\nIf you have a floor plan or photos of the rooms, please keep them ready. If you need another time, please reply here.\n\n${sign}` : `Hello ${name},\n\nJust following up on our message yesterday about the ${need} for your ${size}. Do you have any questions on design, materials or budget?\n\nIf ${day} works for a visit, please reply with a time and we will keep it for you.\n\n${sign}`,
      },
    ],
    brief: `${name}: ${need} for ${size}. Budget ${budget}. Price to be worked out in Quotations after measurements.`,
    nextStep: { date, label: visit ? `Visit fixed on the AI call, ${when.split(', ').pop()}. ${visitPlaceText(visit)}` : `Office or site visit with ${name}, if they confirm` },
    visitFixed: !!visit,
  };
}

export interface SalesAgentDef {
  id: SalesAgentId;
  name: string;
  role: string;
  /** Shown one after the other while the agent is working. */
  steps: string[];
  /** Kept on the card as the last task. */
  task: (name: string) => string;
}

/** The order here is the order they work in. */
export const SALES_AGENTS: SalesAgentDef[] = [
  { id: 'lead', name: 'Lead Agent', role: 'Writes the first message', steps: ['Reading the customer details', 'Writing the WhatsApp first message'], task: (n) => `First message drafted for ${n}` },
  { id: 'followup', name: 'Follow-up Agent', role: "Prepares tomorrow's message", steps: ['Setting the follow-up for tomorrow', 'Writing the follow-up message'], task: (n) => `Tomorrow's follow-up drafted for ${n}` },
  { id: 'quotation', name: 'Quotation Agent', role: 'Notes the work and budget', steps: ['Reading size, budget and requirement', 'Writing the quotation note, without a price'], task: (n) => `Quotation note ready for ${n}` },
  { id: 'visit', name: 'Visit Agent', role: 'Invites to office or site', steps: ['Finding the next working day', 'Writing the visit invitation'], task: (n) => `Visit invitation drafted for ${n}` },
  { id: 'closing', name: 'Closing Agent', role: 'Fixes the next step', steps: ['Checking that the 3 drafts are ready', 'Setting the next step date'], task: (n) => `Next step date set for ${n}` },
];
