import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "../../bindings";
import { type Tag, unwrap, useTags } from "../../lib/api";

/** Multi-select of tags with on-the-fly creation. */
export function TagPicker({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const tags = useTags().data ?? [];
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  const selected = tags.filter((tag) => value.includes(tag.id));
  const query = text.trim().toLowerCase();
  const options = tags.filter((tag) => !value.includes(tag.id) && tag.name.toLowerCase().includes(query));
  const exists = tags.some((tag) => tag.name.toLowerCase() === query);

  const add = (tag: Tag) => {
    onChange([...value, tag.id]);
    setText("");
  };

  const create = useMutation({
    mutationFn: (name: string) => unwrap(commands.createTag(name)),
    onSuccess: async (tag) => {
      await qc.invalidateQueries({ queryKey: ["tags"] });
      if (!value.includes(tag.id)) add(tag);
    },
  });

  const optionClass =
    "flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-caption hover:bg-surface-100 focus-visible:bg-surface-100";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {selected.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-caption"
        >
          {tag.name}
          <button
            type="button"
            aria-label={t("anime.removeTag", { name: tag.name })}
            onClick={() => onChange(value.filter((id) => id !== tag.id))}
            className="cursor-pointer text-ink-muted hover:text-ink"
          >
            <X size={12} />
          </button>
        </span>
      ))}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className="btn-ghost px-2 py-1" aria-label={t("anime.addTag")}>
          <Plus size={14} /> {t("anime.tags")}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            className="z-[60] w-64 rounded-md border border-line bg-surface-200 p-2 shadow-xl"
          >
            <input
              className="field mb-2 py-1.5"
              placeholder={t("anime.addTag")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (options[0]) add(options[0]);
                else if (query && !exists) create.mutate(text.trim());
              }}
            />
            <div className="max-h-48 overflow-y-auto">
              {options.map((tag) => (
                <button key={tag.id} type="button" className={optionClass} onClick={() => add(tag)}>
                  {tag.name}
                </button>
              ))}
              {query && !exists && (
                <button
                  type="button"
                  className={`${optionClass} text-brand`}
                  onClick={() => create.mutate(text.trim())}
                >
                  <Plus size={14} /> {t("anime.createTag", { name: text.trim() })}
                </button>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
