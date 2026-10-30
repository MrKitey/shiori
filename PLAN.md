# Plan — Shiori (栞) : librairie de suivi d'animés

## Contexte

Le dépôt ne contient que `concept.md`. Objectif : créer de zéro une app desktop (Windows + Linux), 100 % locale (sans réseau ni authentification), en FR/EN, pour gérer (CRUD) une collection d'animés avec un planning hebdo des sorties, les derniers ajouts et une bibliothèque paginée et filtrable, avec le thème « Nuit » et la typographie définis dans le concept.

**Première étape d'exécution :** copier ce plan dans `anime-library/PLAN.md`.

## Stack (validée)

| Couche                 | Choix                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell desktop          | **Tauri 2** (Rust) → MSI/NSIS (Windows), AppImage/deb/rpm (Linux)                                                                                   |
| Frontend               | **React 19 + TypeScript + Vite**                                                                                                                    |
| Style                  | **Tailwind CSS v4** (tokens via `@theme`) + primitives **Radix UI** (Dialog, Select, Popover, DropdownMenu)                                         |
| Icônes                 | `lucide-react`                                                                                                                                      |
| Données                | **SQLite** côté Rust via `sqlx` (runtime queries + `sqlx::migrate!`) ; types TS générés par **tauri-specta**                                        |
| État serveur / routing | TanStack Query ; TanStack Router (vues : Accueil, Paramètres)                                                                                       |
| Formulaires            | react-hook-form + zod                                                                                                                               |
| i18n                   | i18next + react-i18next (`fr.json`, `en.json`) ; dates avec `date-fns` (+ locales `fr`, `enUS`)                                                     |
| Polices                | `@fontsource/dela-gothic-one`, `@fontsource/zen-kaku-gothic-new` (400/500/700) — auto-hébergées, car l'app est hors ligne (pas de Google Fonts CDN) |
| Plugins Tauri          | `dialog` (choix d'image), `fs` restreint, protocole `asset` pour afficher les images                                                                |
| Tests                  | Vitest + Testing Library (front), `cargo test` (Rust)                                                                                               |
| Qualité                | Biome (lint + format), clippy, rustfmt                                                                                                              |

## Modèle de données (migrations SQL)

- **platforms** : `id`, `name` (unique), `url`, `color` (hex)
- **tags** : `id`, `name` (unique)
- **animes** :
  - `id`, `title`, `title_ja?`, `description?`, `user_comment?`
  - `rating` INTEGER 1–5, défaut 3
  - `image_path?` (relatif au dossier images)
  - `seasons` INTEGER ≥1, défaut 1
  - `status` ENUM TEXT : `watching` (En cours) | `completed` (Terminé) | `waiting_next_season` (Attente prochaine saison) | `dropped` (Abandonné)
  - `created_at`, `updated_at` (UTC ISO, `updated_at` mis à jour par la commande update)
  - `release_ref_at?` (date/heure locale d'un épisode de référence) + `release_ref_episode?` (son n°)
  - `studio?`, `platform_id?` → FK platforms (ON DELETE SET NULL)
- **anime_tags** : (`anime_id`, `tag_id`), FK en ON DELETE CASCADE
- **settings** : clé/valeur (langue, tri par défaut)
- Index : `created_at`, `status`, `title`.

## Backend Rust (`src-tauri/`)

- `db.rs` : pool SQLite dans `app_data_dir/shiori.db`, migrations au démarrage.
- `models.rs` : structs serde + specta (`Anime`, `AnimeInput`, `Platform`, `Tag`, `AnimeQuery`, `Page<T>`).
- `commands/anime.rs` : `list_animes(query)` (tri, filtres, pagination → `{items,total}`), `recent_animes(limit=5)`, `get_anime`, `create_anime`, `update_anime`, `delete_anime` (supprime aussi l'image), `schedule_candidates()` (status=watching et date de réf. renseignée).
- `commands/platform.rs`, `commands/tag.rs` : CRUD complet.
- `commands/image.rs` : `import_image(src_path)` → copie + redimensionnement (crate `image`) vers `app_data_dir/images/<uuid>.webp` (carte ~480 px) et `<uuid>_thumb.webp` (100 px pour le planning).
- `commands/settings.rs` : get/set.
- Génération des bindings TS (`src/bindings.ts`) via tauri-specta en mode debug.

## Frontend (`src/`)

- `styles/theme.css` : `@theme` Tailwind avec les tokens couleur (`surface-100`, `surface-200`, `line`, `ink`, `ink-muted`, `brand`, `ink-on-brand`, `accent`, `watching`, `dropped`), les familles `display`/`sans` et les utilitaires typo (`text-display`, `text-title`, `text-subtitle`, `text-body`, `text-counter` avec `tabular-nums`, `text-caption`, `text-label`).
- Couleurs des statuts (correspondance proposée, à valider) : En cours → `watching`, Attente prochaine saison → `accent`, Abandonné → `dropped` (toujours avec son libellé), Terminé → `brand`. Badge en `text-label` avec `ink-on-brand` sur les fonds colorés.
- `i18n/` : `fr.json`, `en.json` ; langue persistée dans settings, FR par défaut.
- `lib/schedule.ts` (**pure, testée**) : pour une semaine lun→dim, `weeks = diffWeeks(startOfWeek(semaine), startOfWeek(ref))` ; `occurrence = ref + weeks×7 j` ; affichée si `weeks ≥ 0` et occurrence dans la semaine ; `épisode = ref_episode + weeks`. Regroupement par jour puis par heure (tri croissant).
- **Header** : logo/wordmark « Shiori » (police display), recherche rapide par titre, sélecteur de langue FR/EN, lien Paramètres (icône `Settings`), bouton principal « Ajouter un anime » à droite (`brand`, icône `Plus`).
- **Main (Accueil)** :
  1. `WeeklySchedule` : 7 colonnes, en-tête « Lundi » + « 5 déc. », navigation semaine précédente / suivante / aujourd'hui (aujourd'hui mis en évidence) ; dans chaque colonne, groupes par heure (`20:30`) ; chaque élément = miniature max 50×50 à gauche, titre puis « Ép. x » (`text-counter`/caption) à droite ; clic → fiche.
  2. `RecentAnimes` : 5 derniers ajouts, 1 rangée × 5 `AnimeCard`.
  3. `Library` : grille de 5 colonnes, 10 par page, `Pagination`.
     - Tris : date d'ajout (DESC par défaut), dernière modification, titre A→Z, note, prochaine sortie ; sens ASC/DESC.
     - Filtres : recherche texte (titre / titre JA), statut (multi), plateforme, tags (multi), note minimale, studio. Bouton « Réinitialiser ».
- `AnimeCard` : image (placeholder si absente), titre, titre JA en caption, badge statut, note (étoiles `brand`), plateforme (pastille couleur), saisons, studio en `ink-muted` ; menu Éditer/Supprimer.
- `AnimeFormDialog` (création/édition) : tous les champs, choix d'image via la boîte de dialogue native + aperçu, choix de plateforme, tags en multi-sélection avec création à la volée, date/heure de réf. + n° d'épisode (affichés surtout quand le statut est En cours).
- `AnimeDetailDialog` : fiche complète + lien vers la plateforme (ouverture dans le navigateur système).
- Confirmation avant suppression ; toasts (sonner).
- **Paramètres** : CRUD plateformes (nom, URL, sélecteur de couleur) et tags ; langue ; export/import JSON de la base (sauvegarde locale).

## Arborescence clé

```
anime-library/
  PLAN.md
  package.json, vite.config.ts, biome.json, tsconfig.json
  src/  main.tsx, routes/, components/, features/{anime,schedule,library,settings}/,
        lib/schedule.ts, i18n/, styles/theme.css, bindings.ts
  src-tauri/  Cargo.toml, tauri.conf.json, capabilities/, migrations/*.sql,
              src/{main.rs,lib.rs,db.rs,models.rs,commands/*}
  .github/workflows/release.yml   (tauri-action, matrice windows-latest + ubuntu-22.04)
```

## Ordre d'implémentation

1. Copier ce plan dans `PLAN.md` ; scaffolding `create-tauri-app` (React-TS), Tailwind v4, Biome, polices, thème.
2. Migrations SQLite + modèles + commandes CRUD Rust + bindings specta.
3. i18n + layout + Header.
4. CRUD plateformes/tags (Paramètres).
5. Formulaire anime + import d'image + cartes.
6. Bibliothèque (tri / filtres / pagination) + derniers ajouts.
7. `schedule.ts` + tests + `WeeklySchedule`.
8. Export/import JSON, finitions (états vides, accessibilité, focus clavier).
9. CI de build Windows/Linux.

## Vérification

- `pnpm test` : tests Vitest de `schedule.ts` (semaine en cours, référence future, changement d'heure, regroupement par heure) et des composants clés.
- `cargo test` : CRUD sur une base SQLite en mémoire, tri/filtres/pagination, cascade des tags.
- `pnpm tauri dev` : parcours manuel — créer plateformes/tags → ajouter 12 animes avec images → vérifier les 5 derniers ajouts, la pagination (2 pages), les tris/filtres, le planning (seuls les animes En cours avec une date ; bon n° d'épisode en naviguant entre les semaines), la bascule FR/EN, la suppression (image effacée), et le fonctionnement réseau coupé.
- `pnpm tauri build` sous Windows et Linux (CI) : installeurs générés et lancés.

---

## Avancement (mis à jour le 2026-10-30)

### Fait
| Étape | État | Détails |
|---|---|---|
| 1. Scaffolding | ✅ | `package.json` (pnpm), Vite, TS, Biome, Tailwind v4, polices `@fontsource`, `styles/theme.css` (tokens + utilitaires typo + `field`/`btn-*`), icônes générées depuis `public/logo.svg`. Fichiers écrits à la main (pas `create-tauri-app`). |
| 2. Backend Rust | ✅ | `migrations/0001_init.sql` (avec CHECK), `db.rs`, `models.rs`, `error.rs`, `commands/{anime,platform,tag,image,settings,backup}.rs`. Bindings `src/bindings.ts` générés au lancement debug et par `cargo test export_bindings`. |
| 3. i18n + layout + Header | ✅ | `i18n/{fr,en}.json`, langue persistée (`settings.language`), routeur TanStack (hash history), `components/Header.tsx`. |
| 4. Paramètres | ✅ | CRUD plateformes (nom, URL, couleur) et tags, langue, sauvegarde. |
| 5. Formulaire + images + cartes | ✅ | `AnimeFormDialog`, `TagPicker` (création à la volée), `AnimeDetailDialog`, `AnimeCard`, confirmation de suppression, toasts. |
| 6. Bibliothèque + derniers ajouts | ✅ | Tris (5 clés, ASC/DESC, dernier tri mémorisé dans `settings.librarySort`), filtres, pagination 10/page avec ellipses. |
| 7. Planning | ✅ | `lib/schedule.ts` + tests, `WeeklySchedule`. |
| 8. Export/import JSON + finitions | ✅ | États vides, aria (radios des étoiles, `aria-current`, libellés), focus visible. |
| 9. CI | ✅ (non exécutée) | `.github/workflows/release.yml` : job `check` (lint, tsc, vitest, fmt, clippy, cargo test) puis build matrice `windows-latest` + `ubuntu-22.04` via `tauri-action` (release brouillon sur tag `v*`, sinon artefacts). |

### Vérifié
- `cargo test` : 9/9 (CRUD, validation, tri/filtres/pagination, cascade tags / SET NULL plateforme, import/suppression d'image, aller-retour export/import, export des bindings).
- `cargo clippy --all-targets` : aucun avertissement. `cargo fmt` appliqué.
- `pnpm test` : 13/13 (`schedule.ts` dont changement d'heure, `WeeklySchedule`, `Pagination`, `Stars`).
- `pnpm lint`, `tsc`, `pnpm build` : OK.
- `pnpm tauri dev` : l'app compile et `shiori.exe` démarre (pas de panique au lancement). Aucune interaction testée.

### Écarts par rapport au plan
- Pas de plugin `fs` : la copie d'images et l'export/import passent par des commandes Rust ; plugins utilisés : `dialog`, `opener` (lien plateforme dans le navigateur).
- L'export JSON ne contient **pas** les images (seulement leurs noms de fichier).
- Filtre tags : l'anime doit avoir **tous** les tags choisis (ET).
- Recherche du header et recherche de la bibliothèque partagent le même paramètre d'URL `?q=`.
- Commande ajoutée : `discard_image` (supprime les images importées puis abandonnées dans le formulaire).
- `build.rs` + `windows-app-manifest.xml` : manifeste Common-Controls v6 intégré à tous les binaires, sinon les tests Rust plantent sous Windows (`STATUS_ENTRYPOINT_NOT_FOUND`).
- Types : ids/nombres en `i32` côté Rust (évite les `bigint` de specta).
- pnpm installé globalement (`npm i -g pnpm`), corepack étant cassé sur la machine.

### Reste à faire
- [ ] Parcours manuel `pnpm tauri dev` (section Vérification) : plateformes/tags → 12 animes avec images → 5 derniers ajouts, 2 pages, tris/filtres, planning (n° d'épisode en changeant de semaine), bascule FR/EN, suppression (image effacée), réseau coupé.
- [ ] Valider la correspondance couleurs ↔ statuts (cf. section Frontend).
- [ ] `pnpm tauri build` en local et premier passage de la CI (pousser une branche / un tag `v0.1.0`).
- [x] Commiter le travail.
- [ ] Optionnel : inclure les images dans la sauvegarde (zip), code-splitting du bundle (~710 kB JS, avertissement Vite), signature des installeurs.
