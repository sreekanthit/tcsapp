# Billing & Invoices: payment schedule, invoices, payment reminders, client agreement

Added 14 Dec 2026. Sidebar → **Sales → Billing & Invoices**. Needs the Node server (it does
not run in the offline demo).

## How it works

1. **New order** when a client confirms. Pick the client and (optionally) their quotation:
   the total comes from the quotation and the payment schedule fills in with your usual
   50% advance / 40% before dispatch / 10% after installation. Change the steps, amounts and
   due dates as you agreed with the client. The steps must add up to the total.
2. **Record a payment** (tab *Payments & invoices*): amount, date received, mode (UPI, bank,
   cash, cheque, card), UTR or cheque number. Saving it **raises an invoice** with its own
   number (TCS-INV-2026-0001) that shows:
   - the amount received and the date,
   - the total contract value, what was received before, the total received to date,
   - the **pending balance**,
   - the payment schedule with what is paid, part paid and pending.

   Example: total ₹15,00,000, payment ₹5,00,000 on 14 Dec → the invoice shows ₹5,00,000
   received on 14 Dec 2026 and a pending balance of ₹10,00,000.

   Tick WhatsApp and/or Email to send it to the client at once (English, Telugu or Hindi).
   The message carries the amount, date, invoice number, total, received and pending; when
   `PUBLIC_URL` is set it also carries a link to the invoice page. **Open / print** shows
   the invoice; press Ctrl+P → *Save as PDF* to keep a PDF.
3. **Payment reminders** (tab *Schedule & reminders*, and the box on top of the Billing page):
   - one reminder a few days before a due date (default 3),
   - then, while it is unpaid, one every few days (default 3) up to a limit (default 3).
   The amounts count money already received against the steps from the top, so a part
   payment reminds only for what is left. Every reminder says "if you have already paid,
   please ignore this". **Remind** sends one now; **Send due reminders now** sends all that
   are due today. Automatic reminders go only when test mode is off, in calling hours.
   Turn them off for one order with the switch, or for all on the AI Calling Setup page.
4. **Agreement** (tab *Agreement*): **Make agreement draft** fills in the parties, site,
   scope (quotation number, rooms), contract value in figures and words, payment schedule,
   timeline, materials (BWP 303 plywood…), client responsibilities, changes, warranty,
   cancellation and disputes from the order and the knowledge base on AI Calling Setup.
   Parts the app cannot know are marked **[Fill in …]** in red. Edit every part, then
   **Open / print** or **Share with client** (WhatsApp / email message that the draft is
   ready to read). You and the client sign it yourselves, on paper or by e-sign; then press
   **Mark as signed** to record the date. The app never signs for anyone.

   It is a starting template, not legal advice: have a lawyer read it once, then reuse it.

## Rules the messages follow

- **Test mode** (AI Calling Setup): nothing is sent; every message is saved on the client's
  history and shows as "saved only".
- A message goes on a channel only if the client agreed to it: tick **WhatsApp** / **Email**
  at the top of the order (the client's email address can be added there). A client who
  sent STOP or used the email link gets nothing.
- WhatsApp needs an approved **utility** template. Create it in WhatsApp Manager and put its
  name in `server/.env`:

  ```
  WHATSAPP_BILLING_TEMPLATE="cubik_billing"
  ```
  Template body: `Hi {{1}}, from The Cubik Spaces about your interiors payment: {{2}}`
  (without it, the update template `WHATSAPP_UPDATE_TEMPLATE` is used).
- Email uses the same `EMAIL_PROVIDER`, `EMAIL_API_KEY` and `EMAIL_FROM` as the other messages.
- Links to invoices and agreements are signed (only the exact link opens the page). They
  need `PUBLIC_URL` (your https address) to go in messages.

## Good to know

- Invoice numbers run per year: TCS-INV-2026-0001, 0002…; orders TCS-ORD-…, agreements TCS-AGR-….
- The invoice says amounts include GST (switch it off per order if the total is before GST).
  It is a payment receipt against the contract value; ask your accountant if you also need
  a GST tax invoice format for each payment.
- An order with payments cannot be deleted (set it to Cancelled), and only the latest payment
  of an order can be deleted (admin), so every invoice stays correct.
- Changing a due date restarts the reminders for that step.

## API (all need sign-in)

```
GET/POST    /api/billing/orders                    list (with totals) / create
GET/PATCH   /api/billing/orders/:id                one order / change it (incl. schedule)
DELETE      /api/billing/orders/:id                admin, only without payments
PATCH       /api/billing/orders/:id/consent        { whatsapp?, email?, emailAddress? }
POST        /api/billing/orders/:id/payments       { amount, receivedAt, method, reference?, note?, send: ['whatsapp','email'] }
POST        /api/billing/payments/:id/send         { channels }
DELETE      /api/billing/payments/:id              admin, latest payment only
GET         /api/billing/reminders                 reminders due today
POST        /api/billing/reminders/send            send them now
POST        /api/billing/instalments/:id/remind    { channels? }
POST        /api/billing/orders/:id/agreement      make the draft
PATCH       /api/billing/agreements/:id            { sections: [{ title, body }] }
POST        /api/billing/agreements/:id/share      { channels, language? }
POST        /api/billing/agreements/:id/signed     { signedOn, note? }
POST        /api/billing/agreements/:id/cancel
GET         /api/hooks/invoice/:id?t=…             printable invoice (signed link, no sign-in)
GET         /api/hooks/agreement/:id?t=…           printable agreement (signed link, no sign-in)
```
