/**
 * The short summary the CUSTOMER gets after a call (WhatsApp or email), in their language.
 * Built only from what they told us and what was agreed; never a price promise.
 */
import type { Collected } from './agent.js';
import type { Lang } from './prompts.js';
import { formatIndia } from './util.js';

type T = Record<Lang, string>;
const V: Record<string, T> = {
  new_apartment: { en: 'new apartment', te: 'కొత్త అపార్ట్‌మెంట్', hi: 'नया अपार्टमेंट' },
  existing_house: { en: 'existing house', te: 'ఇప్పటి ఇల్లు', hi: 'मौजूदा घर' },
  villa: { en: 'villa', te: 'విల్లా', hi: 'विला' },
  independent_house: { en: 'independent house', te: 'ఇండిపెండెంట్ హౌస్', hi: 'इंडिपेंडेंट हाउस' },
  immediate: { en: 'right away', te: 'వెంటనే', hi: 'तुरंत' },
  '1_3_months': { en: 'in 1 to 3 months', te: '1 నుండి 3 నెలల్లో', hi: '1 से 3 महीने में' },
  '3_6_months': { en: 'in 3 to 6 months', te: '3 నుండి 6 నెలల్లో', hi: '3 से 6 महीने में' },
  later: { en: 'later', te: 'తర్వాత', hi: 'बाद में' },
  below_5L: { en: 'below 5 lakhs', te: '5 లక్షల లోపు', hi: '5 लाख से कम' },
  '5_10L': { en: '5 to 10 lakhs', te: '5 నుండి 10 లక్షలు', hi: '5 से 10 लाख' },
  '10_15L': { en: '10 to 15 lakhs', te: '10 నుండి 15 లక్షలు', hi: '10 से 15 लाख' },
  '15_20L': { en: '15 to 20 lakhs', te: '15 నుండి 20 లక్షలు', hi: '15 से 20 लाख' },
  above_20L: { en: 'above 20 lakhs', te: '20 లక్షల పైన', hi: '20 लाख से ऊपर' },
  complete_home: { en: 'complete home', te: 'పూర్తి ఇల్లు', hi: 'पूरा घर' },
  kitchen: { en: 'kitchen', te: 'కిచెన్', hi: 'किचन' },
  wardrobes: { en: 'wardrobes', te: 'వార్డ్‌రోబ్స్', hi: 'वार्डरोब' },
  bedrooms: { en: 'bedrooms', te: 'బెడ్‌రూమ్స్', hi: 'बेडरूम' },
  tv_unit: { en: 'TV unit', te: 'TV యూనిట్', hi: 'TV यूनिट' },
  pooja_unit: { en: 'pooja unit', te: 'పూజ యూనిట్', hi: 'पूजा यूनिट' },
  turnkey: { en: 'turnkey work', te: 'టర్న్‌కీ పని', hi: 'टर्नकी काम' },
  living_room: { en: 'living room', te: 'లివింగ్ రూమ్', hi: 'लिविंग रूम' },
  false_ceiling: { en: 'false ceiling', te: 'ఫాల్స్ సీలింగ్', hi: 'फॉल्स सीलिंग' },
  lighting: { en: 'lighting', te: 'లైటింగ్', hi: 'लाइटिंग' },
};
const v = (k: string | undefined, lang: Lang) => (k ? V[k]?.[lang] ?? k : '');

const L = {
  home: { en: 'Home', te: 'ఇల్లు', hi: 'घर' },
  start: { en: 'Start', te: 'మొదలు', hi: 'शुरुआत' },
  budget: { en: 'Budget', te: 'బడ్జెట్', hi: 'बजट' },
  work: { en: 'Work', te: 'పని', hi: 'काम' },
  consult: { en: 'Design consultation booked', te: 'డిజైన్ కన్సల్టేషన్ బుక్ అయింది', hi: 'डिज़ाइन कंसल्टेशन बुक है' },
  site: { en: 'at your home', te: 'మీ ఇంటి దగ్గర', hi: 'आपके घर पर' },
  office: { en: 'at our office', te: 'మా ఆఫీస్‌లో', hi: 'हमारे ऑफिस में' },
  callback: { en: 'We will call you back', te: 'మేము మళ్ళీ కాల్ చేస్తాము', hi: 'हम आपको दोबारा कॉल करेंगे' },
  team: { en: 'Our consultant will call you with the details you asked for.', te: 'మీరు అడిగిన వివరాలతో మా కన్సల్టెంట్ మీకు కాల్ చేస్తారు.', hi: 'आपने जो जानकारी माँगी, उसके साथ हमारे कंसल्टेंट आपको कॉल करेंगे।' },
  price: {
    en: 'Interiors start from ₹{price} per sq.ft; your final quotation comes after the designer understands your home.',
    te: 'ఇంటీరియర్స్ చదరపు అడుగుకు ₹{price} నుండి మొదలవుతాయి; డిజైనర్ మీ ఇంటిని చూసిన తర్వాత ఫైనల్ కొటేషన్ ఇస్తాము.',
    hi: 'इंटीरियर्स ₹{price} प्रति sq.ft से शुरू होते हैं; डिज़ाइनर आपका घर समझने के बाद फ़ाइनल कोटेशन देंगे।',
  },
} satisfies Record<string, T>;

export function customerRecap(c: Collected, lang: Lang, o: { appointmentAt?: string; callbackAt?: string; handover?: boolean; pricePerSqft?: number | null }): string {
  const parts: string[] = [];
  const home = [c.bhk, v(c.propertyType, lang), c.sizeSqft ? `${c.sizeSqft} sq.ft` : '', c.location].filter(Boolean).join(', ');
  if (home) parts.push(`${L.home[lang]}: ${home}.`);
  if (c.startTimeline && c.startTimeline !== 'unknown') parts.push(`${L.start[lang]}: ${v(c.startTimeline, lang)}.`);
  if (c.budgetRange && c.budgetRange !== 'not_decided') parts.push(`${L.budget[lang]}: ${v(c.budgetRange, lang)}.`);
  if (c.services?.length) parts.push(`${L.work[lang]}: ${c.services.map((s) => v(s, lang)).join(', ')}.`);
  if (o.appointmentAt) parts.push(`${L.consult[lang]}: ${formatIndia(new Date(o.appointmentAt), lang)}${c.visitPlace ? `, ${L[c.visitPlace][lang]}` : ''}.`);
  else if (o.callbackAt) parts.push(`${L.callback[lang]}: ${formatIndia(new Date(o.callbackAt), lang)}.`);
  if (o.handover) parts.push(L.team[lang]);
  // The starting price goes in only once the partners have approved it (knowledge base).
  if (parts.length && o.pricePerSqft) parts.push(L.price[lang].replace('{price}', o.pricePerSqft.toLocaleString('en-IN')));
  return parts.join('\n');
}
