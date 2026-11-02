import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { open as openFile, save as saveFile } from "@tauri-apps/plugin-dialog";
import { Check, Download, FolderOpen, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { type SubmitEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { commands } from "@/bindings";
import { LanguageSelect } from "@/components/Header";
import { ConfirmDialog, PlatformDot, Section } from "@/components/ui";
import i18n from "@/i18n";
import { invalidateAll, type Platform, type PlatformInput, unwrap, usePlatforms, useTags } from "@/lib/api";
import { VoiceActorsSection } from "./VoiceActorsSection";

const EMPTY_PLATFORM: PlatformInput = { name: "", url: "", color: "#ff6b8b" };

function PlatformForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial: PlatformInput;
  onSubmit: (p: PlatformInput) => Promise<unknown>;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const { t } = useTranslation();
  const [p, setP] = useState(initial);
  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!p.name.trim()) return;
    await onSubmit({ ...p, url: p.url?.trim() || null });
    if (!onCancel) setP(initial);
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input
        type="color"
        aria-label={t("settings.platformColor")}
        value={p.color}
        onChange={(e) => setP({ ...p, color: e.target.value })}
        className="h-9 w-10 cursor-pointer rounded border border-line bg-surface-200"
      />
      <input
        className="field w-48 py-1.5"
        placeholder={t("settings.platformName")}
        aria-label={t("settings.platformName")}
        required
        value={p.name}
        onChange={(e) => setP({ ...p, name: e.target.value })}
      />
      <input
        type="url"
        className="field w-72 py-1.5"
        placeholder="https://…"
        aria-label={t("settings.platformUrl")}
        value={p.url ?? ""}
        onChange={(e) => setP({ ...p, url: e.target.value })}
      />
      <button type="submit" className="btn-primary" aria-label={submitLabel} title={submitLabel}>
        {onCancel ? <Check size={16} /> : <Plus size={16} />}
        {!onCancel && submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="btn-ghost" onClick={onCancel} aria-label={t("common.cancel")}>
          <X size={16} />
        </button>
      )}
    </form>
  );
}

function PlatformsSection() {
  const { t } = useTranslation();
  const platforms = usePlatforms().data ?? [];
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Platform | null>(null);

  const done = () => invalidateAll();
  const create = useMutation({
    mutationFn: (p: PlatformInput) => unwrap(commands.createPlatform(p)),
    onSuccess: done,
  });
  const update = useMutation({
    mutationFn: ({ id, p }: { id: number; p: PlatformInput }) => unwrap(commands.updatePlatform(id, p)),
    onSuccess: () => {
      setEditing(null);
      return done();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => unwrap(commands.deletePlatform(id)),
    onSuccess: done,
  });

  return (
    <Section title={t("settings.platforms")}>
      <ul className="mb-4 flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-200">
        {platforms.length === 0 && <li className="p-3 text-ink-muted">{t("settings.noPlatforms")}</li>}
        {platforms.map((p) => (
          <li key={p.id} className="flex items-center gap-3 p-3">
            {editing === p.id ? (
              <PlatformForm
                initial={{ name: p.name, url: p.url ?? "", color: p.color }}
                submitLabel={t("anime.save")}
                onSubmit={(input) => update.mutateAsync({ id: p.id, p: input })}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <>
                <PlatformDot color={p.color} />
                <span className="font-bold">{p.name}</span>
                {p.url && <span className="truncate text-caption text-ink-muted">{p.url}</span>}
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    className="btn-ghost p-1.5"
                    onClick={() => setEditing(p.id)}
                    aria-label={`${t("anime.edit")} ${p.name}`}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost p-1.5"
                    onClick={() => setDeleting(p)}
                    aria-label={`${t("anime.delete")} ${p.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <PlatformForm
        initial={EMPTY_PLATFORM}
        submitLabel={t("settings.addPlatform")}
        onSubmit={create.mutateAsync}
      />
      <ConfirmDialog
        open={deleting != null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("settings.confirmDeletePlatform", { name: deleting?.name })}
        confirmLabel={t("anime.delete")}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </Section>
  );
}

function TagsSection() {
  const { t } = useTranslation();
  const tags = useTags().data ?? [];
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: number; name: string } | null>(null);

  const done = () => invalidateAll();
  const create = useMutation({
    mutationFn: (n: string) => unwrap(commands.createTag(n)),
    onSuccess: () => {
      setName("");
      return done();
    },
  });
  const rename = useMutation({
    mutationFn: (tag: { id: number; name: string }) => unwrap(commands.renameTag(tag.id, tag.name)),
    onSuccess: () => {
      setEditing(null);
      return done();
    },
  });
  const remove = useMutation({ mutationFn: (id: number) => unwrap(commands.deleteTag(id)), onSuccess: done });

  return (
    <Section title={t("settings.tags")}>
      <ul className="mb-4 flex flex-wrap gap-2">
        {tags.length === 0 && <li className="text-ink-muted">{t("settings.noTags")}</li>}
        {tags.map((tag) =>
          editing?.id === tag.id ? (
            <li key={tag.id}>
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (editing.name.trim()) rename.mutate(editing);
                }}
              >
                <input
                  className="field w-40 py-1"
                  aria-label={t("settings.tagName")}
                  // biome-ignore lint/a11y/noAutofocus: the user just opened this editor
                  autoFocus
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                />
                <button type="submit" className="btn-ghost p-1.5" aria-label={t("anime.save")}>
                  <Check size={14} />
                </button>
              </form>
            </li>
          ) : (
            <li
              key={tag.id}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-200 py-0.5 pr-1 pl-3 text-caption"
            >
              {tag.name}
              <button
                type="button"
                className="btn-ghost p-1"
                onClick={() => setEditing(tag)}
                aria-label={`${t("anime.edit")} ${tag.name}`}
              >
                <Pencil size={12} />
              </button>
              <button
                type="button"
                className="btn-ghost p-1"
                onClick={() => setDeleting(tag)}
                aria-label={`${t("anime.delete")} ${tag.name}`}
              >
                <X size={12} />
              </button>
            </li>
          ),
        )}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate(name);
        }}
      >
        <input
          className="field w-64 py-1.5"
          placeholder={t("settings.tagName")}
          aria-label={t("settings.tagName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn-primary">
          <Plus size={16} /> {t("settings.addTag")}
        </button>
      </form>
      <ConfirmDialog
        open={deleting != null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("settings.confirmDeleteTag", { name: deleting?.name })}
        confirmLabel={t("anime.delete")}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </Section>
  );
}

function DataDirSection() {
  const { t } = useTranslation();
  const { data: dir } = useQuery({ queryKey: ["dataDir"], queryFn: () => commands.dataDir() });
  const open = useMutation({ mutationFn: () => unwrap(commands.openDataDir()) });

  return (
    <Section title={t("settings.dataDir")}>
      <p className="mb-4 text-ink-muted">{t("settings.dataDirHint")}</p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          className="field max-w-2xl py-1.5 font-mono text-caption"
          aria-label={t("settings.dataDir")}
          value={dir ?? ""}
        />
        <button type="button" className="btn-outline" onClick={() => open.mutate()}>
          <FolderOpen size={16} /> {t("settings.openDataDir")}
        </button>
      </div>
    </Section>
  );
}

const ZIP_FILTER = [{ name: "Zip", extensions: ["zip"] }];

function BackupSection() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);

  const exportData = async () => {
    const dest = await saveFile({
      defaultPath: `shiori-${new Date().toISOString().slice(0, 10)}.zip`,
      filters: ZIP_FILTER,
    });
    if (!dest) return;
    try {
      await unwrap(commands.exportData(dest));
      toast.success(t("settings.exported"));
    } catch (e) {
      toast.error(t("common.error", { message: (e as Error).message }));
    }
  };

  const importData = useMutation({
    mutationFn: (src: string) => unwrap(commands.importData(src)),
    onSuccess: async () => {
      toast.success(t("settings.imported"));
      await qc.invalidateQueries();
      const settings = await unwrap(commands.getSettings());
      if (settings.language) i18n.changeLanguage(settings.language);
    },
  });

  return (
    <Section title={t("settings.backup")}>
      <p className="mb-4 text-ink-muted">{t("settings.backupHint")}</p>
      <div className="flex gap-2">
        <button type="button" className="btn-outline" onClick={exportData}>
          <Download size={16} /> {t("settings.export")}
        </button>
        <button
          type="button"
          className="btn-outline"
          onClick={async () => {
            const src = await openFile({ multiple: false, filters: ZIP_FILTER });
            if (src) setPending(src);
          }}
        >
          <Upload size={16} /> {t("settings.import")}
        </button>
      </div>
      <ConfirmDialog
        open={pending != null}
        onOpenChange={(o) => !o && setPending(null)}
        title={t("settings.confirmImport")}
        onConfirm={() => pending && importData.mutate(pending)}
      />
    </Section>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="mb-8 text-display">{t("settings.title")}</h1>
      <Section title={t("settings.language")}>
        <LanguageSelect />
      </Section>
      <PlatformsSection />
      <TagsSection />
      <VoiceActorsSection />
      <DataDirSection />
      <BackupSection />
    </>
  );
}
