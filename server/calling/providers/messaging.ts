/**
 * Messages on WhatsApp (Meta WhatsApp Cloud API): follow-ups, appointment
 * details, call summaries, site updates and offers.
 *
 * WhatsApp only lets a business start a conversation with an APPROVED
 * TEMPLATE. Create these in WhatsApp Manager and put their names in server/.env:
 *
 *   WHATSAPP_FOLLOWUP_TEMPLATE (utility)     "Hi {{1}}, this is The Cubik Spaces about your home
 *                                             interiors enquiry. {{2}} Reply STOP to stop messages."
 *   WHATSAPP_APPOINTMENT_TEMPLATE (utility)  "Hi {{1}}, your design consultation with The Cubik Spaces
 *                                             is booked for {{2}}. Our designer will call you to confirm
 *                                             the place. Reply STOP to stop messages."
 *   WHATSAPP_UPDATE_TEMPLATE (utility)       "Hi {{1}}, an update from The Cubik Spaces: {{2}}
 *                                             Reply STOP to stop messages."   (call summaries, site updates)
 *   WHATSAPP_OFFER_TEMPLATE (marketing)      "Hi {{1}}, {{2}} – The Cubik Spaces. Reply STOP to stop offers."
 *   WHATSAPP_BILLING_TEMPLATE (utility)      "Hi {{1}}, from The Cubik Spaces about your interiors payment: {{2}}"
 *                                             (payment reminders, invoices/receipts, agreement drafts;
 *                                             falls back to WHATSAPP_UPDATE_TEMPLATE when not set)
 *
 * In test mode nothing is sent; the message is only saved on the lead's history.
 */
import { callingEnv } from '../env.js';
import type { Lang } from '../prompts.js';
import { brandText } from '../../services/tenant.js';

export type MessageKind = 'first_message' | 'follow_up' | 'appointment' | 'call_summary' | 'site_update' | 'offer' | 'payment_reminder' | 'payment_receipt' | 'agreement';
export type MessageChannel = 'whatsapp' | 'email';

/** Kinds that are promotional (need offers consent and the marketing template). */
export const isMarketing = (k: MessageKind) => k === 'offer';

const STOP: Record<Lang, { updates: string; offers: string }> = {
  en: { updates: 'Reply STOP to stop messages.', offers: 'Reply STOP to stop offers.' },
  te: { updates: 'మెసేజ్‌లు వద్దంటే STOP అని రిప్లై చేయండి.', offers: 'ఆఫర్లు వద్దంటే STOP అని రిప్లై చేయండి.' },
  hi: { updates: 'मैसेज बंद करने के लिए STOP लिखकर भेजें।', offers: 'ऑफ़र बंद करने के लिए STOP लिखकर भेजें।' },
};

/** The message text in the customer's language (also the preview of the WhatsApp template). */
function messageTextRaw(kind: MessageKind, lang: Lang, name: string, detail: string, withStop = true) {
  if (kind === 'first_message') return detail; // the whole text is written by firstMessage.ts
  const n = name.split(/\s+/)[0] || '';
  const stop = !withStop ? '' : isMarketing(kind) ? STOP[lang].offers : STOP[lang].updates;
  if (kind === 'appointment') {
    return {
      en: `Hi ${n}, your design consultation with The Cubik Spaces is booked for ${detail}. Our designer will call you to confirm the place. ${stop}`,
      te: `నమస్కారం ${n} గారు, The Cubik Spaces తో మీ డిజైన్ కన్సల్టేషన్ ${detail} కి బుక్ అయింది. ప్లేస్ కన్ఫర్మ్ చేయడానికి మా డిజైనర్ మీకు కాల్ చేస్తారు. ${stop}`,
      hi: `नमस्ते ${n} जी, The Cubik Spaces के साथ आपका डिज़ाइन कंसल्टेशन ${detail} के लिए बुक है। जगह पक्की करने के लिए हमारे डिज़ाइनर आपको कॉल करेंगे। ${stop}`,
    }[lang];
  }
  if (kind === 'call_summary' || kind === 'site_update') {
    const head = kind === 'call_summary'
      ? { en: `Hi ${n}, thank you for speaking with The Cubik Spaces. What we discussed:`, te: `నమస్కారం ${n} గారు, The Cubik Spaces తో మాట్లాడినందుకు ధన్యవాదాలు. మనం మాట్లాడినది:`, hi: `नमस्ते ${n} जी, The Cubik Spaces से बात करने के लिए धन्यवाद। हमारी बातचीत:` }[lang]
      : { en: `Hi ${n}, an update from The Cubik Spaces on your site:`, te: `నమస్కారం ${n} గారు, మీ సైట్ గురించి The Cubik Spaces నుండి అప్‌డేట్:`, hi: `नमस्ते ${n} जी, आपकी साइट के बारे में The Cubik Spaces से अपडेट:` }[lang];
    return `${head} ${detail} ${stop}`;
  }
  if (kind === 'payment_reminder') {
    return {
      en: `Hi ${n}, a payment reminder from The Cubik Spaces: ${detail} ${stop}`,
      te: `నమస్కారం ${n} గారు, The Cubik Spaces నుండి పేమెంట్ రిమైండర్: ${detail} ${stop}`,
      hi: `नमस्ते ${n} जी, The Cubik Spaces की ओर से भुगतान रिमाइंडर: ${detail} ${stop}`,
    }[lang];
  }
  if (kind === 'payment_receipt') {
    return {
      en: `Hi ${n}, thank you for your payment to The Cubik Spaces. ${detail} ${stop}`,
      te: `నమస్కారం ${n} గారు, The Cubik Spaces కి పేమెంట్ చేసినందుకు ధన్యవాదాలు. ${detail} ${stop}`,
      hi: `नमस्ते ${n} जी, The Cubik Spaces को भुगतान करने के लिए धन्यवाद। ${detail} ${stop}`,
    }[lang];
  }
  if (kind === 'agreement') {
    return {
      en: `Hi ${n}, the draft agreement for your interiors work with The Cubik Spaces is ready for you to review. ${detail} ${stop}`,
      te: `నమస్కారం ${n} గారు, The Cubik Spaces తో మీ ఇంటీరియర్స్ పని కోసం అగ్రిమెంట్ డ్రాఫ్ట్ మీరు చూడటానికి సిద్ధంగా ఉంది. ${detail} ${stop}`,
      hi: `नमस्ते ${n} जी, The Cubik Spaces के साथ आपके इंटीरियर काम का एग्रीमेंट ड्राफ्ट आपके देखने के लिए तैयार है। ${detail} ${stop}`,
    }[lang];
  }
  if (kind === 'offer') {
    return {
      en: `Hi ${n}, ${detail} – The Cubik Spaces. ${stop}`,
      te: `నమస్కారం ${n} గారు, ${detail} – The Cubik Spaces. ${stop}`,
      hi: `नमस्ते ${n} जी, ${detail} – The Cubik Spaces. ${stop}`,
    }[lang];
  }
  return {
    en: `Hi ${n}, this is The Cubik Spaces about your home interiors enquiry. ${detail} ${stop}`,
    te: `నమస్కారం ${n} గారు, మీ హోమ్ ఇంటీరియర్స్ ఎంక్వైరీ గురించి The Cubik Spaces నుండి మెసేజ్ చేస్తున్నాము. ${detail} ${stop}`,
    hi: `नमस्ते ${n} जी, आपकी होम इंटीरियर्स की पूछताछ के बारे में The Cubik Spaces से संदेश। ${detail} ${stop}`,
  }[lang];
}

/** Email subject per kind. */
function emailSubjectRaw(kind: MessageKind, lang: Lang, title?: string) {
  const t = {
    first_message: { en: 'Your home interiors enquiry – The Cubik Spaces', te: 'మీ హోమ్ ఇంటీరియర్స్ ఎంక్వైరీ – The Cubik Spaces', hi: 'आपकी होम इंटीरियर्स पूछताछ – The Cubik Spaces' },
    follow_up: { en: 'Your home interiors enquiry – The Cubik Spaces', te: 'మీ హోమ్ ఇంటీరియర్స్ ఎంక్వైరీ – The Cubik Spaces', hi: 'आपकी होम इंटीरियर्स पूछताछ – The Cubik Spaces' },
    appointment: { en: 'Your design consultation – The Cubik Spaces', te: 'మీ డిజైన్ కన్సల్టేషన్ – The Cubik Spaces', hi: 'आपका डिज़ाइन कंसल्टेशन – The Cubik Spaces' },
    call_summary: { en: 'Summary of our call – The Cubik Spaces', te: 'మన కాల్ సారాంశం – The Cubik Spaces', hi: 'हमारी कॉल का सारांश – The Cubik Spaces' },
    site_update: { en: 'Site update – The Cubik Spaces', te: 'సైట్ అప్‌డేట్ – The Cubik Spaces', hi: 'साइट अपडेट – The Cubik Spaces' },
    offer: { en: `${title || 'An offer'} – The Cubik Spaces`, te: `${title || 'ఆఫర్'} – The Cubik Spaces`, hi: `${title || 'ऑफ़र'} – The Cubik Spaces` },
    payment_reminder: { en: `Payment reminder${title ? ` – ${title}` : ''} – The Cubik Spaces`, te: `పేమెంట్ రిమైండర్${title ? ` – ${title}` : ''} – The Cubik Spaces`, hi: `भुगतान रिमाइंडर${title ? ` – ${title}` : ''} – The Cubik Spaces` },
    payment_receipt: { en: `Invoice ${title ?? ''} – payment received – The Cubik Spaces`, te: `ఇన్‌వాయిస్ ${title ?? ''} – పేమెంట్ అందింది – The Cubik Spaces`, hi: `इनवॉइस ${title ?? ''} – भुगतान प्राप्त – The Cubik Spaces` },
    agreement: { en: `Draft agreement ${title ?? ''} for your review – The Cubik Spaces`, te: `మీ రివ్యూ కోసం అగ్రిమెంట్ డ్రాఫ్ట్ ${title ?? ''} – The Cubik Spaces`, hi: `आपकी समीक्षा के लिए एग्रीमेंट ड्राफ्ट ${title ?? ''} – The Cubik Spaces` },
  } as const;
  return t[kind][lang];
}

/** WhatsApp template parameters cannot hold line breaks, tabs or long runs of spaces. */
export const waParam = (t: string) => t.replace(/[\r\n\t]+/g, ' · ').replace(/ {4,}/g, ' ').trim();

/** Default body of a follow-up message, per language. */
export function defaultFollowUpDetail(lang: Lang) {
  return {
    en: 'Would you like to book a design consultation with our designer? Reply here with a convenient day and time.',
    te: 'మా డిజైనర్‌తో డిజైన్ కన్సల్టేషన్ బుక్ చేయాలనుకుంటున్నారా? మీకు వీలైన రోజు, సమయం ఇక్కడ రిప్లై చేయండి.',
    hi: 'क्या आप हमारे डिज़ाइनर के साथ डिज़ाइन कंसल्टेशन बुक करना चाहेंगे? अपना सुविधाजनक दिन और समय यहाँ लिखकर भेजें।',
  }[lang];
}

const WA_LANG: Record<Lang, string> = { en: 'en', te: 'te', hi: 'hi' };

export async function sendWhatsappTemplate(phone: string, kind: MessageKind, lang: Lang, params: string[]): Promise<{ providerId: string }> {
  const w = callingEnv.whatsapp;
  const template = whatsappTemplateFor(kind);
  if (!w.token || !w.phoneNumberId || !template) throw new Error(kind === 'offer' ? 'WhatsApp offers need an approved marketing template in WHATSAPP_OFFER_TEMPLATE.' : 'WhatsApp is not set up. Fill the WHATSAPP_* values in server/.env.');
  const res = await fetch(`https://graph.facebook.com/${w.apiVersion}/${encodeURIComponent(w.phoneNumberId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${w.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: phone.replace(/^\+/, ''),
      type: 'template',
      template: { name: template, language: { code: WA_LANG[lang] }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: waParam(text).slice(0, 900) })) }] },
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`WhatsApp refused the message (${res.status}): ${json.error?.message ?? ''}`);
  return { providerId: json.messages?.[0]?.id ?? '' };
}

/** The approved template for each kind. Offers only ever go with the marketing template. */
export function whatsappTemplateFor(kind: MessageKind) {
  const w = callingEnv.whatsapp;
  if (kind === 'offer') return w.offerTemplate;
  if (kind === 'first_message') return w.leadTemplate;
  if (kind === 'appointment') return w.appointmentTemplate || w.updateTemplate || w.followUpTemplate;
  if (kind === 'call_summary' || kind === 'site_update') return w.updateTemplate;
  if (kind === 'payment_reminder' || kind === 'payment_receipt' || kind === 'agreement') return w.billingTemplate || w.updateTemplate;
  return w.followUpTemplate;
}

/** messageText with the signed-in company's name in place of The Cubik Spaces. */
export const messageText = (...a: Parameters<typeof messageTextRaw>) => brandText(messageTextRaw(...a));

/** emailSubject with the signed-in company's name in place of The Cubik Spaces. */
export const emailSubject = (...a: Parameters<typeof emailSubjectRaw>) => brandText(emailSubjectRaw(...a));
