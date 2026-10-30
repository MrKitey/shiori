import { describe, expect, it } from "vitest";
import { buildWeek, type Schedulable } from "./schedule";

const anime = (
  title: string,
  releaseRefAt: string | null,
  releaseRefEpisode: number | null = 1,
): Schedulable => ({
  title,
  releaseRefAt,
  releaseRefEpisode,
});

// 2025-01-06 is a Monday.
const week = (iso: string) => buildWeek([anime("A", "2025-01-08T20:30", 3)], new Date(iso));

describe("buildWeek", () => {
  it("returns 7 days from Monday to Sunday", () => {
    const days = buildWeek([], new Date(2025, 0, 9));
    expect(days).toHaveLength(7);
    expect(days[0].date).toEqual(new Date(2025, 0, 6));
    expect(days[6].date).toEqual(new Date(2025, 0, 12));
  });

  it("places the reference episode in its own week", () => {
    const days = week("2025-01-06T00:00");
    expect(days[2].slots).toHaveLength(1);
    expect(days[2].slots[0].time).toBe("20:30");
    expect(days[2].slots[0].entries[0].episode).toBe(3);
  });

  it("increments the episode number every following week", () => {
    const days = week("2025-01-26T23:59"); // Sunday of the 3rd week after
    expect(days[2].slots[0].entries[0].episode).toBe(5);
    expect(days[2].slots[0].entries[0].at).toEqual(new Date(2025, 0, 22, 20, 30));
  });

  it("shows nothing before the reference week", () => {
    const days = week("2025-01-05T12:00");
    expect(days.every((d) => d.slots.length === 0)).toBe(true);
  });

  it("ignores animes without a date and keeps a null episode", () => {
    const days = buildWeek([anime("A", null), anime("B", "2025-01-06T10:00", null)], new Date(2025, 0, 6));
    expect(days[0].slots[0].entries.map((e) => [e.item.title, e.episode])).toEqual([["B", null]]);
  });

  it("keeps the local time across a DST change", () => {
    // Reference in winter, displayed week in summer (Europe DST starts 2025-03-30).
    const days = buildWeek([anime("A", "2025-03-24T20:30", 1)], new Date(2025, 3, 2));
    expect(days[0].slots[0].time).toBe("20:30");
    expect(days[0].slots[0].entries[0].episode).toBe(2);
  });

  it("groups by hour and sorts slots and titles", () => {
    const days = buildWeek(
      [
        anime("Zeta", "2025-01-06T20:30"),
        anime("Alpha", "2025-01-06T20:30"),
        anime("Early", "2025-01-06T08:00"),
        anime("Tuesday", "2025-01-07T20:30"),
      ],
      new Date(2025, 0, 6),
    );
    expect(days[0].slots.map((s) => [s.time, s.entries.map((e) => e.item.title)])).toEqual([
      ["08:00", ["Early"]],
      ["20:30", ["Alpha", "Zeta"]],
    ]);
    expect(days[1].slots[0].entries[0].item.title).toBe("Tuesday");
  });
});
