import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open as openFile } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import type * as b from "@/bindings";
import { commands } from "@/bindings";
import i18n from "@/i18n";

export type { SortDir, SortKey, Status, Tag } from "@/bindings";
// What Rust sends (`_Serialize`) vs what Rust accepts (`_Deserialize`).
export type Anime = b.Anime_Serialize;
export type Platform = b.Platform_Serialize;
export type AnimeInput = b.AnimeInput_Deserialize;
export type AnimeQuery = b.AnimeQuery_Deserialize;
export type PlatformInput = b.PlatformInput_Deserialize;
export type VoiceActor = b.VoiceActor_Serialize;
export type VoiceActorInput = b.VoiceActorInput_Deserialize;

export const STATUSES = ["watching", "completed", "waiting_next_season", "dropped"] as const;

type Result<T> = { status: "ok"; data: T } | { status: "error"; error: string };

/** Turns a tauri-specta result into a thrown error, as TanStack Query expects. */
export async function unwrap<T>(p: Promise<Result<T>>): Promise<T> {
  const r = await p;
  if (r.status === "error") throw new Error(r.error);
  return r.data;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Number.POSITIVE_INFINITY, retry: false },
    mutations: { onError: (e) => toast.error(i18n.t("common.error", { message: e.message })) },
  },
});

/** Every query reading animes starts with this key, so one invalidation refreshes them all. */
export const ANIMES = "animes";

export function invalidateAll() {
  return queryClient.invalidateQueries();
}

export function usePlatforms() {
  return useQuery({ queryKey: ["platforms"], queryFn: () => unwrap(commands.listPlatforms()) });
}

export function useTags() {
  return useQuery({ queryKey: ["tags"], queryFn: () => unwrap(commands.listTags()) });
}

export function useToggleFavorite() {
  return useMutation({
    mutationFn: ({ id, favorite }: { id: number; favorite: boolean }) =>
      unwrap(commands.setAnimeFavorite(id, favorite)),
    onSuccess: invalidateAll,
  });
}

export function useVoiceActors() {
  return useQuery({ queryKey: ["voiceActors"], queryFn: () => unwrap(commands.listVoiceActors()) });
}

export const voiceActorName = (v: VoiceActor) => `${v.firstName} ${v.lastName}`;

/** Asks for an image file and imports it. Returns its stored name, or null when cancelled. */
export async function pickImage(): Promise<string | null> {
  const file = await openFile({
    multiple: false,
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp"] }],
  });
  return file ? unwrap(commands.importImage(file)) : null;
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => unwrap(commands.getSettings()) });
}

/** URL of an imported image (`thumb` for the 100 px square used by the schedule). */
export function useImageUrl(name: string | null, thumb = false): string | null {
  const { data: dir } = useQuery({ queryKey: ["imagesDir"], queryFn: () => commands.imagesDir() });
  if (!name || !dir) return null;
  const file = thumb ? name.replace(/\.webp$/, "_thumb.webp") : name;
  return convertFileSrc(`${dir}/${file}`);
}
