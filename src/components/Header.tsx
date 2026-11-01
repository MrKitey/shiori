import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Plus, Search, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import { commands } from "../bindings";
import { useAnimeDialogs } from "../features/anime/AnimeDialogs";
import { LANGUAGES } from "../i18n";
import { unwrap } from "../lib/api";

const FLAGS: Record<(typeof LANGUAGES)[number], string> = { fr: "🇫🇷", en: "🇬🇧" };

export function LanguageSelect({ className = "" }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const save = useMutation({ mutationFn: (lng: string) => unwrap(commands.setSetting("language", lng)) });
  return (
    <select
      aria-label={t("header.language")}
      className={`btn-select ${className}`}
      value={i18n.language}
      onChange={(e) => {
        i18n.changeLanguage(e.target.value);
        save.mutate(e.target.value);
      }}
    >
      {LANGUAGES.map((l) => (
        <option key={l} value={l}>
          {FLAGS[l]} {l.toUpperCase()}
        </option>
      ))}
    </select>
  );
}

export function Header() {
  const { t } = useTranslation();
  const dialogs = useAnimeDialogs();
  const navigate = useNavigate();
  const { q = "" } = useSearch({ strict: false });

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface-100/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-6 py-3">
        <Link to="/" search={{}} className="flex items-baseline gap-2" aria-label={t("header.home")}>
          <span className="text-title text-brand">Shiori</span>
          <span lang="ja" className="text-caption text-ink-muted">
            栞
          </span>
        </Link>
        <div className="relative ml-4 w-full max-w-sm">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            className="field py-1.5 pl-9"
            placeholder={t("header.search")}
            aria-label={t("header.search")}
            value={q}
            onChange={(e) => navigate({ to: "/", search: { q: e.target.value || undefined }, replace: true })}
          />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSelect />
          <Link
            to="/settings"
            className="btn-ghost"
            aria-label={t("header.settings")}
            title={t("header.settings")}
            activeProps={{ className: "text-brand" }}
          >
            <Settings size={18} />
          </Link>
          <button type="button" className="btn-primary" onClick={dialogs.create}>
            <Plus size={16} /> {t("header.add")}
          </button>
        </div>
      </div>
    </header>
  );
}
