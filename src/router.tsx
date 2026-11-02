import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { Header } from "@/components/Header";
import { AnimeDialogsProvider } from "@/features/anime/AnimeDialogs";
import { FavoritesPage } from "@/features/favorites/FavoritesPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { HomePage } from "@/routes/HomePage";

const rootRoute = createRootRoute({
  component: () => (
    <AnimeDialogsProvider>
      <Header />
      <main className="mx-auto max-w-[1600px] px-6 py-8">
        <Outlet />
      </main>
    </AnimeDialogsProvider>
  ),
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s.q === "string" && s.q ? { q: s.q } : {},
  component: HomePage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const favoritesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/favorites",
  component: FavoritesPage,
});

// Hash history: the bundled app is served from a single index.html.
export const router = createRouter({
  routeTree: rootRoute.addChildren([homeRoute, favoritesRoute, settingsRoute]),
  history: createHashHistory(),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
