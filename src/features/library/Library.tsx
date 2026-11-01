import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronDown, RotateCcw, Search } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { Pagination, Section } from "@/components/ui";
import { AnimeCard } from "@/features/anime/AnimeCard";
import {
  ANIMES,
  type SortDir,
  type SortKey,
  STATUSES,
  type Status,
  unwrap,
  usePlatforms,
  useSettings,
  useTags,
} from "@/lib/api";

export const PER_PAGE = 10;
const SORT_KEYS: SortKey[] = ["created_at", "updated_at", "title", "rating", "next_release"];
const SORT_SETTING = "librarySort";

interface Filters {
  statuses: Status[];
  platformId: number | null;
  tagIds: number[];
  minRating: number | null;
  studio: string;
}
const NO_FILTERS: Filters = { statuses: [], platformId: null, tagIds: [], minRating: null, studio: "" };

function MultiSelect<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (v: T[]) => void;
}) {
  const shown = value.length ? `${label} (${value.length})` : label;
  return (
    <Popover.Root>
      <Popover.Trigger className={`btn-outline ${value.length ? "border-brand" : ""}`}>
        {shown} <ChevronDown size={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-30 max-h-72 min-w-48 overflow-y-auto rounded-md border border-line bg-surface-200 p-1 shadow-xl"
        >
          {options.map((o) => {
            const checked = value.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                onClick={() => onChange(checked ? value.filter((v) => v !== o.value) : [...value, o.value])}
                className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-caption hover:bg-surface-100"
              >
                <span className="flex size-4 items-center justify-center rounded border border-line">
                  {checked && <Check size={12} className="text-brand" />}
                </span>
                {o.label}
              </button>
            );
          })}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Library() {
  const { t } = useTranslation();
  const navigate = useNavigate({ from: "/" });
  const { q = "" } = useSearch({ from: "/" });
  const platforms = usePlatforms().data ?? [];
  const tags = useTags().data ?? [];
  const settings = useSettings().data;
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  // Page is tied to the search text: a new search starts back at page 1.
  const [pageFor, setPageFor] = useState<[string, number]>(["", 1]);
  const page = pageFor[0] === q ? pageFor[1] : 1;
  const setPage = (p: number) => setPageFor([q, p]);
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);

  // Default sort comes from the last one used, persisted in settings.
  const [savedKey, savedDir] = (settings?.[SORT_SETTING] ?? "created_at:desc").split(":");
  const current = sort ?? {
    key: SORT_KEYS.includes(savedKey as SortKey) ? (savedKey as SortKey) : "created_at",
    dir: savedDir === "asc" ? "asc" : "desc",
  };
  const saveSort = useMutation({
    mutationFn: (v: string) => unwrap(commands.setSetting(SORT_SETTING, v)),
  });
  const changeSort = (next: { key: SortKey; dir: SortDir }) => {
    setSort(next);
    setPage(1);
    saveSort.mutate(`${next.key}:${next.dir}`);
  };

  const update = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const setSearch = (value: string) => {
    navigate({ search: (s) => ({ ...s, q: value || undefined }), replace: true, resetScroll: false });
  };

  const query = {
    search: q || null,
    statuses: filters.statuses,
    platformId: filters.platformId,
    tagIds: filters.tagIds,
    minRating: filters.minRating,
    studio: filters.studio || null,
    sort: current.key,
    dir: current.dir,
    page,
    perPage: PER_PAGE,
  };
  const { data } = useQuery({
    queryKey: [ANIMES, "list", query],
    queryFn: () => unwrap(commands.listAnimes(query)),
    placeholderData: keepPreviousData,
  });
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PER_PAGE));
  const isFiltered = q !== "" || JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  // Deleting the last anime of the last page leaves it empty: step back.
  useEffect(() => {
    if (data && page > pageCount) setPageFor([q, pageCount]);
  }, [data, page, pageCount, q]);

  return (
    <Section
      title={
        <>
          {t("library.title")}{" "}
          <span className="text-caption text-ink-muted">{t("library.count", { count: total })}</span>
        </>
      }
      actions={
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-caption text-ink-muted">
            {t("library.sort")}
          </label>
          <select
            id="sort"
            className="btn-select"
            value={current.key}
            onChange={(e) => changeSort({ ...current, key: e.target.value as SortKey })}
          >
            {SORT_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(`library.sortBy.${k}`)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-outline"
            onClick={() => changeSort({ ...current, dir: current.dir === "asc" ? "desc" : "asc" })}
            aria-label={t(current.dir === "asc" ? "library.asc" : "library.desc")}
            title={t(current.dir === "asc" ? "library.asc" : "library.desc")}
          >
            {current.dir === "asc" ? <ArrowUpNarrowWide size={16} /> : <ArrowDownWideNarrow size={16} />}
          </button>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative w-64">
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
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <MultiSelect
          label={t("anime.status")}
          options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
          value={filters.statuses}
          onChange={(statuses) => update({ statuses })}
        />
        <select
          aria-label={t("anime.platform")}
          className={`btn-select ${filters.platformId != null ? "border-brand" : ""}`}
          value={filters.platformId ?? ""}
          onChange={(e) => update({ platformId: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">{t("library.allPlatforms")}</option>
          {platforms.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <MultiSelect
          label={t("anime.tags")}
          options={tags.map((tag) => ({ value: tag.id, label: tag.name }))}
          value={filters.tagIds}
          onChange={(tagIds) => update({ tagIds })}
        />
        <select
          aria-label={t("library.minRating")}
          className={`btn-select ${filters.minRating != null ? "border-brand" : ""}`}
          value={filters.minRating ?? ""}
          onChange={(e) => update({ minRating: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">{t("library.anyRating")}</option>
          {[2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {t("library.ratingAtLeast", { value: n })}
            </option>
          ))}
        </select>
        <input
          className="field w-40 py-1.5"
          placeholder={t("library.studio")}
          aria-label={t("anime.studio")}
          value={filters.studio}
          onChange={(e) => update({ studio: e.target.value })}
        />
        {isFiltered && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              update(NO_FILTERS);
              setSearch("");
            }}
          >
            <RotateCcw size={14} /> {t("library.reset")}
          </button>
        )}
      </div>

      {data && data.items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-10 text-center text-ink-muted">
          {t(isFiltered ? "library.empty" : "library.emptyLibrary")}
        </p>
      ) : (
        <div className="grid grid-cols-5 gap-4">
          {data?.items.map((a) => (
            <AnimeCard key={a.id} anime={a} />
          ))}
        </div>
      )}
      <Pagination page={page} pageCount={pageCount} onPage={setPage} />
    </Section>
  );
}
