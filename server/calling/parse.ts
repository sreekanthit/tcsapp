/**
 * Understanding short customer answers in English, Telugu and Hindi
 * (in their own script or typed in English letters, e.g. "avunu", "haan").
 * Used by the built-in sales script. OpenAI / Gemini do this themselves.
 */
import type { Lang } from './prompts.js';
import { addDays, indiaDate, indiaDay, indiaClock } from './util.js';

const norm = (s: string) => ` ${s.toLowerCase().replace(/[.,!?।'"’]/g, ' ').replace(/\s+/g, ' ').trim()} `;
const has = (text: string, words: string[]) => {
  const t = norm(text);
  return words.some((w) => (/^[a-z0-9 ]+$/.test(w) ? t.includes(` ${w} `) : t.includes(w)));
};

/** Language from the script used, or from words like "Telugu lo". */
export function detectLanguage(text: string): Lang | null {
  if (/[ఀ-౿]/.test(text)) return 'te';
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  return null;
}

export function requestedLanguage(text: string): Lang | null {
  const t = norm(text);
  if (/\btelugu\b|తెలుగు|तेलुगु/.test(t)) return 'te';
  if (/\bhindi\b|हिंदी|हिन्दी|హిందీ/.test(t)) return 'hi';
  if (/\benglish\b|ఇంగ్లీష్|अंग्रेज़ी|अंग्रेजी|इंग्लिश/.test(t)) return 'en';
  return null;
}

/** Latin-letter Telugu / Hindi words hint at the language when no script is used. */
export function romanisedLanguage(text: string): Lang | null {
  if (has(text, ['avunu', 'aunu', 'ledu', 'kaadu', 'vaddu', 'cheppandi', 'entha', 'ippudu', 'tarvata', 'taruvata', 'nenu', 'meeru', 'kavali', 'undi', 'ledhu', 'chestanu', 'sare'])) return 'te';
  if (has(text, ['haan', 'nahi', 'nahin', 'chahiye', 'kitna', 'abhi', 'baad mein', 'mujhe', 'aap', 'hai', 'theek', 'bilkul', 'kijiye'])) return 'hi';
  return null;
}

const YES = ['yes', 'yeah', 'yep', 'yup', 'sure', 'ok', 'okay', 'fine', 'go ahead', 'please', 'of course', 'correct', 'right', 'haan', 'han', 'ha', 'ji', 'bilkul', 'theek', 'thik', 'zaroor', 'jarur', 'avunu', 'aunu', 'sare', 'sari', 'pakka', 'cheppandi', 'tappakunda',
  'అవును', 'సరే', 'ఓకే', 'చెప్పండి', 'తప్పకుండా', 'ఉంది', 'హా', 'हाँ', 'हां', 'जी', 'ठीक', 'बिल्कुल', 'ज़रूर', 'जरूर', 'सही'];
const NO = ['no', 'nope', 'nah', 'not now', 'nahi', 'nahin', 'na', 'mat', 'kaadu', 'ledu', 'ledhu', 'vaddu', 'odhu', 'కాదు', 'లేదు', 'వద్దు', 'నో', 'नहीं', 'ना', 'मत'];

export function yesNo(text: string): boolean | null {
  const n = has(text, NO);
  const y = has(text, YES);
  if (n && !y) return false;
  if (y && !n) return true;
  if (y && n) return /^\s*(no|nahi|nahin|ledu|kaadu|vaddu|లేదు|కాదు|వద్దు|नहीं)/i.test(text) ? false : true;
  return null;
}

export const wantsHuman = (t: string) =>
  has(t, ['human', 'real person', 'a person', 'executive', 'manager', 'representative', 'someone from', 'talk to someone', 'sales person', 'complaint', 'manishi', 'insaan', 'insan',
    'మనిషి', 'ఎగ్జిక్యూటివ్', 'మేనేజర్', 'కంప్లైంట్', 'ఫిర్యాదు', 'इंसान', 'एग्जीक्यूटिव', 'मैनेजर', 'शिकायत', 'किसी व्यक्ति']);

export const wantsDetailedPrice = (t: string) =>
  has(t, ['exact price', 'exact cost', 'detailed price', 'detailed quote', 'quotation', 'full quote', 'final price', 'కొటేషన్', 'కోటేషన్', 'कोटेशन', 'पूरा खर्चा']);

export const isComplaint = (t: string) => has(t, ['complaint', 'problem with your', 'bad service', 'కంప్లైంట్', 'ఫిర్యాదు', 'शिकायत']);

export const wantsOptOut = (t: string) =>
  has(t, ["don't call", 'dont call', 'do not call', 'stop calling', 'never call', 'remove my number', 'stop messaging', "don't message", 'call cheyakandi', 'call cheyyakandi', 'call cheyodhu', 'call mat karo', 'call mat karna', 'phone mat karo',
    'కాల్ చేయకండి', 'కాల్ చేయొద్దు', 'ఫోన్ చేయకండి', 'మళ్ళీ కాల్ చేయకండి', 'कॉल मत', 'फ़ोन मत', 'फोन मत', 'नंबर हटा']);

export const notInterested = (t: string) =>
  has(t, ['not interested', 'no interest', 'not required', 'no need', 'already done', 'already did', 'already completed', 'interest ledu', 'avasaram ledu', 'interest nahi', 'zaroorat nahi', 'jarurat nahi',
    'ఆసక్తి లేదు', 'ఇంట్రెస్ట్ లేదు', 'అవసరం లేదు', 'इंटरेस्ट नहीं', 'ज़रूरत नहीं', 'जरूरत नहीं', 'दिलचस्पी नहीं']);

export const isBusy = (t: string) =>
  has(t, ['busy', 'later', 'call back', 'callback', 'call me back', 'in a meeting', 'driving', 'not a good time', 'tarvata', 'taruvata', 'baad mein', 'abhi nahi', 'abhi busy',
    'తర్వాత', 'బిజీ', 'మీటింగ్', 'बाद में', 'व्यस्त', 'बिज़ी', 'अभी नहीं']);

export type Topic = 'price' | 'plywood' | 'warranty' | 'payment' | 'timeline' | 'portfolio' | 'address' | 'laminates' | 'hardware' | 'ai';
export type VisitPlace = 'site' | 'office';

/** "Come to my home" → site, "I will come to your office" → office. Null when unclear. */
export function parseVisitPlace(t: string): VisitPlace | null {
  const office = has(t, ['office', 'showroom', 'studio', 'your place', 'mee daggara', 'mee daggariki', 'ఆఫీస్', 'ఆఫీసు', 'షోరూమ్', 'మీ దగ్గర', 'ऑफिस', 'ऑफ़िस', 'शोरूम']);
  const site = has(t, ['home', 'my house', 'house', 'site', 'flat', 'my place', 'apartment', 'villa', 'intiki', 'inti', 'illu', 'maa daggara', 'maa daggariki', 'ghar', 'ghar pe', 'ghar par', 'ఇంటి', 'ఇల్లు', 'సైట్', 'ఫ్లాట్', 'మా దగ్గర', 'घर', 'साइट', 'फ्लैट', 'फ़्लैट']);
  // "Not the office, come home": take out what they said no to.
  if (office && site) {
    const no = norm(t).match(/(?:not (?:the |your |my )?|no )(office|home|house|site|flat)/)?.[1] ?? norm(t).match(/(office|ఆఫీస్|ఇంటి|intiki|inti|home)\S*\s*(?:vaddu|kaadu|kadu|వద్దు|కాదు)/)?.[1];
    if (!no) return null;
    return /office|ఆఫీస్/.test(no) ? 'site' : 'office';
  }
  return office ? 'office' : site ? 'site' : null;
}

export function questionTopic(t: string): Topic | null {
  if (has(t, ['are you a robot', 'are you human', 'are you a bot', 'is this a recording', 'real person?', 'robot', 'రోబోట్', 'रोबोट', 'are you ai'])) return 'ai';
  if (has(t, ['warranty', 'guarantee', 'వారంటీ', 'గ్యారంటీ', 'वारंटी', 'गारंटी'])) return 'warranty';
  if (has(t, ['payment', 'emi', 'installment', 'advance', 'పేమెంట్', 'अडवांस', 'पेमेंट', 'किस्त'])) return 'payment';
  if (has(t, ['how many days', 'how long', 'how much time', 'kitne din', 'kitna time', 'enni rojulu', 'ఎన్ని రోజులు', 'कितने दिन', 'कितना समय'])) return 'timeline';
  if (has(t, ['plywood', 'material', 'ప్లైవుడ్', 'మెటీరియల్', 'प्लाईवुड', 'मटीरियल'])) return 'plywood';
  if (has(t, ['laminate', 'finish', 'లామినేట్', 'लेमिनेट'])) return 'laminates';
  if (has(t, ['hardware', 'hinges', 'channels', 'హార్డ్‌వేర్', 'हार्डवेयर'])) return 'hardware';
  if (has(t, ['previous work', 'portfolio', 'photos', 'past projects', 'ఫోటోలు', 'फोटो', 'पुराने प्रोजेक्ट'])) return 'portfolio';
  if (has(t, ['office', 'address', 'where are you', 'ఆఫీస్', 'అడ్రస్', 'ऑफिस', 'पता कहाँ'])) return 'address';
  if (has(t, ['price', 'cost', 'rate', 'how much', 'charges', 'per sq', 'kitna', 'kharcha', 'entha', 'dhara', 'ధర', 'ఎంత', 'రేట్', 'కాస్ట్', 'कीमत', 'रेट', 'कितना', 'खर्च'])) return 'price';
  return null;
}

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, okati: 1, rendu: 2, moodu: 3, mudu: 3, naalugu: 4, nalugu: 4, aidu: 5, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5,
  'ఒక': 1, 'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5,
};

export function parseBhk(t: string): string | null {
  const m = t.match(/(\d)\s*(?:\.\s*5)?\s*(?:bhk|b\s*h\s*k|bed|బీహెచ్‌కే|బెడ్|बीएचके|बेड)/i);
  if (m) return `${m[1]}BHK`;
  for (const [w, n] of Object.entries(NUM_WORDS)) {
    const re = new RegExp(`(^|\\s)${w}\\s*(bhk|b h k|bedroom|bed|బీహెచ్‌కే|బెడ్‌రూమ్|बीएचके|बेडरूम)`, 'i');
    if (re.test(t)) return `${n}BHK`;
  }
  return null;
}

export function parseSqft(t: string): number | null {
  const s = t.replace(/,/g, '');
  const m = s.match(/(\d{3,5})\s*(?:sq|sft|square|స్క్వేర్|ఎస్ఎఫ్‌టీ|स्क्वेयर|वर्ग|feet|ft)?/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 300 && n <= 20000 ? n : null;
}

export function parsePropertyType(t: string): { type: string; isNew?: boolean } | null {
  if (has(t, ['villa', 'విల్లా', 'विला'])) return { type: 'villa' };
  if (has(t, ['independent', 'individual house', 'ఇండిపెండెంట్', 'इंडिपेंडेंट'])) return { type: 'independent_house' };
  if (has(t, ['existing', 'old house', 'current house', 'present house', 'own house', 'staying', 'renovation', 'purana', 'paatha', 'ప్రస్తుత', 'ఉంటున్న', 'పాత', 'पुराना', 'मौजूदा', 'रह रहे', 'रेनोवेशन'])) return { type: 'existing_house', isNew: false };
  if (has(t, ['new', 'kotha', 'naya', 'naye', 'కొత్త', 'नया', 'नए', 'नई', 'apartment', 'flat', 'gated', 'అపార్ట్‌మెంట్', 'ఫ్లాట్', 'अपार्टमेंट', 'फ्लैट'])) return { type: 'new_apartment', isNew: has(t, ['new', 'kotha', 'naya', 'naye', 'కొత్త', 'नया', 'नए', 'नई']) ? true : undefined };
  return null;
}

export function parseTimeline(t: string): string | null {
  const months = t.match(/(\d+)\s*(?:-|to)?\s*(\d+)?\s*(?:month|months|nela|nelalo|నెల|నెలల|महीन)/i);
  if (months) {
    const n = Number(months[2] ?? months[1]);
    return n <= 3 ? '1_3_months' : n <= 6 ? '3_6_months' : 'later';
  }
  // "Not decided yet" first: "don't know" contains "now", "अभी तय नहीं" contains "अभी".
  if (has(t, ["don't know", 'dont know', 'not decided', 'teliyadu', 'pata nahi', 'తెలియదు', 'నిర్ణయించలేదు', 'पता नहीं', 'तय नहीं'])) return 'unknown';
  if (has(t, ['right away', 'immediately', 'now', 'asap', 'this month', 'next week', 'this week', 'ready', 'ventane', 'ippude', 'turant', 'abhi', 'jaldi', 'వెంటనే', 'ఇప్పుడే', 'ఈ నెల', 'तुरंत', 'अभी', 'इसी महीने', 'जल्दी'])) return 'immediate';
  if (has(t, ['one to three', '1 to 3', 'one month', 'two months', 'three months', 'a month', 'a couple of months', 'next month', 'couple of months', 'few months', 'okati nundi moodu', 'rendu nela', 'moodu nela', 'do mahine', 'teen mahine', 'ఒకటి నుండి మూడు', 'ఒక నెల', 'రెండు నెల', 'మూడు నెల', 'వచ్చే నెల', 'एक से तीन', 'एक महीन', 'दो महीन', 'तीन महीन', 'अगले महीने', 'कुछ महीनों'])) return '1_3_months';
  if (has(t, ['four months', 'five months', 'six months', 'naalugu nela', 'aaru nela', 'chhe mahine', 'నాలుగు నెల', 'ఐదు నెల', 'ఆరు నెల', 'चार महीन', 'पांच महीन', 'पाँच महीन', 'छह महीन', 'छः महीन'])) return '3_6_months';
  if (has(t, ['later', 'next year', 'not sure', 'no plan', 'tarvata', 'baad', 'తర్వాత', 'వచ్చే సంవత్సరం', 'बाद', 'अगले साल'])) return 'later';
  return null;
}

export function parseBudget(t: string): string | null {
  if (has(t, ['not decided', "haven't decided", 'not sure', "don't know", 'dont know', 'no idea', 'decide kaledu', 'teliyadu', 'pata nahi', 'tay nahi', 'నిర్ణయించలేదు', 'తెలియదు', 'ఇంకా డిసైడ్', 'तय नहीं', 'पता नहीं', 'सोचा नहीं'])) return 'not_decided';
  const s = t.replace(/,/g, '');
  if (has(s, ['below 5', 'under 5', 'less than 5', '5 lakhs lopu', '5 లక్షల లోపు', '5 లక్షల లోప', '5 लाख से कम'])) return 'below_5L';
  if (has(s, ['above 20', 'more than 20', 'over 20', '20 plus', '20+', '20 లక్షల పైన', '20 लाख से ज़्यादा', '20 लाख से ज्यादा'])) return 'above_20L';
  const range = s.match(/(\d{1,2})\s*(?:-|to|nundi|నుండి|से)\s*(\d{1,2})/i);
  const one = s.match(/(\d{1,2}(?:\.\d)?)\s*(?:l\b|lakh|lakhs|lac|laks|లక్ష|लाख)/i);
  const n = range ? (Number(range[1]) + Number(range[2])) / 2 : one ? Number(one[1]) : null;
  if (n == null || n <= 0 || n > 200) return null;
  if (n < 5) return 'below_5L';
  if (n < 10) return '5_10L';
  if (n < 15) return '10_15L';
  if (n <= 20) return '15_20L';
  return 'above_20L';
}

const SERVICE_WORDS: [string, string[]][] = [
  ['complete_home', ['complete home', 'full home', 'full house', 'entire home', 'whole house', 'complete interiors', 'full interiors', 'everything', 'పూర్తి', 'మొత్తం', 'ఫుల్ హోమ్', 'पूरा घर', 'पूरे घर', 'सब कुछ']],
  ['kitchen', ['kitchen', 'కిచెన్', 'వంటగది', 'किचन', 'रसोई']],
  ['wardrobes', ['wardrobe', 'wardrobes', 'almirah', 'cupboard', 'వార్డ్‌రోబ్', 'వార్డ్రోబ్', 'అల్మారా', 'వార్డ్‌రోబ్స్', 'वॉर्डरोब', 'वार्डरोब', 'अलमारी']],
  ['bedrooms', ['bedroom', 'bedrooms', 'బెడ్‌రూమ్', 'బెడ్రూమ్', 'बेडरूम']],
  ['tv_unit', ['tv unit', 'tv', 'టీవీ', 'టివి', 'टीवी']],
  ['pooja_unit', ['pooja', 'puja', 'mandir', 'పూజ', 'मंदिर', 'पूजा']],
  ['turnkey', ['turnkey', 'టర్న్‌కీ', 'टर्नकी']],
  ['living_room', ['living', 'hall', 'లివింగ్', 'హాల్', 'लिविंग', 'हॉल']],
  ['false_ceiling', ['false ceiling', 'ceiling', 'సీలింగ్', 'सीलिंग']],
  ['lighting', ['lighting', 'lights', 'లైటింగ్', 'लाइटिंग']],
];
export function parseServices(t: string): string[] {
  return SERVICE_WORDS.filter(([, words]) => has(t, words)).map(([k]) => k);
}

export function parseComparing(t: string) {
  return has(t, ['comparing', 'other companies', 'other quotes', 'few companies', 'vere companies', 'dusri company', 'వేరే కంపెనీ', 'దూసరి', 'दूसरी कंपनी', 'और कंपनियों']);
}

/** "first", "the second one", "Tuesday 4 pm", "tomorrow morning" → index of an offered slot or a wished time. */
export function parseSlotChoice(t: string): { index?: number; day?: string; hour?: number } | null {
  if (has(t, ['first', 'first one', '1st', 'okati', 'modhati', 'modati', 'pehla', 'pehle', 'మొదటి', 'మొదటిది', 'ఒకటో', 'पहला', 'पहले'])) return { index: 0 };
  if (has(t, ['second', 'second one', '2nd', 'rendo', 'rendavadi', 'doosra', 'dusra', 'రెండో', 'రెండవ', 'దూసరా', 'दूसरा', 'दूसरे'])) return { index: 1 };
  const when = parseWhen(t);
  return when.day || when.hour != null ? when : null;
}

const WEEKDAYS: [number, string[]][] = [
  [0, ['sunday', 'aadivaram', 'ఆదివారం', 'रविवार', 'इतवार']],
  [1, ['monday', 'somavaram', 'సోమవారం', 'सोमवार']],
  [2, ['tuesday', 'mangalavaram', 'మంగళవారం', 'मंगलवार']],
  [3, ['wednesday', 'budhavaram', 'బుధవారం', 'बुधवार']],
  [4, ['thursday', 'guruvaram', 'గురువారం', 'गुरुवार']],
  [5, ['friday', 'sukravaram', 'శుక్రవారం', 'शुक्रवार']],
  [6, ['saturday', 'sanivaram', 'శనివారం', 'शनिवार']],
];

/** A day ('YYYY-MM-DD', India) and/or an hour from words like "tomorrow evening", "Friday 11". */
export function parseWhen(t: string, now = new Date()): { day?: string; hour?: number } {
  let day: string | undefined;
  if (has(t, ['day after tomorrow', 'ellundi', 'parson', 'ఎల్లుండి', 'परसों'])) day = indiaDay(addDays(now, 2));
  else if (has(t, ['tomorrow', 'repu', 'kal', 'రేపు', 'कल'])) day = indiaDay(addDays(now, 1));
  else if (has(t, ['today', 'eeroju', 'ivala', 'aaj', 'ఈరోజు', 'ఈ రోజు', 'आज'])) day = indiaDay(now);
  else {
    const today = indiaClock(now).weekday;
    for (const [wd, words] of WEEKDAYS) {
      if (has(t, words)) {
        const ahead = (wd - today + 7) % 7 || 7;
        day = indiaDay(addDays(now, ahead));
        break;
      }
    }
  }
  let hour: number | undefined;
  const m = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|గంటలకు|बजे)?/i);
  if (m) {
    let h = Number(m[1]);
    const ap = (m[3] ?? '').toLowerCase();
    if (ap.startsWith('p') && h < 12) h += 12;
    else if (!ap.startsWith('a') && h >= 1 && h <= 7) h += 12; // "at 4" on a sales call means 4 pm
    if (h >= 0 && h <= 23) hour = h;
  }
  if (hour == null) {
    if (has(t, ['morning', 'udayam', 'poddhuna', 'subah', 'ఉదయం', 'పొద్దున', 'सुबह'])) hour = 11;
    else if (has(t, ['afternoon', 'madhyahnam', 'dopahar', 'మధ్యాహ్నం', 'दोपहर'])) hour = 14;
    else if (has(t, ['evening', 'saayantram', 'sayantram', 'shaam', 'సాయంత్రం', 'शाम'])) hour = 17;
  }
  return { day, hour };
}

/** Turns parseWhen() into a Date, defaulting to tomorrow 11 am. */
export function whenToDate(w: { day?: string; hour?: number }, now = new Date()): Date {
  const day = w.day ?? indiaDay(addDays(now, 1));
  return indiaDate(day, w.hour ?? 11);
}
