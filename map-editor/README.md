# Fantasy Cartographer — Éditeur de cartes de Grimoire

Éditeur de cartes fantasy (cartes tactiques de donjon et cartes régionales) intégré à
**Grimoire**, l'application de bureau pour Maîtres du Jeu. C'est un projet Svelte
autonome, développé dans ce dossier, que Grimoire ouvre dans une fenêtre dédiée.

L'éditeur sert à dessiner une carte de toutes pièces — terrain sculpté au pinceau,
tampons, tracés, textes — puis à l'envoyer en un clic sur la Table Virtuelle (VTT)
de Grimoire, murs et lumières compris. Le pont fonctionne dans les deux sens : une
carte de la scène VTT peut être rouverte dans l'éditeur pour être retravaillée.

## Fonctionnalités

- **Terrain raster sculpté et peint** : pinceaux d'ajout/retrait de terre et de
  peinture de textures, génération fractale (bruit de Perlin) pour îles, archipels
  et continents (`src/lib/terrainGenerator.ts`, panneau `SculptPanel`).
- **Tampons (stamps)** : bibliothèque d'éléments à poser sur la carte (arbres,
  montagnes, châteaux, villages, navires…), alimentée par le catalogue
  `src/lib/imported_stamps.json`, avec outil de dispersion (scatter) et
  accrochage (snap) réglable.
- **Textures** : catalogue de textures de fond et de peinture
  (`src/lib/imported_textures.json`, modale dédiée).
- **Tracés vectoriels** : chemins, routes et rivières en courbes de Bézier.
- **Textes et formes** : étiquettes calligraphiques (polices Cinzel, MedievalSharp…)
  et formes géométriques pour les salles.
- **Générateur de donjons** procédural (`src/lib/dungeonGenerator.ts`) et
  **presets** d'environnements complets (`src/lib/mapPresets.ts`) ; trois cartes
  d'exemple sont fournies dans `public/maps-prebuilt/`.
- **Calques** : arrière-plan, terrain, formes, tampons, tracés, textes et grille,
  affichables et verrouillables indépendamment.
- **Atmosphère** : filtres de carte, vignettage, overlay papier, et réglages
  célestes (modales `AtmosphereModal` et `CelestialModal`).
- **Outils de précision** : règle de mesure, minimap de navigation, guides,
  multi-sélection avec actions PAO (alignement, distribution, ordre d'empilement,
  duplication — `src/lib/pao.svelte.ts`), historique annuler/rétablir.
- **Projets** : sauvegarde/chargement en fichier JSON (format v2, terrain raster
  inclus en base64), auto-sauvegarde locale dans le navigateur (restauration après
  fermeture ou crash), export de la carte en image PNG.

## Articulation avec Grimoire

- **Ouverture** : depuis Grimoire, `openMapEditor()` / `openMapEditorWithMap()`
  (`src/lib/api.ts` du projet principal) appellent la commande Tauri
  `open_map_editor` (`src-tauri/src/commands/player_view.rs`), qui ouvre une
  fenêtre webview « map-editor » (1400×900).
  - En développement, la fenêtre charge le serveur Vite du présent dossier
    (`http://localhost:5174/`).
  - En production, elle charge `map-editor/index.html` depuis le `dist/` de
    l'application principale.
  - Hors Tauri (mode web), Grimoire ouvre simplement `/map-editor.html` dans un
    nouvel onglet.
- **Grimoire → Éditeur** : l'événement `open-map-in-editor` (événement Tauri ou
  `BroadcastChannel` `grimoire-map-bridge`) transmet soit une image à charger en
  calque de fond, soit un projet JSON complet à rouvrir.
- **Éditeur → Grimoire** : le bouton d'envoi émet `map-send-to-grimoire` avec le
  rendu PNG de la carte, ses dimensions, la taille de grille, les murs et lumières
  VTT (`vttWalls` / `vttLights`) et le projet JSON — la carte arrive directement
  sur la table virtuelle active.

## Développement

Prérequis : Node.js et les dépendances installées (`npm install` dans ce dossier ;
le script de pré-démarrage utilise aussi `../scripts/` à la racine du dépôt).

Lancement conjoint avec l'application principale (recommandé), depuis la racine
du dépôt Grimoire :

```sh
npm run vite-dev
```

`concurrently` démarre alors les deux serveurs Vite : Grimoire sur le port 5173
et le Map Editor sur le port **5174** (strict). C'est cette adresse que la fenêtre
Tauri de développement vient charger.

Lancement du seul éditeur, depuis ce dossier :

```sh
npm run dev
```

Scripts disponibles (voir `package.json`) :

| Script            | Effet                                                                 |
| ----------------- | --------------------------------------------------------------------- |
| `npm run dev`     | Serveur de développement Vite (précédé de la génération du catalogue) |
| `npm run build`   | Build de production vers `../dist/map-editor`                         |
| `npm run preview` | Prévisualisation du build                                             |
| `npm run check`   | `svelte-check` + `tsc` (vérification de types)                        |

## Construction

Le build de production est intégré à celui de Grimoire : le script `build` à la
racine du dépôt enchaîne `vite build` (application principale) puis
`npm run build --prefix map-editor`. La sortie de l'éditeur est écrite dans
`../dist/map-editor` (voir `build.outDir` dans `vite.config.ts`), avec `base: './'`
et des chunks séparés pour le vendeur et les catalogues (`stamps-catalog`,
`textures-catalog`), afin d'être servie comme page statique par l'application Tauri.

Avant chaque dev/build, les hooks `predev`/`prebuild` exécutent
`../scripts/generate-stamps-catalog.mjs`, qui fragmente le catalogue de tampons
(`src/lib/imported_stamps.json`) en un manifeste léger, un registre d'identifiants
et des fragments JSON par sous-catégorie (`stamps_manifest.json`,
`stamps_registry.json`, `stamps_fragments/`), chargés à la demande. Ces sorties
sont gitignorées et régénérées automatiquement (`--if-missing` en dev).

## Structure du dossier

```
map-editor/
├── index.html                  # Page d'entrée (« Fantasy Cartographer »)
├── src/
│   ├── main.ts                 # Montage de l'application Svelte
│   ├── App.svelte              # Coquille : barres d'outils, modales, pont Grimoire
│   ├── components/
│   │   ├── MapCanvas.svelte    # Canevas central (rendu et interactions)
│   │   ├── LeftToolbar.svelte  # Outils : sélection, pinceau, tampons, tracés…
│   │   ├── TopPanel.svelte / RightPanel.svelte / QuickActionBar.svelte
│   │   ├── Minimap.svelte
│   │   ├── panels/SculptPanel.svelte
│   │   └── *Modal.svelte       # Catalogues, calques, atmosphère, presets, raccourcis…
│   └── lib/
│       ├── stores/mapStore.svelte.ts  # État central de la carte + historique
│       ├── terrainGenerator.ts        # Génération fractale de terrain
│       ├── dungeonGenerator.ts        # Génération procédurale de donjons
│       ├── mapPresets.ts              # Environnements prédéfinis
│       ├── stampsCatalog.svelte.ts / celestialCatalog.ts
│       ├── pao.svelte.ts              # Actions sur la multi-sélection
│       ├── imported_stamps.json       # Catalogue de tampons (source)
│       └── imported_textures.json     # Catalogue de textures (source)
└── public/
    ├── assets/stamps/          # Tampons PNG fournis
    ├── assets/textures/        # Textures PNG fournies
    └── maps-prebuilt/          # Cartes d'exemple (JSON)
```

## Stack technique

- **Svelte 5** (runes, `$state`) + **TypeScript**, bundlé par **Vite 8**
  (`@sveltejs/vite-plugin-svelte`).
- **Canvas 2D** pour le rendu de la carte (`MapCanvas.svelte`).
- **`@tauri-apps/api` v2** pour le pont par événements avec l'application
  Grimoire (repli `BroadcastChannel` hors Tauri).
- Vérification : `svelte-check` et `tsc` ; Playwright présent en dépendance de
  développement.
- Polices cartographiques chargées via Google Fonts (Cinzel, Macondo,
  MedievalSharp, Uncial Antiqua, Inter).

## Notes

- **Médias Google Drive** : en développement, le proxy Vite `/drive-media`
  (voir `vite.config.ts`) relaie les médias hébergés sur Drive en corrigeant
  leur `Content-Type`, que Drive sert sinon en `application/octet-stream`. En
  production, c'est le protocole personnalisé Tauri `grimoiremedia` qui prend
  le relais.
- Le dossier `public/assets/stamps/` n'embarque qu'un jeu de tampons de base :
  le gros du catalogue vient de `imported_stamps.json`.
