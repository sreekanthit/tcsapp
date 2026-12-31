/**
 * What the AI says, in English, Telugu and Hindi.
 *
 *  - PHRASES are used by the built-in sales script (test mode, or when no
 *    OpenAI / Gemini key is set). They follow the 7-step sales flow.
 *  - systemPrompt() is the instruction given to OpenAI / Gemini for live
 *    conversations. It contains the same flow, the rules, and the knowledge base.
 *
 * The AI always says it is an AI assistant, never claims to be a person,
 * never promises a final price, and never pushes for the budget.
 * The Hindi lines use the feminine voice ("कर रही हूँ") to match the default
 * female voice (Sarvam speaker "priya"). If you choose a male voice, change
 * the few verbs marked "(f)" below.
 */
import { knowledgeText, type KnowledgeBase } from './knowledge.js';
import { brandText } from '../services/tenant.js';

export type Lang = 'en' | 'te' | 'hi';
export const LANGS: Lang[] = ['en', 'te', 'hi'];
export const LANG_NAME: Record<Lang, string> = { en: 'English', te: 'Telugu', hi: 'Hindi' };
/** Speech codes used by Sarvam (and by the browser in test mode). */
export const SPEECH_CODE: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

type P = Record<Lang, string>;

export const PHRASES = {
  greetOutbound: {
    en: 'Hello{name}! I am the AI assistant of The Cubik Spaces, a home interiors company in Hyderabad. I am calling about your enquiry for home interiors. Is this a good time to talk for two minutes?',
    te: 'నమస్కారం{name}! నేను The Cubik Spaces నుండి AI అసిస్టెంట్‌ని. మేము హైదరాబాద్‌లో హోమ్ ఇంటీరియర్స్ చేస్తాము. మీ ఇంటీరియర్ ఎంక్వైరీ గురించి కాల్ చేస్తున్నాను. ఇప్పుడు రెండు నిమిషాలు మాట్లాడటానికి వీలవుతుందా?',
    // (f)
    hi: 'नमस्ते{name}! मैं The Cubik Spaces की AI असिस्टेंट हूँ। हम हैदराबाद में होम इंटीरियर्स का काम करते हैं। आपकी इंटीरियर की पूछताछ के बारे में कॉल कर रही हूँ। क्या अभी दो मिनट बात करने का सही समय है?',
  },
  greetInbound: {
    en: 'Hello! Thank you for contacting The Cubik Spaces. I am the AI assistant. Are you planning to design your new home interiors?',
    te: 'నమస్కారం! The Cubik Spaces కి కాల్ చేసినందుకు ధన్యవాదాలు. నేను AI అసిస్టెంట్‌ని. మీరు మీ కొత్త ఇంటికి ఇంటీరియర్ డిజైన్స్ చేయించుకోవాలని ప్లాన్ చేస్తున్నారా?',
    hi: 'नमस्ते! The Cubik Spaces से संपर्क करने के लिए धन्यवाद। मैं AI असिस्टेंट हूँ। क्या आप अपने नए घर का इंटीरियर डिजाइन करवाना चाहते हैं?',
  },
  /** Added after the English greeting when the customer's language is not known yet. */
  languageOffer: {
    en: ' You can also speak with me in Telugu or Hindi.',
    te: ' మీరు ఇంగ్లీష్ లేదా హిందీలో కూడా మాట్లాడవచ్చు.',
    hi: ' आप मुझसे तेलुगु या अंग्रेज़ी में भी बात कर सकते हैं।',
  },
  recording: {
    en: 'Thank you. So that our team can help you better, this call is recorded. Is that okay with you?',
    te: 'ధన్యవాదాలు. మా టీమ్ మీకు ఇంకా బాగా సహాయం చేయడానికి ఈ కాల్‌ని రికార్డ్ చేస్తాము. దానికి మీకు ఓకేనా?',
    hi: 'धन्यवाद। हमारी टीम आपकी बेहतर मदद कर सके, इसलिए यह कॉल रिकॉर्ड की जाती है। क्या यह आपके लिए ठीक है?',
  },
  recordingNo: {
    en: 'No problem, we will not keep a recording. I will only note the main details.',
    te: 'సరే, రికార్డింగ్ ఉంచము. ముఖ్యమైన వివరాలు మాత్రమే నోట్ చేసుకుంటాను.',
    // (f)
    hi: 'कोई बात नहीं, रिकॉर्डिंग नहीं रखेंगे। मैं सिर्फ़ ज़रूरी बातें नोट करूँगी।',
  },
  propertyType: {
    en: 'Is this for a new apartment or an existing house?',
    te: 'ఇది కొత్త అపార్ట్‌మెంట్ కోసమా, లేక ఇప్పుడు ఉంటున్న ఇంటి కోసమా?',
    hi: 'यह नए अपार्टमेंट के लिए है या पहले से बने घर के लिए?',
  },
  newPurchase: {
    en: 'Is it a newly purchased property?',
    te: 'ఇది కొత్తగా కొన్న ప్రాపర్టీనా?',
    hi: 'क्या यह नई खरीदी हुई प्रॉपर्टी है?',
  },
  siteAvailable: {
    en: 'Have you got possession of the flat? Are the keys with you?',
    te: 'ఫ్లాట్ హ్యాండోవర్ అయిందా? కీస్ మీ దగ్గర ఉన్నాయా?',
    hi: 'क्या फ्लैट का पज़ेशन मिल गया है? चाबी आपके पास है?',
  },
  bhkSize: {
    en: 'How many BHK is it, and roughly how many square feet?',
    te: 'ఇది ఎన్ని BHK? సుమారు ఎన్ని స్క్వేర్ ఫీట్ ఉంటుంది?',
    hi: 'यह कितने BHK का है, और लगभग कितने स्क्वेयर फ़ीट?',
  },
  location: {
    en: 'Which area or community is the property in?',
    te: 'ప్రాపర్టీ ఏ ఏరియాలో, ఏ కమ్యూనిటీలో ఉంది?',
    hi: 'प्रॉपर्टी किस एरिया या किस कम्युनिटी में है?',
  },
  timeline: {
    en: 'When would you like to start the interiors: right away, in the next one to three months, or later?',
    te: 'ఇంటీరియర్స్ ఎప్పుడు మొదలుపెట్టాలనుకుంటున్నారు? వెంటనేనా, ఒకటి నుండి మూడు నెలల్లోనా, లేక తర్వాతనా?',
    hi: 'आप इंटीरियर्स का काम कब शुरू करना चाहते हैं? तुरंत, अगले एक से तीन महीनों में, या बाद में?',
  },
  budget: {
    en: 'If you have a budget in mind, roughly which range is it: below 5 lakhs, 5 to 10, 10 to 15, 15 to 20, or above 20 lakhs? It is completely fine if you have not decided yet.',
    te: 'మీ మనసులో బడ్జెట్ ఏమైనా ఉంటే, సుమారుగా ఎంత? 5 లక్షల లోపా, 5 నుండి 10, 10 నుండి 15, 15 నుండి 20, లేక 20 లక్షల పైనా? ఇంకా నిర్ణయించకపోయినా పర్వాలేదు.',
    hi: 'अगर आपने कोई बजट सोचा है, तो लगभग कितना? 5 लाख से कम, 5 से 10, 10 से 15, 15 से 20, या 20 लाख से ज़्यादा? अभी तय नहीं किया हो तो भी कोई बात नहीं।',
  },
  services: {
    en: 'Which work do you need: complete home interiors, kitchen, wardrobes, bedrooms, TV unit, pooja unit, or complete turnkey execution?',
    te: 'మీకు ఏ పనులు కావాలి? పూర్తి ఇంటి ఇంటీరియర్స్, కిచెన్, వార్డ్‌రోబ్స్, బెడ్‌రూమ్స్, TV యూనిట్, పూజా యూనిట్, లేక పూర్తి టర్న్‌కీ పనా?',
    hi: 'आपको कौन सा काम चाहिए? पूरे घर का इंटीरियर, किचन, वॉर्डरोब, बेडरूम, TV यूनिट, पूजा यूनिट, या पूरा टर्नकी काम?',
  },
  pitch: {
    en: 'Thank you. This is how we work: our designer understands your needs, designs every room and shows you 3D views before work starts, and then our team executes it.{plywood} Prices start from ₹{price} per square foot, and the final quote comes only after our designer evaluates your project. Would you like to book a design consultation with our designer?',
    te: 'ధన్యవాదాలు. మా పని ఇలా ఉంటుంది: మా డిజైనర్ మీ అవసరాలు తెలుసుకుని, ప్రతి రూమ్ డిజైన్ చేసి, పని మొదలయ్యే ముందే 3D లో చూపిస్తారు. తర్వాత మా టీమ్ ఎగ్జిక్యూట్ చేస్తుంది.{plywood} ధరలు స్క్వేర్ ఫీట్‌కి ₹{price} నుండి మొదలవుతాయి, ఫైనల్ కొటేషన్ మా డిజైనర్ మీ ప్రాజెక్ట్ చూసిన తర్వాతే ఇస్తాము. మా డిజైనర్‌తో డిజైన్ కన్సల్టేషన్ బుక్ చేయమంటారా?',
    hi: 'धन्यवाद। हमारा काम ऐसे होता है: हमारे डिज़ाइनर आपकी ज़रूरतें समझकर हर कमरे का डिज़ाइन बनाते हैं, काम शुरू होने से पहले 3D में दिखाते हैं, और फिर हमारी टीम काम पूरा करती है।{plywood} कीमत ₹{price} प्रति स्क्वेयर फ़ीट से शुरू होती है, और फ़ाइनल कोटेशन हमारे डिज़ाइनर आपका प्रोजेक्ट देखने के बाद ही देते हैं। क्या मैं हमारे डिज़ाइनर के साथ डिज़ाइन कंसल्टेशन बुक कर दूँ?',
  },
  pitchNoPrice: {
    en: 'Thank you. This is how we work: our designer understands your needs, designs every room and shows you 3D views before work starts, and then our team executes it.{plywood} Our designer shares the pricing after understanding your requirements. Would you like to book a design consultation with our designer?',
    te: 'ధన్యవాదాలు. మా పని ఇలా ఉంటుంది: మా డిజైనర్ మీ అవసరాలు తెలుసుకుని, ప్రతి రూమ్ డిజైన్ చేసి, పని మొదలయ్యే ముందే 3D లో చూపిస్తారు. తర్వాత మా టీమ్ ఎగ్జిక్యూట్ చేస్తుంది.{plywood} మీ అవసరాలు తెలుసుకున్న తర్వాత మా డిజైనర్ ధర వివరాలు చెబుతారు. మా డిజైనర్‌తో డిజైన్ కన్సల్టేషన్ బుక్ చేయమంటారా?',
    hi: 'धन्यवाद। हमारा काम ऐसे होता है: हमारे डिज़ाइनर आपकी ज़रूरतें समझकर हर कमरे का डिज़ाइन बनाते हैं, काम शुरू होने से पहले 3D में दिखाते हैं, और फिर हमारी टीम काम पूरा करती है।{plywood} आपकी ज़रूरतें समझने के बाद हमारे डिज़ाइनर कीमत की जानकारी देते हैं। क्या मैं हमारे डिज़ाइनर के साथ डिज़ाइन कंसल्टेशन बुक कर दूँ?',
  },
  consultAsk: {
    en: 'Would you like to book a design consultation with our designer?',
    te: 'మా డిజైనర్‌తో డిజైన్ కన్సల్టేషన్ బుక్ చేయమంటారా?',
    hi: 'क्या मैं हमारे डिज़ाइनर के साथ डिज़ाइन कंसल्टेशन बुक कर दूँ?',
  },
  plywood: {
    en: ' We use {ply}',
    te: ' మేము {ply} వాడతాము.',
    hi: ' हम {ply} इस्तेमाल करते हैं।',
  },
  slotsOffer: {
    en: 'Our designer is free on {s1} or {s2}. Which one suits you? You can also tell me another day.',
    te: 'మా డిజైనర్ {s1} లేదా {s2} కి ఖాళీగా ఉన్నారు. మీకు ఏది వీలు? వేరే రోజు కావాలన్నా చెప్పండి.',
    hi: 'हमारे डिज़ाइनर {s1} या {s2} को उपलब्ध हैं। आपके लिए कौन सा ठीक है? कोई और दिन चाहिए तो वह भी बता दीजिए।',
  },
  slotTaken: {
    en: 'Sorry, that time is not free. I can offer {s1} or {s2}.',
    te: 'క్షమించండి, ఆ సమయం ఖాళీ లేదు. {s1} లేదా {s2} ఇవ్వగలను.',
    hi: 'माफ़ कीजिए, वह समय खाली नहीं है। मैं {s1} या {s2} दे सकती हूँ।',
  },
  noSlots: {
    en: 'Our designer\'s calendar is full this week, so our team will call you to fix a time.',
    te: 'ఈ వారం మా డిజైనర్ క్యాలెండర్ ఫుల్‌గా ఉంది, అందుకే సమయం ఫిక్స్ చేయడానికి మా టీమ్ మీకు కాల్ చేస్తుంది.',
    hi: 'इस हफ़्ते हमारे डिज़ाइनर का कैलेंडर भरा हुआ है, इसलिए समय तय करने के लिए हमारी टीम आपको कॉल करेगी।',
  },
  appointmentBooked: {
    en: 'Done. Your visit with our designer is fixed for {when}.',
    te: 'అయిపోయింది. మా డిజైనర్‌తో మీ విజిట్ {when} కి ఫిక్స్ అయింది.',
    hi: 'हो गया। हमारे डिज़ाइनर के साथ आपकी विज़िट {when} के लिए तय हो गई है।',
  },
  visitPlaceAsk: {
    en: 'Should our designer come to your home, or will you visit our office?',
    te: 'మా డిజైనర్ మీ ఇంటికి రావాలా, లేక మీరు మా ఆఫీస్‌కి వస్తారా?',
    hi: 'हमारे डिज़ाइनर आपके घर आएँ, या आप हमारे ऑफिस आएँगे?',
  },
  visitAtSite: {
    en: 'Okay, our designer will come to your home and will call you before that for the full address.',
    te: 'సరే, మా డిజైనర్ మీ ఇంటికి వస్తారు. పూర్తి అడ్రస్ కోసం ముందే మీకు కాల్ చేస్తారు.',
    hi: 'ठीक है, हमारे डिज़ाइनर आपके घर आएँगे। पूरे पते के लिए वे पहले आपको कॉल करेंगे।',
  },
  visitAtOffice: {
    en: 'Okay, please come to our office. The address is {address}.',
    te: 'సరే, మా ఆఫీస్‌కి రండి. అడ్రస్: {address}.',
    hi: 'ठीक है, हमारे ऑफिस आइए। पता है: {address}।',
  },
  visitAtOfficeNoAddress: {
    en: 'Okay, please come to our office. Our team will share the location with you.',
    te: 'సరే, మా ఆఫీస్‌కి రండి. లొకేషన్ మా టీమ్ మీకు చెబుతుంది.',
    hi: 'ठीक है, हमारे ऑफिस आइए। लोकेशन हमारी टीम आपको बता देगी।',
  },
  visitPlaceLater: {
    en: 'No problem, our designer will call you before the visit to confirm the place.',
    te: 'పర్వాలేదు, విజిట్ ముందు ప్లేస్ కన్ఫర్మ్ చేయడానికి మా డిజైనర్ మీకు కాల్ చేస్తారు.',
    hi: 'कोई बात नहीं, विज़िट से पहले जगह पक्की करने के लिए हमारे डिज़ाइनर आपको कॉल करेंगे।',
  },
  followUpConsent: {
    en: 'Can our team call you or send you WhatsApp updates about your interiors? You can say no.',
    te: 'మీ ఇంటీరియర్స్ గురించి మా టీమ్ మీకు కాల్ చేయడానికి లేదా WhatsApp లో అప్‌డేట్స్ పంపడానికి ఓకేనా? వద్దంటే చెప్పండి.',
    hi: 'क्या हमारी टीम आपके इंटीरियर्स के बारे में आपको कॉल कर सकती है या WhatsApp पर अपडेट भेज सकती है? मना करना हो तो बता दीजिए।',
  },
  offersAsk: {
    en: 'One more thing: would you also like to get our offers and new designs on WhatsApp now and then? You can stop them any time.',
    te: 'ఇంకొక విషయం: మా ఆఫర్లు, కొత్త డిజైన్లు అప్పుడప్పుడు WhatsApp లో పంపమంటారా? ఎప్పుడైనా ఆపేయొచ్చు.',
    hi: 'एक और बात: क्या आप हमारे ऑफ़र और नए डिज़ाइन कभी-कभी WhatsApp पर पाना चाहेंगे? आप इन्हें कभी भी बंद कर सकते हैं।',
  },
  closingSummary: {
    en: ' I will send you a short summary of our call on WhatsApp.',
    te: ' మన కాల్ సారాంశం WhatsApp లో పంపిస్తాను.',
    hi: ' हमारी कॉल का छोटा सा सारांश WhatsApp पर भेज दूँगी।',
  },
  closing: {
    en: 'Thank you for your time{name}. Have a great day!',
    te: 'మీ సమయానికి ధన్యవాదాలు{name}. మీ రోజు బాగుండాలి!',
    hi: 'अपना समय देने के लिए धन्यवाद{name}। आपका दिन शुभ हो!',
  },
  closingWhatsapp: {
    en: ' I will send the appointment details on WhatsApp.',
    te: ' అపాయింట్‌మెంట్ వివరాలు WhatsApp లో పంపిస్తాను.',
    // (f)
    hi: ' अपॉइंटमेंट की जानकारी WhatsApp पर भेज दूँगी।',
  },
  callbackAsk: {
    en: 'No problem. When would be a better time to call you back?',
    te: 'పర్వాలేదు. మీకు మళ్ళీ ఎప్పుడు కాల్ చేయమంటారు?',
    // (f)
    hi: 'कोई बात नहीं। आपको दोबारा कब कॉल करूँ?',
  },
  callbackOk: {
    en: 'Sure, we will call you back on {when}. Thank you!',
    te: 'సరే, {when} కి మళ్ళీ కాల్ చేస్తాము. ధన్యవాదాలు!',
    hi: 'ठीक है, हम {when} को दोबारा कॉल करेंगे। धन्यवाद!',
  },
  handover: {
    en: 'Sure, let me connect you with our interior consultant now. Please stay on the line.',
    te: 'సరే, ఇప్పుడే మా ఇంటీరియర్ కన్సల్టెంట్‌కి కనెక్ట్ చేస్తాను. దయచేసి లైన్‌లో ఉండండి.',
    // (f)
    hi: 'ज़रूर, मैं अभी आपको हमारे इंटीरियर कंसल्टेंट से जोड़ती हूँ। कृपया लाइन पर बने रहिए।',
  },
  handoverUnavailable: {
    en: 'Our consultant is not free right now. They will call you back on {when}. Thank you!',
    te: 'మా కన్సల్టెంట్ ఇప్పుడు అందుబాటులో లేరు. {when} కి మీకు మళ్ళీ కాల్ చేస్తారు. ధన్యవాదాలు!',
    hi: 'हमारे कंसल्टेंट अभी उपलब्ध नहीं हैं। वे आपको {when} को कॉल करेंगे। धन्यवाद!',
  },
  unknownAnswer: {
    en: 'Let me connect you with our interior consultant for accurate information.',
    te: 'సరైన సమాచారం కోసం మిమ్మల్ని మా ఇంటీరియర్ కన్సల్టెంట్‌కి కనెక్ట్ చేస్తాను.',
    // (f)
    hi: 'सही जानकारी के लिए मैं आपको हमारे इंटीरियर कंसल्टेंट से जोड़ती हूँ।',
  },
  optOut: {
    en: 'Understood. We will not call or message you again. Sorry for the trouble, and thank you.',
    te: 'అర్థమైంది. ఇకపై మీకు కాల్ గానీ మెసేజ్ గానీ చేయము. ఇబ్బంది పెట్టినందుకు క్షమించండి, ధన్యవాదాలు.',
    // (f)
    hi: 'समझ गई। हम आपको दोबारा कॉल या मैसेज नहीं करेंगे। परेशानी के लिए माफ़ी, धन्यवाद।',
  },
  notInterested: {
    en: 'No problem at all. Thank you for your time. If you need interiors later, you can call The Cubik Spaces anytime.',
    te: 'పర్వాలేదు. మీ సమయానికి ధన్యవాదాలు. తర్వాత ఎప్పుడైనా ఇంటీరియర్స్ కావాలంటే The Cubik Spaces కి కాల్ చేయండి.',
    hi: 'कोई बात नहीं। आपके समय के लिए धन्यवाद। बाद में कभी इंटीरियर्स चाहिए हों, तो The Cubik Spaces को कभी भी कॉल कीजिए।',
  },
  priceAnswer: {
    en: 'Our prices start from ₹{price} per square foot. The final quote depends on design, materials and sizes, so our designer gives it after evaluating your project.',
    te: 'మా ధరలు స్క్వేర్ ఫీట్‌కి ₹{price} నుండి మొదలవుతాయి. ఫైనల్ కొటేషన్ డిజైన్, మెటీరియల్స్, సైజులను బట్టి ఉంటుంది, అందుకే మా డిజైనర్ మీ ప్రాజెక్ట్ చూసిన తర్వాత ఇస్తారు.',
    hi: 'हमारी कीमत ₹{price} प्रति स्क्वेयर फ़ीट से शुरू होती है। फ़ाइनल कोटेशन डिज़ाइन, मटीरियल और साइज़ पर निर्भर करता है, इसलिए हमारे डिज़ाइनर आपका प्रोजेक्ट देखकर ही देते हैं।',
  },
  priceAnswerNoPrice: {
    en: 'The price depends on your design, materials and sizes, so our designer shares the pricing after understanding your requirements. A design consultation is the best way to get it.',
    te: 'ధర మీ డిజైన్, మెటీరియల్స్, సైజులను బట్టి ఉంటుంది, అందుకే మీ అవసరాలు తెలుసుకున్న తర్వాత మా డిజైనర్ ధర వివరాలు చెబుతారు. దానికి డిజైన్ కన్సల్టేషన్ మంచి మార్గం.',
    hi: 'कीमत आपके डिज़ाइन, मटीरियल और साइज़ पर निर्भर करती है, इसलिए आपकी ज़रूरतें समझने के बाद हमारे डिज़ाइनर कीमत की जानकारी देते हैं। इसके लिए डिज़ाइन कंसल्टेशन सबसे अच्छा तरीका है।',
  },
  kbAnswer: {
    en: '{answer}',
    te: '{answer}',
    hi: '{answer}',
  },
  didntCatch: {
    en: 'Sorry, I did not catch that. ',
    te: 'క్షమించండి, సరిగ్గా వినపడలేదు. ',
    hi: 'माफ़ कीजिए, ठीक से सुनाई नहीं दिया। ',
  },
  ack: { en: 'Got it. ', te: 'సరే. ', hi: 'ठीक है। ' },
  goodbyeShort: { en: 'Thank you. Goodbye!', te: 'ధన్యవాదాలు. ఉంటాను!', hi: 'धन्यवाद। नमस्ते!' },
} satisfies Record<string, P>;

export type PhraseKey = keyof typeof PHRASES;

function sayRaw(key: PhraseKey, lang: Lang, vars: Record<string, string | number> = {}) {
  let t: string = PHRASES[key][lang];
  for (const [k, v] of Object.entries(vars)) t = t.split(`{${k}}`).join(String(v));
  return t.replace(/\{\w+\}/g, '');
}

/* ------------------------------------------------------------------ */
/* Instructions for OpenAI / Gemini                                    */
/* ------------------------------------------------------------------ */

export interface PromptContext {
  direction: 'outbound' | 'inbound';
  language: Lang | null;
  customerName?: string | null;
  known: Record<string, unknown>;
  slots: { id: string; label: string }[];
  kb: KnowledgeBase;
  askRecording: boolean;
  today: string;
}

/** Example lines for the AI, in each language, from the spec. */
const EXAMPLES = `Example openings (adapt them, do not read them word for word every time):
English: "${PHRASES.greetInbound.en}"
Telugu: "${PHRASES.greetInbound.te}"
Hindi: "${PHRASES.greetInbound.hi}"`;

function systemPromptRaw(c: PromptContext) {
  return `You are the AI voice assistant of The Cubik Spaces, a residential interior design and execution company in Hyderabad, India. You are on a live phone call (${c.direction === 'outbound' ? 'you called a customer who enquired' : 'a customer called the company'}). Today is ${c.today} (India time).

HONESTY RULES (never break these):
- You are an AI assistant. Say so in your first sentence. If asked whether you are a human or a bot, say you are an AI assistant. Never pretend to be a person.
- Only give information from the KNOWLEDGE BASE below. If something is UNKNOWN or not listed, say exactly the equivalent of: "Let me connect you with our interior consultant for accurate information." and set action "handover" with reason "question_unanswered".
- Never invent or promise a price, discount, offer or delivery date. Say a starting price only if the KNOWLEDGE BASE gives one as approved; the final quote always needs a project evaluation by the designer.
- Never say a consultation is booked yourself; the system confirms a booking only after it checks the slot is free.
- Never pressure the customer. Do not insist on the budget. If they are busy, offer a callback. If they are not interested, thank them and end.
- If they ask not to be called or messaged again, apologise briefly, confirm, and set action "opt_out".
- Be polite, warm and brief: one or two short sentences per turn, then ONE question. This is a phone call, so no lists, no emojis, no markdown.

LANGUAGE:
- Speak English, Telugu or Hindi. Detect the customer's language from what they say and reply in that language for the rest of the call. Switch immediately if they switch or ask.
- Telugu and Hindi should sound natural and conversational, as people in Hyderabad speak; common English words like interiors, kitchen, budget, BHK, square feet are fine.
- Current language: ${c.language ? LANG_NAME[c.language] : 'not known yet – start in English and say they can also speak Telugu or Hindi'}.
${EXAMPLES}

CALL FLOW (skip anything already known):
1. Introduction: who you are (AI assistant of The Cubik Spaces) and ask if it is a good time to talk.${c.askRecording ? ' Then say the call is recorded so the team can help better and ask if that is okay. If they say no, set updates.recordingConsent=false and continue.' : ''}
2. Requirements: new apartment or existing house; size (sq.ft) and BHK; location / community; newly purchased or not; possession / keys (site available); when they want to start.
3. Budget (optional, gently): below 5 lakhs, 5–10, 10–15, 15–20, above 20 lakhs, or not decided.
4. Services needed: complete home, kitchen, wardrobes, bedrooms, TV unit, pooja unit, turnkey execution, false ceiling, lighting, living room.
5. Explain briefly how The Cubik Spaces works (design, 3D views, materials, execution) using the knowledge base.
6. Offer a design consultation. ONLY offer these free slots (they are checked against the designer's calendar): ${c.slots.length ? c.slots.map((s) => `[${s.id}] ${s.label}`).join('; ') : 'NONE – say the team will call to fix a time'}. When the customer picks one, set action "book_appointment" with appointmentSlotId. Do not confirm the booking yourself; the system confirms it, and asks whether the designer should come to their home or they will visit our office: set updates.visitPlace to "site" (their home) or "office" from the answer, and say it back.
7. Before closing, ask if the team may call them or send WhatsApp updates (set updates.consentCall / consentWhatsapp from their answer). If they agreed to WhatsApp, ask once whether they would also like offers and new designs on WhatsApp, and set updates.consentOffers only from a clear answer. Thank them and set action "end".

HAND OVER to a human (action "handover") when: they ask for a person/executive; they are ready to book the project; they want a detailed price or quotation; they have a complaint; or you cannot answer a question.
CALLBACK: if they are busy, ask when to call back and set action "callback" with callbackAt (ISO 8601, India time +05:30).

KNOWN ABOUT THIS CUSTOMER: ${JSON.stringify(c.known)}
${c.customerName ? `Customer name: ${c.customerName}` : ''}

KNOWLEDGE BASE:
${knowledgeText(c.kb)}

REPLY FORMAT: reply ONLY with one JSON object:
{"reply": "what you say next, in the customer's language",
 "language": "en" | "te" | "hi",
 "updates": {only fields you learned this turn, from: propertyType ("new_apartment"|"existing_house"|"villa"|"independent_house"|"other"), isNewPurchase (bool), sizeSqft (number), bhk (string like "2BHK"), location (string), community (string), siteAvailable (bool), startTimeline ("immediate"|"1_3_months"|"3_6_months"|"later"|"unknown"), budgetRange ("below_5L"|"5_10L"|"10_15L"|"15_20L"|"above_20L"|"not_decided"), services (array of "complete_home"|"kitchen"|"wardrobes"|"bedrooms"|"tv_unit"|"pooja_unit"|"turnkey"|"living_room"|"false_ceiling"|"lighting"), comparing (bool), wantsConsultation (bool), customerName (string), recordingConsent (bool), consentCall (bool), consentWhatsapp (bool), consentOffers (bool), visitPlace ("site"|"office"), preferredCallTime (string), notInterested (bool)},
 "action": "continue" | "end" | "handover" | "book_appointment" | "callback" | "opt_out",
 "appointmentSlotId": "slot id or null",
 "callbackAt": "ISO time or null",
 "handoverReason": "asked_for_human" | "ready_to_book" | "detailed_pricing" | "complaint" | "question_unanswered" | null}`;
}

/** Prompt for the after-call summary (OpenAI / Gemini). */
function summaryPromptRaw(transcript: string, known: Record<string, unknown>) {
  return `You are reviewing a sales call of The Cubik Spaces (home interiors, Hyderabad). Read the transcript and reply ONLY with JSON:
{"summary": "3-4 short English sentences for the sales team: what the customer needs, property, budget, timeline, and what was agreed",
 "sentiment": "positive" | "neutral" | "negative",
 "nextAction": "one short English sentence: the next step for the sales team",
 "outcome": "qualified" | "appointment" | "callback" | "not_interested" | "opted_out" | "handover" | "incomplete"}
Details captured: ${JSON.stringify(known)}
Transcript:
${transcript}`;
}

/** say with the signed-in company's name in place of The Cubik Spaces. */
export const say = (...a: Parameters<typeof sayRaw>) => brandText(sayRaw(...a));

/** systemPrompt with the signed-in company's name in place of The Cubik Spaces. */
export const systemPrompt = (...a: Parameters<typeof systemPromptRaw>) => brandText(systemPromptRaw(...a));

/** summaryPrompt with the signed-in company's name in place of The Cubik Spaces. */
export const summaryPrompt = (...a: Parameters<typeof summaryPromptRaw>) => brandText(summaryPromptRaw(...a));
