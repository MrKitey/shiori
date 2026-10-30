import "./styles/theme.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { commands } from "./bindings";
import i18n from "./i18n";
import { queryClient } from "./lib/api";
import { router } from "./router";

// Apply the saved language before the first render to avoid a flash of French.
const settings = await commands.getSettings().catch(() => null);
if (settings?.status === "ok" && settings.data.language) await i18n.changeLanguage(settings.data.language);
i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});
document.documentElement.lang = i18n.language;

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster theme="dark" position="bottom-right" richColors />
    </QueryClientProvider>
  </StrictMode>,
);
