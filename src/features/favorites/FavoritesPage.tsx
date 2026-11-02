import { move } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BookmarkX, GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { AnimeImage } from "@/components/ui";
import { useAnimeDialogs } from "@/features/anime/AnimeDialogs";
import { ANIMES, type Anime, invalidateAll, unwrap, useToggleFavorite } from "@/lib/api";

function FavoriteRow({ anime, index }: { anime: Anime; index: number }) {
  const { t } = useTranslation();
  const dialogs = useAnimeDialogs();
  const toggleFavorite = useToggleFavorite();
  const { ref, handleRef, isDragging } = useSortable({ id: anime.id, index });

  return (
    <li
      ref={ref}
      className={`flex items-center gap-3 border-line bg-surface-200 p-2 ${isDragging ? "relative z-10 rounded-md border shadow-xl" : ""}`}
    >
      <button
        ref={handleRef}
        type="button"
        className="btn-ghost cursor-grab p-1.5 active:cursor-grabbing"
        aria-label={t("favorites.move", { title: anime.title })}
      >
        <GripVertical size={16} />
      </button>
      <span className="w-6 text-right text-caption text-ink-muted tabular-nums">{index + 1}</span>
      <button
        type="button"
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
        onClick={() => dialogs.show(anime.id)}
      >
        <AnimeImage name={anime.imagePath} alt="" thumb className="size-10 shrink-0 rounded" />
        <span className="truncate">{anime.title}</span>
      </button>
      <button
        type="button"
        className="btn-ghost p-1.5"
        aria-label={t("favorites.remove", { title: anime.title })}
        title={t("favorites.remove", { title: anime.title })}
        disabled={toggleFavorite.isPending}
        onClick={() => toggleFavorite.mutate({ id: anime.id, favorite: false })}
      >
        <BookmarkX size={16} />
      </button>
    </li>
  );
}

export function FavoritesPage() {
  const { t } = useTranslation();
  const { data = [] } = useQuery({
    queryKey: [ANIMES, "favorites", "all"],
    queryFn: () => unwrap(commands.listFavorites()),
  });
  // Order shown while the new one is being saved, so the row does not jump back.
  const [pending, setPending] = useState<Anime[] | null>(null);
  const items = pending ?? data;

  const reorder = useMutation({
    mutationFn: (ids: number[]) => unwrap(commands.reorderAnimeFavorites(ids)),
    onSettled: async () => {
      await invalidateAll();
      setPending(null);
    },
  });

  return (
    <>
      <h1 className="mb-8 text-display">{t("favorites.title")}</h1>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-10 text-center text-ink-muted">
          {t("favorites.empty")}
        </p>
      ) : (
        <DragDropProvider
          onDragEnd={(event) => {
            if (event.canceled) return;
            const next = move(items, event);
            if (next.every((a, i) => a.id === items[i].id)) return;
            setPending(next);
            reorder.mutate(next.map((a) => a.id));
          }}
        >
          <ol className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {items.map((a, i) => (
              <FavoriteRow key={a.id} anime={a} index={i} />
            ))}
          </ol>
        </DragDropProvider>
      )}
    </>
  );
}
