import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import type { Anime } from "@/lib/api";
import { WeeklySchedule } from "./WeeklySchedule";

const show = vi.fn();
vi.mock("@/features/anime/AnimeDialogs", () => ({ useAnimeDialogs: () => ({ show }) }));
vi.mock("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => `asset://${p}` }));

const anime = (id: number, title: string, releaseRefAt: string, releaseRefEpisode: number): Anime => ({
  id,
  title,
  titleJa: null,
  description: null,
  userComment: null,
  rating: 3,
  imagePath: null,
  seasons: 1,
  status: "watching",
  createdAt: "2025-01-01T00:00:00Z",
  updatedAt: "2025-01-01T00:00:00Z",
  releaseRefAt,
  releaseRefEpisode,
  studio: null,
  author: null,
  platformId: null,
  url: null,
  tags: [],
  characters: [],
  favoritePosition: null,
});

vi.mock("@/bindings", () => ({
  commands: {
    listScheduleCandidates: async () => ({
      status: "ok",
      data: [anime(1, "Frieren", "2025-01-08T20:30", 3), anime(2, "Dandadan", "2025-01-08T20:30", 10)],
    }),
    imagesDir: async () => "/data/images",
  },
}));

function renderSchedule() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <WeeklySchedule />
    </QueryClientProvider>,
  );
}

describe("WeeklySchedule", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2025, 0, 9, 12) }); // Thursday
    show.mockClear();
  });

  it("lists the week's episodes grouped by time, and opens the sheet on click", async () => {
    renderSchedule();
    const frieren = await screen.findByText("Frieren");
    const wednesday = screen.getByText("mercredi").closest("div") as HTMLElement;
    const slot = within(wednesday).getByText("20:30").parentElement as HTMLElement;
    expect(
      within(slot)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["DandadanÉp. 10", "FrierenÉp. 3"]);
    expect(screen.getByText("jeudi").closest("[aria-current]")).toHaveAttribute("aria-current", "date");

    await userEvent.click(frieren);
    expect(show).toHaveBeenCalledWith(1);
  });

  it("increments episode numbers on the next week", async () => {
    renderSchedule();
    await screen.findByText("Frieren");
    await userEvent.click(screen.getByRole("button", { name: "Semaine suivante" }));
    expect(screen.getByText("Ép. 4")).toBeInTheDocument();
    expect(screen.getByText("Ép. 11")).toBeInTheDocument();
  });
});
