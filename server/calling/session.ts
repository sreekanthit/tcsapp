/**
 * One call from start to end: runs the AI agent, saves the transcript after
 * every turn, and when the call ends saves everything to the customer:
 * the answers they gave, lead score, summary, sentiment, next action,
 * appointment, consent / opt-out and the next follow-up.
 *
 * Used by both the browser test console (typed or spoken turns) and live
 * phone calls (Exotel audio stream).
 */
import type { CallLog, Lead, Prisma } from '@prisma/client';
import { prisma } from '../services/prisma.js';
import { newState, opening, respond, summarize, type AgentContext, type AgentState, type Collected, type TurnResult } from './agent.js';
import { bookSlot } from './appointments.js';
import { planAfterCall } from './followUp.js';
import { sendLeadMessage } from './messages.js';
import { customerRecap } from './recap.js';
import { recordConsentChanges } from './consent.js';
import type { Lang } from './prompts.js';
import { scoreLead } from './scoring.js';
import { formatIndia, getSettings, indiaClock, type Settings } from './util.js';

export interface TranscriptEntry {
  role: 'ai' | 'customer' | 'system';
  text: string;
  at: string;
  lang?: string;
}

const open = new Map<string, CallSession>();

/** What the lead already told us, so the AI does not ask again. */
export function knownFromLead(l: Lead): Collected {
  const c: Collected = {};
  if (l.propertyType) c.propertyType = l.propertyType;
  if (l.isNewPurchase != null) c.isNewPurchase = l.isNewPurchase;
  if (l.sizeSqft) c.sizeSqft = l.sizeSqft;
  if (l.bhk) c.bhk = l.bhk;
  if (l.location) c.location = l.location;
  if (l.community) c.community = l.community;
  if (l.siteAvailable != null) c.siteAvailable = l.siteAvailable;
  if (l.startTimeline && l.startTimeline !== 'unknown') c.startTimeline = l.startTimeline;
  if (l.budgetRange) c.budgetRange = l.budgetRange;
  if (l.services.length) c.services = [...l.services];
  if (l.comparing != null) c.comparing = l.comparing;
  return c;
}

export class CallSession {
  private constructor(
    public readonly callId: string,
    public lead: Lead,
    public state: AgentState,
    public transcript: TranscriptEntry[],
    public settings: Settings,
    public readonly mode: 'test' | 'live',
    public startedAt: Date,
  ) {}

  /** Starts a new call log + AI session. */
  static async create(lead: Lead, opts: { mode: 'test' | 'live'; direction: 'outbound' | 'inbound'; language?: Lang | null; triggeredBy: string; provider: string; providerCallId?: string | null; note?: string; callId?: string }) {
    const settings = await getSettings();
    const language = opts.language ?? ((['en', 'te', 'hi'].includes(lead.language ?? '') ? lead.language : null) as Lang | null);
    const state = newState(opts.direction, language, knownFromLead(lead));
    const transcript: TranscriptEntry[] = [];
    if (opts.note) transcript.push({ role: 'system', text: opts.note, at: new Date().toISOString() });
    const data = { direction: opts.direction, channel: 'voice', mode: opts.mode, provider: opts.provider, providerCallId: opts.providerCallId ?? null, status: 'in_progress', language, startedAt: new Date(), triggeredBy: opts.triggeredBy, transcript: transcript as unknown as Prisma.InputJsonValue, extracted: { state } as unknown as Prisma.InputJsonValue };
    const log = opts.callId ? await prisma.callLog.update({ where: { id: opts.callId }, data }) : await prisma.callLog.create({ data: { ...data, leadId: lead.id } });
    const s = new CallSession(log.id, lead, state, transcript, settings, opts.mode, log.startedAt ?? new Date());
    open.set(log.id, s);
    return s;
  }

  /** The session for a call that is still going (rebuilt from the database after a restart). */
  static async get(callId: string): Promise<CallSession | null> {
    const mem = open.get(callId);
    if (mem) return mem;
    const log = await prisma.callLog.findUnique({ where: { id: callId }, include: { lead: true } });
    if (!log || log.status !== 'in_progress' || log.channel !== 'voice') return null;
    const saved = (log.extracted as { state?: AgentState } | null)?.state;
    if (!saved) return null;
    const s = new CallSession(log.id, log.lead, saved, (log.transcript as unknown as TranscriptEntry[]) ?? [], await getSettings(), log.mode === 'live' ? 'live' : 'test', log.startedAt ?? log.createdAt);
    open.set(callId, s);
    return s;
  }

  get ended() {
    return this.state.ended;
  }

  /** Someone from the sales team can take the call now (team listed and within calling hours). */
  private handoverAvailable() {
    const { hour, weekday } = indiaClock();
    return this.settings.salesTeam.length > 0 && this.settings.callDays.includes(weekday) && hour >= this.settings.callStartHour && hour < this.settings.callEndHour;
  }

  private ctx(): AgentContext {
    return {
      settings: this.settings,
      kb: this.settings.knowledgeBase,
      leadName: this.lead.name,
      handoverAvailable: this.handoverAvailable(),
      book: async (startsAt) => {
        const appt = await bookSlot(this.settings, this.lead.id, startsAt, {
          location: this.state.collected.location ?? this.lead.location,
          createdVia: this.mode === 'live' ? 'ai_call' : 'test_call',
          notes: this.mode === 'live' ? 'Booked by the AI on a call.' : 'Booked on a TEST call – cancel it if it is not real.',
        });
        return appt ? { id: appt.id } : null;
      },
    };
  }

  private add(role: TranscriptEntry['role'], text: string, lang?: string | null) {
    this.transcript.push({ role, text, at: new Date().toISOString(), lang: lang ?? undefined });
  }

  private async save() {
    await prisma.callLog.update({
      where: { id: this.callId },
      data: { transcript: this.transcript as unknown as Prisma.InputJsonValue, extracted: { state: this.state } as unknown as Prisma.InputJsonValue, language: this.state.language },
    });
  }

  /** The AI's first words. */
  async open() {
    const text = opening(this.state, this.ctx());
    this.add('ai', text, this.state.language);
    await this.save();
    return text;
  }

  /** One thing the customer said → the AI's answer. */
  async turn(text: string, heardLanguage?: Lang | null): Promise<TurnResult> {
    if (this.state.ended) throw new Error('This call has already ended.');
    if (heardLanguage && !this.state.language) this.state.language = heardLanguage;
    this.add('customer', text, heardLanguage ?? this.state.language);
    const result = await respond(this.state, text, this.ctx());
    for (const e of result.events) this.add('system', e);
    this.add('ai', result.reply, result.language);
    await this.save();
    return result;
  }

  /** Ends the call and saves everything to the lead / customer. Safe to call twice. */
  async finish(opts: { status?: string; endedBy?: string; durationSec?: number; recordingUrl?: string | null } = {}): Promise<CallLog> {
    open.delete(this.callId);
    const existing = await prisma.callLog.findUnique({ where: { id: this.callId } });
    if (existing && existing.status !== 'in_progress' && existing.summary) return existing;
    this.state.ended = true;
    if (opts.endedBy) this.add('system', opts.endedBy);

    const spoke = this.transcript.some((t) => t.role === 'customer');
    const sum = await summarize(this.state, this.transcript.filter((t) => t.role !== 'system').map((t) => ({ role: t.role, text: t.text })));
    const outcome = spoke ? sum.outcome : 'incomplete';
    const c = this.state.collected;
    const refusedRecording = c.recordingConsent === false;
    const endedAt = new Date();

    const log = await prisma.callLog.update({
      where: { id: this.callId },
      data: {
        status: opts.status ?? 'completed',
        outcome,
        endedAt,
        durationSec: opts.durationSec ?? Math.max(0, Math.round((endedAt.getTime() - this.startedAt.getTime()) / 1000)),
        summary: spoke ? sum.summary : 'Call ended before the customer said anything.',
        sentiment: spoke ? sum.sentiment : null,
        nextAction: spoke ? sum.nextAction : null,
        handoverReason: this.state.handoverReason ?? null,
        recordingConsent: c.recordingConsent ?? null,
        // If they did not agree to recording, keep only the summary – no recording, no word-for-word transcript.
        recordingUrl: refusedRecording ? null : opts.recordingUrl ?? existing?.recordingUrl ?? null,
        transcript: (refusedRecording ? [{ role: 'system', text: 'Customer did not agree to recording, so only the summary is kept.', at: endedAt.toISOString() }] : this.transcript) as unknown as Prisma.InputJsonValue,
        extracted: { state: this.state, collected: c } as unknown as Prisma.InputJsonValue,
        language: this.state.language,
      },
    });
    if (spoke) await this.saveToLead(outcome, sum.summary, sum.nextAction);
    return log;
  }

  /**
   * Evidence for the consent history: the question the AI asked and the customer's
   * answer, in their words. Kept even when the customer refused recording, because
   * it is the proof of what they agreed to (or that they asked us to stop).
   */
  private consentWording(optOut: boolean) {
    const t = this.transcript;
    const when = formatIndia(this.startedAt, 'en');
    const said = (i: number) => {
      const answer = t.slice(i + 1).find((e) => e.role === 'customer');
      return `AI asked: "${t[i].text.slice(0, 300)}" Customer answered: "${(answer?.text ?? '').slice(0, 300)}"`;
    };
    if (!optOut) {
      // The consent question and, if asked, the offers question (the last two such turns).
      // Only questions the customer then answered (not the AI's closing line).
      const isAsk = (i: number) => t[i].role === 'ai' && /[?？]/.test(t[i].text) && t[i + 1]?.role === 'customer' && /whatsapp|వాట్సాప్|व्हाट्सऐप|व्हाट्सएप|offer|ఆఫర్|ऑफ़र|call you|కాల్ చేయ|कॉल कर/i.test(t[i].text);
      const asked = t.map((_, i) => (isAsk(i) ? i : -1)).filter((i) => i >= 0).slice(-2);
      if (asked.length) return `${this.mode === 'live' ? 'AI call' : 'Test call'} on ${when}. ${asked.map(said).join(' Then ')}`;
    }
    const last = [...t].reverse().find((e) => e.role === 'customer');
    return `${this.mode === 'live' ? 'AI call' : 'Test call'} on ${when}. Customer said: "${(last?.text ?? '').slice(0, 300)}"`;
  }

  private async saveToLead(outcome: string, summary: string, nextAction: string) {
    const lead = await prisma.lead.findUnique({ where: { id: this.lead.id } });
    if (!lead) return;
    const c = this.state.collected;
    const now = new Date();
    const data: Prisma.LeadUpdateInput = {
      language: this.state.language ?? lead.language,
      totalCalls: { increment: 1 },
      unansweredCalls: 0,
      lastContactedAt: now,
      summary: `${formatIndia(now, 'en')}: ${summary}`.slice(0, 2000),
      nextAction,
    };
    const set = <K extends keyof Collected>(k: K, field: keyof Prisma.LeadUpdateInput = k as keyof Prisma.LeadUpdateInput) => {
      if (c[k] !== undefined) (data as Record<string, unknown>)[field] = c[k];
    };
    set('propertyType'); set('isNewPurchase'); set('sizeSqft'); set('bhk'); set('location'); set('community'); set('siteAvailable');
    set('startTimeline'); set('budgetRange'); set('comparing'); set('wantsConsultation'); set('preferredCallTime');
    if (c.services?.length) data.services = [...new Set([...lead.services, ...c.services])];
    if (c.customerName && (!lead.name || /^unknown|^caller/i.test(lead.name))) data.name = c.customerName;

    // Consent the customer gave or took back on this call.
    if (c.consentCall !== undefined) data.consentCall = c.consentCall;
    if (c.consentWhatsapp !== undefined) data.consentWhatsapp = c.consentWhatsapp;
    if (c.consentOffers !== undefined) {
      data.consentOffers = c.consentOffers;
      if (c.consentOffers) data.offersConsentAt = now;
    }
    if (c.consentCall || c.consentWhatsapp) {
      data.consentAt = now;
      data.consentNote = `Agreed on ${this.mode === 'live' ? 'an AI call' : 'a test call'} on ${formatIndia(now, 'en')}.`;
    }

    // Status and score.
    let status = lead.status;
    if (outcome === 'opted_out') {
      status = 'DoNotCall';
      Object.assign(data, { optedOut: true, optedOutAt: now, consentCall: false, consentWhatsapp: false, consentEmail: false, consentOffers: false, nextFollowUpAt: null, followUpReason: null });
    } else if (outcome === 'not_interested') status = 'NotInterested';
    else if (lead.status !== 'Converted') {
      if (this.state.appointment) status = 'Appointment';
      else if (['New', 'Contacted'].includes(lead.status)) status = c.startTimeline || c.budgetRange || c.bhk || c.services?.length ? 'Qualified' : 'Contacted';
    }
    data.status = status;
    const merged = { ...lead, ...c, services: (data.services as string[] | undefined) ?? lead.services };
    const sc = scoreLead({ ...merged, hasAppointment: !!this.state.appointment, notInterested: outcome === 'not_interested' || outcome === 'opted_out' });
    data.score = sc.score;
    data.scoreValue = sc.value;

    if (outcome !== 'opted_out') {
      const consentCall = (c.consentCall ?? lead.consentCall) === true;
      const next = planAfterCall(outcome, sc.score, this.settings, { callbackAt: this.state.callbackAt, appointmentAt: this.state.appointment?.startsAt, consentCall });
      data.nextFollowUpAt = next.nextFollowUpAt;
      data.followUpReason = next.followUpReason;
    }
    const updated = await prisma.lead.update({ where: { id: lead.id }, data });
    await recordConsentChanges(lead.id, lead, updated, {
      source: this.mode === 'live' ? 'ai_call' : 'test_call',
      wording: this.consentWording(outcome === 'opted_out'),
      recordedBy: 'ai',
    });

    // Where the booked visit happens, so the team knows who goes where.
    if (this.state.appointment && c.visitPlace) {
      const home = [updated.community, updated.location].filter(Boolean).join(', ');
      const location = c.visitPlace === 'office' ? 'Our office' : `Customer's home${home ? `: ${home}` : ''}`;
      await prisma.appointment.update({ where: { id: this.state.appointment.id }, data: { location } });
    }

    // Keep the linked customer record up to date (only fills empty fields).
    if (updated.customerId && c.location) {
      const cust = await prisma.customer.findUnique({ where: { id: updated.customerId } });
      if (cust && !cust.city) await prisma.customer.update({ where: { id: cust.id }, data: { city: c.location.slice(0, 120) } });
    }

    // Tell the customer what was discussed (WhatsApp, or email if they only agreed to email).
    // The summary includes the appointment, so it replaces the separate appointment confirmation.
    const lang = (this.state.language ?? 'en') as Lang;
    const appt = this.state.appointment;
    const spoke = this.transcript.some((x) => x.role === 'customer');
    const summaryWanted = this.settings.sendCallSummary && spoke && !['opted_out', 'not_interested', 'incomplete', 'no_answer'].includes(outcome);
    try {
      if (summaryWanted && (updated.consentWhatsapp || (updated.consentEmail && updated.email))) {
        const recap = customerRecap(c, lang, { appointmentAt: appt?.startsAt, callbackAt: this.state.callbackAt, handover: outcome === 'handover', pricePerSqft: this.settings.knowledgeBase.priceApproved ? this.settings.knowledgeBase.startingPricePerSqft : null });
        if (recap) {
          const r = await sendLeadMessage(updated, this.settings, { kind: 'call_summary', language: lang, detail: recap, triggeredBy: 'auto' });
          if (appt && r.log.status === 'sent' && r.sent) await prisma.appointment.update({ where: { id: appt.id }, data: { confirmationSent: true } });
          return;
        }
      }
      if (appt && updated.consentWhatsapp) {
        const r = await sendLeadMessage(updated, this.settings, { kind: 'appointment', channel: 'whatsapp', language: lang, detail: formatIndia(new Date(appt.startsAt), lang), triggeredBy: 'auto' });
        if (r.log.status === 'sent' && r.sent) await prisma.appointment.update({ where: { id: appt.id }, data: { confirmationSent: true } });
      }
    } catch (e) {
      console.warn('[calling] message after the call not sent:', (e as Error).message);
    }
  }
}
