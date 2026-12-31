# AI follow-up calling and messages

The Cubik Spaces app can follow up with customers and leads by an AI phone call, a
WhatsApp message or an email, in English, Telugu or Hindi. After every call the customer's
details (home, area, budget, timeline, services, consent, appointment, next step) are saved
on their lead automatically, and the customer gets a short summary of what was discussed.

It also sends **site updates** (your team writes what happened on site, the client gets it
on WhatsApp or email) and **offers** (only to customers who agreed to receive offers).

It starts in **test mode**. In test mode nothing is dialled and nothing is sent: you
practise the call in the browser (type or speak the customer's answers) and the app saves
everything exactly as it would after a real call. Real calls start only after you add the
accounts below and switch test mode off in **AI Calling Setup**.

---

## 1. Update your copy (Windows)

1. Stop the app (Ctrl + C in the terminal).
2. Unzip the new version into a fresh folder and copy your old `server\.env` into the new
   `server` folder.
3. Open Docker Desktop, then in the project folder run `docker compose up -d`.
4. Run these one by one in PowerShell:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm run dev:all
```

`npm --prefix server install` adds one package (`ws`, for live call audio).
`db:deploy` adds four tables: leads, call logs, appointments and AI calling settings. Your
customers, projects and quotations stay as they are.

5. Open http://localhost:5173 and sign in. The AI calling screens need the server, so they
   do not work in the no-installation demo.

## 2. Try it in test mode (no accounts needed)

1. **Customers** → the phone icon on a customer row → the Follow-up window opens. (Or
   **Leads & Follow-ups** → Add lead.)
2. Tick the consent boxes only if the customer really agreed (for example "Agreed on a phone
   call on 14 Dec"), and write how they agreed. Without consent the app will not call them;
   you can still run a **Practice test call** to try the script.
3. Pick a language (or Auto) and press **Start test call**. The AI speaks first. Type the
   customer's answers, or press the mic to speak them (Chrome or Edge).
4. Press **End** when done. The lead now shows the score (HOT / WARM / COLD), status, what
   they need, budget, appointment and the next follow-up.
5. **Send message** tab: writes the follow-up in the customer's language, by WhatsApp or
   email. In test mode it is saved on the lead's history and not sent.
6. **Call summary:** when a call ends, the customer gets a short summary on WhatsApp (or by
   email if they agreed to email and not WhatsApp): their home, start time, budget, the work
   they want, the consultation time, and "interiors start from ₹1,450 per sq.ft; your final
   quotation comes after the designer understands your home". You can switch this off in
   AI Calling Setup → Messages to customers.
7. **Site update** tab (same Follow-up window): pick the date and stage, write what happened
   on site ("Kitchen base units fixed today, countertop on Thursday") and press Save. The
   client gets it on WhatsApp or email straight away, if they agreed to updates. The tab also
   lists every earlier update and whether its message went.
8. **Offers** (left menu, under Sales): write the offer once (English, plus Telugu and Hindi
   if you like), choose who gets it (status, source, language, score, "added from" date for
   new customers) and press the send icon. It first shows how many customers will get it and
   how many are left out and why. Only customers who said yes to offers get one. In test mode
   it is a test run: the messages are saved on each customer's history and nothing is sent.
9. **Calls Dashboard** shows the numbers (leads, calls attempted and connected, missed,
   qualified, hot, consultations, follow-ups pending, converted, conversion rate) with
   filters for date, language, source, status, budget and sales executive.
10. **AI Calling Setup** (admin): calling hours, days, retries, consultation slots, the sales
   team for transfers and the knowledge base. The AI only says what is written in the
   knowledge base; for anything empty it says "Let me connect you with our interior
   consultant for accurate information."

## 3. Accounts and keys for real calls

Fill these in `server\.env` (the names are in `server\.env.example`), then restart the server.
**AI Calling Setup → What is set up** shows a green tick for each part that is ready.

| What | Why | Where | Values in server\.env |
|---|---|---|---|
| Exotel account with an ExoPhone | Places and receives the phone calls | exotel.com (KYC needed) | `TELEPHONY_PROVIDER=exotel`, `EXOTEL_ACCOUNT_SID`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `EXOTEL_SUBDOMAIN`, `EXOTEL_CALLER_ID`, `EXOTEL_FLOW_APP_ID` |
| Exotel Voicebot (AgentStream) enabled | Streams call audio to the AI | Ask Exotel support to enable it on your account | – |
| DLT registration as a telemarketer / caller | Indian rules for promotional calls | Your Exotel account manager helps with this | – |
| Sarvam AI key | Telugu, Hindi and English speech | dashboard.sarvam.ai | `SARVAM_API_KEY` |
| OpenAI or Gemini key (optional) | Freer conversation. Without it the built-in sales script runs | platform.openai.com or aistudio.google.com | `AI_LLM_PROVIDER=openai` + `OPENAI_API_KEY`, or `gemini` + `GEMINI_API_KEY` |
| WhatsApp Cloud API number and four approved templates | Follow-ups, appointments, call summaries and site updates, offers | Meta Business Manager → WhatsApp Manager | `MESSAGING_PROVIDER=whatsapp`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_FOLLOWUP_TEMPLATE`, `WHATSAPP_APPOINTMENT_TEMPLATE`, `WHATSAPP_UPDATE_TEMPLATE`, `WHATSAPP_OFFER_TEMPLATE`, `WHATSAPP_VERIFY_TOKEN` |
| An email sending account (Resend or SendGrid) with your domain verified | Call summaries, site updates and offers by email | resend.com or sendgrid.com | `EMAIL_PROVIDER=resend` (or `sendgrid`), `EMAIL_API_KEY`, `EMAIL_FROM` (e.g. `The Cubik Spaces <updates@yourdomain.in>`), `EMAIL_REPLY_TO` (an inbox your team reads) |
| Facebook / Instagram Lead Ads (optional) | New leads arrive by themselves | Meta developer app with a Page access token | `META_VERIFY_TOKEN`, `META_PAGE_ACCESS_TOKEN`, `META_APP_SECRET` |
| A public https address for the server | Exotel, Meta and your website must reach it | The AWS setup in README section 7, or a tunnel while testing | `PUBLIC_URL` |
| A webhook secret | Only Exotel, Meta and your website can post to the server | Make up a long random text | `CALLING_WEBHOOK_SECRET` |

These accounts cost money and have their own terms; sign up for them yourself.

WhatsApp templates to create (one per language you want, names go in .env):

- Follow-up: "Hi {{1}}, this is The Cubik Spaces about your home interiors enquiry. {{2}} Reply STOP to stop messages."
- Appointment: "Hi {{1}}, your design consultation with The Cubik Spaces is booked for {{2}}. Our designer will call you to confirm the place. Reply STOP to stop messages."
- Update (category **Utility**, used for call summaries and site updates): "Hi {{1}}, an update from The Cubik Spaces: {{2}} Reply STOP to stop messages."
- Offer (category **Marketing**): "Hi {{1}}, {{2}} – The Cubik Spaces. Reply STOP to stop offers."

### AI call from Sales Agents

Sales Agents, "AI call to customer": enter the name and an Indian mobile number and choose the language.
"Start test call" lets you play the customer in the browser. "Call now" makes a real call and is shown
only when the accounts and keys above are in place and test mode is off. The usual checks (agreement,
calling hours, Do Not Call) run on the server before every real call. The booked visit is saved with the
lead in AI Calling Leads, with the place: the customer's home or your office.

### Automatic first message (Sales Agents)

Off until every step below is done. Needs only these, not the other templates.

1. At developers.facebook.com create a business app and add WhatsApp. Meta gives a test number that
   can message a few numbers you list; use it for the first try.
2. For real customers add a phone number that is **not** in use on WhatsApp. A number in the WhatsApp
   Business app has to be deleted there first, and its chats are lost, so use a separate number.
   Add a payment method: Meta charges per message.
3. In WhatsApp Manager create a template, language **English**, category Utility (Meta may decide it
   is Marketing), with exactly this text:

   ```
   Hello {{1}},

   Thank you for contacting The Cubik Spaces. We have noted your details:

   Home: {{2}}
   Work needed: {{3}}
   Budget: {{4}}

   Is this correct? To reply, share your floor plan or stop these messages, please WhatsApp us on {{5}}.

   The Cubik Spaces
   ```

   {{5}} is the phone in Pricing → Company. If you change the words, change `server/calling/firstMessage.ts` too.
4. In Business Settings make a system user token (not the temporary one) with
   `whatsapp_business_messaging`. Put these in `server/.env` on your computer, never in chat or Git:
   `MESSAGING_PROVIDER=whatsapp`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
   `WHATSAPP_LEAD_TEMPLATE` (the template's name). Set `WHATSAPP_API_VERSION` to the version Meta shows.
5. Restart the app, turn test mode off in AI Calling Setup, then turn on the switch in Sales Agents.

Replies to the sending number reach the app only through the webhook below, which needs a public
address. That is why the message asks customers to answer on your own number.

WhatsApp does not allow line breaks inside {{2}}, so the app joins lines with " · ".
Meta charges marketing messages more than utility ones, and may limit how many marketing
messages one person gets.

Every email ends with a way to stop. When `PUBLIC_URL` is set it is a one-click unsubscribe
link (`/api/hooks/unsubscribe`); without it the email says "reply with STOP", so someone has
to read the `EMAIL_REPLY_TO` inbox and tick "Opted out" by hand. Live offer emails are
blocked until `PUBLIC_URL` is set.

## 4. The Exotel call flow

In Exotel → App Bazaar, create one flow and put its app id in `EXOTEL_FLOW_APP_ID`:

1. **Voicebot** applet, URL: `wss://YOUR-SERVER/voice/exotel?secret=YOUR_SECRET`
   (sample rate 8 kHz). The AI talks to the customer here.
2. **Passthru** applet, URL: `https://YOUR-SERVER/api/hooks/exotel/route?secret=YOUR_SECRET`.
   The server answers "connect" when the customer asked for a person, otherwise "hang up".
3. On "connect": a **Connect** applet that rings your sales team numbers (the same people
   as in AI Calling Setup → Sales team). On "hang up": a **Hangup** applet.

For incoming calls, attach the same flow to your ExoPhone. A new caller becomes a lead
named "Caller" with source "Inbound call".

Status updates (answered, missed, recording) come to
`https://YOUR-SERVER/api/hooks/exotel/status`; the app sets this on every call it places.

## 5. Leads from your website, Facebook and Instagram

- **Website form or Zapier:** POST JSON to `https://YOUR-SERVER/api/hooks/leads?secret=YOUR_SECRET`
  with `name`, `phone`, and optionally `email`, `location`, `bhk`, `message`, `language`
  (`en`/`te`/`hi`), `source` (`website`, `facebook`, `instagram`, `whatsapp`, `manual`,
  `import`), `consentCall`, `consentWhatsapp`, `consentEmail` and `consentOffers` (true only
  when the form had that consent tick box and the customer ticked it), and `consentText`: the
  exact consent sentence shown next to the tick boxes. It is saved in the lead's consent
  history as proof of what they agreed to. The same phone number twice is merged into one lead.
- **Meta Lead Ads:** in your Meta app, subscribe the Page to `leadgen` with callback
  `https://YOUR-SERVER/api/hooks/meta` and your `META_VERIFY_TOKEN`. Consent is taken only
  from consent questions on the form.
- **WhatsApp replies:** set the WhatsApp webhook to `https://YOUR-SERVER/api/hooks/whatsapp`.
  A reply of STOP marks the lead as opted out (no more calls, messages, emails or offers);
  any other reply asks your team to call back.

## 6. Going live

1. Fill the accounts above and restart the server.
2. AI Calling Setup → check every line in "What is set up" is green.
3. Make one call to your own mobile first: add yourself as a lead with consent, Follow up →
   **Call now**.
4. Switch **Test mode** off and save. Turn on **Call new leads automatically** (first call to
   new leads who agreed to calls) and **Automatic follow-up calls** (callbacks, retries, warm and
   cold follow-ups) only when you are happy with the calls. Each switch works on its own.

## 7. Rules the app follows on every call and message

- Calls only with recorded consent, never to numbers marked DND or opted out, and never
  again to someone who said not interested or asked to stop.
- Calls only on your calling days and hours (the app refuses hours before 9 AM or after 9 PM),
  at most the set number of calls per day, and stops after the set number of unanswered calls.
- The AI says it is an AI assistant from The Cubik Spaces at the start of every call, asks
  before recording, and keeps no transcript or recording when the customer says no.
- It never promises a final price. It says the starting price (₹1,450 per sq.ft) only after
  you switch on **Say the starting price on calls** in the knowledge base. Until then it says
  the designer shares pricing after understanding the requirements. Turn it on once the
  partners have confirmed what the price includes, GST and how long it is valid.
- At most **AI calls at the same time** live calls run together (default 2), and a customer
  who is already on a call is never dialled again.
- Every consent and every opt-out is saved in the lead's **consent history** (Leads → history
  button): the words they agreed to, where (website form, Facebook / Instagram form, AI call,
  team, WhatsApp STOP, email link), when and who recorded it. When a customer asks the office
  to stop, use **Customer asked to stop** in the same window.
- Recordings are deleted after the number of days set in AI Calling Setup; summaries stay.
- Messages go only to customers who agreed to that channel (WhatsApp or email). Offers go
  only to customers who also said yes to offers, never to anyone who said not interested or
  opted out, and at most once every few days per customer (AI Calling Setup). On a call the
  AI asks about offers separately, after asking about WhatsApp updates.
- Every WhatsApp message says "Reply STOP"; every email has an unsubscribe line.
- HOT leads get a person's call-back straight away; WARM and COLD get the AI follow-up after
  the set number of days.

## 8. Troubleshooting

- **"AI calling needs the server"**: you are on the demo. Start with `npm run dev:all`.
- **"Call now" missing:** test mode is on, or a part of "What is set up" is not green.
- **The call is blocked:** the Follow-up window lists why (no consent, DND, outside hours…).
- **Site update saved but "Not sent (checks)":** the client has not agreed to that channel,
  has no email saved, or opted out. Tick the consent in the Follow-up window if they agreed.
- **Offer leaves many customers out:** the send window lists the reasons; most often they
  have not agreed to offers.
- **Webhooks return 401:** the `secret` in the URL is not the same as `CALLING_WEBHOOK_SECRET`.

## 9. Your AI Voice Calling guide (PDF) and the app

The guide's plan is built into the app as follows.

| Guide | In the app |
|---|---|
| Reuse the existing Lead model | The `leads` table is the CRM; every call is a `call_logs` row linked to the lead (status, provider call id, duration, transcript, summary, recording link, language, outcome) |
| Automatic call for an eligible new lead | **Call new leads automatically**: a new lead with call consent gets its first call in calling hours, also when consent is added later by the team |
| Queue, retries, concurrency, duplicates | The follow-up engine (every minute) with: at most N calls at once, retry after N hours up to N unanswered calls, at most N calls per lead per day, never a second call while one is going on |
| Consent, DND, opt-out, calling hours before every attempt | `canContact` checks run before every call and message; calls only 9 AM to 9 PM at the most |
| Consent evidence (wording, time, source, purpose) | Consent history (`consent_records` table) |
| Exotel call + status webhook | `server/calling/dialer.ts`, `/api/hooks/exotel/status` |
| WebSocket audio bridge with interruptions and silence | `/voice/exotel` (`server/calling/exotelStream.ts`): barge-in, end-of-speech by silence, hang-up |
| Telugu, Hindi, English and switching | Sarvam speech; the AI follows the customer's language |
| AI receptionist rules | Says it is an AI first, asks before recording, one question at a time, no invented prices, offers or dates, opt-out ends the call, hands over to a person when asked or unsure |
| Visit requested vs confirmed | The AI only books a slot the booking check confirms free; leads who wanted a visit without a booked time show as **Visit requests** on the dashboard |
| Dashboard | Calls dashboard → **Live calling today** (due now, on a call, completed, not answered, stopped by checks, visit requests) |
| Settings | AI Calling Setup: hours, days, calls at the same time, retries, language and knowledge base, sales team to hand over to |

Different from the guide, on purpose:

- **No Redis / BullMQ.** The queue lives in the database, so you host one server and one
  database, nothing more. The engine never calls a lead twice: it clears the lead's next call
  before dialling, and a call that failed after Exotel may have taken it is not retried by itself.
- **Variable names.** `server/.env` also accepts the guide's names: `EXOTEL_SID`,
  `EXOTEL_API_BASE_URL`, `SPEECH_API_KEY` (Sarvam), `LLM_API_KEY` (OpenAI, with
  `AI_LLM_PROVIDER=openai`) and `PUBLIC_API_URL`. `REDIS_URL` and `INTERNAL_API_SECRET`
  are not needed; `CALLING_WEBHOOK_SECRET` protects the webhooks.
- **Endpoints.** The guide's `/api/ai-calls` routes are `/api/leads/:id/call`, `/api/calls/:id`,
  `/api/calls?leadId=…`, `/api/hooks/exotel/status`, `/voice/exotel` and `/api/leads/:id/opt-out`.

Still to do by you before real calls (the app cannot do these):

1. Exotel business account with KYC, an ExoPhone, and Voicebot (AgentStream) switched on.
2. DLT / telemarketer registration and the right calling route, as Exotel advises.
3. A check with a telecom or legal advisor on TRAI / TCCCPR rules for your exact calls.
4. Sarvam AI key; optionally an OpenAI or Gemini key.
5. The consent sentence on your website and lead forms, sent as `consentText`.
6. The partners confirm the starting price and its inclusions, then switch it on.
7. A small pilot with your own team's numbers first, in calling hours, then a few customers.

