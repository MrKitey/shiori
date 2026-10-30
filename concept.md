# Objectifs : créer une librairie pour le suivi d'animés

Infos:
- Nom : Shiori (栞, « marque-page »)
- Application Desktop Windows, Linux
- Languages, Framworks, librairies : proposer des solutions modernes et performantes /!\
- Langues Français et Anglais
- Full local, pas de connexion, ni authentification
- CRUD
- Anime model:
  - Titre
  - Titre japonais(optionel)
  - Description(optionel)
  - Commentaire de l'utilisateur(optionel)
  - Note sur 5 (defaut 3)
  - Image(optionel)
  - Nombre de saisons(defaut 1)
  - Statut de l'anime (En cours, Terminé, Attente prochaine saison, Abandonné)
  - Date d'ajout
  - Date de dernière modification
  - Date de sortie épisode
  - Studio(optionel)
  - Plateforme (voir Plateforme model)
  - Tags (voir Tags model)

- Tags model:
  - Nom

- Plateforme model:
  - Nom
  - URL
  - Couleur

- Librairie icons : Lucide https://lucide.dev/

- HUD:
  - Header : contenu à determiné (Bouton "Add anime" à droite)
  - Main:
    - Planning de sortie épisodes, Dans chaque jour, les épisodes sont triés et regroupés par heure de sortie, Lundi au dimanche, 7 colonnes Titre Jour(Lundi) + date(5 dec.) puis x ligne par colonne en fonction des épisodes, affichage uniquement episode anime en cours et date de sortie valide, pour chaque anime afficher miniature image a gauche(max 50x50px), a droite titre + en dessous Ép.x
    - Afficher les 5 derniers ajouts sur une seule rangée / 5 colonnes, 1 colonne = 1 anime = format Card
    - Afficher tout les animes(format Card) par tri(tris à determiner) Date ajout DESC par defaut, pagination (10 par page, 5 par rangée) + filtres(à déterminer)

# Couleurs et typographie

## Couleurs (thème Nuit)

| Token          | Valeur    | Usage                                                                        |
| -------------- | --------- | ---------------------------------------------------------------------------- |
| `surface-100`  | `#14121a` | Fond de page.                                                                |
| `surface-200`  | `#1f1c28` | Cartes de série, panneaux, champs.                                           |
| `line`         | `#3a3547` | Filets, bordures de carte, segments d'épisodes non vus.                      |
| `ink`          | `#f2eef8` | Texte principal sur surface-100 et surface-200.                              |
| `ink-muted`    | `#a8a1b8` | Métadonnées (studio, saison, nombre d'épisodes) sur surface-100/200.         |
| `brand`        | `#ff6b8b` | Couleur Shiori (sakura) : action principale, épisodes vus, note active.      |
| `ink-on-brand` | `#1a0f14` | Texte et icônes posés sur brand, accent ou watching.                         |
| `accent`       | `#ffc94d` | Statut « À voir » et nouveaux épisodes sortis. Jamais pour du texte courant. |
| `watching`     | `#3ed6b8` | Statut « En cours ».                                                         |
| `dropped`      | `#6b6478` | Statut « Abandonné » ; toujours accompagné du libellé.                       |

## Typographie

### Familles

| Clé       | Pile CSS                                                          |
| --------- | ----------------------------------------------------------------- |
| `display` | `"Dela Gothic One", "Zen Kaku Gothic New", system-ui, sans-serif` |
| `sans`    | `"Zen Kaku Gothic New", system-ui, sans-serif`                    |

Polices hébergées sur Google Fonts : Dela Gothic One (400), Zen Kaku Gothic New (400, 500, 700).

### Règles d'usage

- `display` / `title` : en-têtes d'écran et de section uniquement, jamais pour du texte courant.
- `counter` : numéros d'épisode et compteurs `8 / 13`, chiffres tabulaires pour garder l'alignement.
- `caption` en `ink-muted` pour les métadonnées ; `label` pour les badges de statut.

### Styles

| Groupe | Style      | Famille | Taille | Interligne | Graisse |
| ------ | ---------- | ------- | ------ | ---------- | ------- |
| Titres | `display`  | display | 48px   | 52px       | 400     |
| Titres | `title`    | display | 24px   | 30px       | 400     |
| Texte  | `subtitle` | sans    | 18px   | 24px       | 700     |
| Texte  | `body`     | sans    | 15px   | 22px       | 400     |
| Texte  | `counter`  | sans    | 20px   | 24px       | 700     |
| Texte  | `caption`  | sans    | 13px   | 18px       | 500     |
| Texte  | `label`    | sans    | 11px   | 14px       | 700     |
