/**
 * Consultation slots. A slot is free when fewer than `appointmentsPerSlot`
 * confirmed appointments overlap it. The AI only offers slots from here,
 * and the booking is checked again just before it is saved.
 */
import { prisma } from '../services/prisma.js';
import { addDays, addHours, formatIndia, indiaClock, indiaDate, indiaDay, type Settings } from './util.js';
import type { Lang } from './prompts.js';

export interface Slot {
  id: string;
  startsAt: Date;
  label: string;
}

const slotId = (d: Date) => `S${d.toISOString().slice(0, 16).replace(/[-:T]/g, '')}`;
export const slotIdToDate = (id: string) => {
  const m = /^S(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(id);
  return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00Z`) : null;
};

/** Free slots from tomorrow on (no same-day bookings), at most `limit`. Optionally only on one day / from one hour. */
export async function freeSlots(settings: Settings, lang: Lang, opts: { limit?: number; day?: string; fromHour?: number; now?: Date } = {}): Promise<Slot[]> {
  const now = opts.now ?? new Date();
  const limit = opts.limit ?? 4;
  const from = indiaDate(indiaDay(addDays(now, 1)), 0);
  const to = addDays(from, 15);
  const booked = await prisma.appointment.findMany({ where: { status: 'confirmed', startsAt: { gte: addHours(from, -24), lt: to } }, select: { startsAt: true, durationMin: true } });
  const out: Slot[] = [];
  const step = Math.max(30, settings.appointmentSlotMin);
  // Without a chosen day, take at most half the slots from one day so the offers can span two days.
  const perDay = opts.day ? Infinity : Math.max(1, Math.ceil(limit / 2));
  for (let i = 0; i < 14 && out.length < limit; i++) {
    const day = indiaDay(addDays(from, i));
    if (opts.day && day !== opts.day) continue;
    const wd = indiaClock(indiaDate(day, 12)).weekday;
    if (!settings.appointmentDays.includes(wd)) continue;
    let onDay = 0;
    for (let m = settings.appointmentStartHour * 60; m + step <= settings.appointmentEndHour * 60 && out.length < limit && onDay < perDay; m += step) {
      if (opts.fromHour != null && m < opts.fromHour * 60) continue;
      const start = indiaDate(day, Math.floor(m / 60), m % 60);
      const end = new Date(start.getTime() + step * 60_000);
      const overlapping = booked.filter((b) => b.startsAt < end && new Date(b.startsAt.getTime() + b.durationMin * 60_000) > start).length;
      if (overlapping < settings.appointmentsPerSlot) {
        out.push({ id: slotId(start), startsAt: start, label: formatIndia(start, lang) });
        onDay++;
      }
    }
  }
  // Spread the first two offers over different days when possible.
  if (!opts.day && out.length >= 2) {
    const firstDay = indiaDay(out[0].startsAt);
    const other = out.findIndex((s) => indiaDay(s.startsAt) !== firstDay);
    if (other > 1) out.splice(1, 0, out.splice(other, 1)[0]);
  }
  return out;
}

/** Books a slot if it is still free. Returns the appointment, or null if the time was taken. */
export async function bookSlot(settings: Settings, leadId: string, startsAt: Date, data: { location?: string | null; createdVia: string; notes?: string }) {
  return prisma.$transaction(async (tx) => {
    const end = new Date(startsAt.getTime() + settings.appointmentSlotMin * 60_000);
    const exact = await tx.appointment.findMany({ where: { status: 'confirmed', startsAt: { lt: end, gt: new Date(startsAt.getTime() - 24 * 3600_000) } }, select: { startsAt: true, durationMin: true } });
    const overlapping = exact.filter((b) => new Date(b.startsAt.getTime() + b.durationMin * 60_000) > startsAt).length;
    if (overlapping >= settings.appointmentsPerSlot) return null;
    return tx.appointment.create({ data: { leadId, startsAt, durationMin: settings.appointmentSlotMin, location: data.location ?? null, createdVia: data.createdVia, notes: data.notes ?? '' } });
  });
}
