import "@/styles/theme.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { queryClient } from "@/lib/api";
import { isThemeMode, setThemeMode, THEME_SETTING, useTheme } from "@/lib/theme";
import { commands } from "./bindings";
import i18n from "./i18n";
import { router } from "./router";

// Apply the saved language and theme before the first render to avoid a flash.
const settings = await commands.getSettings().catch(() => null);
if (settings?.status === "ok" && settings.data.language) await i18n.changeLanguage(settings.data.language);
const savedTheme = settings?.status === "ok" ? settings.data[THEME_SETTING] : undefined;
if (isThemeMode(savedTheme)) setThemeMode(savedTheme);
i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});
document.documentElement.lang = i18n.language;

function ThemedToaster() {
  return <Toaster theme={useTheme().resolved} position="bottom-right" richColors />;
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <ThemedToaster />
    </QueryClientProvider>
  </StrictMode>,
);
