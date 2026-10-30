import { useMutation } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { commands } from "../../bindings";
import { ConfirmDialog } from "../../components/ui";
import { type Anime, invalidateAll, unwrap } from "../../lib/api";
import { AnimeDetailDialog } from "./AnimeDetailDialog";
import { AnimeFormDialog } from "./AnimeFormDialog";

interface AnimeDialogs {
  create: () => void;
  edit: (a: Anime) => void;
  show: (id: number) => void;
  remove: (a: Anime) => void;
}

const Ctx = createContext<AnimeDialogs | null>(null);

export function useAnimeDialogs() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAnimeDialogs outside AnimeDialogsProvider");
  return ctx;
}

/** Owns the create/edit form, the detail sheet and the delete confirmation, reachable from anywhere. */
export function AnimeDialogsProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  // `undefined` = closed, `null` = create.
  const [editing, setEditing] = useState<Anime | null | undefined>(undefined);
  const [formKey, setFormKey] = useState(0);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Anime | null>(null);

  const del = useMutation({
    mutationFn: (a: Anime) => unwrap(commands.deleteAnime(a.id)),
    onSuccess: (_, a) => {
      toast.success(t("anime.deleted", { title: a.title }));
      if (detailId === a.id) setDetailId(null);
      return invalidateAll();
    },
  });

  const open = (a: Anime | null) => {
    setFormKey((k) => k + 1); // fresh form state each time
    setEditing(a);
  };

  const api: AnimeDialogs = {
    create: () => open(null),
    edit: (a) => open(a),
    show: setDetailId,
    remove: setDeleting,
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      {editing !== undefined && (
        <AnimeFormDialog key={formKey} anime={editing} onClose={() => setEditing(undefined)} />
      )}
      {detailId != null && <AnimeDetailDialog id={detailId} onClose={() => setDetailId(null)} />}
      <ConfirmDialog
        open={deleting != null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("anime.confirmDelete", { title: deleting?.title })}
        body={t("anime.confirmDeleteBody")}
        confirmLabel={t("anime.delete")}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </Ctx.Provider>
  );
}
