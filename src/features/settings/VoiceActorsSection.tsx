import { useMutation } from "@tanstack/react-query";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { type SubmitEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { commands } from "@/bindings";
import { AnimeImage, ConfirmDialog, Pagination, Section } from "@/components/ui";
import {
  invalidateAll,
  pickImage,
  unwrap,
  useVoiceActors,
  type VoiceActor,
  type VoiceActorInput,
  voiceActorName,
} from "@/lib/api";

const PER_PAGE = 10;
const EMPTY: VoiceActorInput = { lastName: "", firstName: "", imagePath: null };

function VoiceActorForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial: VoiceActorInput;
  onSubmit: (v: VoiceActorInput) => Promise<unknown>;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const { t } = useTranslation();
  const [v, setV] = useState(initial);
  // The backend only deletes the files no anime, character or voice actor uses.
  const imported = useRef<string[]>([]);
  const discardImported = () => {
    for (const name of imported.current) commands.discardImage(name);
    imported.current = [];
  };

  const choose = async () => {
    try {
      const name = await pickImage();
      if (!name) return;
      imported.current.push(name);
      setV((cur) => ({ ...cur, imagePath: name }));
    } catch (e) {
      toast.error(t("common.error", { message: (e as Error).message }));
    }
  };
  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!v.lastName.trim() || !v.firstName.trim()) return;
    await onSubmit(v);
    discardImported();
    if (!onCancel) setV(initial);
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="cursor-pointer"
        onClick={choose}
        aria-label={t("anime.chooseImage")}
        title={t("anime.chooseImage")}
      >
        <AnimeImage name={v.imagePath ?? null} alt="" thumb className="size-9 rounded border border-line" />
      </button>
      {v.imagePath && (
        <button
          type="button"
          className="btn-ghost p-1.5"
          onClick={() => setV({ ...v, imagePath: null })}
          aria-label={t("anime.removeImage")}
        >
          <X size={14} />
        </button>
      )}
      <input
        className="field w-48 py-1.5"
        placeholder={t("settings.lastName")}
        aria-label={t("settings.lastName")}
        required
        value={v.lastName}
        onChange={(e) => setV({ ...v, lastName: e.target.value })}
      />
      <input
        className="field w-48 py-1.5"
        placeholder={t("settings.firstName")}
        aria-label={t("settings.firstName")}
        required
        value={v.firstName}
        onChange={(e) => setV({ ...v, firstName: e.target.value })}
      />
      <button type="submit" className="btn-primary" aria-label={submitLabel} title={submitLabel}>
        {onCancel ? <Check size={16} /> : <Plus size={16} />}
        {!onCancel && submitLabel}
      </button>
      {onCancel && (
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            discardImported();
            onCancel();
          }}
          aria-label={t("common.cancel")}
        >
          <X size={16} />
        </button>
      )}
    </form>
  );
}

export function VoiceActorsSection() {
  const { t } = useTranslation();
  const voiceActors = useVoiceActors().data ?? [];
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<VoiceActor | null>(null);
  const [search, setSearch] = useState("");
  const [pageState, setPage] = useState(1);
  const query = search.trim().toLowerCase();
  const filtered = voiceActors.filter((v) => voiceActorName(v).toLowerCase().includes(query));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  // Deleting the last voice actor of the last page leaves it empty: stay on the last one.
  const page = Math.min(pageState, pageCount);
  const shown = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const done = () => invalidateAll();
  const create = useMutation({
    mutationFn: (v: VoiceActorInput) => unwrap(commands.createVoiceActor(v)),
    onSuccess: done,
  });
  const update = useMutation({
    mutationFn: ({ id, v }: { id: number; v: VoiceActorInput }) => unwrap(commands.updateVoiceActor(id, v)),
    onSuccess: () => {
      setEditing(null);
      return done();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => unwrap(commands.deleteVoiceActor(id)),
    onSuccess: done,
  });

  return (
    <Section title={t("settings.voiceActors")}>
      {voiceActors.length > 0 && (
        <div className="relative mb-3 w-64">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            className="field py-1.5 pl-9"
            placeholder={t("settings.searchVoiceActor")}
            aria-label={t("settings.searchVoiceActor")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      )}
      <ul className="mb-4 flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-200">
        {shown.length === 0 && (
          <li className="p-3 text-ink-muted">
            {t(voiceActors.length === 0 ? "settings.noVoiceActors" : "anime.noVoiceActorFound")}
          </li>
        )}
        {shown.map((v) => (
          <li key={v.id} className="flex items-center gap-3 p-3">
            {editing === v.id ? (
              <VoiceActorForm
                initial={{ lastName: v.lastName, firstName: v.firstName, imagePath: v.imagePath }}
                submitLabel={t("anime.save")}
                onSubmit={(input) => update.mutateAsync({ id: v.id, v: input })}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <>
                <AnimeImage name={v.imagePath} alt="" thumb className="size-9 rounded" />
                <span className="font-bold">{voiceActorName(v)}</span>
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    className="btn-ghost p-1.5"
                    onClick={() => setEditing(v.id)}
                    aria-label={`${t("anime.edit")} ${voiceActorName(v)}`}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost p-1.5"
                    onClick={() => setDeleting(v)}
                    aria-label={`${t("anime.delete")} ${voiceActorName(v)}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="mb-4">
        <Pagination page={page} pageCount={pageCount} onPage={setPage} />
      </div>
      <VoiceActorForm
        initial={EMPTY}
        submitLabel={t("settings.addVoiceActor")}
        onSubmit={create.mutateAsync}
      />
      <ConfirmDialog
        open={deleting != null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("settings.confirmDeleteVoiceActor", { name: deleting && voiceActorName(deleting) })}
        confirmLabel={t("anime.delete")}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </Section>
  );
}
