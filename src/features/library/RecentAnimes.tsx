import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { commands } from "../../bindings";
import { Section } from "../../components/ui";
import { ANIMES, unwrap } from "../../lib/api";
import { AnimeCard } from "../anime/AnimeCard";

export function RecentAnimes() {
  const { t } = useTranslation();
  const { data = [] } = useQuery({
    queryKey: [ANIMES, "recent"],
    queryFn: () => unwrap(commands.recentAnimes(5)),
  });
  if (data.length === 0) return null;
  return (
    <Section title={t("recent.title")}>
      <div className="grid grid-cols-5 gap-4">
        {data.map((a) => (
          <AnimeCard key={a.id} anime={a} />
        ))}
      </div>
    </Section>
  );
}
