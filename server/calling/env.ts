/**
 * AI calling – provider settings read from server/.env.
 *
 * Every provider is optional. With no keys at all the app runs in TEST MODE:
 * calls are simulated in the browser, the AI uses the built-in sales script,
 * and messages are only logged. Nothing is ever dialled or sent.
 */
import 'dotenv/config';

const s = (k: string, d = '') => (process.env[k] ?? d).trim();
/** First variable that is set. The second name is the one used in the AI voice calling guide. */
const either = (a: string, b: string, d = '') => s(a) || s(b) || d;

export const callingEnv = {
  /** Public https address of this server, e.g. https://crm.thecubikspaces.in (needed for live calls). */
  publicUrl: either('PUBLIC_URL', 'PUBLIC_API_URL').replace(/\/$/, ''),
  /** Secret that Exotel, Meta and your website must send with webhooks. */
  webhookSecret: s('CALLING_WEBHOOK_SECRET'),

  /** AI brain: openai | gemini | script (built-in rule based sales script, no key needed). */
  llmProvider: s('AI_LLM_PROVIDER', 'script') as 'openai' | 'gemini' | 'script',
  openai: { apiKey: either('OPENAI_API_KEY', 'LLM_API_KEY'), model: s('OPENAI_MODEL', 'gpt-4o-mini'), baseUrl: s('OPENAI_BASE_URL', 'https://api.openai.com/v1') },
  gemini: { apiKey: s('GEMINI_API_KEY'), model: s('GEMINI_MODEL', 'gemini-2.0-flash') },

  /** Speech (Telugu, Hindi, English): Sarvam AI speech-to-text and text-to-speech. */
  sarvam: {
    apiKey: either('SARVAM_API_KEY', 'SPEECH_API_KEY'),
    sttModel: s('SARVAM_STT_MODEL', 'saaras:v4'),
    ttsModel: s('SARVAM_TTS_MODEL', 'bulbul:v3'),
    ttsSpeaker: s('SARVAM_TTS_SPEAKER', 'priya'),
  },

  /** Phone calls: simulator | exotel */
  telephony: s('TELEPHONY_PROVIDER', 'simulator') as 'simulator' | 'exotel',
  exotel: {
    accountSid: either('EXOTEL_ACCOUNT_SID', 'EXOTEL_SID'),
    apiKey: s('EXOTEL_API_KEY'),
    apiToken: s('EXOTEL_API_TOKEN'),
    /** api.exotel.com (Singapore) or api.in.exotel.com (Mumbai) – see your Exotel dashboard. */
    subdomain: s('EXOTEL_SUBDOMAIN') || s('EXOTEL_API_BASE_URL').replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'api.exotel.com',
    /** Your ExoPhone (the number customers see). */
    callerId: s('EXOTEL_CALLER_ID'),
    /** App id of the call flow that contains the Voicebot applet (App Bazaar → My Apps). */
    flowAppId: s('EXOTEL_FLOW_APP_ID'),
  },

  /** Messages: simulator | whatsapp */
  messaging: s('MESSAGING_PROVIDER', 'simulator') as 'simulator' | 'whatsapp',
  whatsapp: {
    token: s('WHATSAPP_TOKEN'),
    phoneNumberId: s('WHATSAPP_PHONE_NUMBER_ID'),
    apiVersion: s('WHATSAPP_API_VERSION', 'v21.0'),
    /** Approved template names (Meta Business Manager → WhatsApp Manager → Message templates). */
    /** First message from the Sales Agents screen (server/calling/firstMessage.ts holds its text). */
    leadTemplate: s('WHATSAPP_LEAD_TEMPLATE'),
    followUpTemplate: s('WHATSAPP_FOLLOWUP_TEMPLATE'),
    appointmentTemplate: s('WHATSAPP_APPOINTMENT_TEMPLATE'),
    /** Utility template for call summaries and site updates: "Hi {{1}}, an update from The Cubik Spaces: {{2}} …" */
    updateTemplate: s('WHATSAPP_UPDATE_TEMPLATE'),
    /** MARKETING template for offers: "Hi {{1}}, {{2}} … Reply STOP to stop offers." */
    offerTemplate: s('WHATSAPP_OFFER_TEMPLATE'),
    /** Utility template for payment reminders, invoices and agreement drafts (falls back to the update template). */
    billingTemplate: s('WHATSAPP_BILLING_TEMPLATE'),
    /** Token you choose; Meta sends it back when you register the webhook. */
    verifyToken: s('WHATSAPP_VERIFY_TOKEN'),
  },

  /** Email: simulator | resend | sendgrid (HTTP APIs, no extra package). */
  email: {
    provider: s('EMAIL_PROVIDER', 'simulator') as 'simulator' | 'resend' | 'sendgrid',
    apiKey: s('EMAIL_API_KEY'),
    /** e.g. "The Cubik Spaces <updates@thecubikspaces.in>" – the domain must be verified with the provider. */
    from: s('EMAIL_FROM'),
    replyTo: s('EMAIL_REPLY_TO'),
  },

  /** Meta (Facebook / Instagram) Lead Ads. */
  meta: { verifyToken: s('META_VERIFY_TOKEN'), pageAccessToken: s('META_PAGE_ACCESS_TOKEN'), apiVersion: s('META_API_VERSION', 'v21.0') },
};

/** Which parts are ready for real use – shown on the AI Calling Setup page. */
export function providerStatus() {
  const e = callingEnv;
  const llmReady = e.llmProvider === 'openai' ? !!e.openai.apiKey : e.llmProvider === 'gemini' ? !!e.gemini.apiKey : true;
  const exotelReady = e.telephony === 'exotel' && !!(e.exotel.accountSid && e.exotel.apiKey && e.exotel.apiToken && e.exotel.callerId && e.exotel.flowAppId);
  const whatsappReady = e.messaging === 'whatsapp' && !!(e.whatsapp.token && e.whatsapp.phoneNumberId && e.whatsapp.followUpTemplate);
  return {
    llm: { provider: e.llmProvider, ready: llmReady, model: e.llmProvider === 'openai' ? e.openai.model : e.llmProvider === 'gemini' ? e.gemini.model : 'built-in script' },
    speech: { provider: e.sarvam.apiKey ? 'sarvam' : 'none', ready: !!e.sarvam.apiKey },
    telephony: { provider: e.telephony, ready: exotelReady },
    messaging: { provider: e.messaging, ready: whatsappReady, firstMessage: e.messaging === 'whatsapp' && !!(e.whatsapp.token && e.whatsapp.phoneNumberId && e.whatsapp.leadTemplate), updates: whatsappReady && !!e.whatsapp.updateTemplate, offers: whatsappReady && !!e.whatsapp.offerTemplate, billing: whatsappReady && !!(e.whatsapp.billingTemplate || e.whatsapp.updateTemplate) },
    email: { provider: e.email.provider, ready: e.email.provider !== 'simulator' && !!(e.email.apiKey && e.email.from) },
    metaLeads: { ready: !!(e.meta.verifyToken && e.meta.pageAccessToken) },
    publicUrl: e.publicUrl,
    webhookSecretSet: !!e.webhookSecret,
    /** Live calls need phone + speech + a public https address. */
    liveCallsReady: exotelReady && !!e.sarvam.apiKey && e.publicUrl.startsWith('https://') && !!e.webhookSecret,
  };
}
