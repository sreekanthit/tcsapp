/**
 * Follow-up rules and the background follow-up engine.
 *
 * After every call the lead gets ONE next step (nextFollowUpAt + followUpReason):
 *
 *   callback             customer asked to be called at a time       → AI calls then
 *   no_answer_retry      call not answered                           → AI retries after N hours, up to the max
 *   after_consultation   consultation booked                         → AI calls N days after it
 *   warm                 WARM lead                                    → AI calls after N days
 *   cold                 COLD lead                                    → AI calls after N days
 *   new_lead             new lead, "call new leads automatically" on → AI calls in calling hours
 *   human_callback       wanted a person / nobody was free           → shown to the sales team (no AI call)
 *   hot_human            HOT lead                                    → shown to the sales team (no AI call)
 *
 * Never: customers who opted out, said not interested, are on DND, or have no
 * consent. The engine only dials when Test mode is OFF. "Call new leads
 * automatically" lets it make first calls to new leads; "Automatic follow-up
 * calls" lets it make all the other AI follow-ups. Every call passes the
 * compliance checks, and at most "calls at the same time" live calls run at once.
 */
import type { Lead } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { addDays, addHours, getSettings, type Settings } from './util.js';
import { activeLiveCalls, canContact, nextCallingWindow } from './compliance.js';

export const AI_FOLLOW_UPS = ['callback', 'no_answer_retry', 'after_consultation', 'warm', 'cold', 'new_lead'];

export const FOLLOW_UP_LABEL: Record<string, string> = {
  callback: 'Customer asked for a callback',
  no_answer_retry: 'Try again (last call not answered)',
  after_consultation: 'Follow up after the consultation',
  warm: 'Warm lead follow-up',
  cold: 'Cold lead follow-up',
  new_lead: 'New lead – first call',
  human_callback: 'Sales executive to call back',
  hot_human: 'Hot lead – sales executive to call',
};

export interface NextStep {
  nextFollowUpAt: Date | null;
  followUpReason: string | null;
}

/** The next step after a call that the customer answered. */
export function planAfterCall(
  outcome: string,
  score: string,
  settings: Settings,
  info: { callbackAt?: string; appointmentAt?: string; consentCall: boolean; now?: Date },
): NextStep {
  const now = info.now ?? new Date();
  const at = (d: Date) => nextCallingWindow(settings, d);
  if (outcome === 'opted_out' || outcome === 'not_interested') return { nextFollowUpAt: null, followUpReason: null };
  if (outcome === 'handover') return { nextFollowUpAt: info.callbackAt ? new Date(info.callbackAt) : now, followUpReason: 'human_callback' };
  if (outcome === 'callback' && info.callbackAt) return { nextFollowUpAt: new Date(info.callbackAt), followUpReason: 'callback' };
  if (info.appointmentAt) return { nextFollowUpAt: at(addDays(new Date(info.appointmentAt), settings.afterConsultationDays)), followUpReason: 'after_consultation' };
  if (score === 'HOT') return { nextFollowUpAt: now, followUpReason: 'hot_human' };
  // Without consent the team can still follow up by hand, but the AI will not call.
  const reason = score === 'WARM' ? 'warm' : 'cold';
  const days = score === 'WARM' ? settings.warmFollowUpDays : settings.coldFollowUpDays;
  return { nextFollowUpAt: at(addDays(now, days)), followUpReason: info.consentCall ? reason : 'human_callback' };
}

/** The next step after an unanswered / busy / failed call. */
export function planAfterNoAnswer(lead: Lead, settings: Settings, now = new Date()): NextStep & { unansweredCalls: number; nextAction: string } {
  const unanswered = lead.unansweredCalls + 1;
  if (unanswered >= settings.maxUnansweredCalls) {
    return {
      unansweredCalls: unanswered,
      nextFollowUpAt: null,
      followUpReason: null,
      nextAction: `No more automatic calls: ${unanswered} calls not answered. Send a WhatsApp message if they agreed to messages, or call by hand.`,
    };
  }
  return {
    unansweredCalls: unanswered,
    nextFollowUpAt: nextCallingWindow(settings, addHours(now, settings.retryAfterHours)),
    followUpReason: 'no_answer_retry',
    nextAction: `Call again (${unanswered} of ${settings.maxUnansweredCalls} calls not answered).`,
  };
}

/* ------------------------------------------------------------------ */
/* Background engine                                                   */
/* ------------------------------------------------------------------ */

/** Which automatic calls are switched on: first calls to new leads, the other follow-ups, or both. */
export function autoReasons(settings: Settings) {
  return AI_FOLLOW_UPS.filter((r) => (r === 'new_lead' ? settings.autoCallNewLeads : settings.autoFollowUps));
}

let timer: NodeJS.Timeout | null = null;
let running = false;
let lastCleanup = 0;

/** Starts the engine (every minute). Safe to call once at server start. */
export function startFollowUpEngine(dial: (lead: Lead, triggeredBy: string) => Promise<unknown>) {
  if (timer) return;
  timer = setInterval(() => void tick(dial), 60_000);
  timer.unref();
  setTimeout(() => void tick(dial), 5_000).unref();
}

async function tick(dial: (lead: Lead, triggeredBy: string) => Promise<unknown>) {
  if (running) return;
  running = true;
  try {
    const settings = await getSettings();
    if (Date.now() - lastCleanup > 6 * 3600_000) {
      lastCleanup = Date.now();
      await cleanupOldRecordings(settings);
    }
    const reasons = autoReasons(settings);
    if (settings.testMode || !reasons.length) return;
    // Concurrency: only start as many calls as there are free lines.
    const free = Math.max(0, settings.maxConcurrentCalls - (await activeLiveCalls()));
    if (!free) return;
    const due = await prisma.lead.findMany({
      where: { nextFollowUpAt: { lte: new Date() }, followUpReason: { in: reasons }, optedOut: false, dnd: false, consentCall: true, status: { notIn: ['DoNotCall', 'NotInterested', 'Converted'] } },
      orderBy: { nextFollowUpAt: 'asc' },
      take: Math.min(5, free),
    });
    for (const lead of due) {
      const decision = await canContact(lead, 'voice', settings);
      if (!decision.allowed) {
        if (decision.nextWindow) await prisma.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: decision.nextWindow } });
        else await prisma.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: null, nextAction: `Automatic call stopped: ${decision.reason}.` } });
        continue;
      }
      // Clear first so a slow or failed call is never dialled twice by the next tick.
      await prisma.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: null } });
      try {
        await dial(lead, 'auto');
      } catch (e) {
        console.warn('[calling] automatic follow-up call failed:', (e as Error).message);
        await prisma.lead.update({ where: { id: lead.id }, data: { nextAction: `Automatic call failed: ${(e as Error).message.slice(0, 160)}` } });
      }
    }
  } catch (e) {
    console.warn('[calling] follow-up engine:', (e as Error).message);
  } finally {
    running = false;
  }
}

/** Removes recordings and word-for-word transcripts older than the retention period. Summaries stay. */
export async function cleanupOldRecordings(settings: Settings) {
  if (!settings.retentionDays || settings.retentionDays < 1) return 0;
  const before = addDays(new Date(), -settings.retentionDays);
  const r = await prisma.callLog.updateMany({
    where: { createdAt: { lt: before }, OR: [{ recordingUrl: { not: null } }, { NOT: { transcript: { equals: [] } } }] },
    data: { recordingUrl: null, transcript: [] },
  });
  return r.count;
}
