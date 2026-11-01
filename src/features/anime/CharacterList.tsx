import { ChevronDown, Plus, Trash2, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimeImage } from "@/components/ui";
import { useVoiceActors, voiceActorName } from "@/lib/api";

export interface CharacterValue {
  name: string;
  imagePath: string | null;
  voiceActorId: number | null;
}

/** Voice actor chooser with a search box, results listed below. */
function VoiceActorPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const { t } = useTranslation();
  const voiceActors = useVoiceActors().data ?? [];
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const selected = voiceActors.find((v) => v.id === value);
  const query = text.trim().toLowerCase();
  const options = voiceActors.filter((v) => voiceActorName(v).toLowerCase().includes(query));
  const pick = (id: number | null) => {
    onChange(id);
    setOpen(false);
    setText("");
  };
  const optionClass =
    "flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-caption hover:bg-surface-100 focus-visible:bg-surface-100";

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="btn-outline w-56 shrink-0 justify-start" aria-label={t("anime.voiceActor")}>
        {selected ? (
          <>
            <AnimeImage name={selected.imagePath} alt="" thumb className="size-[30px] shrink-0 rounded" />
            <span className="truncate">{voiceActorName(selected)}</span>
          </>
        ) : (
          <span className="text-ink-muted">{t("anime.noVoiceActor")}</span>
        )}
        <ChevronDown size={14} className="ml-auto shrink-0" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-60 w-64 rounded-md border border-line bg-surface-200 p-2 shadow-xl"
        >
          <input
            className="field mb-2 py-1.5"
            placeholder={t("anime.searchVoiceActor")}
            aria-label={t("anime.searchVoiceActor")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // keep the anime form from submitting
              if (options[0]) pick(options[0].id);
            }}
          />
          <div className="max-h-60 overflow-y-auto">
            {value != null && !query && (
              <button type="button" className={`${optionClass} text-ink-muted`} onClick={() => pick(null)}>
                {t("anime.noVoiceActor")}
              </button>
            )}
            {options.map((v) => (
              <button key={v.id} type="button" className={optionClass} onClick={() => pick(v.id)}>
                <AnimeImage name={v.imagePath} alt="" thumb className="size-[30px] shrink-0 rounded" />
                <span className="truncate">{voiceActorName(v)}</span>
              </button>
            ))}
            {options.length === 0 && (
              <p className="px-2 py-1 text-caption text-ink-muted">{t("anime.noVoiceActorFound")}</p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Editable list of an anime's characters, saved in this order. */
export function CharacterList({
  value,
  onChange,
  onPickImage,
}: {
  value: CharacterValue[];
  onChange: (v: CharacterValue[]) => void;
  onPickImage: (apply: (name: string) => void) => void;
}) {
  const { t } = useTranslation();
  const patch = (i: number, p: Partial<CharacterValue>) =>
    onChange(value.map((c, j) => (j === i ? { ...c, ...p } : c)));

  return (
    <div className="flex flex-col gap-2">
      {value.map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id before saving
        <div key={i} className="flex items-center gap-2">
          <div className="relative shrink-0">
            <button
              type="button"
              className="block cursor-pointer"
              aria-label={t("anime.characterImage", { name: c.name })}
              title={t("anime.chooseImage")}
              onClick={() => onPickImage((name) => patch(i, { imagePath: name }))}
            >
              <AnimeImage name={c.imagePath} alt="" thumb className="size-10 rounded border border-line" />
            </button>
            {c.imagePath && (
              <button
                type="button"
                className="absolute -top-1.5 -right-1.5 cursor-pointer rounded-full bg-surface-200 text-ink-muted hover:text-ink"
                aria-label={t("anime.removeImage")}
                onClick={() => patch(i, { imagePath: null })}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <input
            className="field py-1.5"
            placeholder={t("anime.characterName")}
            aria-label={t("anime.characterName")}
            required
            value={c.name}
            onChange={(e) => patch(i, { name: e.target.value })}
          />
          <VoiceActorPicker value={c.voiceActorId} onChange={(id) => patch(i, { voiceActorId: id })} />
          <button
            type="button"
            className="btn-ghost p-1.5"
            aria-label={t("anime.removeCharacter", { name: c.name })}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-ghost self-start px-2 py-1"
        onClick={() => onChange([...value, { name: "", imagePath: null, voiceActorId: null }])}
      >
        <Plus size={14} /> {t("anime.addCharacter")}
      </button>
    </div>
  );
}
