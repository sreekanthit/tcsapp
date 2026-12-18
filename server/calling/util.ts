/** Small helpers for the calling module: phone numbers, India time, settings. */
import { prisma } from '../services/prisma.js';
import { DEFAULT_KNOWLEDGE, type KnowledgeBase } from './knowledge.js';
import { currentCompanyId, isOwnerCompany } from '../services/tenant.js';

/** "98765 43210", "+91-9876543210", "09876543210" → "+919876543210". Returns null if not an Indian mobile. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = String(raw).replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('0091')) d = d.slice(4);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

/** Shows +919876543210 as 98765 43210. */
export const prettyPhone = (p: string) => (p.startsWith('+91') ? `${p.slice(3, 8)} ${p.slice(8)}` : p);

/** Hour, minute and weekday in India (Asia/Kolkata), whatever the server's own time zone is. */
export function indiaClock(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return { hour: Number(get('hour')), minute: Number(get('minute')), weekday: days.indexOf(get('weekday')) };
}

/** A Date for a given India-time calendar day and hour. day = 'YYYY-MM-DD'. */
export function indiaDate(day: string, hour: number, minute = 0) {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${day}T${hh}:${mm}:00+05:30`);
}

/** 'YYYY-MM-DD' of a date in India time. */
export function indiaDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function formatIndia(d: Date, lang: 'en' | 'te' | 'hi' = 'en') {
  if (lang === 'en') return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
  // Telugu and Hindi: "మంగళవారం, 15 డిసెంబర్, 11:00 AM" – the sentence adds "కి" / "को" itself.
  const locale = lang === 'te' ? 'te-IN' : 'hi-IN';
  const date = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' }).formatToParts(d);
  const get = (t: string) => date.find((p) => p.type === t)?.value ?? '';
  const time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(d).toUpperCase();
  return `${get('weekday')}, ${get('day')} ${get('month')}, ${time}`;
}

export const addHours = (d: Date, h: number) => new Date(d.getTime() + h * 3600_000);
export const addDays = (d: Date, n: number) => addHours(d, n * 24);

export interface SalesPerson {
  name: string;
  phone: string;
}

export type Settings = Awaited<ReturnType<typeof getSettings>>;

/** Each company's settings row: "default" for The Cubik Spaces, the company id for others. */
export function callingSettingsId() {
  return isOwnerCompany() ? 'default' : currentCompanyId();
}

/** The company's settings row, created with defaults the first time. */
export async function getSettings() {
  const id = callingSettingsId();
  const row = await prisma.callingSettings.upsert({ where: { id }, update: {}, create: { id, knowledgeBase: DEFAULT_KNOWLEDGE as object, ...(isOwnerCompany() ? {} : { autoCallNewLeads: false, autoFollowUps: false, autoBillReminders: false }) } });
  // Calls, WhatsApp and email go out from The Cubik Spaces' own numbers and accounts, so
  // for every other company they always stay in test mode: nothing is sent for them.
  if (!isOwnerCompany()) row.testMode = true;
  const kb = { ...DEFAULT_KNOWLEDGE, ...((row.knowledgeBase ?? {}) as Partial<KnowledgeBase>) } as KnowledgeBase;
  return { ...row, knowledgeBase: kb, salesTeam: (Array.isArray(row.salesTeam) ? row.salesTeam : []) as unknown as SalesPerson[] };
}
