# Shiori (栞)

[English](README.md) | **Français**

Application desktop (Windows, Linux) de suivi d'animés, 100 % locale : pas de réseau, pas de compte. Interface en français et en anglais.

## Fonctionnalités

- CRUD des animés : titre (+ titre japonais), description, commentaire, note sur 5, image, saisons, statut, studio, plateforme, lien direct, tags.
- Planning hebdomadaire des sorties (lundi → dimanche), calculé à partir d'un épisode de référence.
- 5 derniers ajouts sur l'accueil.
- Bibliothèque paginée, triable et filtrable (statut, plateforme, note, tags).
- Paramètres : plateformes (nom, URL, couleur), tags, langue, export/import zip de la base et de ses images.

[![1](images/1.png)](images/1.png)

## Stack

- **Tauri 2** (Rust) + **SQLite** via `sqlx`, types TypeScript générés par `tauri-specta`
- **React 19**, TypeScript, Vite, Tailwind CSS v4, Radix UI, lucide-react
- TanStack Query / Router, react-hook-form + zod, i18next, date-fns
- Tests : Vitest + Testing Library, `cargo test` ; qualité : Biome, clippy, rustfmt

## Prérequis

- [Rust](https://rustup.rs/) stable
- [Bun](https://bun.sh/)
- Dépendances système Tauri : voir [tauri.app/start/prerequisites](https://tauri.app/start/prerequisites/)

## Démarrage

```sh
bun install
bun run tauri dev      # lance l'app en mode développement
bun run tauri build    # produit les installeurs (MSI/NSIS, AppImage/deb/rpm)
```

## Tests et qualité

```sh
bun run test           # tests front (Vitest)
bun run lint           # Biome
cd src-tauri && cargo test && cargo clippy
```

`src/bindings.ts` est généré : il se met à jour au lancement en debug ou via `cargo test export_bindings` (dans `src-tauri/`). Ne pas l'éditer à la main.

## Données

- Base : `shiori.db` dans le dossier de données de l'app (`app_data_dir`, ex. `~/.local/share/app.shiori.library/` sous Linux, `%APPDATA%\app.shiori.library\` sous Windows).
- Images : sous-dossier `images/` du même dossier.
- Migrations SQL : `src-tauri/migrations/`, appliquées au démarrage.
- L'export zip contient les données (`data.json`) et toutes les images utilisées. L'import remplace toutes les données et supprime les images que la sauvegarde n'utilise pas. Les anciennes sauvegardes `.json` ne sont plus importables.

## Structure

```
src/                 frontend React
  features/          anime, library, schedule, settings
  components/        composants partagés
  i18n/              fr.json, en.json
src-tauri/           backend Rust
  src/commands/      commandes Tauri (anime, platform, tag, image, settings, backup)
  migrations/        schéma SQLite
```
