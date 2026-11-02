import { useSyncExternalStore } from "react";

export const THEME_MODES = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const THEME_SETTING = "theme";

const media = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
let mode: ThemeMode = "system";

export const isThemeMode = (v: unknown): v is ThemeMode => THEME_MODES.includes(v as ThemeMode);

/** Theme actually shown: `system` resolves to the OS preference. */
export function resolvedTheme(): "light" | "dark" {
  if (mode !== "system") return mode;
  return media.matches ? "dark" : "light";
}

function apply() {
  document.documentElement.dataset.theme = resolvedTheme();
  for (const l of listeners) l();
}

export function setThemeMode(m: ThemeMode) {
  mode = m;
  apply();
}

media.addEventListener("change", () => {
  if (mode === "system") apply();
});
apply();

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTheme() {
  const snapshot = useSyncExternalStore(subscribe, () => `${mode}:${resolvedTheme()}`);
  const [m, resolved] = snapshot.split(":") as [ThemeMode, "light" | "dark"];
  return { mode: m, resolved };
}
