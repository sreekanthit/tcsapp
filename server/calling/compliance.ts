/**
 * Checks that run before ANY call or message. If one fails, nothing is dialled
 * or sent, and the reason is saved on the call log so the team can see it.
 *
 *  - The customer opted out or said "don't call"         → never contact again
 *  - No recorded consent for calls / WhatsApp            → blocked
 *  - Number is on the Do Not Disturb (NCPR) list         → blocked
 *  - Outside calling hours or days (India time)          → blocked (can be scheduled)
 *  - Too many calls today, or too many unanswered calls  → blocked
 *  - A live call to this customer is already going on    → blocked (no double calls)
 *
 * Test-mode calls in the browser still run these checks (so you can see what
 * would happen), but the person testing can choose to continue as a practice call.
 */
import type { Lead } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { indiaClock, indiaDay, indiaDate, type Settings } from './util.js';

export interface Check {
  id: 'optout' | 'consent' | 'dnd' | 'hours' | 'days' | 'daily_limit' | 'unanswered' | 'phone' | 'email' | 'offers' | 'offer_gap' | 'declined' | 'active_call';
  ok: boolean;
  message: string;
}

export interface ContactDecision {
  allowed: boolean;
  checks: Check[];
  /** First failed check, in plain words. */
  reason?: string;
  /** When the next allowed calling time starts (if blocked only by hours or days). */
  nextWindow?: Date;
}

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function canContact(lead: Lead, channel: 'voice' | 'whatsapp' | 'sms' | 'email', settings: Settings, now = new Date(), opts: { purpose?: 'offer' } = {}): Promise<ContactDecision> {
  const checks: Check[] = [];
  const add = (id: Check['id'], ok: boolean, message: string) => checks.push({ id, ok, message });

  if (channel === 'email') add('email', !!lead.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email), lead.email ? 'Has an email address' : 'No email address');
  else add('phone', /^\+91[6-9]\d{9}$/.test(lead.phone), 'Valid Indian mobile number');
  add('optout', !lead.optedOut && lead.status !== 'DoNotCall', lead.optedOut ? 'Customer asked not to be contacted' : 'Customer has not opted out');
  if (channel === 'voice') add('consent', lead.consentCall, lead.consentCall ? 'Customer agreed to calls' : 'No recorded consent for calls');
  else if (channel === 'email') add('consent', lead.consentEmail, lead.consentEmail ? 'Customer agreed to email' : 'No recorded consent for email');
  else add('consent', lead.consentWhatsapp, lead.consentWhatsapp ? 'Customer agreed to WhatsApp/SMS' : 'No recorded consent for messages');
  // The national Do Not Disturb list covers calls and SMS / WhatsApp, not email.
  if (channel !== 'email') add('dnd', !lead.dnd, lead.dnd ? 'Number is on the Do Not Disturb list' : 'Not marked as Do Not Disturb');
  if (opts.purpose === 'offer') {
    add('offers', lead.consentOffers, lead.consentOffers ? 'Customer agreed to receive offers' : 'Customer has not agreed to receive offers');
    add('declined', lead.status !== 'NotInterested', lead.status === 'NotInterested' ? 'Customer said not interested' : 'Customer has not declined');
    const gapOk = !lead.lastOfferAt || now.getTime() - lead.lastOfferAt.getTime() >= settings.offerMinGapDays * 86400_000;
    add('offer_gap', gapOk, gapOk ? `No offer in the last ${settings.offerMinGapDays} days` : `Already got an offer in the last ${settings.offerMinGapDays} days`);
  }

  let nextWindow: Date | undefined;
  if (channel === 'voice') {
    const { hour, weekday } = indiaClock(now);
    const dayOk = settings.callDays.includes(weekday);
    const hourOk = hour >= settings.callStartHour && hour < settings.callEndHour;
    add('days', dayOk, dayOk ? `${DAY[weekday]} is a calling day` : `No calls on ${DAY[weekday]}`);
    add('hours', hourOk, hourOk ? 'Within calling hours' : `Calls only between ${settings.callStartHour}:00 and ${settings.callEndHour}:00`);
    if (!dayOk || !hourOk) nextWindow = nextCallingWindow(settings, now);

    const since = indiaDate(indiaDay(now), 0);
    const today = await prisma.callLog.count({ where: { leadId: lead.id, channel: 'voice', mode: 'live', createdAt: { gte: since }, status: { not: 'blocked' } } });
    add('daily_limit', today < settings.maxCallsPerLeadPerDay, `${today} of ${settings.maxCallsPerLeadPerDay} calls used today`);
    add('unanswered', lead.unansweredCalls < settings.maxUnansweredCalls, `${lead.unansweredCalls} of ${settings.maxUnansweredCalls} unanswered calls`);
    const active = await activeLiveCalls(lead.id, now);
    add('active_call', active === 0, active ? 'A call to this customer is already going on' : 'No call to this customer is going on');
  }

  const failed = checks.find((c) => !c.ok);
  return { allowed: !failed, checks, reason: failed?.message, nextWindow };
}

/** The next moment calls are allowed (start of the calling hours on a calling day). */
export function nextCallingWindow(settings: Settings, now = new Date()): Date {
  for (let i = 0; i < 9; i++) {
    const d = new Date(now.getTime() + i * 86400_000);
    const day = indiaDay(d);
    const start = indiaDate(day, settings.callStartHour);
    const end = indiaDate(day, settings.callEndHour);
    const wd = indiaClock(start).weekday;
    if (!settings.callDays.includes(wd)) continue;
    if (now < start) return start;
    if (now < end) return now;
  }
  return new Date(now.getTime() + 86400_000);
}

/**
 * Live calls that are being placed, ringing or talking right now (optionally for one lead).
 * A call stuck in one of these states for over 30 minutes is not counted, so one lost
 * status update from Exotel cannot block calling for ever.
 */
export function activeLiveCalls(leadId?: string, now = new Date()) {
  return prisma.callLog.count({
    where: { ...(leadId ? { leadId } : {}), channel: 'voice', mode: 'live', status: { in: ['queued', 'ringing', 'in_progress'] }, createdAt: { gte: new Date(now.getTime() - 30 * 60_000) } },
  });
}
