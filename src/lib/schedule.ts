import { addDays, addWeeks, differenceInCalendarDays, format, parseISO, startOfWeek } from "date-fns";

export interface Schedulable {
  title: string;
  releaseRefAt: string | null;
  releaseRefEpisode: number | null;
}

export interface ScheduleEntry<T> {
  item: T;
  at: Date;
  episode: number | null;
}

export interface ScheduleSlot<T> {
  /** "HH:mm" */
  time: string;
  entries: ScheduleEntry<T>[];
}

export interface ScheduleDay<T> {
  date: Date;
  slots: ScheduleSlot<T>[];
}

const WEEK = { weekStartsOn: 1 } as const;

export function weekStart(day: Date): Date {
  return startOfWeek(day, WEEK);
}

/**
 * Weekly releases for the Monday→Sunday week containing `day`.
 * An anime airs every 7 days from its reference episode; earlier weeks show nothing.
 */
export function buildWeek<T extends Schedulable>(items: T[], day: Date): ScheduleDay<T>[] {
  const start = weekStart(day);
  const days: ScheduleDay<T>[] = Array.from({ length: 7 }, (_, i) => ({
    date: addDays(start, i),
    slots: [],
  }));

  const entries: ScheduleEntry<T>[] = [];
  for (const item of items) {
    if (!item.releaseRefAt) continue;
    const ref = parseISO(item.releaseRefAt);
    if (Number.isNaN(ref.getTime())) continue;
    // Calendar days, not ms: a DST change inside the span must not shift the week count.
    const weeks = Math.round(differenceInCalendarDays(start, weekStart(ref)) / 7);
    if (weeks < 0) continue;
    const episode = item.releaseRefEpisode == null ? null : item.releaseRefEpisode + weeks;
    entries.push({ item, at: addWeeks(ref, weeks), episode });
  }
  entries.sort((a, b) => a.at.getTime() - b.at.getTime() || a.item.title.localeCompare(b.item.title));

  for (const e of entries) {
    const d = days[differenceInCalendarDays(e.at, start)];
    const time = format(e.at, "HH:mm");
    const last = d.slots.at(-1);
    if (last?.time === time) last.entries.push(e);
    else d.slots.push({ time, entries: [e] });
  }
  return days;
}
