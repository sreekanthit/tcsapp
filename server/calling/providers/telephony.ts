/**
 * Phone calls through Exotel (an Indian cloud telephony provider).
 *
 * How a live AI call works:
 *  1. This server asks Exotel to call the customer and connect them to your
 *     Exotel call flow (EXOTEL_FLOW_APP_ID).
 *  2. That flow starts with a VOICEBOT applet pointing at
 *        wss://YOUR-SERVER/voice/exotel?secret=CALLING_WEBHOOK_SECRET
 *     Exotel streams the caller's audio here and plays back what the AI says.
 *  3. After the voicebot, a PASSTHRU applet calls
 *        https://YOUR-SERVER/api/hooks/exotel/route?secret=…
 *     It answers 200 when the customer should be handed to a person (then a
 *     CONNECT applet rings your sales team) and 302 otherwise (then Hangup).
 *  4. Exotel reports the final call status to /api/hooks/exotel/status.
 *
 * See docs/AI-CALLING.md for the step-by-step Exotel setup.
 */
import { callingEnv } from '../env.js';

export interface PlacedCall {
  provider: 'exotel';
  providerCallId: string;
  status: string;
}

export async function placeExotelCall(phone: string, callLogId: string): Promise<PlacedCall> {
  const e = callingEnv.exotel;
  if (!e.accountSid || !e.apiKey || !e.apiToken || !e.callerId || !e.flowAppId) throw new Error('Exotel is not set up. Fill the EXOTEL_* values in server/.env.');
  if (!callingEnv.publicUrl.startsWith('https://')) throw new Error('PUBLIC_URL must be the https address of this server for live calls.');
  const statusUrl = `${callingEnv.publicUrl}/api/hooks/exotel/status?secret=${encodeURIComponent(callingEnv.webhookSecret)}&callId=${encodeURIComponent(callLogId)}`;
  const body = new URLSearchParams({
    From: phone,
    CallerId: e.callerId,
    Url: `http://my.exotel.com/${e.accountSid}/exoml/start_voice/${e.flowAppId}`,
    StatusCallback: statusUrl,
    CustomField: callLogId,
    TimeLimit: '900',
    TimeOut: '40',
  });
  const res = await fetch(`https://${e.subdomain}/v1/Accounts/${encodeURIComponent(e.accountSid)}/Calls/connect.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${e.apiKey}:${e.apiToken}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Exotel refused the call (${res.status}): ${text.slice(0, 300)}`);
  let sid = '';
  let status = 'queued';
  try {
    const json = JSON.parse(text) as { Call?: { Sid?: string; Status?: string } };
    sid = json.Call?.Sid ?? '';
    status = json.Call?.Status ?? 'queued';
  } catch {
    sid = /<Sid>([^<]+)<\/Sid>/.exec(text)?.[1] ?? '';
  }
  if (!sid) throw new Error('Exotel did not return a call id.');
  return { provider: 'exotel', providerCallId: sid, status };
}

/** Exotel status words → our status words. */
export function mapExotelStatus(s: string): string {
  const v = s.toLowerCase();
  if (v === 'completed') return 'completed';
  if (v === 'no-answer' || v === 'no_answer') return 'no_answer';
  if (v === 'busy') return 'busy';
  if (v === 'failed' || v === 'canceled' || v === 'cancelled') return 'failed';
  if (v === 'in-progress' || v === 'in_progress') return 'in_progress';
  if (v === 'ringing') return 'ringing';
  return 'queued';
}
