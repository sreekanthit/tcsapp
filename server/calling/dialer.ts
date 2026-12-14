/**
 * Places LIVE phone calls and handles what Exotel reports back.
 * Only used when Test mode is OFF and Exotel + Sarvam are set up.
 */
import type { Lead } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { providerStatus } from './env.js';
import { activeLiveCalls, canContact } from './compliance.js';
import { planAfterNoAnswer } from './followUp.js';
import { mapExotelStatus, placeExotelCall } from './providers/telephony.js';
import { CallSession } from './session.js';
import { getSettings } from './util.js';
import { HttpError } from '../middleware/errors.js';

export async function startLiveCall(lead: Lead, triggeredBy: string) {
  const settings = await getSettings();
  if (settings.testMode) throw new HttpError(400, 'Test mode is on. Turn it off in AI Calling Setup to place real calls.');
  if (!providerStatus().liveCallsReady) throw new HttpError(400, 'Live calls are not set up yet. See AI Calling Setup for what is missing.');
  const busy = await activeLiveCalls();
  if (busy >= settings.maxConcurrentCalls) throw new HttpError(409, `${busy} AI calls are already going on (the limit is ${settings.maxConcurrentCalls}). Try again in a minute.`);
  const decision = await canContact(lead, 'voice', settings);
  if (!decision.allowed) {
    const log = await prisma.callLog.create({ data: { leadId: lead.id, direction: 'outbound', channel: 'voice', mode: 'live', provider: 'exotel', status: 'blocked', outcome: 'blocked', blockedReason: decision.reason, triggeredBy } });
    return { log, decision };
  }
  const log = await prisma.callLog.create({ data: { leadId: lead.id, direction: 'outbound', channel: 'voice', mode: 'live', provider: 'exotel', status: 'queued', triggeredBy } });
  try {
    const placed = await placeExotelCall(lead.phone, log.id);
    const updated = await prisma.callLog.update({ where: { id: log.id }, data: { providerCallId: placed.providerCallId, status: mapExotelStatus(placed.status) } });
    await prisma.lead.update({ where: { id: lead.id }, data: { lastContactedAt: new Date() } });
    return { log: updated, decision };
  } catch (e) {
    const updated = await prisma.callLog.update({ where: { id: log.id }, data: { status: 'failed', outcome: 'blocked', blockedReason: (e as Error).message.slice(0, 300) } });
    return { log: updated, decision, error: (e as Error).message };
  }
}

/** Exotel's StatusCallback: final status, duration and recording link. */
export async function handleExotelStatus(p: { callId?: string; callSid?: string; status?: string; duration?: string; recordingUrl?: string }) {
  const log = p.callId
    ? await prisma.callLog.findUnique({ where: { id: p.callId }, include: { lead: true } })
    : p.callSid
      ? await prisma.callLog.findFirst({ where: { providerCallId: p.callSid }, include: { lead: true } })
      : null;
  if (!log) return null;
  const status = mapExotelStatus(p.status ?? '');
  const duration = p.duration && /^\d+$/.test(p.duration) ? Number(p.duration) : undefined;
  const session = await CallSession.get(log.id);
  if (session) {
    return session.finish({ status: status === 'in_progress' ? 'completed' : status, durationSec: duration, recordingUrl: p.recordingUrl ?? null, endedBy: 'Call ended.' });
  }
  if (['no_answer', 'busy', 'failed'].includes(status) && log.status !== 'completed') {
    const settings = await getSettings();
    const next = planAfterNoAnswer(log.lead, settings);
    await prisma.lead.update({ where: { id: log.leadId }, data: { unansweredCalls: next.unansweredCalls, totalCalls: { increment: 1 }, nextFollowUpAt: next.nextFollowUpAt, followUpReason: next.followUpReason, nextAction: next.nextAction } });
    return prisma.callLog.update({ where: { id: log.id }, data: { status, outcome: 'no_answer', endedAt: new Date(), summary: status === 'busy' ? 'Line was busy.' : status === 'failed' ? 'Call could not be connected.' : 'Call not answered.', nextAction: next.nextAction } });
  }
  return prisma.callLog.update({
    where: { id: log.id },
    data: {
      status: log.status === 'completed' ? log.status : status,
      durationSec: duration ?? log.durationSec,
      recordingUrl: log.recordingConsent === false ? null : p.recordingUrl ?? log.recordingUrl,
    },
  });
}
