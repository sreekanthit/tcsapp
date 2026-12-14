/**
 * The AI's knowledge base. The AI may ONLY say what is written here.
 * Anything left empty ("") is unknown: the AI then says it will connect the
 * customer with an interior consultant. Edit it on the AI Calling Setup page.
 *
 * The starting values come from The Cubik Spaces' own brief (Dec 14, 2026).
 * Fill in warranty, payment schedule, timelines and so on before going live.
 */
export interface KnowledgeBase {
  companyName: string;
  city: string;
  companyProfile: string;
  officePhone: string;
  officeAddress: string;
  services: string[];
  startingPricePerSqft: number;
  /**
   * The AI says the starting price on calls and in summaries only when this is on.
   * Keep it off until the partners confirm what the price includes (inclusions,
   * exclusions, GST, materials) and how long it is valid.
   */
  priceApproved: boolean;
  pricingNote: string;
  plywood: string;
  laminates: string;
  hardware: string;
  designProcess: string;
  visualization: string;
  warranty: string;
  paymentSchedule: string;
  executionTimeline: string;
  portfolio: string;
  /** Extra questions and verified answers, in English. */
  faqs: { q: string; a: string }[];
}

export const DEFAULT_KNOWLEDGE: KnowledgeBase = {
  companyName: 'The Cubik Spaces',
  city: 'Hyderabad',
  companyProfile: 'The Cubik Spaces is a residential interior design and execution company in Hyderabad.',
  officePhone: '+91-8074553374',
  officeAddress: '',
  services: [
    'Complete home interiors',
    'Modular kitchen design',
    'Bedroom interiors',
    'Wardrobe design',
    'TV unit design',
    'Pooja unit design',
    'Living room interiors',
    'False ceiling',
    'Lighting design',
    'Furniture and storage solutions',
    '3D interior visualization',
    'Interior execution',
  ],
  startingPricePerSqft: 1450,
  priceApproved: false,
  pricingNote: 'Final pricing depends on design, materials, dimensions and project requirements, and is given only after a proper project evaluation.',
  plywood: 'BWP 303 grade plywood.',
  laminates: '',
  hardware: '',
  designProcess: 'We discuss your requirements, design every room, show you 3D views, and then execute the interiors.',
  visualization: 'We show 3D designs of your rooms before work starts, so you can see the kitchen, wardrobes and other units first.',
  warranty: '',
  paymentSchedule: '',
  executionTimeline: '',
  portfolio: '',
  faqs: [],
};

/** Plain-text version for the AI prompt. Empty fields are listed as UNKNOWN. */
export function knowledgeText(kb: KnowledgeBase) {
  const v = (x: string) => (x.trim() ? x.trim() : 'UNKNOWN – do not guess; offer to connect the interior consultant');
  return [
    `Company: ${kb.companyName}, ${kb.city}. ${kb.companyProfile}`,
    `Office phone: ${v(kb.officePhone)}`,
    `Office address: ${v(kb.officeAddress)}`,
    `Services: ${kb.services.join('; ')}`,
    kb.priceApproved
      ? `Pricing: starts at Rs ${kb.startingPricePerSqft.toLocaleString('en-IN')} per sq.ft. ${kb.pricingNote}`
      : `Pricing: NOT APPROVED for calls. Never say any price, rate per sq.ft or package amount. Say that our designer shares pricing after understanding the requirements. ${kb.pricingNote}`,
    `Plywood: ${v(kb.plywood)}`,
    `Laminates: ${v(kb.laminates)}`,
    `Hardware: ${v(kb.hardware)}`,
    `Design process: ${v(kb.designProcess)}`,
    `3D visualization: ${v(kb.visualization)}`,
    `Warranty: ${v(kb.warranty)}`,
    `Payment schedule: ${v(kb.paymentSchedule)}`,
    `Execution timeline: ${v(kb.executionTimeline)}`,
    `Portfolio / previous projects: ${v(kb.portfolio)}`,
    ...kb.faqs.filter((f) => f.q.trim() && f.a.trim()).map((f) => `Q: ${f.q.trim()} A: ${f.a.trim()}`),
  ].join('\n');
}
