import { ChevronLeft, ChevronRight, ImageOff, Star, X } from "lucide-react";
import { AlertDialog, Dialog, Tooltip as RadixTooltip } from "radix-ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { type Status, useImageUrl } from "@/lib/api";

export function Modal({
  open,
  onOpenChange,
  title,
  children,
  className = "max-w-2xl",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className={`fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface-100 p-6 shadow-2xl ${className}`}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <Dialog.Title className="text-title">{title}</Dialog.Title>
            <Dialog.Close className="btn-ghost p-1" aria-label={t("anime.close")}>
              <X size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body?: string;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface-100 p-6 shadow-2xl">
          <AlertDialog.Title className="text-subtitle">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-ink-muted">{body ?? ""}</AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel className="btn-outline">{t("common.cancel")}</AlertDialog.Cancel>
            <AlertDialog.Action className="btn-primary" onClick={onConfirm}>
              {confirmLabel ?? t("common.confirm")}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

const STATUS_STYLE: Record<Status, string> = {
  watching: "bg-watching text-ink-on-brand",
  waiting_next_season: "bg-accent text-ink-on-brand",
  completed: "bg-brand text-ink-on-brand",
  dropped: "bg-dropped text-ink",
};

export function StatusBadge({ status }: { status: Status }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-label uppercase ${STATUS_STYLE[status]}`}>
      {t(`status.${status}`)}
    </span>
  );
}

/** Read-only stars, or a radio-like input when `onChange` is given. */
export function Stars({
  value,
  onChange,
  size = 14,
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: number;
}) {
  const { t } = useTranslation();
  const label = t("anime.ratingValue", { value });
  if (!onChange) {
    return (
      <span role="img" aria-label={label} className="inline-flex text-brand">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={size}
            fill={n <= value ? "currentColor" : "none"}
            className={n > value ? "text-line" : ""}
          />
        ))}
      </span>
    );
  }
  return (
    <fieldset className="inline-flex gap-1 text-brand">
      <legend className="sr-only">{t("anime.rating")}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label
          key={n}
          className="cursor-pointer rounded p-0.5 has-focus-visible:outline-2 has-focus-visible:outline-brand"
        >
          <input
            type="radio"
            name="rating"
            className="sr-only"
            checked={n === value}
            onChange={() => onChange(n)}
            aria-label={t("anime.ratingValue", { value: n })}
          />
          <Star
            size={size}
            fill={n <= value ? "currentColor" : "none"}
            className={n > value ? "text-line" : ""}
          />
        </label>
      ))}
    </fieldset>
  );
}

export function AnimeImage({
  name,
  alt,
  thumb = false,
  className,
}: {
  name: string | null;
  alt: string;
  thumb?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const src = useImageUrl(name, thumb);
  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-surface-200 text-ink-muted ${className}`}>
        <ImageOff size={thumb ? 16 : 32} aria-label={t("anime.noImage")} />
      </div>
    );
  }
  return <img src={src} alt={alt} className={`object-cover ${className}`} loading="lazy" />;
}

/** Styled hover tooltip. `children` must be a single element that accepts a ref, like a button. */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side="top"
            sideOffset={4}
            className="z-60 max-w-64 rounded-md border border-line bg-surface-200 px-2 py-1 text-caption text-ink shadow-xl"
          >
            {content}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}

export function PlatformDot({ color }: { color: string }) {
  return (
    <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />
  );
}

/** First, last and the pages around `page`; `null` marks a gap. */
export function pageNumbers(page: number, pageCount: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let p = 1; p <= pageCount; p++) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 2) out.push(p);
    else if (out.at(-1) !== null) out.push(null);
  }
  return out;
}

export function Pagination({
  page,
  pageCount,
  onPage,
}: {
  page: number;
  pageCount: number;
  onPage: (p: number) => void;
}) {
  const { t } = useTranslation();
  if (pageCount <= 1) return null;
  return (
    <nav
      className="mt-6 flex items-center justify-center gap-1"
      aria-label={t("library.page", { page, total: pageCount })}
    >
      <button
        type="button"
        className="btn-ghost"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label={t("library.prevPage")}
      >
        <ChevronLeft size={18} />
      </button>
      {pageNumbers(page, pageCount).map((p, i) =>
        p === null ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: gaps have no identity
          <span key={`gap${i}`} aria-hidden className="px-1 text-ink-muted">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-current={p === page ? "page" : undefined}
            onClick={() => onPage(p)}
            className={`btn min-w-9 tabular-nums ${p === page ? "bg-brand text-ink-on-brand" : "text-ink hover:bg-surface-200"}`}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className="btn-ghost"
        disabled={page >= pageCount}
        onClick={() => onPage(page + 1)}
        aria-label={t("library.nextPage")}
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}

export function Section({
  title,
  actions,
  children,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-title">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
