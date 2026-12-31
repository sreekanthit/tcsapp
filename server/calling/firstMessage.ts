/**
 * The first WhatsApp message to a new enquiry, sent by the Lead Agent when automatic sending is on.
 *
 * WhatsApp only lets a business write first with an approved template, so this text is fixed: the
 * same words must be approved in WhatsApp Manager (language English, name in WHATSAPP_LEAD_TEMPLATE).
 * The customer is asked to answer on the firm's own number, because replies to the sending number
 * reach this app only when the WhatsApp webhook is set up.
 */
import { waParam } from './providers/messaging.js';

export const FIRST_MESSAGE_TEMPLATE = `Hello {{1}},

Thank you for contacting The Cubik Spaces. We have noted your details:

Home: {{2}}
Work needed: {{3}}
Budget: {{4}}

Is this correct? To reply, share your floor plan or stop these messages, please WhatsApp us on {{5}}.

The Cubik Spaces`;

export interface FirstMessage {
  name: string;
  flatSize: string;
  requirement: string;
  budget: string;
  replyTo: string;
}

export function firstMessage(m: FirstMessage) {
  const params = [m.name, m.flatSize, m.requirement, m.budget, m.replyTo].map(waParam);
  return { params, text: FIRST_MESSAGE_TEMPLATE.replace(/\{\{(\d)\}\}/g, (_, i) => params[Number(i) - 1]) };
}
