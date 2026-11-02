import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bookmark, Moon, Plus, Search, Settings, Sun, SunMoon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useAnimeDialogs } from "@/features/anime/AnimeDialogs";
import { LANGUAGES } from "@/i18n";
import { ANIMES, unwrap } from "@/lib/api";
import { setThemeMode, THEME_MODES, THEME_SETTING, useTheme } from "@/lib/theme";
import { AnimeImage } from "./ui";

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

const THEME_ICONS = { system: SunMoon, light: Sun, dark: Moon };

/** Cycles system, light, dark. */
function ThemeSwitcher() {
  const { t } = useTranslation();
  const { mode } = useTheme();
  const save = useMutation({ mutationFn: (m: string) => unwrap(commands.setSetting(THEME_SETTING, m)) });
  const next = THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length];
  const Icon = THEME_ICONS[mode];
  const label = t("header.theme", { mode: t(`header.themeMode.${mode}`) });
  return (
    <button
      type="button"
      className="btn-ghost"
      aria-label={label}
      title={label}
      onClick={() => {
        setThemeMode(next);
        save.mutate(next);
      }}
    >
      <Icon size={18} />
    </button>
  );
}

export function Header() {
  const { t } = useTranslation();
  const dialogs = useAnimeDialogs();
  // Independent from the library search: results show in a dropdown, the library is untouched.
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const query = { search: q.trim(), sort: "title" as const, dir: "asc" as const, perPage: 8 };
  const { data } = useQuery({
    queryKey: [ANIMES, "headerSearch", query],
    queryFn: () => unwrap(commands.listAnimes(query)),
    enabled: query.search !== "",
    placeholderData: keepPreviousData,
  });
  const pick = (id: number) => {
    dialogs.show(id);
    setOpen(false);
    setQ("");
  };

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface-100/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-6 py-3">
        <Link to="/" search={{}} className="flex items-baseline gap-2" aria-label={t("header.home")}>
          <span className="text-title text-brand">Shiori</span>
          <span lang="ja" className="text-ink-muted">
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
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "Enter" && data?.items[0]) pick(data.items[0].id);
            }}
          />
          {open && query.search && data && (
            <ul className="absolute top-full right-0 left-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-md border border-line bg-surface-200 p-1 shadow-xl">
              {data.items.length === 0 ? (
                <li className="px-2 py-1.5 text-caption text-ink-muted">{t("library.empty")}</li>
              ) : (
                data.items.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      // mousedown fires before the input's blur closes the list
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pick(a.id)}
                      className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-caption hover:bg-surface-100"
                    >
                      <AnimeImage name={a.imagePath} alt="" thumb className="size-7.5 shrink-0 rounded" />
                      <span className="truncate">{a.title}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
        <Link to="/favorites" className="btn-ghost shrink-0" activeProps={{ className: "text-brand" }}>
          <Bookmark size={18} /> {t("header.favorites")}
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" className="btn-primary" onClick={dialogs.create}>
            <Plus size={16} /> {t("header.add")}
          </button>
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
          <ThemeSwitcher />
        </div>
      </div>
    </header>
  );
}
