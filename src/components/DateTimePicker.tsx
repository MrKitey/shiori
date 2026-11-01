import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  set,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { dateLocale } from "@/i18n";

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/** Calendar + hour/minute picker. `value` is a local `YYYY-MM-DDTHH:MM`, or "" when empty. */
export function DateTimePicker({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  const locale = dateLocale();
  const selected = value ? parseISO(value) : null;
  const [month, setMonth] = useState(() => startOfMonth(selected ?? new Date()));
  const days = eachDayOfInterval({
    start: startOfWeek(month, { locale }),
    end: endOfWeek(endOfMonth(month), { locale }),
  });
  const base = selected ?? startOfDay(new Date());
  const emit = (d: Date) => onChange(format(d, "yyyy-MM-dd'T'HH:mm"));

  return (
    <Popover.Root>
      <Popover.Trigger id={id} className="field flex items-center gap-2 text-left">
        <CalendarDays size={16} className="text-ink-muted" />
        {selected ? (
          format(selected, "PPp", { locale })
        ) : (
          <span className="text-ink-muted">{t("date.none")}</span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-60 w-72 rounded-md border border-line bg-surface-200 p-3 shadow-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              className="btn-ghost"
              aria-label={t("date.prevMonth")}
              onClick={() => setMonth((m) => addMonths(m, -1))}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-caption capitalize">{format(month, "LLLL yyyy", { locale })}</span>
            <button
              type="button"
              className="btn-ghost"
              aria-label={t("date.nextMonth")}
              onClick={() => setMonth((m) => addMonths(m, 1))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-caption">
            {days.slice(0, 7).map((d) => (
              <span key={d.toISOString()} className="text-ink-muted capitalize">
                {format(d, "EEEEEE", { locale })}
              </span>
            ))}
            {days.map((d) => {
              const active = selected && isSameDay(d, selected);
              return (
                <button
                  key={d.toISOString()}
                  type="button"
                  aria-pressed={!!active}
                  onClick={() =>
                    emit(set(base, { year: d.getFullYear(), month: d.getMonth(), date: d.getDate() }))
                  }
                  className={`cursor-pointer rounded py-1 ${active ? "bg-brand text-ink-on-brand" : "hover:bg-surface-100"} ${isSameMonth(d, month) ? "" : "text-ink-muted"}`}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <select
              aria-label={t("date.hour")}
              className="btn-select"
              value={base.getHours()}
              onChange={(e) => emit(set(base, { hours: Number(e.target.value) }))}
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {pad(h)}
                </option>
              ))}
            </select>
            :
            <select
              aria-label={t("date.minute")}
              className="btn-select"
              value={base.getMinutes()}
              onChange={(e) => emit(set(base, { minutes: Number(e.target.value) }))}
            >
              {MINUTES.map((m) => (
                <option key={m} value={m}>
                  {pad(m)}
                </option>
              ))}
            </select>
            {selected && (
              <button type="button" className="btn-ghost ml-auto" onClick={() => onChange("")}>
                {t("date.clear")}
              </button>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
