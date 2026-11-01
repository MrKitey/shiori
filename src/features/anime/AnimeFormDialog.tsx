import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";
import { commands } from "@/bindings";
import { DateTimePicker } from "@/components/DateTimePicker";
import { AnimeImage, Modal, Stars } from "@/components/ui";
import {
  type Anime,
  type AnimeInput,
  invalidateAll,
  pickImage,
  STATUSES,
  unwrap,
  usePlatforms,
} from "@/lib/api";
import { CharacterList } from "./CharacterList";
import { TagPicker } from "./TagPicker";

const optionalText = z.string().trim();

const schema = z.object({
  title: z.string().trim().min(1, "anime.titleRequired"),
  titleJa: optionalText,
  description: optionalText,
  userComment: optionalText,
  rating: z.number().int().min(1).max(5),
  imagePath: z.string().nullable(),
  seasons: z.number().int().min(1),
  status: z.enum(STATUSES),
  releaseRefAt: z.string(),
  releaseRefEpisode: z.number().int().min(0).nullable(),
  studio: optionalText,
  author: optionalText,
  platformId: z.number().nullable(),
  url: optionalText,
  tagIds: z.array(z.number()),
  characters: z.array(
    z.object({
      name: z.string().trim().min(1, "anime.characterNameRequired"),
      imagePath: z.string().nullable(),
      voiceActorId: z.number().nullable(),
    }),
  ),
});
type FormValues = z.infer<typeof schema>;

const orNull = (s: string) => (s === "" ? null : s);

function toValues(a: Anime | null): FormValues {
  return {
    title: a?.title ?? "",
    titleJa: a?.titleJa ?? "",
    description: a?.description ?? "",
    userComment: a?.userComment ?? "",
    rating: a?.rating ?? 3,
    imagePath: a?.imagePath ?? null,
    seasons: a?.seasons ?? 1,
    status: a?.status ?? "watching",
    releaseRefAt: a?.releaseRefAt ?? "",
    releaseRefEpisode: a?.releaseRefEpisode ?? null,
    studio: a?.studio ?? "",
    author: a?.author ?? "",
    platformId: a?.platformId ?? null,
    url: a?.url ?? "",
    tagIds: a?.tags.map((t) => t.id) ?? [],
    characters:
      a?.characters.map((c) => ({ name: c.name, imagePath: c.imagePath, voiceActorId: c.voiceActorId })) ??
      [],
  };
}

function toInput(v: FormValues): AnimeInput {
  return {
    ...v,
    titleJa: orNull(v.titleJa),
    description: orNull(v.description),
    userComment: orNull(v.userComment),
    studio: orNull(v.studio),
    author: orNull(v.author),
    url: orNull(v.url),
    releaseRefAt: orNull(v.releaseRefAt.slice(0, 16)), // drop seconds some pickers add
    releaseRefEpisode: v.releaseRefAt ? (v.releaseRefEpisode ?? 1) : null,
  };
}

const intOrNull = (s: string) => (s === "" ? null : Number.parseInt(s, 10));

export function AnimeFormDialog({ anime, onClose }: { anime: Anime | null; onClose: () => void }) {
  const { t } = useTranslation();
  const platforms = usePlatforms().data ?? [];
  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toValues(anime) });
  const [importing, setImporting] = useState(false);
  // Images imported during this session of the form, to clean up the ones not kept.
  const imported = useRef<string[]>([]);

  const imagePath = watch("imagePath");
  const status = watch("status");

  // The backend only deletes the files no anime, character or voice actor uses.
  const discardImported = () => {
    for (const name of imported.current) commands.discardImage(name);
    imported.current = [];
  };

  const save = useMutation({
    mutationFn: (input: AnimeInput) =>
      unwrap(anime ? commands.updateAnime(anime.id, input) : commands.createAnime(input)),
    onSuccess: async (saved) => {
      discardImported();
      toast.success(t(anime ? "anime.updated" : "anime.created", { title: saved.title }));
      onClose();
      await invalidateAll();
    },
  });

  const close = () => {
    discardImported();
    onClose();
  };

  const importImage = async (apply: (name: string) => void) => {
    setImporting(true);
    try {
      const name = await pickImage();
      if (!name) return;
      imported.current.push(name);
      apply(name);
    } catch (e) {
      toast.error(t("common.error", { message: (e as Error).message }));
    } finally {
      setImporting(false);
    }
  };

  const chooseCover = () => importImage((name) => setValue("imagePath", name, { shouldDirty: true }));

  const label = "mb-1 block text-caption text-ink-muted";

  return (
    <Modal
      open
      onOpenChange={(o) => !o && close()}
      title={t(anime ? "anime.editTitle" : "anime.new")}
      className="max-w-3xl"
    >
      <form
        onSubmit={handleSubmit((v) => save.mutate(toInput(v)))}
        className="grid grid-cols-[180px_1fr] gap-6"
      >
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="cursor-pointer rounded-md hover:brightness-110 disabled:cursor-wait"
            onClick={chooseCover}
            disabled={importing}
            aria-label={t("anime.chooseImage")}
            title={t("anime.chooseImage")}
          >
            <AnimeImage
              name={imagePath}
              alt={t("anime.image")}
              className="aspect-[2/3] w-full rounded-md border border-line"
            />
          </button>
          <button type="button" className="btn-outline" onClick={chooseCover} disabled={importing}>
            <ImagePlus size={16} /> {t("anime.chooseImage")}
          </button>
          {imagePath && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setValue("imagePath", null, { shouldDirty: true })}
            >
              <Trash2 size={16} /> {t("anime.removeImage")}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label htmlFor="title" className={label}>
              {t("anime.title")} *
            </label>
            <input
              id="title"
              className="field"
              // biome-ignore lint/a11y/noAutofocus: the user just opened this editor
              autoFocus
              aria-invalid={!!errors.title}
              {...register("title")}
            />
            {errors.title?.message && (
              <p role="alert" className="mt-1 text-caption text-brand">
                {t(errors.title.message)}
              </p>
            )}
          </div>
          <div className="col-span-2">
            <label htmlFor="titleJa" className={label}>
              {t("anime.titleJa")}
            </label>
            <input id="titleJa" lang="ja" className="field" {...register("titleJa")} />
          </div>
          <div>
            <label htmlFor="studio" className={label}>
              {t("anime.studio")}
            </label>
            <input id="studio" className="field" {...register("studio")} />
          </div>
          <div>
            <label htmlFor="author" className={label}>
              {t("anime.author")}
            </label>
            <input id="author" className="field" {...register("author")} />
          </div>
          <div>
            <label htmlFor="status" className={label}>
              {t("anime.status")}
            </label>
            <select id="status" className="field" {...register("status")}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="platformId" className={label}>
              {t("anime.platform")}
            </label>
            <select
              id="platformId"
              className="field"
              {...register("platformId", { setValueAs: (v) => (v === "" || v == null ? null : Number(v)) })}
            >
              <option value="">{t("anime.noPlatform")}</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label htmlFor="url" className={label}>
              {t("anime.url")}
            </label>
            <input id="url" type="url" placeholder="https://" className="field" {...register("url")} />
          </div>
          <div>
            <span className={label}>{t("anime.rating")}</span>
            <Controller
              control={control}
              name="rating"
              render={({ field }) => <Stars value={field.value} onChange={field.onChange} size={22} />}
            />
          </div>
          <div>
            <label htmlFor="seasons" className={label}>
              {t("anime.seasons")}
            </label>
            <input
              id="seasons"
              type="number"
              min={1}
              className="field"
              {...register("seasons", { valueAsNumber: true })}
            />
          </div>

          <fieldset
            className={`col-span-2 grid grid-cols-[1fr_140px] gap-4 rounded-md border p-3 ${status === "watching" ? "border-watching" : "border-line"}`}
          >
            <legend className="px-1 text-caption text-ink-muted">{t("anime.releaseHint")}</legend>
            <div>
              <label htmlFor="releaseRefAt" className={label}>
                {t("anime.releaseRefAt")}
              </label>
              <Controller
                control={control}
                name="releaseRefAt"
                render={({ field }) => (
                  <DateTimePicker id="releaseRefAt" value={field.value} onChange={field.onChange} />
                )}
              />
            </div>
            <div>
              <label htmlFor="releaseRefEpisode" className={label}>
                {t("anime.releaseRefEpisode")}
              </label>
              <input
                id="releaseRefEpisode"
                type="number"
                min={0}
                className="field"
                {...register("releaseRefEpisode", { setValueAs: intOrNull })}
              />
            </div>
          </fieldset>

          <div className="col-span-2">
            <span className={label}>{t("anime.tags")}</span>
            <Controller
              control={control}
              name="tagIds"
              render={({ field }) => <TagPicker value={field.value} onChange={field.onChange} />}
            />
          </div>
          <div className="col-span-2">
            <span className={label}>{t("anime.characters")}</span>
            <Controller
              control={control}
              name="characters"
              render={({ field }) => (
                <CharacterList value={field.value} onChange={field.onChange} onPickImage={importImage} />
              )}
            />
            {errors.characters && (
              <p role="alert" className="mt-1 text-caption text-brand">
                {t("anime.characterNameRequired")}
              </p>
            )}
          </div>
          <div className="col-span-2">
            <label htmlFor="description" className={label}>
              {t("anime.description")}
            </label>
            <textarea id="description" rows={3} className="field" {...register("description")} />
          </div>
          <div className="col-span-2">
            <label htmlFor="userComment" className={label}>
              {t("anime.userComment")}
            </label>
            <textarea id="userComment" rows={2} className="field" {...register("userComment")} />
          </div>
        </div>

        <div className="col-span-2 flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={close}>
            {t("anime.cancel")}
          </button>
          <button type="submit" className="btn-primary" disabled={save.isPending || importing}>
            {t("anime.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
