# Récapitulatif des mises à jour et corrections (v0.8.30 → v0.8.32)

Date : 30 décembre 2026

---

## 1. Optimisations Frontend & Lazy-loading (`index.js` réduit de 53,6 %)

* **`src/App.svelte`** : passage en import dynamique (`{#await import(...)}`) pour les modales et vues secondaires (`MonitorPickerModal`, `SettingsModal`, `OllamaOnboardingModal`, `AddonStore`, `FeedbackModal`, `GmNotesDrawer`, `GraphView`, `Timeline`, `Calendar`, `TokenEditorModal`, `NarrationStudioModal`), ainsi que pour `Editor` et `MapCanvas`.
* **`src/components/Editor.svelte`**, **`src/components/Sidebar.svelte`** et **`src/components/AddonStore.svelte`** : lazy-loading de `PdfReaderModal` (isolant `pdfjs-dist` et `tesseract.js` hors du bundle de démarrage).
* **`src/components/VTTToolbar.svelte`** & **`src/components/herboriste/HerboristeModal.svelte`** : lazy-loading de `AddonStore`, `TokenEditorModal` et `HerboristeModal` (ajout de `initialOpen` avec `untrack`).
* **Gain mesuré sur le build Vite (`dist/assets/`)** :
  * `index-*.js` : **1 985,24 kB → 921,66 kB** (**-53,6 %**, soit `284,01 kB` gzip)
  * `index-*.css` : **787,98 kB → 321,17 kB** (**-59,2 %**, soit `52,84 kB` gzip)
  * `HerboristeModal` (`686,78 kB` JS / `304,93 kB` CSS) et `Editor` (`133,71 kB` JS / `39,09 kB` CSS) sont extraits en chunks séparés chargés à la demande.

---

## 2. Corrections Svelte 5, Accessibilité & CSS (`0 erreur, 0 avertissement`)

Les **68 avertissements** initiaux de `svelte-check` ont été réduits à **0** :

* **Réactivité Svelte 5 (`state_referenced_locally`)** :
  * `src/components/herboriste/AlchemicalWorkshop.svelte` : remplacement du `$state(recipes[0])` figé par `selectedRecipeId` + `$derived`.
  * `src/components/herboriste/MerchantMarketView.svelte` : initialisation de `currentPatience` depuis `MERCHANTS_NPC[0].patience`.
  * `src/components/herboriste/AdvancedAlchemicalLab.svelte`, `BestiaryView.svelte`, `ForgeWorkshopView.svelte` : directives `svelte-ignore state_referenced_locally` sur les props conservées pour compatibilité API.
* **Accessibilité (`a11y_*`) & CSS** :
  * Conversion des lignes cliquables en `<button type="button">` dans `src/components/VTTToolbar.svelte`.
  * Fermeture clavier (`Escape`), `role="dialog"`, `tabindex="-1"` et association `<label>`/`<span>` dans `NarrationStudioModal.svelte`, `SceneRunnerBar.svelte`, `TokenEditorModal.svelte`, `PlayerQuickDock.svelte`, `MapCanvas.svelte`, `AddonStore.svelte`, `BotanicalGreenhouseView.svelte`, `JewelryEncrustingWorkshopView.svelte`, `MerchantMarketView.svelte`, `FungariumMycologyView.svelte`, `PlantDetailModal.svelte`, `HandoutGeneratorModal.svelte`, `HerboShareModal.svelte`, `SoundscapePlayer.svelte`, `HerboristeModal.svelte`, `ApothecarySatchelView.svelte`, `AdvancedAlchemicalLab.svelte`.
  * Suppression des sélecteurs CSS inutilisés (`.minimap-collapsed` dans `MapCanvas.svelte`, `.map-action-col` dans `PlayerQuickDock.svelte`) et ajout des propriétés standards (`line-clamp`, `appearance`).

---

## 3. Nettoyage Backend Rust (`src-tauri`)

* **`src-tauri/Cargo.toml`** : suppression des deux dépendances inutilisées (`notify` et `pulldown-cmark`) — `cargo check` passe désormais avec **0 erreur et 0 avertissement**.
* **Validation MSVC** : compilation et tests Rust vérifiés avec l'environnement Visual Studio Build Tools 2022 (`vcvars64.bat`).

---

## 4. Auto-Updater Natif 1-Clic & Simplification des Releases

* **Auto-updater natif Tauri (`latest.json`)** :
  * `src-tauri/tauri.conf.json` : endpoint configuré sur `https://github.com/LordMadTrix/grimoire/releases/latest/download/latest.json`.
  * `src-tauri/src/commands/update.rs` & `src-tauri/src/lib.rs` : ajout de la commande `install_native_update` (`tauri_plugin_updater::UpdaterExt` + `app.restart()`).
  * `src/lib/api.ts` & `src/components/UpdateModal.svelte` : bouton **« ⚡ Mettre à jour »** avec installation directe et repli vers le navigateur en cas d'échec ou de mode dev.
* **Signature CI & `update.json`** :
  * Configuration du secret GitHub `TAURI_SIGNING_PRIVATE_KEY` et transmission dans `.github/workflows/build.yml`.
  * Mise à jour automatique de `update.json` dans `.github/workflows/build.yml` lors de chaque release `v*`.
  * Synchronisation automatique des URLs dans `latest.json` après renommage des assets par `scripts/normalize-release-assets.sh`.
* **Simplification des assets publiés** :
  * Un seul APK Android (`Grimoire_Compagnon.apk`) dans `.github/workflows/build.yml` (suppression du doublon `app-release.apk`).
  * Un seul installateur Windows (`.exe` NSIS) via `bundle.targets` dans `src-tauri/tauri.conf.json` (`["nsis", "appimage", "deb", "dmg"]`) et adaptation de `scripts/generate-winget-manifest.sh`.

---

## 5. Debug & Correctifs Application Android (`player-companion`)

* **`src-tauri/src/commands/sw.js`** : exclusion des requêtes hors origine (`if (url.origin !== self.location.origin) return;`) pour ne pas intercepter les appels vers le serveur du MJ ni GitHub.
* **`src-tauri/src/commands/player_app.html`** :
  * Désactivation de l'enregistrement du Service Worker dans l'APK embarqué (`!isEmbeddedApk()`).
  * Ouverture du lien de mise à jour APK dans le navigateur système (`window.open(url, '_blank', 'noopener,noreferrer')`) au lieu de naviguer la WebView.
  * Vérification/demande de la permission caméra (`BS.checkPermissions()` / `BS.requestPermissions()`) avant le scan QR natif ML Kit.
* Synchronisation vers `player-companion/www/` via `node scripts/sync-companion.mjs`.

---

## 6. CI GitHub Actions & Tests Automatisés

* **`.github/workflows/ci.yml`** : exécution automatique sur `push` (`main`/`master`) et `pull_request` de `npm run check`, `npm run check --prefix map-editor`, `npm test`, `npm run build` et `cargo check --manifest-path src-tauri/Cargo.toml`.
* **`scripts/tests/parsers.test.mjs`** : ajout de 5 tests unitaires pour `parseCharacterMd` et `segmentPageIntoNarrativeCards` (`96/96` tests Node passés).
* **`scripts/e2e-smoke.mjs` (`npm run test:e2e`)** : test de fumée Playwright validant `AccueilMj` → `App`, bascule Éditeur, Paramètres et Guide de l'Herboriste avec `0` erreur JS.

---

## 7. Versions & Vérifications Finales

* **Releases déclenchées** : `v0.8.31` puis **`v0.8.32`** (`6fb5363` sur `main`).
* **État des vérifications** :
  * `npm run check` : ✅ 0 erreur, 0 avertissement
  * `npm run check --prefix map-editor` : ✅ 0 erreur, 0 avertissement
  * `npm test` : ✅ 96/96 tests passés
  * `npm run test:e2e` : ✅ réussi (0 erreur JS)
  * `npm run build` : ✅ réussi
  * `cargo check --manifest-path src-tauri/Cargo.toml` : ✅ 0 erreur, 0 avertissement
  * `cargo test --manifest-path src-tauri/Cargo.toml` (hors sandbox) : ✅ 12/12 passés (5 ignorés Ollama/Edge-TTS)
