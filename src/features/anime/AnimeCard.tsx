import { Bookmark, EllipsisVertical, Pencil, Trash2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useTranslation } from "react-i18next";
import { AnimeImage, PlatformDot, Stars, StatusBadge } from "@/components/ui";
import { type Anime, usePlatforms, useToggleFavorite } from "@/lib/api";
import { useAnimeDialogs } from "./AnimeDialogs";

export function AnimeCard({ anime }: { anime: Anime }) {
  const { t } = useTranslation();
  const dialogs = useAnimeDialogs();
  const platform = usePlatforms().data?.find((p) => p.id === anime.platformId);
  const toggleFavorite = useToggleFavorite();
  const favorite = anime.favoritePosition != null;
  const favoriteLabel = t(favorite ? "favorites.remove" : "favorites.add", { title: anime.title });

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface-200 transition-colors hover:border-brand">
      <button
        type="button"
        onClick={() => dialogs.show(anime.id)}
        className="flex flex-1 cursor-pointer flex-col text-left"
      >
        <AnimeImage name={anime.imagePath} alt="" className="aspect-2/3 w-full" />
        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <StatusBadge status={anime.status} />
          <h3 className="line-clamp-2 text-subtitle">{anime.title}</h3>
          {anime.titleJa && <p className="truncate text-caption text-ink-muted">{anime.titleJa}</p>}
          <Stars value={anime.rating} />
          <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
            {platform && (
              <span className="inline-flex items-center gap-1.5">
                <PlatformDot color={platform.color} />
                {platform.name}
              </span>
            )}
            <span>{t("anime.seasonCount", { count: anime.seasons })}</span>
            {anime.studio && <span className="truncate">{anime.studio}</span>}
          </div>
        </div>
      </button>

      <button
        type="button"
        aria-pressed={favorite}
        aria-label={favoriteLabel}
        title={favoriteLabel}
        disabled={toggleFavorite.isPending}
        onClick={() => toggleFavorite.mutate({ id: anime.id, favorite: !favorite })}
        className="btn absolute top-2 left-2 bg-surface-100/80 p-1.5 text-brand"
      >
        <Bookmark size={16} fill={favorite ? "currentColor" : "none"} />
      </button>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          aria-label={t("anime.actions", { title: anime.title })}
          className="btn absolute top-2 right-2 bg-surface-100/80 p-1.5 text-ink opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
        >
          <EllipsisVertical size={16} />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            className="z-30 min-w-36 rounded-md border border-line bg-surface-200 p-1 shadow-xl"
          >
            <DropdownMenu.Item
              onSelect={() => dialogs.edit(anime)}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-caption outline-none data-highlighted:bg-surface-100"
            >
              <Pencil size={14} /> {t("anime.edit")}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              onSelect={() => dialogs.remove(anime)}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-caption text-brand outline-none data-highlighted:bg-surface-100"
            >
              <Trash2 size={14} /> {t("anime.delete")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </article>
  );
}
