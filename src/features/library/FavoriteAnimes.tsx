import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { Pagination, Section } from "@/components/ui";
import { AnimeCard } from "@/features/anime/AnimeCard";
import { ANIMES, unwrap } from "@/lib/api";

const PER_PAGE = 5;

/** Favorites in their manual order, ties broken by title. */
export function FavoriteAnimes() {
  const { t } = useTranslation();
  const [pageState, setPage] = useState(1);
  const query = {
    favorites: true,
    sort: "favorite" as const,
    dir: "asc" as const,
    page: pageState,
    perPage: PER_PAGE,
  };
  const { data } = useQuery({
    queryKey: [ANIMES, "favorites", query],
    queryFn: () => unwrap(commands.listAnimes(query)),
    placeholderData: keepPreviousData,
  });
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PER_PAGE));
  if (total === 0) return null;
  // Removing the last favorite of the last page leaves it empty: step back.
  if (pageState > pageCount) setPage(pageCount);

  return (
    <Section title={t("favorites.title")}>
      <div className="grid grid-cols-5 gap-4">
        {data?.items.map((a) => (
          <AnimeCard key={a.id} anime={a} />
        ))}
      </div>
      <Pagination page={pageState} pageCount={pageCount} onPage={setPage} />
    </Section>
  );
}
