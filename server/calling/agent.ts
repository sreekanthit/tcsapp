/**
 * The AI sales assistant: decides what to say next on a call.
 *
 * Two brains, same rules:
 *  - SCRIPT  – built in, no key needed. Follows the 7-step sales flow and
 *              understands short answers in English, Telugu and Hindi.
 *  - LLM     – OpenAI or Gemini (AI_LLM_PROVIDER). Natural conversation using
 *              the same flow, rules and knowledge base. If the model fails or
 *              is slow, that turn falls back to the script so the call goes on.
 *
 * Actions that touch the real world (booking a slot, opting out, scheduling a
 * callback, handing over) are never trusted from the model alone: the server
 * checks and performs them here, and tells the customer what really happened.
 */
import { addHours, formatIndia, indiaDay, type Settings } from './util.js';
import { LANGS, say, summaryPrompt, systemPrompt, type Lang, type PhraseKey } from './prompts.js';
import * as P from './parse.js';
import { freeSlots, slotIdToDate, type Slot } from './appointments.js';
import { chatJson, llmAvailable, type ChatMessage } from './providers/llm.js';
import { nextCallingWindow } from './compliance.js';
import type { KnowledgeBase } from './knowledge.js';
import { brandText } from '../services/tenant.js';

export interface Collected {
  customerName?: string;
  propertyType?: string;
  isNewPurchase?: boolean;
  sizeSqft?: number;
  bhk?: string;
  location?: string;
  community?: string;
  siteAvailable?: boolean;
  startTimeline?: string;
  budgetRange?: string;
  services?: string[];
  comparing?: boolean;
  wantsConsultation?: boolean;
  /** Where the booked visit happens: our designer goes to their home, or they come to the office. */
  visitPlace?: P.VisitPlace;
  recordingConsent?: boolean;
  consentCall?: boolean;
  consentWhatsapp?: boolean;
  /** Agreed to receive offers (asked only after they agreed to WhatsApp updates). */
  consentOffers?: boolean;
  preferredCallTime?: string;
  notInterested?: boolean;
}

export type Step = 'good_time' | 'inbound_open' | 'recording' | 'property' | 'new_purchase' | 'site' | 'bhk' | 'location' | 'timeline' | 'budget' | 'services' | 'pitch' | 'slots' | 'visit_place' | 'consent' | 'offers' | 'callback_time' | 'done';

export type Action = 'continue' | 'end' | 'handover' | 'callback' | 'opt_out';

export interface AgentState {
  direction: 'outbound' | 'inbound';
  language: Lang | null;
  step: Step;
  collected: Collected;
  asked: Partial<Record<Step, number>>;
  offeredSlots: { id: string; label: string }[];
  appointment?: { id: string; startsAt: string; label: string };
  callbackAt?: string;
  handoverReason?: string;
  outcome?: string;
  ended: boolean;
  history: ChatMessage[];
  brain: 'script' | 'llm';
  /** The company explanation was already given once. */
  pitched?: boolean;
}

export interface AgentContext {
  settings: Settings;
  kb: KnowledgeBase;
  leadName?: string | null;
  /** Someone in the sales team can take a transferred call right now. */
  handoverAvailable: boolean;
  /** Books a slot if still free; returns its id or null. */
  book: (startsAt: Date) => Promise<{ id: string } | null>;
  now?: Date;
}

export interface TurnResult {
  reply: string;
  language: Lang;
  action: Action;
  /** Short notes for the call log, e.g. "Appointment booked", "Callback set". */
  events: string[];
}

export function newState(direction: 'outbound' | 'inbound', language: Lang | null, known: Collected): AgentState {
  return {
    direction,
    language,
    step: direction === 'outbound' ? 'good_time' : 'inbound_open',
    collected: { ...known },
    asked: {},
    offeredSlots: [],
    ended: false,
    history: [],
    brain: llmAvailable() ? 'llm' : 'script',
  };
}

const L = (s: AgentState): Lang => s.language ?? 'en';
const firstName = (n?: string | null) => (n ? ` ${n.trim().split(/\s+/)[0]}` : '');
/** " Ravi గారు" / " Ravi जी" / " Ravi" – empty when the name is not known. */
const nameVar = (lang: Lang, n?: string | null, comma = false) => {
  const f = firstName(n);
  if (!f) return '';
  return lang === 'te' ? `${f} గారు` : lang === 'hi' ? `${f} जी` : comma ? `,${f}` : f;
};

/** The AI's first sentence. */
export function opening(state: AgentState, ctx: AgentContext): string {
  const lang = L(state);
  const name = nameVar(lang, ctx.leadName);
  let text = state.direction === 'outbound' ? say('greetOutbound', lang, { name }) : say('greetInbound', lang);
  if (!state.language) text += say('languageOffer', 'en');
  state.history.push({ role: 'assistant', content: text });
  return text;
}

/* ------------------------------------------------------------------ */
/* One customer turn                                                   */
/* ------------------------------------------------------------------ */

export async function respond(state: AgentState, text: string, ctx: AgentContext): Promise<TurnResult> {
  const clean = text.trim().slice(0, 1000);
  state.history.push({ role: 'user', content: clean });
  let result: TurnResult;
  if (state.brain === 'llm') {
    try {
      result = await llmTurn(state, clean, ctx);
    } catch (e) {
      console.warn('[calling] AI model failed, using the script for this turn:', (e as Error).message);
      result = await scriptTurn(state, clean, ctx);
      result.events.push('AI model did not answer; built-in script used for this turn');
    }
  } else {
    result = await scriptTurn(state, clean, ctx);
  }
  state.history.push({ role: 'assistant', content: result.reply });
  if (result.action !== 'continue') state.ended = true;
  return result;
}

/* ------------------------------------------------------------------ */
/* Script brain                                                        */
/* ------------------------------------------------------------------ */

const QUESTION: Partial<Record<Step, PhraseKey>> = {
  recording: 'recording',
  property: 'propertyType',
  new_purchase: 'newPurchase',
  site: 'siteAvailable',
  bhk: 'bhkSize',
  location: 'location',
  timeline: 'timeline',
  budget: 'budget',
  services: 'services',
  visit_place: 'visitPlaceAsk',
  consent: 'followUpConsent',
  offers: 'offersAsk',
  callback_time: 'callbackAsk',
};

function nextStep(s: AgentState, settings: Settings): Step {
  const c = s.collected;
  const tried = (st: Step) => (s.asked[st] ?? 0) >= 2;
  const need: [Step, boolean][] = [
    ['recording', settings.recordCalls && c.recordingConsent === undefined],
    ['property', !c.propertyType],
    ['new_purchase', c.isNewPurchase === undefined && c.propertyType !== 'existing_house'],
    ['site', c.siteAvailable === undefined && c.propertyType !== 'existing_house'],
    ['bhk', !c.bhk && !c.sizeSqft],
    ['location', !c.location],
    ['timeline', !c.startTimeline],
    ['budget', !c.budgetRange],
    ['services', !c.services?.length],
    ['pitch', c.wantsConsultation === undefined && !s.appointment],
    ['slots', !!c.wantsConsultation && !s.appointment],
    ['visit_place', !!s.appointment && !c.visitPlace],
    ['consent', c.consentCall === undefined],
    ['offers', c.consentWhatsapp === true && c.consentOffers === undefined],
  ];
  for (const [st, missing] of need) if (missing && !tried(st)) return st;
  return 'done';
}

function topicAnswer(topic: P.Topic, lang: Lang, kb: KnowledgeBase): { text: string; known: boolean } {
  const price = kb.startingPricePerSqft.toLocaleString('en-IN');
  if (topic === 'price') return { text: kb.priceApproved ? say('priceAnswer', lang, { price }) : say('priceAnswerNoPrice', lang), known: true };
  if (topic === 'ai') {
    const t = { en: 'Yes, I am an AI assistant of The Cubik Spaces. I can also connect you to our team whenever you like.', te: 'అవును, నేను The Cubik Spaces AI అసిస్టెంట్‌ని. మీకు కావాలంటే ఎప్పుడైనా మా టీమ్‌కి కనెక్ట్ చేస్తాను.', hi: 'जी हाँ, मैं The Cubik Spaces की AI असिस्टेंट हूँ। आप चाहें तो कभी भी आपको हमारी टीम से जोड़ सकती हूँ।' }[lang];
    return { text: brandText(t), known: true };
  }
  const field: Record<Exclude<P.Topic, 'price' | 'ai'>, string> = {
    plywood: kb.plywood, laminates: kb.laminates, hardware: kb.hardware, warranty: kb.warranty, payment: kb.paymentSchedule, timeline: kb.executionTimeline, portfolio: kb.portfolio, address: kb.officeAddress,
  };
  const v = field[topic as keyof typeof field]?.trim();
  // Knowledge-base answers are written in English; the script reads them as they are.
  return v ? { text: v, known: true } : { text: say('unknownAnswer', lang), known: false };
}

async function ask(s: AgentState, ctx: AgentContext, prefix = ''): Promise<TurnResult> {
  const lang = L(s);
  const step = nextStep(s, ctx.settings);
  s.step = step;
  s.asked[step] = (s.asked[step] ?? 0) + 1;
  const events: string[] = [];
  if (step === 'pitch') {
    if (s.pitched) return { reply: prefix + say('consultAsk', lang), language: lang, action: 'continue', events };
    s.pitched = true;
    const ply = ctx.kb.plywood.trim().replace(/\.$/, '');
    const plywood = ply ? say('plywood', lang, { ply: lang === 'en' ? `${ply}.` : ply }) : '';
    const pitch = ctx.kb.priceApproved ? say('pitch', lang, { price: ctx.kb.startingPricePerSqft.toLocaleString('en-IN'), plywood }) : say('pitchNoPrice', lang, { plywood });
    return { reply: prefix + pitch, language: lang, action: 'continue', events };
  }
  if (step === 'slots') {
    // Ask for a few so the first two offers can be on different days.
    const slots = (await freeSlots(ctx.settings, lang, { limit: 6, now: ctx.now })).slice(0, 2);
    if (slots.length < 1) {
      s.collected.wantsConsultation = true;
      s.asked.slots = 9;
      events.push('No free consultation slots – team to call and fix a time');
      return ask(s, ctx, prefix + say('noSlots', lang) + ' ');
    }
    s.offeredSlots = slots.map((x) => ({ id: x.id, label: x.label }));
    return { reply: prefix + say('slotsOffer', lang, { s1: slots[0].label, s2: (slots[1] ?? slots[0]).label }), language: lang, action: 'continue', events };
  }
  if (step === 'done') return close(s, ctx, prefix);
  return { reply: prefix + say(QUESTION[step]!, lang), language: lang, action: 'continue', events };
}

function close(s: AgentState, ctx: AgentContext, prefix = ''): TurnResult {
  const lang = L(s);
  s.step = 'done';
  let text = prefix + say('closing', lang, { name: nameVar(lang, s.collected.customerName ?? ctx.leadName, true) });
  if (s.collected.consentWhatsapp && ctx.settings.sendCallSummary) text += say('closingSummary', lang);
  else if (s.appointment && s.collected.consentWhatsapp) text += say('closingWhatsapp', lang);
  s.outcome ??= s.appointment ? 'appointment' : 'qualified';
  return { reply: text, language: lang, action: 'end', events: [] };
}

function callbackTime(ctx: AgentContext, wanted?: Date) {
  const now = ctx.now ?? new Date();
  const base = wanted && wanted > now ? wanted : addHours(now, 24);
  // Round up to the next half hour: "at 1:30 pm", not "at 1:21 pm".
  const rounded = new Date(Math.ceil(base.getTime() / 1_800_000) * 1_800_000);
  return nextCallingWindow(ctx.settings, rounded);
}

async function handover(s: AgentState, ctx: AgentContext, reason: string, prefix = ''): Promise<TurnResult> {
  const lang = L(s);
  s.handoverReason = reason;
  s.outcome = 'handover';
  if (ctx.handoverAvailable) return { reply: prefix + say('handover', lang), language: lang, action: 'handover', events: [`Handover to sales team: ${reason}`] };
  const when = callbackTime(ctx, addHours(ctx.now ?? new Date(), 2));
  s.callbackAt = when.toISOString();
  return { reply: prefix + say('handoverUnavailable', lang, { when: formatIndia(when, lang) }), language: lang, action: 'callback', events: [`Wanted a person (${reason}); nobody free, callback set`] };
}

function extractAnyway(s: AgentState, t: string) {
  const c = s.collected;
  const bhk = P.parseBhk(t);
  if (bhk && !c.bhk) c.bhk = bhk;
  if (!c.sizeSqft && /(sq|sft|square|feet|ft|స్క్వేర్|स्क्वेयर)/i.test(t)) {
    const n = P.parseSqft(t);
    if (n) c.sizeSqft = n;
  }
  const services = P.parseServices(t);
  if (services.length) c.services = [...new Set([...(c.services ?? []), ...services])];
  if (P.parseComparing(t)) c.comparing = true;
  if (!c.location) {
    // "... in Gachibowli", "near Kokapet": a capitalised place name given before we asked.
    const m = t.match(/\b(?:in|at|near)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
    const notPlace = /^(January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|English|Telugu|Hindi)\b/;
    if (m && !notPlace.test(m[1])) c.location = m[1];
  }
  if (!c.budgetRange && /(lakh|lac|లక్ష|लाख)/i.test(t)) {
    const b = P.parseBudget(t);
    if (b) c.budgetRange = b;
  }
}

async function scriptTurn(s: AgentState, t: string, ctx: AgentContext): Promise<TurnResult> {
  // Language: their script, an explicit request, or (only at the start) Latin-letter Telugu / Hindi.
  const wanted = P.requestedLanguage(t) ?? P.detectLanguage(t) ?? (s.language ? null : P.romanisedLanguage(t));
  let switched = false;
  if (wanted && wanted !== s.language) {
    switched = s.language !== null || wanted !== 'en';
    s.language = wanted;
  } else if (!s.language && /[a-z]/i.test(t)) s.language = 'en';
  const lang = L(s);
  const c = s.collected;

  if (P.wantsOptOut(t)) {
    c.consentCall = false;
    c.consentWhatsapp = false;
    s.outcome = 'opted_out';
    return { reply: say('optOut', lang), language: lang, action: 'opt_out', events: ['Customer asked not to be contacted again'] };
  }
  if (P.isComplaint(t)) return handover(s, ctx, 'complaint');
  if (P.wantsHuman(t)) return handover(s, ctx, 'asked_for_human');
  if (P.wantsDetailedPrice(t)) return handover(s, ctx, 'detailed_pricing');
  if (P.notInterested(t)) {
    c.notInterested = true;
    s.outcome = 'not_interested';
    return { reply: say('notInterested', lang), language: lang, action: 'end', events: ['Not interested'] };
  }

  // Their own questions come first.
  // "I will come to your office" answers our question; "what is the address?" does.
  const place = s.step === 'visit_place' && !/address|where|ekkada|kahan|అడ్రస్|ఎక్కడ|पता|कहाँ|कहां/i.test(t) ? P.parseVisitPlace(t) : null;
  const topic = place ? null : P.questionTopic(t);
  if (topic && !(topic === 'price' && s.step === 'budget')) {
    const a = topicAnswer(topic, lang, ctx.kb);
    if (!a.known) return handover(s, ctx, 'question_unanswered', a.text + ' ');
    s.asked[s.step] = Math.max(0, (s.asked[s.step] ?? 1) - 1);
    return ask(s, ctx, a.text + ' ');
  }

  if (switched && t.replace(/[^\p{L}]/gu, '').length < 14 && P.requestedLanguage(t)) {
    // "Telugu lo matladandi" – just repeat the current question in the new language.
    s.asked[s.step] = Math.max(0, (s.asked[s.step] ?? 1) - 1);
    if (s.step === 'good_time') return { reply: say('greetOutbound', lang, { name: nameVar(lang, ctx.leadName) }), language: lang, action: 'continue', events: [] };
    return ask(s, ctx);
  }

  const yn = P.yesNo(t);
  const ack = say('ack', lang);
  extractAnyway(s, t);

  switch (s.step) {
    case 'good_time':
      if (P.isBusy(t) || yn === false) {
        const w = P.parseWhen(t, ctx.now);
        if (w.day || w.hour != null) return setCallback(s, ctx, P.whenToDate(w, ctx.now));
        s.step = 'callback_time';
        return { reply: say('callbackAsk', lang), language: lang, action: 'continue', events: [] };
      }
      return ask(s, ctx, yn ? ack : '');
    case 'inbound_open':
      if (yn === false && !P.parseServices(t).length) return handover(s, ctx, 'question_unanswered', say('unknownAnswer', lang) + ' ');
      return ask(s, ctx, ack);
    case 'callback_time': {
      const w = P.parseWhen(t, ctx.now);
      return setCallback(s, ctx, w.day || w.hour != null ? P.whenToDate(w, ctx.now) : undefined);
    }
    case 'recording':
      if (yn === false) {
        c.recordingConsent = false;
        return ask(s, ctx, say('recordingNo', lang) + ' ');
      }
      if (yn === true) c.recordingConsent = true;
      return ask(s, ctx, yn === true ? ack : '');
    case 'property': {
      const p = P.parsePropertyType(t);
      if (p) {
        c.propertyType = p.type;
        if (p.isNew !== undefined) c.isNewPurchase = p.isNew;
        if (p.type === 'existing_house') c.siteAvailable = true;
      }
      return ask(s, ctx, p ? ack : '');
    }
    case 'new_purchase':
      if (yn !== null) c.isNewPurchase = yn;
      return ask(s, ctx, yn !== null ? ack : '');
    case 'site':
      if (yn !== null) c.siteAvailable = yn;
      return ask(s, ctx, yn !== null ? ack : '');
    case 'bhk': {
      const n = P.parseSqft(t);
      if (n) c.sizeSqft = n;
      return ask(s, ctx, c.bhk || c.sizeSqft ? ack : '');
    }
    case 'location': {
      // An answer about time or money is not a place: keep it where it belongs and ask again.
      const tl = P.parseTimeline(t);
      if (tl && tl !== 'unknown') {
        c.startTimeline ??= tl;
        return ask(s, ctx, ack);
      }
      if (P.parseBudget(t) && /(lakh|lac|లక్ష|लाख)/i.test(t)) return ask(s, ctx, ack);
      if (t.length >= 3 && !c.location) c.location = t.replace(/^(it is in|it's in|in|at|near)\s+/i, '').slice(0, 120);
      return ask(s, ctx, ack);
    }
    case 'timeline': {
      const tl = P.parseTimeline(t);
      if (tl) c.startTimeline = tl;
      return ask(s, ctx, tl ? ack : '');
    }
    case 'budget': {
      const b = P.parseBudget(t) ?? (yn === false ? 'not_decided' : null);
      if (b) c.budgetRange = b;
      else if ((s.asked.budget ?? 0) >= 1) c.budgetRange = 'not_decided'; // never push for the budget
      return ask(s, ctx, ack);
    }
    case 'services':
      return ask(s, ctx, c.services?.length ? ack : '');
    case 'pitch':
      if (yn === true) c.wantsConsultation = true;
      else if (yn === false) c.wantsConsultation = false;
      else if ((s.asked.pitch ?? 0) >= 2) c.wantsConsultation = false;
      return ask(s, ctx, yn === false ? say('ack', lang) : '');
    case 'slots':
      return chooseSlot(s, t, yn, ctx);
    case 'visit_place':
      if (place) c.visitPlace = place;
      return ask(s, ctx, placeReply(s, ctx));
    case 'consent':
      if (yn !== null) {
        c.consentCall = yn;
        c.consentWhatsapp = yn;
      } else if ((s.asked.consent ?? 0) >= 2) {
        c.consentCall = false;
        c.consentWhatsapp = false;
      }
      return ask(s, ctx);
    case 'offers':
      // Offers are optional marketing: only a clear yes counts.
      if (yn !== null) c.consentOffers = yn;
      else if ((s.asked.offers ?? 0) >= 1) c.consentOffers = false;
      return ask(s, ctx, yn !== null ? say('ack', lang) : '');
    default:
      return ask(s, ctx, yn === null ? say('didntCatch', lang) : '');
  }
}

function setCallback(s: AgentState, ctx: AgentContext, wanted?: Date): TurnResult {
  const lang = L(s);
  const when = callbackTime(ctx, wanted);
  s.callbackAt = when.toISOString();
  s.collected.preferredCallTime = formatIndia(when, 'en');
  s.outcome = 'callback';
  // Asking for a callback is permission to call back at that time.
  s.collected.consentCall = true;
  return { reply: say('callbackOk', lang, { when: formatIndia(when, lang) }), language: lang, action: 'callback', events: [`Callback requested for ${formatIndia(when, 'en')}`] };
}

async function chooseSlot(s: AgentState, t: string, yn: boolean | null, ctx: AgentContext): Promise<TurnResult> {
  const lang = L(s);
  if (yn === false && !P.parseSlotChoice(t)) {
    s.collected.wantsConsultation = false;
    return ask(s, ctx, say('ack', lang));
  }
  const choice = P.parseSlotChoice(t);
  let target: Date | null = null;
  if (choice?.index != null && s.offeredSlots[choice.index]) target = slotIdToDate(s.offeredSlots[choice.index].id);
  else if (choice?.day || choice?.hour != null) {
    const found = await freeSlots(ctx.settings, lang, { limit: 2, day: choice.day, fromHour: choice.hour, now: ctx.now });
    if (found[0] && (choice.hour == null || Math.abs(found[0].startsAt.getTime() - P.whenToDate({ day: choice.day ?? indiaDay(found[0].startsAt), hour: choice.hour }).getTime()) < 3600_000)) target = found[0].startsAt;
    else return offerAgain(s, ctx, found);
  } else if (yn === true && s.offeredSlots.length === 1) target = slotIdToDate(s.offeredSlots[0].id);
  if (!target) {
    s.asked.slots = (s.asked.slots ?? 0) + 1;
    if ((s.asked.slots ?? 0) > 3) {
      s.asked.slots = 9;
      return ask(s, ctx, say('noSlots', lang) + ' ');
    }
    return { reply: say('didntCatch', lang) + say('slotsOffer', lang, { s1: s.offeredSlots[0]?.label ?? '', s2: s.offeredSlots[1]?.label ?? s.offeredSlots[0]?.label ?? '' }), language: lang, action: 'continue', events: [] };
  }
  return bookAndConfirm(s, ctx, target);
}

/** Says back where the visit will be. After two unclear answers, the designer asks. */
function placeReply(s: AgentState, ctx: AgentContext): string {
  const lang = L(s);
  if (s.collected.visitPlace === 'site') return say('visitAtSite', lang) + ' ';
  if (s.collected.visitPlace === 'office') {
    const address = ctx.kb.officeAddress.trim().replace(/\.$/, '');
    return (address ? say('visitAtOffice', lang, { address }) : say('visitAtOfficeNoAddress', lang)) + ' ';
  }
  return (s.asked.visit_place ?? 0) >= 2 ? say('visitPlaceLater', lang) + ' ' : say('didntCatch', lang);
}

async function offerAgain(s: AgentState, ctx: AgentContext, preferred: Slot[] = []): Promise<TurnResult> {
  const lang = L(s);
  const slots = preferred.length >= 2 ? preferred : (await freeSlots(ctx.settings, lang, { limit: 6, now: ctx.now })).slice(0, 2);
  if (!slots.length) {
    s.asked.slots = 9;
    return ask(s, ctx, say('noSlots', lang) + ' ');
  }
  s.offeredSlots = slots.map((x) => ({ id: x.id, label: x.label }));
  return { reply: say('slotTaken', lang, { s1: slots[0].label, s2: (slots[1] ?? slots[0]).label }), language: lang, action: 'continue', events: [] };
}

async function bookAndConfirm(s: AgentState, ctx: AgentContext, startsAt: Date): Promise<TurnResult> {
  const lang = L(s);
  const appt = await ctx.book(startsAt);
  if (!appt) return offerAgain(s, ctx);
  const label = formatIndia(startsAt, lang);
  s.appointment = { id: appt.id, startsAt: startsAt.toISOString(), label: formatIndia(startsAt, 'en') };
  s.collected.wantsConsultation = true;
  s.outcome = 'appointment';
  const r = await ask(s, ctx, say('appointmentBooked', lang, { when: label }) + ' ');
  r.events.push(`Consultation booked for ${formatIndia(startsAt, 'en')}`);
  return r;
}

/* ------------------------------------------------------------------ */
/* LLM brain (OpenAI / Gemini)                                         */
/* ------------------------------------------------------------------ */

const ENUMS = {
  propertyType: ['new_apartment', 'existing_house', 'villa', 'independent_house', 'other'],
  startTimeline: ['immediate', '1_3_months', '3_6_months', 'later', 'unknown'],
  budgetRange: ['below_5L', '5_10L', '10_15L', '15_20L', 'above_20L', 'not_decided'],
  visitPlace: ['site', 'office'],
  services: ['complete_home', 'kitchen', 'wardrobes', 'bedrooms', 'tv_unit', 'pooja_unit', 'turnkey', 'living_room', 'false_ceiling', 'lighting'],
};

/** Accept only known fields with the right types from the model. */
export function sanitizeUpdates(u: unknown): Collected {
  const o = (u && typeof u === 'object' ? u : {}) as Record<string, unknown>;
  const out: Collected = {};
  const str = (k: string, max = 120) => (typeof o[k] === 'string' && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, max) : undefined);
  const bool = (k: string) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : undefined);
  const pick = (k: keyof typeof ENUMS) => (typeof o[k] === 'string' && ENUMS[k].includes(o[k] as string) ? (o[k] as string) : undefined);
  out.propertyType = pick('propertyType');
  out.startTimeline = pick('startTimeline');
  out.budgetRange = pick('budgetRange');
  out.visitPlace = pick('visitPlace') as P.VisitPlace | undefined;
  if (Array.isArray(o.services)) out.services = (o.services as unknown[]).filter((x): x is string => typeof x === 'string' && ENUMS.services.includes(x));
  const n = Number(o.sizeSqft);
  if (Number.isFinite(n) && n >= 200 && n <= 20000) out.sizeSqft = Math.round(n);
  out.bhk = str('bhk', 20);
  out.location = str('location');
  out.community = str('community');
  out.customerName = str('customerName', 80);
  out.preferredCallTime = str('preferredCallTime', 80);
  for (const k of ['isNewPurchase', 'siteAvailable', 'comparing', 'wantsConsultation', 'recordingConsent', 'consentCall', 'consentWhatsapp', 'consentOffers', 'notInterested'] as const) out[k] = bool(k);
  for (const k of Object.keys(out) as (keyof Collected)[]) if (out[k] === undefined || (Array.isArray(out[k]) && !(out[k] as unknown[]).length)) delete out[k];
  return out;
}

async function llmTurn(s: AgentState, _t: string, ctx: AgentContext): Promise<TurnResult> {
  const now = ctx.now ?? new Date();
  const lang0 = L(s);
  const slots = s.appointment ? [] : await freeSlots(ctx.settings, lang0, { limit: 4, now });
  s.offeredSlots = slots.map((x) => ({ id: x.id, label: x.label }));
  const system = systemPrompt({
    direction: s.direction,
    language: s.language,
    customerName: s.collected.customerName ?? ctx.leadName,
    known: { ...s.collected, appointment: s.appointment?.label ?? null },
    slots: s.offeredSlots,
    kb: ctx.kb,
    askRecording: ctx.settings.recordCalls && s.collected.recordingConsent === undefined,
    today: formatIndia(now, 'en'),
  });
  const out = await chatJson(system, s.history.slice(-24));
  const language = (LANGS as string[]).includes(String(out.language)) ? (out.language as Lang) : lang0;
  s.language = language;
  const updates = sanitizeUpdates(out.updates);
  if (updates.services) updates.services = [...new Set([...(s.collected.services ?? []), ...updates.services])];
  Object.assign(s.collected, updates);
  let reply = typeof out.reply === 'string' && out.reply.trim() ? out.reply.trim().slice(0, 600) : say('didntCatch', language);
  const action = String(out.action ?? 'continue');
  const events: string[] = [];

  if (action === 'opt_out') {
    s.collected.consentCall = false;
    s.collected.consentWhatsapp = false;
    s.outcome = 'opted_out';
    return { reply: say('optOut', language), language, action: 'opt_out', events: ['Customer asked not to be contacted again'] };
  }
  if (action === 'handover') {
    const reason = typeof out.handoverReason === 'string' ? out.handoverReason : 'asked_for_human';
    return handover(s, ctx, reason, ctx.handoverAvailable ? '' : '');
  }
  if (action === 'callback') {
    const at = typeof out.callbackAt === 'string' ? new Date(out.callbackAt) : undefined;
    return setCallback(s, ctx, at && !Number.isNaN(at.getTime()) ? at : undefined);
  }
  if (action === 'book_appointment') {
    const id = typeof out.appointmentSlotId === 'string' ? out.appointmentSlotId : '';
    const date = s.offeredSlots.some((x) => x.id === id) ? slotIdToDate(id) : null;
    if (!date) return offerAgain(s, ctx);
    const appt = await ctx.book(date);
    if (!appt) return offerAgain(s, ctx);
    s.appointment = { id: appt.id, startsAt: date.toISOString(), label: formatIndia(date, 'en') };
    s.collected.wantsConsultation = true;
    s.outcome = 'appointment';
    reply = say('appointmentBooked', language, { when: formatIndia(date, language) });
    if (!s.collected.visitPlace) reply += ' ' + say('visitPlaceAsk', language);
    else if (s.collected.consentCall === undefined) reply += ' ' + say('followUpConsent', language);
    events.push(`Consultation booked for ${formatIndia(date, 'en')}`);
    return { reply, language, action: 'continue', events };
  }
  if (action === 'end') {
    if (s.collected.notInterested) s.outcome = 'not_interested';
    s.outcome ??= s.appointment ? 'appointment' : 'qualified';
    return { reply, language, action: 'end', events };
  }
  return { reply, language, action: 'continue', events };
}

/* ------------------------------------------------------------------ */
/* After the call                                                      */
/* ------------------------------------------------------------------ */

export interface CallSummary {
  summary: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  nextAction: string;
  outcome: string;
}

const LABEL: Record<string, string> = {
  new_apartment: 'new apartment', existing_house: 'existing house', villa: 'villa', independent_house: 'independent house',
  immediate: 'ready to start now', '1_3_months': 'starting in 1–3 months', '3_6_months': 'starting in 3–6 months', later: 'future requirement', unknown: 'start time not known',
  below_5L: 'below ₹5 lakhs', '5_10L': '₹5–10 lakhs', '10_15L': '₹10–15 lakhs', '15_20L': '₹15–20 lakhs', above_20L: 'above ₹20 lakhs', not_decided: 'budget not decided',
  complete_home: 'complete home', kitchen: 'kitchen', wardrobes: 'wardrobes', bedrooms: 'bedrooms', tv_unit: 'TV unit', pooja_unit: 'pooja unit', turnkey: 'turnkey execution', living_room: 'living room', false_ceiling: 'false ceiling', lighting: 'lighting',
};
export const label = (k?: string | null) => (k ? LABEL[k] ?? k : '');

export function scriptSummary(s: AgentState, transcriptLength: number): CallSummary {
  const c = s.collected;
  const outcome = s.outcome ?? (transcriptLength <= 2 ? 'incomplete' : 'qualified');
  const parts: string[] = [];
  const prop = [c.bhk, c.sizeSqft ? `${c.sizeSqft} sq.ft` : '', label(c.propertyType)].filter(Boolean).join(' ');
  if (prop) parts.push(`${prop}${c.location ? ` in ${c.location}` : ''}.`);
  else if (c.location) parts.push(`Property in ${c.location}.`);
  if (c.services?.length) parts.push(`Needs ${c.services.map(label).join(', ')}.`);
  const facts = [label(c.startTimeline), c.budgetRange ? label(c.budgetRange) : '', c.siteAvailable === true ? 'site available' : c.siteAvailable === false ? 'possession pending' : '', c.comparing ? 'comparing companies' : ''].filter(Boolean);
  if (facts.length) parts.push(`${facts.join(', ')[0].toUpperCase()}${facts.join(', ').slice(1)}.`);
  if (s.appointment) parts.push(`${c.visitPlace === 'site' ? 'Visit at the customer\'s home' : c.visitPlace === 'office' ? 'Customer visit to our office' : 'Consultation'} booked for ${s.appointment.label}.`);
  if (s.callbackAt) parts.push(`Asked for a callback on ${formatIndia(new Date(s.callbackAt), 'en')}.`);
  if (s.handoverReason) parts.push(`Wanted to talk to a person (${s.handoverReason.replace(/_/g, ' ')}).`);
  if (outcome === 'not_interested') parts.push('Not interested right now.');
  if (outcome === 'opted_out') parts.push('Asked not to be contacted again.');
  if (c.recordingConsent === false) parts.push('Did not agree to recording.');
  const nextAction =
    outcome === 'opted_out' ? 'Do not contact again.'
    : outcome === 'not_interested' ? 'No follow-up needed unless they get in touch.'
    : s.appointment && c.visitPlace === 'site' ? `Designer to visit the customer\'s home on ${s.appointment.label}. Call before that and take the full address.`
    : s.appointment && c.visitPlace === 'office' ? `Customer comes to our office on ${s.appointment.label}. Send the office location before that.`
    : s.appointment ? `Designer to call before the consultation on ${s.appointment.label} and confirm the place.`
    : s.handoverReason ? 'A sales executive should call back and answer their question.'
    : s.callbackAt ? `Call back on ${formatIndia(new Date(s.callbackAt), 'en')}.`
    : c.wantsConsultation ? 'Call to fix a consultation time.'
    : 'Follow up as per the lead score.';
  const sentiment = outcome === 'opted_out' || outcome === 'not_interested' ? 'negative' : s.appointment || c.wantsConsultation ? 'positive' : 'neutral';
  return { summary: parts.join(' ') || 'Short call, no details collected.', sentiment, nextAction, outcome };
}

export async function summarize(s: AgentState, transcript: { role: string; text: string }[]): Promise<CallSummary> {
  const base = scriptSummary(s, transcript.length);
  if (!llmAvailable() || transcript.length < 3) return base;
  try {
    const text = transcript.map((x) => `${x.role === 'ai' ? 'AI' : x.role === 'customer' ? 'Customer' : 'Note'}: ${x.text}`).join('\n');
    const out = await chatJson('You write short, factual call notes. Reply with JSON only.', [{ role: 'user', content: summaryPrompt(text, s.collected as Record<string, unknown>) }], 20000);
    return {
      summary: typeof out.summary === 'string' ? out.summary.slice(0, 1200) : base.summary,
      sentiment: ['positive', 'neutral', 'negative'].includes(String(out.sentiment)) ? (out.sentiment as CallSummary['sentiment']) : base.sentiment,
      nextAction: typeof out.nextAction === 'string' ? out.nextAction.slice(0, 300) : base.nextAction,
      // The outcome the server saw (booking, opt-out, callback) wins over the model's guess.
      outcome: s.outcome ?? (typeof out.outcome === 'string' ? out.outcome : base.outcome),
    };
  } catch (e) {
    console.warn('[calling] summary by AI model failed, using the built-in summary:', (e as Error).message);
    return base;
  }
}
