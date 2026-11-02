import { useQuery } from "@tanstack/react-query";
import { addWeeks, format, isSameDay, isSameWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { AnimeImage, Section, Tooltip } from "@/components/ui";
import { useAnimeDialogs } from "@/features/anime/AnimeDialogs";
import { dateLocale } from "@/i18n";
import { ANIMES, unwrap } from "@/lib/api";
import { buildWeek } from "@/lib/schedule";

export function WeeklySchedule() {
  const { t, i18n } = useTranslation();
  const dialogs = useAnimeDialogs();
  const [day, setDay] = useState(() => new Date());
  const { data: candidates = [] } = useQuery({
    queryKey: [ANIMES, "schedule"],
    queryFn: () => unwrap(commands.listScheduleCandidates()),
  });
  const days = useMemo(() => buildWeek(candidates, day), [candidates, day]);
  const today = new Date();
  const locale = dateLocale();
  const isEmpty = days.every((d) => d.slots.length === 0);
  const isCurrentWeek = isSameWeek(day, today, { weekStartsOn: 1 });

  return (
    <Section
      title={t("schedule.title")}
      actions={
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setDay((d) => addWeeks(d, -1))}
            aria-label={t("schedule.previous")}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={() => setDay(new Date())}
            disabled={isCurrentWeek}
          >
            {t("schedule.today")}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setDay((d) => addWeeks(d, 1))}
            aria-label={t("schedule.next")}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-7 gap-2" key={i18n.language}>
        {days.map((d) => {
          const isToday = isSameDay(d.date, today);
          return (
            <div
              key={d.date.toISOString()}
              aria-current={isToday ? "date" : undefined}
              className={`flex min-h-40 min-w-0 flex-col rounded-lg border bg-surface-200 ${isToday ? "border-brand" : "border-line"}`}
            >
              <h3 className={`border-b px-3 py-2 ${isToday ? "border-brand" : "border-line"}`}>
                <span className={`block text-subtitle capitalize ${isToday ? "text-brand" : ""}`}>
                  {format(d.date, "EEEE", { locale })}
                </span>
                <span className="text-caption text-ink-muted">{format(d.date, "d MMM", { locale })}</span>
              </h3>
              <div className="flex max-h-105 flex-col gap-3 overflow-y-auto p-2">
                {d.slots.map((slot) => (
                  <div key={slot.time}>
                    <p className="mb-1 px-1 text-label text-ink-muted tabular-nums">{slot.time}</p>
                    <ul className="flex flex-col gap-1">
                      {slot.entries.map(({ item, episode }) => (
                        <li key={item.id}>
                          <Tooltip content={item.title}>
                            <button
                              type="button"
                              onClick={() => dialogs.show(item.id)}
                              className="flex w-full cursor-pointer items-center gap-2 rounded-md p-1 text-left hover:bg-surface-100"
                            >
                              <AnimeImage
                                name={item.imagePath}
                                alt=""
                                thumb
                                className="size-12.5 shrink-0 rounded"
                              />
                              <span className="min-w-0">
                                <span className="line-clamp-2 text-caption text-ink">{item.title}</span>
                                {episode != null && (
                                  <span className="text-caption text-ink-muted tabular-nums">
                                    {t("anime.episode", { n: episode })}
                                  </span>
                                )}
                              </span>
                            </button>
                          </Tooltip>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {isEmpty && <p className="mt-3 text-caption text-ink-muted">{t("schedule.empty")}</p>}
    </Section>
  );
}
