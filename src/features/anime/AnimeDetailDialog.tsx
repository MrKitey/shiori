import { useQuery } from "@tanstack/react-query";
import { openUrl } from "@tauri-apps/plugin-opener";
import { format, parseISO } from "date-fns";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { commands } from "@/bindings";
import { AnimeImage, Modal, PlatformDot, Stars, StatusBadge } from "@/components/ui";
import { dateLocale } from "@/i18n";
import { ANIMES, unwrap, usePlatforms, useVoiceActors, voiceActorName } from "@/lib/api";
import { useAnimeDialogs } from "./AnimeDialogs";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

export function AnimeDetailDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useTranslation();
  const dialogs = useAnimeDialogs();
  const { data: anime } = useQuery({
    queryKey: [ANIMES, "one", id],
    queryFn: () => unwrap(commands.getAnime(id)),
  });
  const platform = usePlatforms().data?.find((p) => p.id === anime?.platformId);
  const voiceActors = useVoiceActors().data ?? [];
  const link = anime?.url ?? platform?.url;
  const fmt = (iso: string, pattern = "PPp") => format(parseISO(iso), pattern, { locale: dateLocale() });

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={anime?.title ?? ""} className="max-w-3xl">
      {anime && (
        <div className="grid grid-cols-[220px_1fr] gap-6">
          <AnimeImage
            name={anime.imagePath}
            alt=""
            className="aspect-2/3 w-full rounded-md border border-line"
          />
          <div className="flex min-w-0 flex-col gap-4">
            {anime.titleJa && (
              <p lang="ja" className="-mt-3 text-subtitle text-ink-muted">
                {anime.titleJa}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={anime.status} />
              <Stars value={anime.rating} size={18} />
            </div>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
              <Row label={t("anime.seasons")}>{anime.seasons}</Row>
              {anime.studio && <Row label={t("anime.studio")}>{anime.studio}</Row>}
              {anime.author && <Row label={t("anime.author")}>{anime.author}</Row>}
              {platform && (
                <Row label={t("anime.platform")}>
                  <span className="inline-flex items-center gap-2">
                    <PlatformDot color={platform.color} />
                    {link ? (
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 text-brand underline-offset-2 hover:underline"
                        onClick={() =>
                          openUrl(link).catch((e) => toast.error(t("common.error", { message: String(e) })))
                        }
                      >
                        {t("anime.openPlatform", { name: platform.name })} <ExternalLink size={14} />
                      </button>
                    ) : (
                      platform.name
                    )}
                  </span>
                </Row>
              )}
              {anime.releaseRefAt && (
                <Row label={t("anime.releaseRefAt")}>
                  {fmt(anime.releaseRefAt, "EEEE p")}
                  {anime.releaseRefEpisode != null && (
                    <span className="ml-2 text-ink-muted">
                      ({fmt(anime.releaseRefAt, "P")} — {t("anime.episode", { n: anime.releaseRefEpisode })})
                    </span>
                  )}
                </Row>
              )}
              {anime.tags.length > 0 && (
                <Row label={t("anime.tags")}>
                  <span className="flex flex-wrap gap-1.5">
                    {anime.tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="rounded-full border border-line px-2.5 py-0.5 text-caption"
                      >
                        {tag.name}
                      </span>
                    ))}
                  </span>
                </Row>
              )}
              <Row label={t("anime.createdAt")}>{fmt(anime.createdAt)}</Row>
              <Row label={t("anime.updatedAt")}>{fmt(anime.updatedAt)}</Row>
            </dl>
            {anime.characters.length > 0 && (
              <div>
                <h3 className="mb-2 text-caption text-ink-muted">{t("anime.characters")}</h3>
                <ul className="flex flex-col gap-2">
                  {anime.characters.map((c) => {
                    const va = voiceActors.find((v) => v.id === c.voiceActorId);
                    return (
                      <li key={c.id} className="flex items-center gap-2 rounded-md border border-line p-2">
                        <AnimeImage name={c.imagePath} alt="" thumb className="size-10 shrink-0 rounded" />
                        <span className="min-w-0 flex-1 truncate">{c.name}</span>
                        {va && (
                          <>
                            <span className="min-w-0 flex-1 truncate text-right text-ink-muted">
                              {voiceActorName(va)}
                            </span>
                            <AnimeImage
                              name={va.imagePath}
                              alt=""
                              thumb
                              className="size-10 shrink-0 rounded"
                            />
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {anime.description && <p className="whitespace-pre-line">{anime.description}</p>}
            {anime.userComment && (
              <blockquote className="border-l-2 border-brand pl-3 whitespace-pre-line text-ink-muted italic">
                {anime.userComment}
              </blockquote>
            )}
            <div className="mt-auto flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => dialogs.remove(anime)}>
                <Trash2 size={16} /> {t("anime.delete")}
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onClose();
                  dialogs.edit(anime);
                }}
              >
                <Pencil size={16} /> {t("anime.edit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
