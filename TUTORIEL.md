# 📖 Le Grand Grimoire — Guide Encyclopédique de A à Z (v0.8.28)

> **L'Outil Ultime pour Maîtres du Jeu TTRPG**  
> *Lanceur Rapide & Fenêtres Libres · Séparer le Groupe · Boutiques & Carnet de Séance · Chronique de Séance & Précédemment · Jeu Entre Deux Séances · Pilote Auto pour les Joueurs Absents · Profils MJ & Diffusion de la Table sur TV / Chromecast · Moteur IA Intégré · Compagnon : Table du MJ trouvée par son Nom & Fiche conservée dans le Téléphone · Mises à jour de l'APK · Dérouleur de Scènes MJ (Scene Runner) · FX de Projectiles & Bruits de Pas VTT · Voix Divines & Démoniaques DSP · Log de Combat Chronologique & Résumé de Bataille IA Ollama · Auto-Scan Wi-Fi Mobile & Mode HUD de Table · Studio de Narration & Voix IA HD Multi-Acteurs (13 voix Edge-TTS) · Bulles de Dialogue & Halos Vocaux VTT synchronisés · Annonceur de Combat Épique · Murmures Secrets IA sur Smartphone · Répartie d'Improvisation PNJ · Balises SFX Synchronisées `[sfx: ...]` · Compagnon Joueur Autonome Offline-First (Android APK & Apple iPhone/iPad PWA) · Table Virtuelle PixiJS v8 · IA Locale Ollama*

---

## 📑 Sommaire Général

1. [Introduction & Philosophie de Grimoire](#1-introduction--philosophie-de-grimoire)
2. [Installation & Premier Démarrage](#2-installation--premier-démarrage)
3. [Structure Optimale d'un Coffre (Vault)](#3-structure-optimale-dun-coffre-vault)
4. [L'Éditeur Markdown & Wiki Intelligent (CodeMirror 6 + FTS5)](#4-léditeur-markdown--wiki-intelligent-codemirror-6--fts5)
5. [Cartographie : Import, Fantasy Map Editor & Donjons Procéduraux](#5-cartographie--import-fantasy-map-editor--donjons-procéduraux)
6. [La Table Virtuelle (VTT), Éclairage Dynamique & Atmosphères Météo](#6-la-table-virtuelle-vtt-éclairage-dynamique--atmosphères-météo)
7. [Murs Line of Sight (LOS), Portes Interactives & Brouillard de Guerre](#7-murs-line-of-sight-los-portes-interactives--brouillard-de-guerre)
8. [Ambiance Sonore, Studio Cinéma d'Introduction & Playlists Audio](#8-ambiance-sonore-studio-cinéma-dintroduction--playlists-audio)
9. [Bibliothèque Céleste & Audio Grimoire (Streaming, Diffusion VTT & Packs)](#9-bibliothèque-céleste--audio-grimoire-streaming-diffusion-vtt--packs)
10. [Studio de Narration, Voix Neuronales IA & Immersion DSP](#10-studio-de-narration-voix-neuronales-ia--immersion-dsp-v0818)
11. [Gestion des Tokens, Visibilité MJ & ConditionWheel](#11-gestion-des-tokens-visibilité-mj--conditionwheel)
12. [Moteur de Combat & Résolution des Tests Opposés (SL Net WFRP)](#12-moteur-de-combat--résolution-des-tests-opposés-sl-net-wfrp)
13. [Journal de Campagne, Quêtes & Résumés de Session](#13-journal-de-campagne-quêtes--résumés-de-session)
14. [Compagnon Joueur Autonome Offline-First & Applications Dédiées](#14-compagnon-joueur-autonome-offline-first--applications-dédiées-v0817)
15. [Carnet Nomade du MJ (Version GSM & Dictée Vocale)](#15-carnet-nomade-du-mj-version-gsm-simplifiée--dictée-vocale)
16. [Assistant Narratif & IA Locale Ollama](#16-assistant-narratif--ia-locale-ollama)
17. [Boîte à Outils du MJ & Générateurs Aléatoires](#17-boîte-à-outils-du-mj--générateurs-aléatoires)
18. [Tutoriel Pas à Pas : Préparer et Lancer sa Première Session](#18-tutoriel-pas-à-pas--préparer-et-lancer-sa-première-session)
19. [Index des Raccourcis Clavier & Astuces Pro](#19-index-des-raccourcis-clavier--astuces-pro)
20. [Le Guide de l'Herboriste & Lapidaire (Alchimie, Cueillette, Forge)](#20-le-guide-de-lherboriste--lapidaire-alchimie-cueillette-forge)
21. [Tracking Optique Table & Figurines 3D (Webcam, ArUco & Anneaux STL)](#21-tracking-optique-table--figurines-3d-webcam-aruco--anneaux-stl)
22. [Dérouleur de Scènes MJ, FX de Projectiles, Voix Divines & Log de Combat (v0.8.19)](#22-dérouleur-de-scènes-mj-fx-de-projectiles-voix-divines--log-de-combat-v0819)
23. [Compagnon Mobile : Table trouvée par son Nom, Fiche Sauvegardée & Mises à jour (v0.8.20 – v0.8.21)](#23-compagnon-mobile--table-trouvée-par-son-nom-fiche-sauvegardée--mises-à-jour-v0820--v0821)
24. [PV Max, Installation Voix IA, Ergonomie Joueurs Express & Tir Intelligent (v0.8.24)](#24-modification-directe-des-pv-max--installation-automatique-des-voix-ia-v0824)
25. [Profils MJ, Diffusion de la Table & Moteur IA Intégré (v0.8.25)](#25-profils-mj-diffusion-de-la-table--moteur-ia-intégré-v0825)
26. [Pilote Automatique pour les Joueurs Absents (v0.8.26)](#26-pilote-automatique-pour-les-joueurs-absents-v0826)
27. [Clore la Séance : Chronique & Précédemment (v0.8.27)](#27-clore-la-séance--chronique--précédemment-v0827)
28. [Le Jeu Entre Deux Séances (v0.8.27)](#28-le-jeu-entre-deux-séances-v0827)
29. [Lanceur Rapide, Fenêtres Libres & Outils de Séance (v0.8.28)](#29-lanceur-rapide-fenêtres-libres--outils-de-séance-v0828)

---

## 1. Introduction & Philosophie de Grimoire

**Grimoire** a été conçu pour libérer le Maître du Jeu de la surcharge cognitive. Plutôt que de jongler entre cinq fenêtres ouvertes (un traitement de texte, une table virtuelle lourde sur navigateur, un lecteur de musique, des PDF de règles et un chat Discord), Grimoire centralise tout votre univers dans une seule application native ultra-rapide.

### Les 4 Piliers Fondamentaux :
1. **100% Hors-Ligne & Local** : Aucune dépendance envers un abonnement ou un serveur distant. Vos données vous appartiennent sous forme de simples fichiers texte Markdown et d'images.
2. **Performances Maximales** : Moteur Rust (Tauri v2) couplé à PixiJS v8 pour un affichage graphique à 60+ FPS constants.
3. **Zéro Friction pour les Joueurs** : Les joueurs n'installent aucune application. Ils scannent un QR Code local depuis leur smartphone pour accéder à leur fiche en mode PWA.
4. **Modulaire & Extensible** : Système d'extensions (Addons), formats de packs d'aventures et IA locale sans cloud.

---

## 2. Installation & Premier Démarrage

### Téléchargement
- **Windows** : Téléchargez le programme d'installation `.msi` ou le setup `.exe` depuis la page [Releases GitHub](https://github.com/LordMadTrix/grimoire/releases).
- **Linux** : Téléchargez le paquet `.AppImage` ou `.deb`. Rendez le fichier exécutable (`chmod +x Grimoire.AppImage`) et lancez-le.
- **Lanceur Intelligent pour Développeurs & Linux (`launch.sh`)** :
  Le projet intègre désormais un script de démarrage intelligent `launch.sh` (`./launch.sh` ou `npm run launch`). Il vérifie automatiquement la présence de Node, npm, Rust/Cargo, les dépendances système Linux (WebKit2GTK, OpenSSL, GTK3), le démon Ollama, libère les ports 5173/5174 occupés et lance Grimoire sans friction.

> 🛡️ **Note sur la sécurité (Windows / Chrome)** :  
> Grimoire étant un projet open-source en développement actif, Chrome ou Windows SmartScreen peut afficher une alerte de précaution (*« Windows a protégé votre ordinateur »*).  
> Pour lancer l'application : cliquez sur **« Informations complémentaires »** puis **« Exécuter quand même »** (et sous Chrome, choisissez **« Conserver »**).

### Premier Lancement
Au premier démarrage, Grimoire vous propose :
1. **Créer un nouveau Coffre (Vault)** : Choisissez un dossier vide sur votre disque dur. Grimoire créera l'arborescence recommandée.
2. **Ouvrir un Coffre existant** : Sélectionnez un dossier contenant déjà vos notes ou un ancien vault Obsidian/Grimoire.

> 💡 **Astuce** : Grimoire mémorise votre dernier dossier ouvert et le recharge instantanément lors des prochains démarrages.

---

## 3. Structure Optimale d'un Coffre (Vault)

Un coffre Grimoire est un simple dossier sur votre ordinateur. Voici l'organisation recommandée pour une campagne fluide :

```text
mon-univers/
├── 📁 notes/                      ← Vos fiches de lore, PNJ, lieux, quêtes
│   ├── 📁 pnj/
│   ├── 📁 lieux/
│   └── 📁 factions/
├── 📁 assets/                     ← Images, battlemaps, musiques
│   ├── 📁 maps/
│   ├── 📁 tokens/
│   └── 📁 audio/
└── 📁 journal/                    ← Compte-rendus de chaque session jouée
```

---

## 4. L'Éditeur Markdown & Wiki Intelligent (CodeMirror 6 + FTS5)

L'éditeur de Grimoire réinvente la prise de notes pour Maître du Jeu en mariant la légèreté du Markdown brut avec une suite complète d'outils interactifs conçus pour la table.

### 🎲 1. Inline Dice Roller (Lancer de dés interactif au clic)
- **Détection temps réel** : Toute formule de dés présente dans vos notes (`1d20+5`, `2d6`, `d100`, `4d6k3`, `1d12+2`, `8d6`) se transforme automatiquement en badge interactif orné d'un dé doré 🎲.
- **Audio procédural** : Chaque clic déclenche un bruitage immersif de dés qui s'entrechoquent (synthétisé en temps réel via la Web Audio API sans aucun fichier sonore externe lourd).
- **Popup de jet immersif** : Affiche le total, le détail des dés tirés, les **Succès Critiques** (surlignés en vert émeraude) et **Échecs Critiques** (en rouge).
- **Boutons rapides** : Copiez le résultat dans le presse-papiers ou insérez-le directement dans votre note d'un seul clic !

### 🛡️ 2. Styled Callouts (Encadrés thématiques rôlistes & Obsidian)
Grimoire affiche directement dans l'éditeur les blocs de citation typés avec une identité visuelle marquée :
- `> [!NOTE]` ou `> [!INFO]` : Encadré bleu classique d'information générale.
- `> [!SECRET]` : Cadre ambré doré discret avec cadenas 🔒 pour vos pièges cachés, énigmes et notes secrètes du MJ.
- `> [!WARNING]` ou `> [!DANGER]` : Alerte rouge intense avec tête de mort 💀 pour dangers mortels.
- `> [!LOOT]` : Encadré vert émeraude avec gemme 💎 pour récompenses, trésors et objets magiques.
- `> [!TIP]` : Conseil tactique avec ampoule 💡.
- `> [!READALOUD]` ou `> [!QUOTE]` : Cadre violet élégant avec parchemin 📜 pour les récits et descriptions à lire à voix haute aux joueurs.

### ☑️ 3. Cases à cocher interactives (Checklists de Quête en Direct)
- Les listes à puces Markdown `- [ ]` et `- [x]` sont transformées en cases à cocher personnalisées cliquables directement dans l'éditeur.
- Cliquez sur la case : elle se coche ou se décoche instantanément dans le fichier source et déclenche la sauvegarde automatique transparente.

### 📏 4. Retour à la Ligne Automatique (Line Wrapping) & Lisibilité Parfaite
- **Césure fluide** : Grimoire intègre l'extension officielle `lineWrapping` de CodeMirror 6. Vos longues descriptions et dialogues s'adaptent désormais dynamiquement à la largeur de votre fenêtre sans jamais dépasser du cadre ni nécessiter d'ascenseur horizontal.
- **Règles de césure propres** : Césure respectant les mots (`break-word`) et padding latéral optimisé pour un confort de lecture digne d'un livre imprimé.

### 🪄 5. Palette Interactive d'IA Rôliste (<kbd>Ctrl+J</kbd> ou bouton `🪄 Ollama`)
Pressez <kbd>Ctrl+J</kbd> ou cliquez sur le bouton `🪄 Ollama` pour ouvrir la **Palette Interactive d'IA** au-dessus de vos notes :
- **Détection automatique du modèle** : Grimoire interroge votre installation Ollama et s'adapte instantanément au modèle disponible (`llama3.2:1b`, `gemma2:2b`, etc.) sans plantage ni configuration complexe.
- **Sélecteur d'Ambiance en 1 clic** : Basculez entre 6 univers narratifs (🧙‍♂️ Fantasy Héroïque, 🌑 Dark Fantasy, ⚔️ Médiéval Réaliste, 🕵️ Enquête & Mystère, 🚀 Sci-Fi & Cyberpunk, 🛡️ Neutre & Factuel). Fini d'être enfermé dans un seul thème d'ombres !
- **Actions Rôlistes Prêtes à l'Emploi** :
  - 🔤 **Corriger l'orthographe & style** : Mode strict qui rectifie la syntaxe, la grammaire et la ponctuation **sans inventer d'histoire imaginaire**, avec bouton de remplacement immédiat dans la note.
  - ✍️ **Continuer l'écriture** : Développe la scène ou le paragraphe naturellement.
  - 🏰 **Décrire un lieu / Décor** : Rédige une description sensorielle vivante (visuels, sons, odeurs, lumière).
  - 👤 **Créer un PNJ** : Génère un profil complet avec secret inavouable et répliques.
  - ⚔️ **Péripétie & Rebondissement** : 3 complications immédiates pour surprendre les joueurs.
  - 🎲 **Table de butin & Trésor** : Objets insolites, reliques ou indices.
  - 📜 **Résumer la note** : Synthèse claire en puces.
  - 💬 **Consigne libre sur-mesure** : Tapez votre propre instruction (ex: *"Traduis en elfique"*, *"Crée une énigme"*).
- **Prévisualisation & Application** : Boutons *« ✓ Remplacer dans la note »* ou *« ✓ Insérer à la suite »* pour intégrer le résultat propre sans bloc de citation `>` parasite.
- **Mini-barre flottante au survol** : Sélectionnez n'importe quel texte pour faire surgir le mini-menu rapide (Décrire, Dialogues, Sensations, Stats ou Palette complète).

### 🗺️ 6. Passerelle Note ⟷ Scènes VTT (`[[map:NomDeScene]]`)
- Tapez par exemple `[[map:Catacombes Niveau 1]]` dans votre note.
- Le lien s'affiche avec un badge violet et une boussole de cartographe 🗺️.
- En cliquant dessus (ou <kbd>Ctrl</kbd>+Clic), Grimoire bascule automatiquement sur l'onglet **Table Virtuelle (VTT)** et charge immédiatement la scène demandée. Idéal pour relier un scénario écrit à vos cartes de jeu !

### 🎵 7. Lecteur d'Ambiance Frontmatter
- Spécifiez l'ambiance sonore de votre lieu directement dans l'en-tête YAML de la note :
  ```yaml
  ---
  title: La Crypte des Maudits
  ambiance: dark_dungeon_loop.mp3
  ---
  ```
- Un badge audio interactif apparaît en tête de note. Un simple clic dessus lance la piste dans le Soundscape du VTT sans avoir à chercher le fichier manuellement.

### ✍️ 8. Correcteur Orthographique Bilingue & Fantasy
- Correcteur Hunspell intégré fonctionnant en tâche de fond (Web Worker) sans aucun ralentissement de frappe.
- **Français & Anglais** : Dictionnaires complets avec prise en charge avancée des ligatures (`œ`, `æ`), apostrophes courbes et majuscules accentuées.
- **Dictionnaire Fantasy MJ** : Reconnaît le vocabulaire rôliste (Points de Vie, CA, Gobelours, Tieffelin, Battlemap, Rôliste...).
- **Contrôle facile** : Indicateur dans la barre d'état permettant de basculer en un clic entre `FR`, `EN` ou de le désactiver.

### ↩️ 9. Annuler / Rétablir & Outils d'Édition
- Boutons dédiés **↩️ Annuler (<kbd>Ctrl+Z</kbd>)** et **↪️ Rétablir (<kbd>Ctrl+Y</kbd>)** accessibles dans l'en-tête de note, la barre d'outils et directement au sein des infobulles du correcteur d'orthographe.
- **WikiLinks `[[NomDeLaNote]]`** : Tapez `[[` pour l'autocomplétion instantanée vers n'importe quelle note.
- **Rétroliens Automatiques (Backlinks)** : Visualisez en bas de page toutes les fiches qui pointent vers la note active.
- **Recherche Instantanée (FTS5)** : Pressez <kbd>Ctrl+K</kbd> ou <kbd>Ctrl+P</kbd> pour retrouver n'importe quel terme dans tout le coffre en moins de 5 millisecondes.
- **Vue Graphique 2D** : Cartographie relationnelle D3.js avec simulation physique.

### 🔍 10. Recherche & Remplacement Intégrés (<kbd>Ctrl+F</kbd> / <kbd>Ctrl+H</kbd>)
- **Recherche Rapide (<kbd>Ctrl+F</kbd>)** : Ouvre le volet de recherche textuelle avec surlignage immédiat de toutes les occurrences dans la note active.
- **Remplacement Intégré (<kbd>Ctrl+H</kbd>)** : Affiche les champs Chercher et Remplacer pour substituer un terme au cas par cas ou globalement.
- **Surlignage Automatique (`highlightSelectionMatches`)** : Sélectionner un mot surligne instantanément toutes ses répétitions dans le document (façon VS Code / Obsidian).
- **Navigation Clavier** : <kbd>Entrée</kbd> pour l'occurrence suivante, <kbd>Shift+Entrée</kbd> pour la précédente, et <kbd>Échap</kbd> pour refermer le volet.
- **Bouton Loupe 🔍** : Accessible directement dans l'en-tête de la note pour ouvrir la recherche en 1 clic à la souris.

### ⚡ 11. Saisie Fluide & GitHub Flavored Markdown (GFM)
- **Indentation Directe (<kbd>Tab</kbd> / <kbd>Shift+Tab</kbd>)** : Indentez ou désindentez des blocs entiers de listes ou de paragraphes sans que le curseur ne quitte l'éditeur.
- **Continuation Intelligente des Listes (<kbd>Entrée</kbd>)** :
  - Dans une liste à puces (`- `), numérotée (`1. `), de tâches (`- [ ] `) ou de citation (`> `), presser <kbd>Entrée</kbd> insère automatiquement la puce suivante.
  - Presser <kbd>Entrée</kbd> sur une ligne de puce vide la supprime proprement pour reprendre un paragraphe normal.
- **Tableaux GFM Complets** : Syntaxe native `| Col 1 | Col 2 |` avec formatage inline (**gras**, *italique*, liens wiki, code).
- **Encapsulation Automatique d'URL** : Sélectionner un mot ou une phrase et coller un lien (<kbd>Ctrl+V</kbd>) transforme automatiquement la sélection en `[mot](url)`.
- **Rendu Visuel des Titres & Tâches** : Les titres H1 à H4 s'affichent avec une échelle et une dorure distinctes directement dans l'éditeur brut, et les tâches cochées (`- [x]`) sont automatiquement grisées et barrées.

### 🌓 12. Double Vue Synchronisée (Split View) & Mode Lecture Seule
Basculez entre trois modes d'affichage depuis le sélecteur dans l'en-tête de note :
- ✏️ **Éditeur Seul** : Pleine largeur optimisée pour la rédaction fluide sans distraction.
- 🌓 **Double Vue (Split)** : Éditeur CodeMirror à gauche et rendu HTML en direct à droite. Le défilement est synchronisé de manière fluide et bidirectionnelle sans sauts d'ascenseur.
- 📖 **Mode Lecture Seule** : Rendu HTML élégant centré en pleine largeur. Idéal pour poser un écran ou un ordinateur portable sur la table de jeu et lire son scénario sans risquer d'altérer le texte par accident.

### 💎 13. Aperçu Rendu Rôliste Enrichi & Dés Cliquables
- **Callouts Multi-Lignes** : Les blocs de citations consécutifs (`> [!SECRET]`, `> [!LOOT]`, `> [!WARNING]`, etc.) sont regroupés au sein d'un seul encadré stylisé or, émeraude ou rouge avec leurs icônes thématiques.
- **Véritables Listes HTML Imbriquées** : Rendu structuré avec balises `<ul>` et `<ol>` interprétant le gras, l'italique, le code et les wiki-liens dans chaque puce.
- **Dés Cliquables dans l'Aperçu** : Toutes les formules de dés (`1d20+5`, `2d6`, etc.) dans le volet d'aperçu deviennent des boutons interactifs (`🎲 1d20+5`) déclenchant un jet physique sonore au clic !

### 🗂️ 14. Menus Déroulants Thématiques & Boutons Réflexes (v0.7.0)
La barre d'outils supérieure de l'éditeur Markdown a été entièrement repensée pour éliminer l'encombrement visuel des 27 boutons alignés et offrir une navigation fluide et élégante :
- **Boutons Réflexes Immédiats** : Toujours à portée de clic sur la gauche :
  - `↩️` Annuler (<kbd>Ctrl+Z</kbd>)
  - `↪️` Rétablir (<kbd>Ctrl+Y</kbd>)
  - **B** Gras (<kbd>Ctrl+B</kbd>)
  - *I* Italique (<kbd>Ctrl+I</kbd>)
- **5 Menus Déroulants Ergonomiques** :
  - `🗛 Titres` : Titres H1 à H4 avec icônes de hiérarchie visuelle.
  - `✍️ Format` : Gras, Italique, Barré (`~~`), Surligné (`==`), Code en ligne, Bloc de code préformaté et Citation.
  - `☰ Listes` : Liste à puces, Liste numérotée, Liste de tâches (`- [ ]`), Tableau GFM et Ligne de séparation.
  - `🎲 Blocs & JdR` : Encadrés rôlistes prédéfinis (Note secrète MJ `[!SECRET]`, Butin & Trésor `[!LOOT]`, Danger mortel `[!WARNING]`, Note générale `[!NOTE]`, Récit aux joueurs `[!READALOUD]`), formule de dé interactive, lien de scène VTT (`[[map:Scene]]`) et lecteur d'ambiance frontmatter.
  - `🔗 Insérer` : Lien Wiki interne (`[[...]]`), Lien Web Markdown, Image et accès direct au Guide complet des raccourcis.
- **Fermeture Automatique** : Cliquer en dehors ou presser <kbd>Échap</kbd> referme instantanément tout menu ouvert.

### 🖱️ 15. Menu Contextuel au Clic Droit Rôliste & IA (v0.7.0)
Ne quittez plus votre souris lors de la rédaction de vos scénarios ! Un clic droit n'importe où dans l'éditeur Markdown ouvre un menu contextuel complet adapté aux besoins du MJ :
- **Barre Rapide Supérieure de Style** : Formatage instantané de la sélection en un clic : **Gras**, *Italique*, ==Surligné==, ~~Barré~~ ou `Code`.
- **Raccourcis JdR Directs** :
  - `[[Note]]` : Insère ou transforme la sélection en WikiLink avec autocomplétion.
  - `🔒 Secret MJ` : Enveloppe le texte dans un encadré `> [!SECRET]`.
  - `📌 Note` : Insère un encadré d'information générale `> [!NOTE]`.
  - `☑️ Tâche` : Insère une case à cocher interactive de quête.
- **Sous-Menus Hiérarchiques au Survol** : Accédez à tous les niveaux de Titres (H1-H4), Listes et Tableaux, Blocs Rôlistes et Liens d'insertion.
- **🪄 Assistant IA Contextuel** :
  - Lancer la palette complète (<kbd>Ctrl+J</kbd>).
  - Correction stricte d'orthographe & de style (sans inventer d'histoire).
  - Décrire le décor ou le lieu actuel.
  - Générer un profil de PNJ avec ses secrets.
  - Lancer une péripétie ou un rebondissement imprévu.
- **Préservation Intelligente de la Sélection** : Le clic et les interactions dans le menu n'effacent jamais le curseur ni la sélection active dans le texte.

### ⌨️ 16. Guide Interactif des Raccourcis Clavier
Un clic sur le bouton `⌨️` (ou depuis le menu déroulant `🔗 Insérer`) ouvre une modale d'aide interactive et élégante répertoriant tous les raccourcis essentiels classés par univers : Édition de texte, Outils du MJ & IA, Table Virtuelle (VTT) et Navigation globale.

### 🛡️ 17. Passerelle Directe vers la Vue Joueur & Bouclier Anti-Spoil (v0.7.1)
Partagez instantanément des extraits de notes, descriptions ou révélations vers l'écran des joueurs et leurs smartphones :
- **Bouton de partage dédié** dans l'en-tête de l'éditeur pour projeter le contenu actif en un clic.
- **Bouclier Anti-Spoil Automatique** : Filtre et masque automatiquement les blocs secrets (`> [!SECRET]`), les commentaires privés du MJ et les annotations confidentielles avant la transmission.
- **Diffusion Ciblée** : Choisissez de diffuser à l'ensemble de la table ou de murmurer discrètement à un joueur précis.

---

## 5. Cartographie : Import, Fantasy Map Editor & Donjons Procéduraux

Grimoire offre trois méthodes complémentaires pour créer votre champ de bataille :

### 1. Importer une Image Externe
- Placez vos fichiers images dans le dossier `assets/maps/` ou glissez-les directement sur le canevas.
- Ouvrez le sélecteur de carte dans la barre VTT (icône 🗺️) et cliquez sur votre image.
- Ajustez la grille en appuyant sur la molette ou en utilisant l'outil de calibration rapide 3x3 cases.

### 2. Le Fantasy Map Editor & Pont Bidirectionnel
Accessible via la barre d'outils ou un onglet dédié, le Map Editor vous permet de créer des cartes tactiques et régionales de haute qualité avec un confort absolu :
- **🌟 HUD Flottant d'Actions Rapides** : Barre tactile et compacte au bas de l'écran avec accès instantané aux Presets Magiques, Ambiance, Calques, Mesure, Radar et Mode Zen.
- **✨ Presets Magiques en 1 Clic** : Génération instantanée d'environnements complets (Auberge médiévale avec salle commune et cellier, Catacombes souterraines, Clairière des Druides avec ruisseau, Archipel tropical).
- **🧭 Radar & Minimap Interactive** : Vue d'ensemble en temps réel en bas à droite avec cadre doré indiquant votre champ de vision (viewport) et téléportation immédiate par clic ou glissement.
- **☀️ Atmosphère & Éclairage Dynamique** : Cycle Plein Jour, Crépuscule, Nuit de Lune, Donjon aux Torches, Brume Spectrale et Lune de Sang avec vignettage et texture parcheminée en direct.
- **👁️ Gestionnaire de Calques (Layers)** : Affichez, masquez (👁️) ou verrouillez (🔒) indépendamment l'Arrière-plan, le Terrain, les Formes de salles, les Tampons/Objets, les Tracés, les Textes et la Grille.
- **📐 Règle de Mesure Tactique** : Affiche en direct la distance en cases, pieds (`ft`), mètres (`m`) et pixels pour les déplacements de combat.
- **🧘 Mode Zen (<kbd>Z</kbd>)** : Masque temporairement tous les panneaux pour libérer 100% de l'écran et dessiner dans une immersion totale.
- **🏔️ Sculpture de Terrain & Côtes** : Pinceaux d'ajout/retrait de terre avec algorithme fractal de Perlin pour générer des îles, archipels et continents réalistes.
- **🏰 Bibliothèque Massive de Tampons (Stamps)** : Des milliers d'assets HD (Arbres, Montagnes, Châteaux, Villes, Mobilier de Donjon, Navires).
- **🌲 Outil Scatter (Pinceau de dispersion)** : Posez des forêts denses ou massifs rocheux d'un seul glissement sans répétition artificielle.
- **✏️ Tracés Vectoriels** : Routes, sentiers, rivières courbes de Bézier et textes calligraphiques (*Cinzel, MedievalSharp*).
- **🐉 Bouton `Envoyer vers Grimoire VTT`** : Projetez votre carte peinte directement sur la table de jeu active en 1 clic !
- **💾 Bouton `Campagne`** : Sauvegarde automatique du PNG HD et du fichier projet JSON dans le dossier `assets/maps/` de votre coffre.
- **✏️ `Modifier dans le Map Editor`** : Depuis la scène VTT Grimoire, réouvrez en 1 clic le plan dans l'éditeur pour y ajouter des détails.

### 3. Le Générateur de Donjons Procédural
Cliquez sur **🧙‍♂️ Outils MJ → 🏰 Donjon & Murs Procédural** :
- Choisissez un archétype : **Crypte de Morr**, **Donjon Souterrain**, **Égouts d'Altdorf** ou **Caverne Sauvage**.
- Réglez la taille de la grille et la densité des salles.
- Cliquez sur **Générer le Donjon** puis sur **Appliquer au VTT**.
- **Magie !** Les textures de sol sont peintes et **tous les murs de collision et de ligne de vue (LOS) sont automatiquement tracés**.

---

## 6. La Table Virtuelle (VTT), Éclairage Dynamique & Atmosphères Météo

Le moteur VTT offre une immersion cinématographique grâce à son pipeline de rendu GPU moderne (PixiJS v8).

### Contrôles de la Carte :
- **Déplacement de la vue (Pan)** : Clic droit enfoncé + glisser ou Clic molette + glisser.
- **Zoom** : Molette de la souris (centré sur le curseur).
- **Recentrage** : Bouton 🎯 dans la barre d'outils ou touche `Espace`.

### Gestion de l'Ambiance Lumineuse & Filtres Atmosphériques :
Dans la barre d'outils VTT :
- **☀️ Jour** : Éclairage naturel total sans ombre globale.
- **🌅 Crépuscule** : Voile ambré chaud avec portée de vue réduite.
- **🌙 Nuit** : Obscurité bleue profonde nécessitant des torches ou lanternes.
- **🌑 Ténèbres Absolues** : Obscurité totale ; seuls les rayons de lumière percent le noir.
- **🌫️ Brume / Brouillard** : Ambiance désaturée avec portée visuelle limitée.
- **⚡ Flash d'Orage** : Déclenchez un flash stroboscopique synchronisé avec un coup de tonnerre et une suppression temporaire des ombres.

### Narration Vocale IA Météorologique :
- Cliquez sur l'icône de météo dans la barre d'outils pour ouvrir le panneau météo.
- Cliquez sur **🗣️ Voix Météo IA** : Grimoire génère une description poétique et viscérale des conditions climatiques et la lit à voix haute avec synthèse vocale neuronale réaliste et auto-ducking musical.

### 📜 Tiroir Flottant de Notes MJ en Jeu (<kbd>N</kbd>) & Pose de Pion en 1 Clic :
Plutôt que d'abandonner la vue tactique pour aller fouiller dans l'arborescence des notes Markdown :
- Pressez la touche <kbd>N</kbd> (ou cliquez sur le bouton Notes de la barre VTT).
- Un tiroir sombre translucide surgit élégamment sur le flanc droit de votre carte sans masquer vos pions ni couper la partie.
- **Recherche Instantanée** : Filtrez à la volée vos scénarios, secrets de donjons, PNJ ou fiches de monstres.
- **Lecture Confortable** : Prévisualisez la note sélectionnée avec mise en page complète et secrets MJ.
- **🪙 Poser en Pion VTT** : Dès qu'une fiche de monstre ou PNJ contient un bloc de caractéristiques ou un nom, cliquez sur **« 🪙 Poser en Pion VTT »** pour l'invoquer instantanément au centre de votre plan de bataille avec son nom, ses PV, sa CA et ses notes intégrées !

### 🧊 Gabarits de Sorts & Zones d'Effet (Cercle, Cône, Ligne & Pavé/Cube) :
Dans le menu **Outils > Gabarits de sorts** de la Table Virtuelle :
- **Cercle** : Boules de feu, explosions, auras de paladin.
- **Cône orientable** : Souffle de dragon, mains brûlantes, cône de froid.
- **Ligne** : Éclairs foudroyants, rayons laser, charges.
- **Cube / Pavé 3D** : Idéal pour les sorts volumétriques à angles droits (*Silence*, *Zone de vérité*, *Nuage puant*, *Cage de force*, *Cube de gélatine*).
- Chaque gabarit bénéficie d'une coloration élémentaire PixiJS v8 animée (Feu 🔥, Glace ❄️, Foudre ⚡, Poison 🧪, Obscurité 🌑, Radiance ✨) avec poignées de rotation et redimensionnement intuitives.

### 💬 Bulles de Dialogue BD & Halos Vocaux VTT (v0.8.18) :
Donnez vie à vos figurines et PNJ directement sur la carte :
- **Bulle Stylée Synchronisée** : Dès qu'une voix IA lit une réplique ou qu'un dialogue de PNJ est joué, une bulle de bande dessinée sombre et dorée apparaît au-dessus du pion avec le nom du locuteur et son texte en direct.
- **Halo d'Onde Sonore Animé** : Un anneau bleu azur pulsant entoure le token qui s'exprime, signalant instantanément visuellement quel personnage parle à la table.
- **Synchronisation Écran Joueur / TV** : La bulle et le halo sonore sont fidèlement projetés sur la Vue Joueurs pour une immersion digne d'un jeu vidéo ou d'une série animée.

### 🎭 Répartie d'Improvisation Immédiate sur PNJ (v0.8.18) :
Vos joueurs posent une question inattendue à un garde ou un aubergiste ?
- Faites un **clic droit** sur le token du PNJ sur la carte > cliquez sur **« 🎭 Faire parler ce PNJ (IA Vocale) »**.
- Tapez une question ou cliquez directement sur le bouton rapide **Spontané** : l'IA locale (Ollama) génère une réplique théâtrale en accord avec son identité et la joue immédiatement avec la voix IA appropriée et la bulle de dialogue sur le pion !

### ☀️ Raccourcis Météo & Tactiques Réflexes :
Pour réagir instantanément aux actions des joueurs sans chercher dans les sous-menus :
- <kbd>W</kbd> : Fait défiler d'un coup de touche les ambiances météo (☀️ Dégagé ➔ 🌧️ Pluie ➔ ❄️ Neige ➔ 🌫️ Brouillard ➔ 🔥 Braises ➔ 🌩️ Orage).
- <kbd>M</kbd> : Active immédiatement l'outil **Règle / Mesure** pour calculer les distances en cases ou pieds.
- <kbd>F</kbd> : Bascule directement sur l'outil **Brouillard de guerre** (Fog of War).
- <kbd>S</kbd> ou <kbd>Échap</kbd> : Revient au mode **Sélection de pions**.
- **💾 Campagne** : Bouton permanent dans la barre d'outils pour exporter et sécuriser l'archive complète de votre campagne `.grimoire` en 1 clic.

### Torches et Lanternes Scintillantes :
- Faites un clic droit sur un token → ouvrez ses paramètres ⚙️.
- Activez **Source de Lumière**, choisissez le rayon (ex: 150px), la couleur (ex: `#e5a853`) et cochez **Scintillement de torche**.
- La flamme vacillera de manière organique et projettera des ombres dynamiques en temps réel contre les murs !

---

## 7. Murs Line of Sight (LOS), Portes Interactives & Brouillard de Guerre

### Tracer des Murs et des Portes
1. Activez le mode **Murs (Blueprint)** dans la barre d'outils.
2. Cliquez sur la carte pour poser les segments de murs.
3. Pour créer une porte : changez le type en **Porte**. Les portes apparaissent avec une poignée commutable.
4. En cours de jeu, cliquez simplement sur une porte pour l'**Ouvrir** (la lumière passe) ou la **Fermer** (la lumière est bloquée).

### Brouillard de Guerre Intelligent
- Activez le mode **Brouillard (FoW)**.
- Choisissez l'outil **Rectangle** ou **Pinceau Circulaire**.
- Masquez des zones inexplorées ou découpez des zones à révéler. Côté écran des joueurs, les zones masquées sont totalement noires et les tokens ennemis qui s'y trouvent sont masqués.

---

## 8. Ambiance Sonore, Studio Cinéma d'Introduction & Playlists Audio

### 🎬 Studio Cinéma d'Introduction de Session (Les 7 Options Révolutionnaires)

Accessible d'un simple clic sur l'icône de clap **🎬** dans la barre de contrôle audio supérieure, le **Studio Cinéma d'Introduction** transforme chaque début de séance en véritable prologue de film hollywoodien projeté en direct sur le 2e écran / TV des joueurs :

1. **📜 Défilement spatial 3D (« Star Wars / Prologue »)** :
   - Basculez le sélecteur *Style de texte* sur **Défilement Spatial 3D**.
   - Le texte d'introduction s'incline en perspective (`rotateX(25deg)`) et défile doucement vers les étoiles avec un fondu estompé en haut d'écran, pour poser le décor et l'ambiance avec panache.
2. **🗣️ Voix-Off IA avec Auto-Ducking Dynamique** :
   - Cliquez sur **🎙️ Voix-Off IA (Ducking)** pour faire lire le prologue à voix haute par la synthèse vocale.
   - **Auto-Ducking automatique** : Pendant la narration vocale, le volume de la musique d'ambiance s'abaisse immédiatement à **25 %** pour que la voix reste parfaitement intelligible, puis remonte tout en douceur au volume de croisière dès la fin de la lecture.
3. **🎭 Casting des Héros (« Starring »)** :
   - Cochez **Afficher le casting des Héros (PJ)**.
   - Grimoire extrait automatiquement les noms, avatars et classes de vos joueurs (tokens PJ et combattants de la carte) et les projette au bas de l'écran dans de superbes médaillons dorés avec badges lumineux.
4. **✨ Accroche Théâtrale par IA Locale (Ollama)** :
   - Cliquez sur le bouton **✨ Accroche IA**.
   - L'IA locale connectée rédige instantanément 2 à 3 phrases percutantes et dramatiques adaptées au titre de la session, directement insérées dans la zone de texte du prologue.
5. **⏳ Compte à Rebours d'Attente Synchronisé** :
   - Choisissez un délai : *Immédiat*, *1 min*, *2 min*, *3 min* ou *5 min*.
   - Une horloge lumineuse dégressive s'affiche en haut de l'écran des joueurs (`⏳ Lancement dans : 02:45`) pour créer la tension et faire monter l'impatience pendant que tout le monde s'installe.
6. **🌧️ 5 Effets Météo Cinématiques en Surimpression** :
   - Habillez l'affiche de la session avec des particules météo animées en temps réel :
     - **🌧️ Pluie battante** : Gouttes ruisselantes et diagonales de pluie.
     - **❄️ Chute de neige** : Flocons légers oscillant avec inertie.
     - **🔥 Braises et flammèches** : Particules de feu s'élevant vers le ciel.
     - **⚡ Tempête & Éclairs** : Pluie orageuse combinée à des flashs de foudre intermittents et réalistes.
     - **Aucun** : Rendu pur de l'illustration originale.
7. **🎼 Bibliothèque de 5 Thèmes Audio & Normalisation Dynamique Studio** :
   - 5 thèmes audio préréglés inclus et jouables sans aucun fichier MP3 externe : *Épopée & Gloire*, *Mystère & Crypte*, *Auberge Chaleureuse*, *Nuit de Tempête*, *Rivages & Traversée*.
   - **Compresseur de Dynamique Web Audio (`DynamicsCompressorNode`)** : Harmonisation automatique des gains et crêtes sonores pour éviter les sursauts de volume ou distorsions entre les morceaux MP3.

---

### 🎵 Lecteur de Playlists Personnalisées & Coupure Audio Absolue

- **Gestion de Playlists Thématiques** : Créez et organisez vos listes de lecture (*Combat Intense*, *Exploration Souterraine*, *Repos à l'Auberge*) à partir de vos fichiers locaux (MP3, WAV, OGG, FLAC).
- **Enchaînement et Fondu** : Lecture automatique continue des pistes avec contrôle des fondus d'entrée et de sortie.
- **Bouton Stop Global (Coupure Absolue)** : Coupe instantanément toutes les musiques et éteint les synthétiseurs procéduraux (vent des plaines, tempête, forêt) au niveau Web Audio, garantissant un silence parfait sans aucun son parasite résiduel.

---

### Mixeur Multi-Pistes & Soundscape
- Ouvrez le panneau audio dans la barre supérieure.
- Superposez des ambiances continues : *Pluie*, *Vent*, *Feu de camp*, *Forêt*, *Donjon*, *Taverne*.
- Double lecteur musical (Piste 1 & Piste 2) avec contrôles de volume indépendants et fondus sonores enchaînés.
- **Auto-Ducking Musical** : Baisse automatique et douce du volume musical pendant les prises de parole de la synthèse vocale IA.

### SoundBoard d'Effets Spéciaux (SFX) & Synchronisation Multi-Écrans
- Déclenchez instantanément des effets sonores physiques (Cris, Épées, Magie, Monstres, Tonnerre, Portes, Pièges).
- **🔊 Diffusion Instantanée sur la Vue Joueurs (2e Écran / TV)** : Tous les bruitages (SFX) déclenchés par le MJ via le Soundboard ou via les lancers de dés physiques de l'éditeur Markdown sont instantanément diffusés et joués sur la fenêtre **Vue Joueurs** (via Web Audio API). Vos joueurs profitent ainsi du son directement sur la TV du salon ou le système audio de la pièce de jeu sans aucun décalage !

### Zones Audio Spatiales (2.5D)
1. Activez le mode **Zone Sonore (Audio Zone)**.
2. Cliquez sur la carte pour définir un point d'origine et étirez le rayon d'écoute (ex: 300px).
3. Associez-lui une piste sonore (ex: *Bruit d'un torrent d'eau*, *Chants de taverne*, *Feu de camp crépitant*).
4. Lorsque le groupe s'approche de la zone, le volume sonore augmente progressivement, et diminue lorsqu'ils s'éloignent !

---

## 9. Bibliothèque Céleste & Audio Grimoire (Streaming, Diffusion VTT & Packs)

Accessible via le bouton **📦 Boutique / 🌌 Bibliothèque Céleste** (en bas du panneau latéral gauche ou dans la barre VTT) :

### Catalogue Audio Studio Complet (+800 Pistes) :
Grimoire intègre une immense collection de pistes audio et bruitages professionnels classés par catégories :
- ⚔️ **Musiques de Combat** : Thèmes épiques, percussions lourdes, affrontements boss.
- 🏰 **Horreur & Donjons** : Drones spectraux, cryptes lugubres, pulsations angoissantes.
- 🍺 **Villes & Tavernes** : Luths médiévaux, ambiance de chopines, marchés animés.
- 🌲 **Nature & Éléments** : Forêts mystiques, tempêtes de neige, cascades.
- 🚀 **Sci-Fi & Futuriste** : Synthwave spatiale, moteurs de vaisseaux, pulsations cyberpunk.
- 🔊 **Bruitages & SFX** : Coups critiques, sorts, serrures, pièges, monstres.

### Le Mini-Lecteur de Streaming Intégré :
- Cliquez sur n'importe quelle piste du catalogue : le lecteur audio s'active immédiatement en bas de l'écran.
- **Commandes** : Lecture/Pause, Seekbar temporelle interactive, curseur de volume fin, bouton boucle (Loop).
- **🎵 Diffuser vers VTT** : Cliquez sur ce bouton pour projeter instantanément la musique sur le canal d'ambiance de la Table Virtuelle Grimoire active !
- **📥 Télécharger dans le Coffre** : Cliquez sur l'icône de téléchargement pour installer le fichier directement dans `assets/audio/` de votre campagne.

### Accès Direct et Importations de Packs :
1. **📁 Dossiers Locaux** : Boutons directs vers `📁 Cartes`, `📁 Tokens` et `📁 Audio` pour glisser vos propres fichiers depuis l'Explorateur Windows.
2. **📥 Importer ZIP** : Glissez une archive `.zip` ou `.grimoirepack` ; Grimoire extrait et indexe tout automatiquement.
3. **☁️ Google Drive Communautaire** : Accès au catalogue cloud partagé.

---

## 10. Studio de Narration, Voix Neuronales IA & Immersion DSP (v0.8.18)

Grimoire intègre un véritable **Studio de Narration théâtral** et transforme vos scénarios, notes Markdown et PDF de règles en une expérience sonore cinématographique :

### 1. 🎙️ La Console du Studio de Narration
Accessible d'un clic via le bouton **« 🎙️ Narration & Voix IA »** dans la barre latérale gauche :
- **Découpage Automatique des Répliques** : Collez n'importe quel texte ou scénario Markdown. Grimoire isole automatiquement la narration d'ambiance et les répliques de chaque personnage (entre guillemets ou tirets).
- **Attribution des Rôles en Direct** : Assignez en 1 clic chaque réplique à un personnage de votre casting vocal ou à un token de la table VTT.
- **Boutons de Lecture Segmentée** : Répétez ou déclenchez chaque réplique indépendamment, ou lancez la lecture intégrale avec enchaînement fluide.

### 2. 👥 Casting de Voix Personnalisées & Modulation Fine
Ne vous limitez plus à deux voix génériques :
- **13 Voix Neuronales HD (Edge-TTS)** : Henri, Denise, Gérard, Eloise, Rémy, Vivienne, et leurs homologues anglophones et multilingues.
- **Création & Gestion de Voix Sur-Mesure** : Créez vos propres profils vocaux (*« Chef de Garde Orque »*, *« Archimage Elfique »*, *« Reine Spectrale »*, *« Gobelin Sournois »*).
- **Modulation de la Hauteur (Pitch)** : Ajustez la fréquence de **-50 Hz** (voix caverneuse, monstrueuse, profonde) à **+50 Hz** (voix aiguë, féerique ou enfantine).
- **Modulation du Tempo (Rate)** : Ajustez la vitesse d'élocution de **0.5x** (parole lente et menaçante) à **1.5x** (panique ou excitation).
- **Test d'Écoute Immédiat** : Testez votre profil vocal d'un clic avant de l'enregistrer dans votre coffre.

### 3. 🏛️ Effets Acoustiques DSP & Lieux en Temps Réel
Grâce au moteur de traitement du signal Web Audio API, la voix s'adapte instantanément à l'acoustique du décor :
- `🎙️ Studio Normal` : Son de studio net, direct et chaleureux.
- `🦇 Caverne / Donjon` : Réverbération sombre, profonde avec filtre passe-bas et écho spatialisé.
- `⛪ Cathédrale / Grand Temple` : Grande nef majestueuse avec temps de réverbération long et solennel.
- `🧠 Télépathie Mentale` : Passe-bande intracrânien cristallin et résonances psychiques.
- `👻 Écho Spectral` : Traînée fantomatique avec délai croisé pour apparitions et revenants.

### 4. 🔊 Balises Sonores Synchronisées dans vos Notes Markdown
Insérez des bruitages et ambiances directement dans le cours de votre texte :
- `[sfx: sword]` : Bruitage d'acier et choc d'épées.
- `[sfx: thunder]` : Éclair foudroyant et tonnerre sourd.
- `[sfx: magic]` : Chatoiement de sortilège arcanique.
- `[sfx: monster]` : Rugissement terrifiant de créature.
- `[cave]`, `[temple]`, `[telepathy]` : Changement instantané de l'acoustique de la scène.
*Ces balises sont déclenchées automatiquement à la volée pendant la lecture vocale et restent invisibles à la prononciation.*

### 5. ✍️ Outils de Ponctuation pour la Narration Markdown
Dans l'Éditeur Markdown, bénéficiez de commandes rapides pour normaliser vos dialogues :
- Remplacement automatique des guillemets droits `"` par de vrais guillemets français `« ... »`.
- Insertion de tirets cadratins `—` pour structurer les échanges de PNJ.
- Ajout de points de suspension `...` pour rythmer les silences dramatiques.

### 6. Liseuse PDF 2.0 & Drag-to-Select Box Reader
- **Analyseur Multi-Colonnes** : Désentrelacement spatial et lecture fluide colonne par colonne sur les livres de règles (AD&D, D&D 5e, WFRP) sans mélange de lignes.
- **Drag-to-Select Box Reader** : Encadrez n'importe quel bloc à la souris dans un PDF pour lancer sa lecture vocale instantanée ou l'extraire.
- **Découpeur de Carte VTT en 1 Clic** : Capturez un plan dans le PDF pour le charger comme carte de bataille active sur la Table Virtuelle.
- **Click-to-Roll** : Détection automatique des formules de dés (`1d20+5`, `2d6`) avec lancer physique 3D et bruitage réel.
- **Résumé IA (Ollama)** : Extrait en 5 secondes les Objectifs 🎯, Dangers ⚠️, Secrets 💡 et Trésors 💎 de la page.

---

## 11. Gestion des Tokens, Visibilité MJ & ConditionWheel

### Déposer et Déplacer des Tokens
- Ouvrez la bibliothèque de tokens (panneau latéral ou raccourci).
- Glissez un token sur la grille. Il s'aligne automatiquement sur la case.
- Cliquez et glissez pour déplacer. Une ligne pointillée jaune indique la trajectoire et le nombre de cases parcourues.

### 👁️ Visibilité Intelligente des Tokens MJ (Brouillard de Guerre & Ligne de Vue)
- **Masquage Automatique par Défaut** : Tous les tokens ajoutés sur la carte par le Maître du Jeu (monstres, PNJ secrets, sbires, pièges) apparaissent masqués par défaut aux yeux des joueurs. Vous pouvez ainsi placer vos créatures en avance sans gâcher la surprise de vos aventuriers.
- **Révélation Manuelle par le MJ** : Faites un clic droit sur le token > basculez son état via l'icône de vision (👁️ Visible / 🚫 Masqué).
- **Révélation Dynamique (Ligne de Vue / LoS)** : Si le brouillard de guerre dynamique est actif, le pion ne devient visible pour les joueurs que lorsque le cône de vision d'un pion PJ l'englobe directement, sans être arrêté par un mur ou une porte close.

### Redimensionnement Express
- Survolez un token : une poignée circulaire ⬤ apparaît dans le coin inférieur droit.
- Glissez-la pour ajuster la taille, ou utilisez `Alt + Molette` pour agrandir/rétrécir le token d'un coup de doigt.

### La ConditionWheel (Roue Radiale)
- Faites un **clic droit** sur n'importe quel token : la **ConditionWheel** apparaît.
- Cliquez sur une condition (🩸 *Hémorragie*, 💤 *Inconscient*, 🤢 *Empoisonné*, 👁️ *Aveuglé*, 🪢 *Entravé*, 🔥 *Enflammé*, 😱 *Effrayé*, 🛡️ *À terre*).
- La condition s'affiche sous forme de badge flottant au-dessus du token et se synchronise sur les écrans des joueurs.

### 🪟 Volet Flottant Express Joueurs (HUD) & Drag-and-Drop Direct (v0.7.1)
- **HUD Flottant Déplaçable** : Fenêtre interactive repositionnable à la souris sur la Table Virtuelle pour garder un œil en permanence sur la table sans masquer le plan de bataille.
- **Glisser-Déposer Instantané (Drag & Drop)** : Attrapez la pastille d'un joueur (connecté ou hors-ligne) dans le volet et déposez-la directement sur la carte VTT pour y poser ou déplacer immédiatement son token.
- **Gestion des PV en 1 Clic** : Boutons rapides `[-5]`, `[-1]`, `[+1]`, `[+5]` pour ajuster la santé en plein combat avec mise à jour temps réel sur les fiches mobiles des joueurs.
- **Tiroir d'Édition Express (`✏️`)** : Modifiez à la volée les PV max, caractéristiques ou mot de passe sans quitter la vue tactique.
- **Persistance Définitive des Comptes (`.grimoire/player_accounts.json`)** : Sauvegarde permanente et restauration automatique de l'ensemble des fiches et de l'avancement des joueurs sur disque.

### 🪙 Éditeur de Tokens Personnalisés & Frises Ciselées (v0.8.6)

Grimoire intègre un **Éditeur de Tokens complet** (accessible depuis la barre d'outils VTT > menu PNJ ou via le raccourci `🪙 Créer un Token`), conçu comme un atelier créatif autonome semblable au Map Editor.

#### 1. Frises Vectorielles & Formes Adaptatives
- **Hexagone Impérial (⬡)** : Frise géométrique à 6 pans dotée de rivets martelés et bordures biseautées.
- **Écu / Bouclier Héraldique (🛡️)** : Forme en ogive médiévale avec chanfreins d'acier ou d'or.
- **Rond Classique (⚪)** : Anneau ciselé parfait pour les pions de monstres ou de créatures rondes.
- **5 Finitions Métalliques** :
  - 👑 *Or Ciselé* (dégradés dorés et reflets de lumière royale).
  - ⚔️ *Acier Poli* (éclat d'argent bleuté pour combattants et gardes).
  - 🔮 *Runes Violettes* (symboles arcaniques mystiques pour mages et prêtres).
  - 🏺 *Cuivre Ancien* (patine antique martelée pour gobelins et mercenaires).
  - 🩸 *Obsidienne Sombre* (pointes et reflets pourpres pour créatures du chaos et boss).

#### 2. Positionnement & Cadrage Interactif Libre
- **Étiquette du Nom Déplaçable** : Cliquez et glissez librement le bandeau du nom sur n'importe quel emplacement autour du pion. Le nom reste toujours 100% visible et prioritaire, sans être tronqué par les bords. Vous disposez aussi de boutons d'ancrage rapide (*En bas*, *En haut*, *Au centre*, *Incrusté*).
- **Cadrage de l'Illustration (Pan & Zoom)** : Glissez le portrait à la souris dans le pion pour cadrer le visage ou la posture. Ajustez l'échelle de 50% à 250% via la molette de la souris ou la jauge de zoom.

#### 3. Bibliothèque Céleste & Émojis Instantanés
- Cliquez sur **🌌 Choisir dans la Bibliothèque Céleste** pour piocher instantanément dans vos portraits, stamps et tokens téléchargés ou en cache.
- Émojis rapides d'un clic (🍺, ⚔️, 🛡️, 🏹, 🔮, 👑, 🐺, 🐉, 💀, 🧙, etc.) pour créer un pion en 3 secondes chrono.

#### 4. Options d'Affichage & Toggles Indépendants
Chaque couche visuelle possède son commutateur On/Off individuel :
- **Nom du pion** (afficher ou masquer l'étiquette).
- **Frise métallique** (pour un pion orné ou un pion minimaliste sans bordure).
- **Jauge de PV en arc** (arc de cercle supérieur teinté selon la vie : vert > orange > rouge).
- **Pastille d'allégeance** (*Allié* vert, *Neutre* ambre, *Ennemi* rouge, *Boss ★* violet).
- **Aura Magique** (halo rayonnant *Feu*, *Arcane* ou *Sacré*).

#### 5. Sauvegarde Coffre & Placement Direct sur Carte (Blindage Résilient Anti-Taint v0.8.14)
- **🛡️ Export 100% Sécurisé (Zero Taint Crash)** : L'export des pions gère désormais un pipeline hybride SVG vectoriel inline et conversion Base64 sécurisée. Même avec des images provenant de disques externes, du réseau ou de la Bibliothèque Céleste, l'erreur de sécurité canvas souillé (`Tainted canvases may not be exported`) est définitivement éliminée.
- **💾 Enregistrer dans le Coffre** : Exporte un fichier PNG / SVG haute résolution (512×512) et son schéma JSON dans le dossier `tokens/` de votre coffre MJ.
- **🎯 Placer sur la Carte active** : Insère instantanément le nouveau token sur votre scène VTT active en un clic pour jouer sans attendre.

### 🧙‍♂️ Générateur PNJ Express & Enrichissement par IA Locale (v0.8.14)
Besoin d'un aubergiste suspect, d'un garde corrompu ou d'un mercenaire en 3 secondes ?
- Dans la barre VTT, cliquez sur **PNJ Rapide**.
- Définissez son nom, son rôle, son attitude (*Méfiant, Jovial, Menacé, Agressif...*) et son secret.
- **🪄 Bouton « Détails IA (Ollama) »** : En un clic, l'IA locale (sans connexion internet requise) étoffe le PNJ avec des détails vestimentaires saisissants, une tournure de phrase typique et un secret croustillant.
- Toutes ces informations sont automatiquement injectées dans le token créé, lisibles au clic par le MJ en cours de partie !

---

## 12. Moteur de Combat & Résolution des Tests Opposés (SL Net WFRP)

### Initialisation du Combat
1. Cliquez sur le bouton **⚔️** de la barre d'outils pour démarrer le combat.
2. Cliquez sur **⚡ Init** pour tirer l'initiative de tous les combattants ou classez-les par ordre décroissant d'Agilité.
3. Utilisez les flèches **Suivant / Précédent** pour faire défiler les tours. Une bannière "AU TOUR DE..." annonce le combattant actif.

### 🎙️ Annonceur Vocal de Combat Épique (v0.8.18)
Ne perdez plus de temps à répéter qui doit jouer :
- Dans le bandeau du Tracker d'Initiative, activez le bouton **🎙️ Annonceur Vocal**.
- À chaque changement de tour, la voix neuronale IA annonce à haute voix le personnage dont c'est le tour (*« C'est à Madtrix d'agir ! »*, *« Tour de Garde Orque, préparez-vous ! »*).
- Les passages de round sont ponctués par un roulement dramatique ou un gong solennel pour maintenir vos joueurs en alerte maximale !

### Calculateur de Tests Opposés WFRP (Degrés de Succès Nets)
Ouvrez **🧙‍♂️ Outils MJ → 💥 Calculateur de Dégâts → Onglet 🎯 Opposition WFRP (SL)** :
1. **Attaquant** : Entrez la Capacité de Combat (ex: 55) et le jet de dé réalisé (ex: 23). Grimoire calcule instantanément les Degrés de Succès (SL: +3).
2. **Défenseur** : Entrez sa compétence d'Esquive ou de Parade (ex: 40) et son jet (ex: 62) (SL: -2).
3. **Résolution Automatique** :
   - Grimoire calcule le **SL Net (+5 pour l'attaquant)**.
   - **Localisation du coup** : Les dés de l'attaquant sont inversés (23 → 32 = Torse).
   - **Dégâts finaux** : Dégâts de l'arme + SL Net - (Endurance + Armure de la zone ciblée).

---

## 13. Journal de Campagne, Quêtes & Résumés de Session

Accessible via **🧙‍♂️ Outils MJ → 📜 Journal de Quêtes & Campagne** :

### Suivi Structuré des Quêtes
- **Catégories** : ⭐ Quête Principale, 🗡️ Quête Secondaire, 👂 Rumeur / Piste, 🔒 Secret du MJ.
- **Étapes interactives** : Listez les objectifs clés (`[x] Interroger le prêtre`, `[ ] Trouver la clé d'argent`). Cochez-les en direct lors de la session.
- **Récompenses & PNJ** : Renseignez les gains d'XP prévus, couronnes d'or et le nom du commanditaire.

### 📢 Diffusion du Résumé de Session en 1 Clic
- Cliquez sur le bouton **📢 Diffuser Résumé de Session**.
- Grimoire compile automatiquement la date impériale actuelle, les quêtes accomplies, les monstres affrontés et les notes.
- Le texte Markdown est copié dans votre presse-papier et **diffusé instantanément sous forme de parchemin sur les smartphones de tous vos joueurs** !

---

## 14. Compagnon Joueur Autonome Offline-First & Applications Dédiées (v0.8.17)

Chaque joueur possède et conserve désormais sa **fiche de personnage directement sur son smartphone ou sa tablette**, de manière 100% autonome et sécurisée. Fini les fiches perdues lors d'un changement de PC ou d'un redémarrage !

### 🤖 Deux Modes d'Installation Dédiés
1. **Android (Application Native Dédiée .APK)** :
   - Téléchargez directement `Grimoire_Compagnon_V0.8.17.apk` depuis les [GitHub Releases](https://github.com/LordMadTrix/grimoire/releases) ou depuis l'onglet **Mobile** de Grimoire.
   - Installez l'APK sur n'importe quel smartphone ou tablette Android. L'application dispose de ses propres permissions caméra (pour le scanner de QR Code) et fonctionne en plein écran sans aucune barre de navigation.
2. **Apple iPhone & iPad (Application PWA Standalone)** :
   - Ouvrez Safari sur l'iPhone ou l'iPad et entrez l'adresse locale du serveur (ou scannez le QR Code).
   - Touchez l'icône **Partager** (le carré avec une flèche vers le haut), puis sélectionnez **« Sur l'écran d'accueil »**.
   - L'application s'ajoute à l'écran d'accueil avec son blason doré et son Service Worker pour un fonctionnement hors-ligne complet et persistant sans barre d'adresse.

### 💾 Persistance Forte IndexedDB & Mode Hors-Ligne Total
- **Zéro Perte de Fiche** : La fiche réside dans une base locale sécurisée `IndexedDB` avec persistance forte (`navigator.storage.persist()`). Même si le joueur vide le cache Safari/Chrome ou ferme son navigateur, sa fiche est intacte.
- **Consultation Hors Ligne (« 📖 Consulter hors ligne »)** : Le joueur peut ouvrir son application à la maison sans être connecté au Wi-Fi du MJ pour relire ses compétences, son historique et son équipement.
- **Sauvegarde & Import en 1 Clic** :
  - **💾 Exporter (.json)** : Télécharge instantanément `[NomDuHéros].grimoire-hero.json` sur l'appareil pour archivage ou sauvegarde par mail.
  - **📥 Importer** : Permet de restaurer une fiche en 1 seconde sur un nouvel appareil.

### 📷 Scanner QR Code par Caméra Intégré
- Plus besoin de taper l'adresse IP manuellement : un bouton **📷 Scanner QR** est présent directement sur l'écran d'accueil.
- Il active la caméra arrière avec autofocus pour lire le QR Code affiché sur l'écran du MJ et synchronise instantanément la session.

### 📱 Optimisation Complète Tablette (Split Layout Paysage)
Sur grand écran ou tablette en mode paysage ($\ge 860\text{px}$), l'application bascule automatiquement en **double colonne haute résolution** :
- **🧙 Perso en 2 colonnes** : Fiole de vitalité, avatar et caractéristiques à gauche ; carrière, progression et liste des compétences interactives à droite.
- **⚔️ Combat Unifié** : Actions rapides de combat (*Attaque, Esquive/Parade, Charge, Désengagement*), D-Pad tactile de déplacement VTT et armes à gauche ; jauge de santé, tableau de combat du MJ et armures par localisation à droite.
- **🎒 Équipement & Magie** : Points vitaux (Destin, Magie, Pouvoir, Folie, XP) et grimoire de sorts à gauche ; dotations, richesses, allures et origines à droite.
- **🎲 Dés & Tests** : Grille panoramique 7 colonnes (d4 à d100), bouton *Fureur d'Ulric* (d10 explosif) et historique à gauche ; grille de compétences 4 colonnes, localisation d100 et jet d'initiative à droite.
- **🗺️ Carte Tactique Grand Angle** : Fenêtre de carte agrandie à 480px de haut pour un suivi fluide des déplacements de l'équipe sans manipulation intempestive.

### 🛡️ Synchronisation Bidirectionnelle avec le MJ
- Dès que le joueur se connecte à la table du MJ, Grimoire réconcilie automatiquement la fiche locale du joueur avec celle de la campagne.
- **Bandeau d'état dynamique** : Un voyant indique en direct l'état de la connexion (⚪ Hors-Ligne, 🟢 Synchronisé avec le MJ).
- Toute modification apportée par le MJ (dégâts, XP accordée, bénédictions) se reflète en temps réel sur l'appareil du joueur et se sauvegarde immédiatement dans son IndexedDB.

### Fonctionnalités Mobiles Exclusives :
- **👁️ Screen Wake Lock (Anti-Veille)** : Bouton dédié en haut de l'écran pour empêcher le smartphone de s'éteindre tout au long de la partie.
- **🕹️ D-Pad Déplacement VTT** : Un pad directionnel sur l'onglet Combat permet au joueur de déplacer son propre pion case par case sur la carte du MJ avec un retour tactile (vibration).
- **🤫 Murmures Secrets IA du MJ (v0.8.18)** : Depuis le volet *Joueurs Express*, le MJ peut cliquer sur l'icône de murmure pour transmettre un message secret ou une hallucination privée à un joueur spécifique. Le message s'affiche sur son mobile avec option de lecture vocale neuronale discrète au casque !
- **🩸 Fiche Joueur Interactive** : Jauge de Vitalité sous forme de fiole de sang, caractéristiques, compétences, inventaire et fortune.
- **🎨 Sketchpad Collaboratif** : Les joueurs dessinent leur plan tactique au doigt sur leur écran ; le tracé apparaît en direct sur l'écran du MJ.
- **🎹 Soundboard Joueur** : Les joueurs peuvent déclencher des sons d'ambiance pour animer la table.

---

## 15. Carnet Nomade du MJ (Version GSM Simplifiée & Dictée Vocale)

Pour le Maître du Jeu qui souhaite préparer ses parties en déplacement (transports, pause déjeuner, canapé) sans allumer son ordinateur, Grimoire propose une **application web mobile simplifiée et optimisée pour smartphone** accessible via `docs/carnet-mj.html` ou directement sur le réseau local à `http://[IP]:7438/mj`.

### 📱 Les Atouts du Carnet Nomade :
1. **🎙️ Dictée Vocale Immédiate** : Touchez l'icône micro pour dicter vos idées de scènes, descriptions de lieux et dialogues de PNJ. Vos paroles sont transcrites en texte Markdown structuré sans fautes.
2. **🔄 Synchronisation Bidirectionnelle PC <-> GSM** :
   - **Envoi (Mobile -> PC)** : Cliquez sur le bouton **« ⚡ Vers PC »** pour injecter directement votre note dans `Notes/Mobile/[titre].md` avec notification de bureau sur votre ordinateur.
   - **Réception (PC -> Mobile)** : Ouvrez le tiroir latéral et cliquez sur l'onglet **« 💻 Sur mon PC »** : parcourez tout votre Vault Grimoire en direct, filtrez vos scénarios et téléchargez n'importe quelle note en 1 clic pour la lire et l'éditer sur votre smartphone !
3. **🎲 Générateur Aléatoire Nomade & Haptique** :
   - En panne d'inspiration en pleine session ? Cliquez sur **« 🎲 Générateur »** pour tirer instantanément un PNJ complet (avec ascendance, rôle, trait et secret inavouable), un lieu avec ambiance sensorielle, une rumeur de taverne ou un trésor/relique.
   - Cliquez sur **« 📥 Insérer dans la note »** pour coller le résultat sous le curseur.
   - Retours haptiques : Chaque jet de dé ou génération déclenche une vibration tactile sur votre téléphone.
4. **💾 100% Autonome & Hors-Ligne** : Toutes vos notes sont persistées dans votre téléphone (`localStorage`). Vous pouvez écrire sans aucune connexion internet ni serveur actif.
5. **✨ Modèles JDR Intégrés** :
   - `📜 Scène` : Squelette rapide (Lieu, Objectif, Ambiance, Événement déclencheur).
   - `👤 PNJ` : Fiche PNJ express (Rôle, Caractère, Secret inavouable).
   - `🗝️ Secret MJ` : Encadré masqué avec callout `> [!SECRET]`.
   - `💰 Trésor` : Liste de monnaies, reliques et parchemins.
   - `🎲 1d100` : Jet de dé aléatoire tactile pour trancher un imprévu.
6. **📲 Export & Partage Universel** : Téléchargement en 1 clic du fichier `.md` sur le smartphone, ou partage natif vers WhatsApp, AirDrop, Google Drive ou e-mail.

### 🛡️ Sécurité & Bouclier Anti-Perte de Données (v0.6.9) :
Pour garantir l'intégrité absolue de vos récits entre votre smartphone et votre PC Grimoire :
1. **Protection Anti-Effacement** : L'envoi depuis le mobile et le serveur Rust bloquent formellement l'écrasement d'un fichier existant par une note vide ou blanche.
2. **Sauvegardes Automatiques Préventives (`.grimoire_backups/mobile_sync/`)** : Dès qu'une note mobile met à jour une note existante sur votre ordinateur, une copie de secours horodatée est archivée dans votre Vault avant toute écriture. Vos versions antérieures ne sont jamais perdues.
3. **Détection des Conflits Horodatés** : Si vous avez modifié une note sur votre PC après la date de votre note mobile, la version PC est préservée et la note du smartphone est sauvegardée sous `[nom]_conflit_mobile_[timestamp].md` avec notification système.
4. **Duplication Sécurisée sur Smartphone** : Si vous téléchargez une note depuis votre PC qui existe déjà localement sur votre téléphone avec des modifications différentes, une boîte de dialogue vous propose de créer une copie séparée `[Titre] (PC)` pour protéger vos notes mobiles.
5. **Préservation des Chemins (`pcPath`)** : Les notes téléchargées du PC conservent leur arborescence exacte pour se synchroniser au bon endroit sans créer de doublons.

### 🚀 Guide Rapide d'Installation PWA sur GSM :
- **Sur iPhone (Safari)** : Ouvrez la page, touchez l'icône de partage (carré avec flèche) > sélectionnez **« Sur l'écran d'accueil »**.
- **Sur Android (Chrome)** : Touchez les trois points ⋮ > appuyez sur **« Installer l'application »** ou **« Ajouter à l'écran d'accueil »**.
- L'application se lance désormais en plein écran comme une vraie application native !

---

## 16. Assistant Narratif & IA Locale Ollama

Grimoire intègre un assistant rôliste d'élite propulsé par vos modèles d'IA locaux (Llama 3.2, Gemma 2, Mistral, Qwen...) via **Ollama**. Vos notes et idées ne transitent par aucun serveur cloud : tout s'exécute **100% hors-ligne sur votre processeur ou votre carte graphique**.

### 🛠️ 1. Installation Facile & Sans Droits Administrateur
- **Sous Linux** : Une commande officielle dans votre terminal suffit : `curl -fsSL https://ollama.com/install.sh | sh`. Grimoire propose un bouton de copie en un clic et rafraîchit immédiatement son état.
- **Téléchargement automatique** : L'assistant d'onboarding Grimoire installe le moteur dans votre espace utilisateur local (`app_local_data_dir/bin`), éliminant tout blocage de permissions root ou admin.
- **Détection automatique du port & des modèles** : Grimoire interroge en priorité le démon système sur le port standard `11434`. Si vous avez déjà un modèle installé (ex : `llama3.2:1b`), Grimoire le détecte automatiquement et l'active immédiatement, sans forcer un modèle manquant ni planter !

### 🎭 2. Les 6 Ambiances & Styles Narratifs au Choix
Ne soyez plus contraint par un style unique ! Grimoire propose un sélecteur d'ambiance direct (dans la palette et dans les Paramètres ⚙️) :
1. 🧙‍♂️ **Fantasy Héroïque** (Style D&D / Pathfinder) : Descriptions épiques, magie vivante, bravoure et panache. *(Sélectionné par défaut)*
2. 🌑 **Dark Fantasy** (Style Warhammer / Dark Souls) : Menace viscérale, corruption, suspense et obscurité.
3. ⚔️ **Médiéval Réaliste** (Style Historique) : Rigueur matérielle, détails d'époque et authenticité sans surnaturel abusif.
4. 🕵️ **Enquête & Mystère** (Style Cthulhu / Polar) : Indices voilés, atmosphère feutrée, suspense et faux-semblants.
5. 🚀 **Sci-Fi & Cyberpunk** (Style Cyberpunk / Starfinder) : Technologie avancée, néons urbains et argot futuriste.
6. 🛡️ **Neutre & Factuel** : Réponses claires, chirurgicales et concises (idéal pour les règles, calculs et fiches).

### 🪄 3. La Palette de Prompts en Session (<kbd>Ctrl+J</kbd>)
Au cœur de l'éditeur de notes, appuyez sur <kbd>Ctrl+J</kbd> (ou cliquez sur `🪄 Ollama`) pour ouvrir le menu d'actions contextuelles :
- **🔤 Corriger l'orthographe & style** : Mode correcteur strict qui respecte scrupuleusement votre texte d'origine. Il ne brode **aucune fiction** et remplace directement la sélection dans la note au clic sur *« ✓ Remplacer dans la note »*.
- **✍️ Continuer l'écriture** : Rédige 1 à 2 paragraphes cohérents pour enchaîner sur votre dernière phrase.
- **🏰 Décrire un lieu / Décor** : Révèle les odeurs de feu de bois, le bruit des pavés humides ou la lueur des vitraux.
- **👤 Créer un PNJ** : Génère nom, rôle, manie distinctive, secret inavouable et citations.
- **⚔️ Péripétie & Rebondissement** : 3 complications inattendues pour dynamiser une scène qui s'étire.
- **🎲 Table de butin & Trésor** : 4 objets intrigants avec détails mystiques adaptés à votre niveau.
- **📜 Résumer la note** : Puces synthétiques prêtes à être partagées ou relues rapidement en jeu.
- **💬 Prompt libre sur-mesure** : Une consigne totalement personnalisée pour vos besoins spécifiques.

### 🧙‍♂️ 4. Modules Narratifs Avancés (Menu Outils MJ)
Accessible via **🧙‍♂️ Outils MJ → 🤖 Assistant IA & Narratif** :
1. **Descriptions d'Ambiance de Scène** : Sélectionnez un décor et une émotion pour obtenir une prose prête à déclamer.
2. **Générateur d'Accroches de Quêtes** : Intrigues adaptées à la classe ou au passé des aventuriers.
3. **Diffusion Handout Joueurs** : Projetez en un clic la description textuelle sur les smartphones de vos joueurs connectés au Hub Mobile.

---

## 17. Boîte à Outils du MJ & Générateurs Aléatoires

Tous situés dans le menu déroulant **🧙‍♂️ Outils MJ** :

- **🛡️ Écran Tactique (Dashboard)** : Vue synthétique de tous les PJ (PV, Blessures, Points de Destin, Éléments clés).
- **🩸 Blessures Critiques & Mutations** : Tables complètes WFRP avec tirage aléatoire et application automatique aux fiches.
- **🛍️ Générateur de Marchands** : Créez une échoppe (Apothicaire, Armurier, Prêteur sur gages) avec inventaire pondéré et prix négociables.
- **🎭 Système de Murmures & Rumeurs** : Générez des rumeurs vraies, fausses ou déformées à distiller aux PJ.
- **🕸️ Carte des Relations PNJ** : Visualisez les liens d'alliance, d'amour ou de rivalité entre vos personnages non-joueurs.

---

## 18. Tutoriel Pas à Pas : Préparer et Lancer sa Première Session

Voici la check-list idéale pour préparer et mener votre première partie sur Grimoire en moins de 15 minutes :

```markdown
### Étape 1 : Préparation du Scénario (Avant la partie)
- [ ] Créez une note `scenarios/session-01.md` avec vos grandes scènes et descriptions.
- [ ] Ouvrez le **Journal de Quêtes** et créez votre quête principale avec ses 3 premières étapes.
- [ ] Importez votre carte, peignez-la dans le **Fantasy Map Editor** ou générez un donjon procédural.
- [ ] Dans la **Bibliothèque Céleste Audio**, choisissez 2 pistes musicales et préparez vos ambiances.
- [ ] Placez 2 ou 3 **Zones Audio Spatiales** sur les points chauds de la carte.

### Étape 2 : Installation de la Table (10 minutes avant l'arrivée des joueurs)
- [ ] Lancez Grimoire sur votre ordinateur.
- [ ] Cliquez sur **🖥️ Vue Joueur** et glissez cette fenêtre sur votre second écran ou téléviseur.
- [ ] Cliquez sur **📱 Mobile** et affichez le QR Code de connexion.
- [ ] Les joueurs scannent le QR Code et rejoignent la partie.

### Étape 3 : Déroulement de la Partie
- [ ] Dévoilez la carte au fur et à mesure avec le **Brouillard de Guerre**.
- [ ] Ajustez l'ambiance lumineuse (Jour → Crépuscule → Ténèbres) selon l'heure de jeu.
- [ ] Utilisez la **Liseuse PDF 2.0** pour lire les descriptions avec la synthèse vocale IA.
- [ ] Démarrez le tracker de combat avec **⚔️** lors des affrontements.
- [ ] À la fin de la séance : cliquez sur **📢 Diffuser Résumé de Session** pour récompenser vos joueurs !
```

---

## 19. Index des Raccourcis Clavier & Astuces Pro

| Raccourci | Contexte | Action |
| :--- | :--- | :--- |
| `Ctrl + K` / `Ctrl + P` | Partout | Palette de commande & recherche instantanée (FTS5) |
| `Clic Droit` | Éditeur Markdown | Menu contextuel rôliste (Formatage rapide, Blocs JdR, IA) |
| `Ctrl + F` | Éditeur Markdown | Rechercher dans la note active (avec surlignage auto) |
| `Ctrl + H` | Éditeur Markdown | Rechercher & Remplacer dans la note active |
| `Tab` / `Shift + Tab` | Éditeur Markdown | Indenter / désindenter le paragraphe ou la liste |
| `Entrée` | Éditeur Markdown | Continuer automatiquement liste à puces, numérotée ou tâches |
| `F11` | Éditeur Markdown | Activer / Désactiver le Mode Zen (Plein écran épuré) |
| `Échap` | Éditeur (Mode Zen / Menus) | Quitter le Mode Zen ou fermer les menus contextuels |
| `Ctrl + Z` / `Ctrl + Y` | Éditeur / VTT / Map Editor | Annuler / Rétablir la dernière action |
| `Ctrl + J` | Éditeur Markdown | Palette de prompts & assistant IA sur la sélection |
| `Ctrl + B` / `Ctrl + I` | Éditeur Markdown | Mettre le texte en Gras / Italique |
| Bouton `⌨️` | Barre d'outils | Ouvrir le Guide interactif complet des raccourcis |
| `Alt + Molette` | VTT (Token survolé) | Redimensionnement rapide du token |
| `Poignée ⬤` | VTT (Token survolé) | Redimensionner manuellement le token |
| `Clic Droit Token` | VTT | Ouvre la ConditionWheel (8 statuts) |
| `N` | VTT | Ouvrir / fermer le tiroir flottant des Notes MJ |
| `W` | VTT | Faire défiler les ambiances météo (Soleil, Pluie, Neige, Brume, Feu, Orage) |
| `M` | VTT | Activer l'outil Règle / Mesure |
| `F` | VTT | Activer l'outil Brouillard de guerre (Fog of War) |
| `S` ou `Échap` | VTT | Revenir au mode Sélection de pion |
| `Clic Droit Glisser` | VTT / Map Editor | Déplacement panoramique de la carte (Pan) |
| `Molette` | VTT / Map Editor | Zoom avant / arrière |
| `Espace` | VTT | Recentrer la caméra sur le groupe de tokens |
| `1` à `9` | Mode Murs | Sélectionner un outil de tracé |

---

## 20. Le Guide de l'Herboriste & Lapidaire (Alchimie, Cueillette, Forge)

Grimoire embarque un **compendium complet d'herboristerie fantastique** : flore médicinale et vénéneuse, alchimie, bestiaire récoltable, minéraux, gemmes et forge. Tout est jouable en séance, avec les jets de dés intégrés.

### 🌿 Ouvrir le Guide
Dans la barre d'outils de la **Table Virtuelle (VTT)**, ouvrez le menu des outils et cliquez sur **`🌿 Guide de l'Herboriste`**. Une fenêtre plein écran s'ouvre avec 11 onglets.

### 📖 Les 20 Ateliers & Simulateurs
| Onglet | Usage en séance |
|--------|-----------------|
| 📖 **Grimoire** | Livre à pages (◀ ▶) : règles de récolte, herbier illustré, recettes — parfait à projeter ou lire à voix haute. |
| 🌿 **Herbier** | 97 plantes : recherche, filtres par biome/rareté, favoris ❤️, fiche détaillée avec illustration botanique. Bouton **➕ Plante** pour créer vos propres plantes *homebrew* et **📜 Handout** pour générer une planche d'indice parcheminée imprimable avec sceau de cire. |
| ⚗️ **Alchimie** | Recettes de potions avec ingrédients cliquables, **jet de concoction d20** contre le DD de la recette, labo avancé (synergies plantes + minéraux) et générateur de tables de potions aléatoires. |
| 💀 **Poisons** | Compendium des poisons : vecteurs, conditions infligées, **antidotes liés aux plantes**, détection et **Distillerie de venins de monstres**. |
| 🍄 **Fongarium** | Mycologie des cavernes : 8 champignons bioluminescents & toxiques, chambre de culture sur substrat, test de sauvegarde aux spores. |
| 🧭 **Cueillette** | Simulateur de récolte : choisissez biome + météo + durée, lancez le d20, obtenez plantes et rencontres. |
| 🌱 **Serre** | Jardin botanique interactif : 4 bacs de culture, arrosage, engrais (humus, phénix, lune), croissance au repos long et chaudron d'hybridation. |
| 🧺 **Séchage** | 4 techniques de conservation (séchoir suspendu, teinture-mère, salaison, miel sauvage), durée de garde et bonus de conservation. |
| 🎒 **Sacoche** | Inventaire tactique à 12 compartiments matelassés (fioles, herbes, gemmes, outils), jauge de fragilité et simulateur de casse aux chutes et coups critiques. |
| 📜 **Quêtes** | Générateur procédural d'accroches de taverne, rumeurs de filons minéraux, gardiens de bestiaire et récompenses en PO. |
| 🗺️ **Guide** | Tables de DD par biome et rareté, les 4 phases de la cueillette, rencontres de fourragement d20 et **sosies toxiques**. |
| 🐺 **Bestiaire** | 42 créatures dont on récolte des composants (venin, organes, écailles, spores) avec DD et risques en cas d'échec. |
| ⛏️ **Minéraux** | Catalogue de minerais magiques + simulateur d'extraction (critique au 20, catastrophe au 1). |
| 🔨 **Forge** | Recettes de forge naine : choix du foyer, trempe, sertissage de gemmes, composants de monstres. |
| 💎 **Lapidaire** | 32 gemmes avec **calculateur en Goltors** (Naheulbeuk), **Atelier de Taille** (ébauche, facettage, meules) et **Prospection alluviale & casse de géodes**. |
| 💍 **Joaillerie** | Établi de sertissage runique : combinez 5 supports forgés (anneau, torque, dague...) avec 5 métaux nobles et vos gemmes taillées. Rendu SVG dynamique et export de fiche magique. |
| 🌙 **Astral** | Almanach céleste : 8 phases lunaires, constellations de Fangh, marées de sève et résonance tellurique en temps réel. |
| ⚖️ **Marché** | Cours régionaux des 5 cités de Fangh (Glargh, Waldorg...) et mini-jeu de négociation au d20 face aux marchands PNJ. |
| 🎲 **Fiascos & Chaos** | Table de magie sauvage : 20 fiascos comiques et 20 prodiges inattendus au d100 pour pimenter vos jets critiques. |
| 🖨️ **PDF** | Exportez un **livret A4 imprimable** (format poche ou grand grimoire) avec vos favoris. |
| 🎧 **Ambiance** | Lecteur d'ambiances sonores procédurales Web Audio (Forêt, Torrent, Mine, Alchimie) sans aucun fichier audio externe requis. |

### 🔍 Recherche Globale
La barre de recherche dans l'en-tête du Guide fouille **plantes, créatures, gemmes et minéraux** d'un coup — idéale quand un joueur demande *« je peux trouver quoi avec cette racine ? »* au milieu d'une scène.

### 💾 Persistance & Homebrew
Vos plantes et créatures personnalisées, ainsi que vos favoris, sont **sauvegardés automatiquement** (localStorage) et retrouvés à chaque ouverture.

> 📚 **Source** : la base de plantes s'appuie notamment sur le *Guide to Herbs for RPGs* de Shaun Hately (1996, netbook libre) et sur les tables de gemmes en Goltors du *Donjon de Naheulbeuk*, adaptés en français au format Grimoire.

---

## 21. Tracking Optique Table & Figurines 3D (Webcam, ArUco & Anneaux STL)

Grimoire permet d'allier le plaisir du jeu sur table réelle (vos figurines physiques peintes à la main) et les super-pouvoirs du numérique (brouillard de guerre dynamique, vision nocturne, effets de sorts).

Grâce à une webcam zénithale (placée au-dessus de la table ou sur votre vidéoprojecteur), le système détecte la position de vos figurines physiques par **marqueurs optiques ArUco 4x4** et synchronise les pions virtuels en temps réel.

```
       [ Webcam au Zénith ou Rétroprojecteur ]
                         │  (Flux vidéo USB)
                         ▼
        ┌───────────────────────────────────┐
        │   Grimoire VTT (Tracking Optique) │
        │    • Calibration Homographique 4-pts
        │    • Détection ArUco 4x4 (0-49)   │
        │    • Lissage EMA + Deadband       │
        └─────────────────┬─────────────────┘
                          │ (Position x, y sur la map)
                          ▼
       [ Table Réelle : Figurines + Bagues 3D ]
          └── Révélation instantanée du Brouillard de Guerre !
```

### 1. Imprimer les Marqueurs ArUco
1. Sur la Table Virtuelle VTT, ouvrez le panneau de tracking optique via **`📷 Caméra`** ou **`Options VTT → Tracking Optique`**.
2. Cliquez sur **`🖨️ Imprimer Marqueurs ArUco`**.
3. Choisissez le diamètre adapté à vos socles :
   - **15 mm** : Idéal pour figurines de 25mm / socles compacts.
   - **20 mm** : Standard universel (D&D, Pathfinder, Warhammer).
   - **25 mm** : Grands monstres, cavaliers et boss (socles 40-50mm).
4. Cliquez sur **`🌐 Ouvrir dans le Navigateur`** (ou *Enregistrer HTML*).
5. Imprimez la page avec une échelle à **100%** (sans mise à l'échelle automatique de l'imprimante) sur du papier blanc mat standard ou adhésif.

### 2. Télécharger & Imprimer les Bagues STL 3D
Si vous disposez d'une imprimante 3D (FDM ou Résine) :
1. Dans le panneau de tracking optique, descendez à la section **`Modèles 3D (.STL)`**.
2. Cliquez sur **`💾 Télécharger le Pack Complet (5 fichiers STL)`** ou téléchargez individuellement :
   - `bague_figurine_25mm.stl` (Diamètre intérieur 25.4mm - socle Medium standard).
   - `bague_figurine_28mm.stl` (Diamètre intérieur 28.5mm - socle Heroic standard).
   - `bague_figurine_32mm.stl` (Diamètre intérieur 32.5mm - socle Large).
   - `bague_figurine_50mm.stl` (Diamètre intérieur 50.8mm - socle Huge/Monster).
   - `corniere_calibration_table.stl` (Cornière en L avec encoche pour étalonner les 4 coins de la table).
3. **Paramètres d'impression recommandés** :
   - Matériau : PLA (ou résine standard).
   - Hauteur de couche : `0.20 mm`.
   - Remplissage : `15% à 20%` (Gyroid ou Grille).
   - Pas de supports requis ! Temps d'impression : ~8 minutes par bague.
4. Découpez une gommette ArUco et collez-la sur le plat supérieur de la bague. Clippez la bague sous votre figurine.

### 3. Calibration de la Caméra en 4 Clics
1. Dans Grimoire, cochez **`Activer le Tracking Optique`** et sélectionnez votre webcam dans la liste.
2. Cliquez sur **`🎯 Étalonner la Table (4 Coins)`**.
3. Dans la fenêtre de retour vidéo, cliquez successivement sur les 4 coins de votre surface projetée :
   1. Coin Haut-Gauche (Coin 1)
   2. Coin Haut-Droit (Coin 2)
   3. Coin Bas-Droit (Coin 3)
   4. Coin Bas-Gauche (Coin 4)
4. La matrice d'homographie est calculée instantanément via l'algorithme Gauss-Jordan : même si votre webcam est inclinée ou désaxée, les coordonnées sont parfaitement recalées sur la grille de votre carte !

### 4. Lier une Figurine Physique à un Pion Virtuel
1. Sur la carte VTT, faites un double-clic ou clic droit sur un pion (ex: *Paladin*) pour ouvrir ses propriétés.
2. Dans le champ **`Marqueur Physique (ID ArUco)`**, entrez l'ID de la gommette collée sous la figurine (ex: `1`). L'icône ArUco correspondante s'affiche en aperçu direct.
3. Cochez **`Révéler Fog of War automatiquement`** si vous souhaitez que la figurine dissipe les ténèbres au fur et à mesure que le joueur la déplace avec ses mains sur la table !

---

## 22. Dérouleur de Scènes MJ, FX de Projectiles, Voix Divines & Log de Combat (v0.8.19)

### 1. Le Dérouleur de Scènes MJ (Scene Runner)
1. **Activation** : Dans le menu *« 🎛️ Modules »* de la barre d'outils VTT, cochez **« Dérouleur de Scènes (Bandeau) »**.
2. **Navigation en direct** : Un bandeau supérieur fluide et discret apparaît avec les scènes préparées (`1. Halte à l'Auberge`, `2. Embuscade en Forêt`, etc.).
3. **Application 1-clic** : Cliquez sur une scène ou utilisez les boutons `◀` / `▶` :
   - L'éclairage (`☀️ Plein Jour`, `🌅 Crépuscule`, `🌙 Nuit`, `🌑 Ténèbres Donjon`) est appliqué instantanément.
   - La météo (`Pluie`, `Orage`, `Neige`, `Brouillard`, `Braises & Cendres`) s'anime.
   - L'acoustique sonore et la carte de jeu correspondante se chargent automatiquement.
4. **Création & Personnalisation** : Cliquez sur `➕` pour créer une nouvelle scène personnalisée ou `✏️` pour ajuster une scène existante. Vos scènes sont automatiquement enregistrées dans le fichier `.grimoire/scenes.json` de votre campagne.

### 2. Effets Spéciaux de Projectiles & Bruits de Pas VTT
1. **Lancer un projectile animé** : Faites un clic droit sur n'importe quel pion sur la carte VTT, survolez le menu **« ⚡ Tirer Projectile / Sort »** et choisissez :
   - `🏹 Flèche Tactique` : Flèche décochée avec traînée de vent rapide et impact sonore.
   - `🔥 Boule de Feu` : Orbe incandescent crépitant avec flash lumineux à l'impact.
   - `⚡ Éclair Foudroyant` : Arc électrique zig-zaguant instantané avec craquement foudroyant.
   - `🔮 Énergie Mystique` : Salve d'énergie arcanique spiralée avec tintement cristallin.
2. **Ciblage intuitif** : Cliquez ensuite sur la cible ou le point d'impact souhaité sur la carte : l'animation se joue avec son spatialisé, synchronisée en temps réel sur la Vue Joueurs / TV !
3. **Bruits de Pas Procéduraux** : Déplacez un pion sur la carte : Grimoire génère automatiquement le son du pas adapté au terrain (pavé de pierre, parquet de bois, clapotis d'eau dans les zones inondées ou bruissement de feuillage).

### 3. Effets Acoustiques DSP : Voix Divine & Démoniaque
1. **Dans le Studio de Narration** : Ouvrez le menu *« 🎙️ Narration & Voix IA »* et sélectionnez l'ambiance :
   - `✨ Voix Divine (Chorus & Harmoniques Célestes)` : Pour déités, avatars de lumière, archanges et esprits célestes.
   - `👹 Voix Démoniaque (Grave Abyssal & Distorsion)` : Pour princes démons, seigneurs du chaos, dragons et présences ténébreuses.
2. **Dans les Notes Markdown** : Insérez les balises de contrôle direct :
   - `[divine] Que la lumière sacrée purifie vos âmes !`
   - `[demonic] Vos os nourriront le brasier éternel !`

### 4. Log de Combat Chronologique & Résumé de Bataille IA
1. **Journalisation Automatique** : Pendant un affrontement, chaque attaque portée, dégât infligé, soin prodigué et tour franchi est consigné dans le journal du Tracker d'Initiative.
2. **Tiroir d'Historique** : Cliquez sur l'icône `📜 Journal` pour dérouler la chronologie round par round.
3. **🪄 Résumé de Bataille Épique (Ollama)** : À la fin ou en plein milieu du combat, cliquez sur le bouton **« 🪄 Résumé IA »** : l'IA locale Ollama analyse la suite des actions et rédige en quelques secondes un récit héroïque viscéral en deux paragraphes prêts à être lus à vos joueurs ou archivés dans votre journal de quête.

### 5. Compagnon Mobile : Auto-Scan Wi-Fi & Mode HUD de Table
1. **🔍 Auto-Scan Wi-Fi** : Sur smartphone ou sur l'APK Android, cliquez sur le bouton **« 🔍 Auto-Scan »** : l'application balaye automatiquement le sous-réseau local et trouve immédiatement l'IP de votre PC Grimoire, sans configuration ni saisie manuelle. *(Depuis la v0.8.20, ce bouton s'appelle **« 🔍 Trouver »** et affiche la table par son nom : voir le chapitre 23.)*
2. **📱 Mode Table (HUD Always-On)** : Cliquez sur **« 📱 Mode Table »** pour activer un affichage ultra-lisible (PV géants, dés express, indication claire du tour actif) pensé pour poser le téléphone à plat au centre de la table sans risquer de mise en veille.

---

## 23. Compagnon Mobile : Table trouvée par son Nom, Fiche Sauvegardée & Mises à jour (v0.8.20 – v0.8.21)

### 0. Installer l'appli Android en scannant un QR Code
1. **Côté MJ** : ouvrez le **📱 Hub Mobile** et démarrez le serveur. Deux QR Codes s'affichent : **🌐 Se connecter** et **🤖 Télécharger l'appli Android**.
2. **Côté joueur** : scannez le QR **🤖 Télécharger l'appli Android** avec l'appareil photo. La dernière version de `Grimoire_Compagnon.apk` se télécharge ; ouvrez-la et touchez **Installer** (autorisez l'installation depuis le navigateur si Android le demande).
3. Lancez l'appli : elle cherche la table toute seule (voir ci-dessous).

> 💡 Le téléchargement passe par Internet (GitHub) ; la partie, elle, se joue ensuite sur le Wi-Fi local.

### 1. Trouver la table du MJ par son nom (plus besoin d'adresse IP)
1. **Côté MJ** : ouvrez votre campagne et activez le **📱 Hub Mobile**. Votre table est annoncée sous le nom *« Nom de la Campagne (NOM-DU-PC) »*, par exemple `Les Ombres de Fangh (MADPC)`.
2. **Côté joueur** : dans l'appli Compagnon, touchez **« 🔍 Trouver »**. Depuis la v0.8.23, Grimoire annonce la table sur le Wi-Fi : l'appli la trouve en moins d'une seconde (sinon elle parcourt le réseau) et affiche les tables sous forme de liste :
   - une seule table → elle est sélectionnée automatiquement ;
   - plusieurs tables (plusieurs MJ dans la même maison, club de jeu…) → touchez celle de votre MJ.
3. **Premier lancement** : la recherche démarre toute seule, il n'y a rien à faire.
4. **Si l'adresse du PC change** (box redémarrée, autre Wi-Fi…) : l'appli retrouve automatiquement la table par son nom et se reconnecte, y compris en pleine partie.
5. **Plan B** : le bouton **📷** (scan du QR Code affiché par le MJ) et la saisie manuelle de l'adresse restent disponibles.

> 💡 Le téléphone et le PC doivent être sur le **même Wi-Fi**. Si aucune table n'est trouvée, vérifiez que le Hub Mobile est bien activé dans Grimoire et que le pare-feu Windows autorise Grimoire sur les réseaux privés.

**📷 Scanner le QR Code** : le bouton 📷 ouvre le scanner de Google, qui fonctionne sur tous les téléphones Android (au premier usage, Android peut télécharger le module de scan : réessayez après quelques secondes).

**↩️ Bouton Retour** : il ferme d'abord la fenêtre ouverte (scanner, handout, sondage, jet demandé, mode Table), puis revient au premier onglet ; il ne quitte plus l'appli d'un coup et la connexion à la table reste active.

### 1 bis. Navigation sur téléphone et vue Carte
- Les cinq onglets fixes sont **Héros**, **Combat**, **Dés**, **Carte** et **Plus**. Sur un grand écran, les onglets habituels restent disponibles.
- **Héros** affiche les PV actuels et maximum, les conditions, les actions rapides et la connexion au MJ. Pour modifier le personnage : **Plus → Modifier le personnage**.
- **Plus** regroupe la fiche, l'équipement, la botanique, le groupe, le chat, le journal, les reçus, le mode Table, les sauvegardes et l'aide IA. Le bouton Retour d'Android revient à Héros après fermeture des fenêtres ou du plein écran.
- **Garder l’écran allumé** (Accueil, Plus, ou barre d’état) empêche la mise en veille automatique tant que le Compagnon Android est visible, sans modifier les réglages généraux du GSM. Le choix reste mémorisé et peut être désactivé pour économiser la batterie. Dans un navigateur, la fonction dépend du support Screen Wake Lock en contexte sécurisé. Si l’écran est verrouillé ou l’application en arrière-plan, Android peut suspendre le réseau ; le Compagnon vérifie et rétablit la connexion au retour.
- **Carte** affiche le dernier aperçu envoyé par le MJ, et non un flux vidéo continu. Pincez ou utilisez `+` / `−` pour zoomer, glissez pour vous déplacer, touchez **Ajuster** pour revenir à la vue entière, ou **Plein écran** pour agrandir l'espace de carte. Le placement de votre pion nécessite une connexion active à la table.
- Le MJ peut envoyer un aperçu joueur indépendant, même sans deuxième écran : brouillard opaque, murs et portes, masques manuels, pions et épingles autorisés uniquement. Les pions joueurs explicitement publics et leurs portraits restent visibles sur le brouillard opaque, sans révéler le décor ; les pions masqués, invisibles, ennemis non révélés et épingles secrètes restent protégés. Le mode écran noir est respecté ; aucune capture de la vue du MJ ni de la carte précédente en cours de chargement ne peut être envoyée.
- Sur le PC, **Carte en direct** (barre VTT près du Hub Mobile) active le partage automatique sécurisé. Seuls les changements visuels sont envoyés, à un rythme maximal d'environ une image par seconde. **En direct** permet de mettre en pause : le téléphone conserve le dernier aperçu et le zoom. Une autre scène ajuste la vue ; un changement de campagne ou l'arrêt du serveur coupe le partage. Les commandes d'envoi manuel restent disponibles lorsqu'il est en pause.
- Hors connexion, la dernière carte reçue durant cette session est signalée comme un aperçu hors ligne ; une nouvelle table ne réutilise pas la carte de l'ancienne.
- **Fiche / Modifier le personnage → Ma photo** : choisissez une photo JPG, PNG ou WebP du téléphone. Elle est réduite automatiquement à 384 pixels maximum et conservée sans les métadonnées de la photo d'origine dans la fiche synchronisée.
- **Fiche / Modifier le personnage → Galerie Céleste** : choisissez parmi les tokens du catalogue public existant (recherche, catégories et pages). Aucun catalogue de cartes ni dossier Drive n'est exposé. Internet sert à charger l'image ; une fois choisie elle est conservée dans la fiche et synchronisée avec le MJ.

### 2. La fiche du personnage est gardée dans le téléphone
1. **Sauvegarde automatique** : à chaque modification, l'appli copie la fiche dans le dossier **`Documents › Grimoire`** du téléphone (fichier `NomDuHéros.grimoire-hero.json`). Ce dossier n'est **pas effacé** quand on désinstalle l'appli.
2. **Après une réinstallation** : sur l'écran d'accueil, la carte **« Vous aviez déjà une fiche ? »** apparaît. Touchez **📂 Restaurer** :
   - la fiche revient immédiatement ;
   - sur Android 11 et plus, il peut être demandé de **choisir le fichier** : ouvrez `Documents › Grimoire` et touchez votre fiche.
3. **Copie manuelle** : le bouton **💾 Exporter (.json)** enregistre une copie datée dans le même dossier (pratique avant de changer de téléphone).
4. **Double sécurité** : la fiche est aussi conservée sur le PC du MJ. En rejoignant la table avec le **même nom et le même mot de passe**, elle est resynchronisée automatiquement.

### 3. Mises à jour de l'appli Android (APK)
1. **Notification** : quand une nouvelle version est publiée, un bandeau **« Nouvelle version »** apparaît en bas de l'écran. Touchez **⬇️ Télécharger**, puis ouvrez le fichier téléchargé et touchez **Mettre à jour**.
2. **Passage à la v0.8.21 (une seule fois)** : l'appli est désormais signée avec une clé fixe. Lors de ce premier passage, Android peut afficher *« Application non installée »* :
   1. rejoignez une dernière fois la table du MJ avec l'ancienne appli, pour que votre fiche soit bien enregistrée sur son PC ;
   2. désinstallez l'ancienne appli **Grimoire Compagnon** ;
   3. installez la nouvelle version ;
   4. rejoignez la table avec le même nom et mot de passe (ou touchez **📂 Restaurer**).
3. **Ensuite** : toutes les mises à jour suivantes s'installent directement par-dessus l'ancienne version, sans rien perdre.

### 4. Ce que le MJ reçoit désormais du téléphone
- **🔊 Sons** : les boutons *Cor*, *Choc* et *Sort* du téléphone apparaissent dans le journal du Hub Mobile.
- **⚔️ Actions de combat** : *Attaque normale*, *Esquive / Parade*, *Charge !* et *Désengagement* s'affichent en notification chez le MJ et dans le **log de combat**.

---

## 24. Modification Directe des PV Max & Installation Automatique des Voix IA (v0.8.24)

### 1. Modifier les Points de Vie Maximum (PV Max)
- **Sur l'Application Mobile (Android & PWA)** :
  - **Fiche principale** : Dans la section *Blessures & Points de Vie*, le dénominateur est désormais une boîte de saisie modifiable à tout moment (ex: changer `10` en `14`). Une rangée de boutons pratiques `[-1 Max]`, `[+1 Max]`, `[✏️ Définir Max]` permet d'ajuster les PV Max en un tapotement.
  - **Mode Table Always-On** : Le grand affichage central (ex: `/ 10 PV`) est cliquable et offre les mêmes boutons rapides pour ajuster les PV Max pendant la partie.
  - **Onglet Combat** : Cliquez sur le score de vitalité ou utilisez les boutons `[-1 Max]` et `[+1 Max]` pour refléter les buffs, montées de niveau ou réductions permanentes.
  - Toutes les modifications de PV Max sont immédiatement synchronisées sur le volet du MJ et sur le pion de la carte VTT.
- **Côté Maître du Jeu (Volet Joueurs Express)** :
  - Sur chaque carte de joueur, le tag de santé (ex: `7/10 PV`) affiche deux champs distincts : cliquez sur le premier pour ajuster les PV actuels, ou sur le second pour modifier les PV Max en direct !
  - Cliquez sur la roue crantée `⚙️` pour déplier le tiroir : vous disposez de deux rangées dédiées avec les boutons `[-5]`, `[-1]`, `[+1]`, `[+5]` pour les PV actuels et pour les PV Max.

### 2. Installation Automatique en 1 Clic des Voix IA (Edge-TTS HD)
- Grimoire intègre 13 voix françaises neuronales haute fidélité (Vivienne, Remy, Henri, Eloise...) propulsées par le moteur Azure Neural via `edge-tts`.
- **Détection automatique** : Si Grimoire est installé sur un nouveau PC où Python/edge-tts n'est pas encore configuré, un bandeau doré apparaît dans le **Studio de Narration** ainsi que dans les **Paramètres du Grimoire** (`🎙️ Voix Neuronales & Narration IA`).
- **1 seul clic** : Cliquez sur **« ⚡ Installer Automatiquement les Voix (Gratuit) »**. Grimoire se charge de tout télécharger et configurer en arrière-plan sans ligne de commande. Dès l'installation terminée, toutes les voix HD et le casting vocal multi-acteurs deviennent immédiatement opérationnels !

### 3. Ergonomie & Alignement Joueurs Express (Dock MJ)
- **Deux lignes épurées et sans superposition** :
  - **Ligne haute** : Avatar avec poignée de glisser-déposer sur la carte, nom du personnage, badge de synchronisation de fiche Markdown (`📄`), mot de passe (`🔒`), boutons d'édition rapide (`✏️`), suppression (`🗑️`), statut de connexion (`En ligne` / `Hors-ligne`), murmure secret IA (`🤫`) et dépliage des contrôles (`⚙️`).
  - **Ligne basse** : Jauge de santé proportionnelle à gauche, et bloc compact aligné sur la droite contenant les points de vie interactifs `[ 7 / 10 ] PV` (cliquables et éditables directement), le bouton `📍 Placer` (placement interactif en un clic n'importe où sur la carte) et le bouton `🎯 Focus` (centrage immédiat de la caméra sur le pion) ou `➕ Poser` (invocation instantanée au centre de la vue).
- **Zéro chevauchement garanti** : Formatage flex horizontal rigide empêchant tout empiètement des boutons sur le statut ou les compteurs.

### 4. Tir de Projectile Intelligent & Visée FOV (Touche F)
- **Raccourci Clavier Réflexe <kbd>F</kbd>** : Survolez ou sélectionnez n'importe quel token sur la Table Virtuelle et pressez <kbd>F</kbd> (ou cliquez sur le bouton `🏹 Tirer` de la barre flottante de sélection) pour décocher un tir instantané avec son spatialisé et synchronisation en direct sur la Vue Joueurs / TV.
- **Règle de visée tactique automatique** :
  - **Pion orienté (avec angle de regard / FOV)** : Grimoire cherche automatiquement un ennemi dans le cône de vision du tireur. S'il en trouve un, il vise l'ennemi visible le plus proche dans son angle de vue. S'il n'y a aucun ennemi visible dans son champ de vision, le projectile est décoché droit devant lui dans l'axe de son regard.
  - **Pion non orienté (sans angle de regard défini)** : Le système calcule la distance euclidienne de tous les ennemis présents sur la carte et cible automatiquement l'ennemi le plus proche.
  - **Menu contextuel étendu** : Le clic droit permet également de choisir spécifiquement le type de tir (`🏹 Flèche`, `🔥 Boule de Feu`, `⚡ Éclair Foudroyant`, `🔮 Énergie Mystique`) avec la même intelligence de visée automatique.

## 25. Profils MJ, Diffusion de la Table & Moteur IA Intégré (v0.8.25)

### 1. Les Profils MJ
- **Au démarrage**, Grimoire affiche l'écran *« Qui mène la partie ? »*. Choisissez votre profil puis cliquez sur **Ouvrir le profil**.
- **Plusieurs MJ sur le même PC** : cliquez sur **Créer un nouveau profil**, donnez-lui un nom et, si vous le souhaitez, un mot de passe (à saisir deux fois). Chaque profil a ses propres campagnes, réglages, playlists, voix et état de la table.
- **Le profil « MJ principal »** reprend toutes les données que vous aviez avant cette version : rien n'est perdu.
- **Protéger ou verrouiller** : dans la barre latérale, dépliez **Profil MJ**. Vous pouvez y définir un mot de passe (*Protéger ce profil*) ou cliquer sur **Verrouiller ou changer de profil** pour revenir à l'écran d'accueil.
- ⚠️ Le mot de passe empêche d'ouvrir le profil dans Grimoire, mais les notes de vos campagnes restent des fichiers lisibles sur le disque.

### 2. Diffuser la Table sur une TV ou une Tablette
1. Dans la barre d'outils de la table, ouvrez **🖥️ Multi-Écran (Vue Joueurs / TV)…** et repérez la section **Diffuser sur le réseau local**.
2. Choisissez l'écran, puis cliquez sur **Ouvrir la Vue Joueurs pour diffuser**.
3. Cliquez sur **Diffuser l'image et le son**. Dans la fenêtre de partage, sélectionnez uniquement la fenêtre Vue Joueurs et activez le partage du son.
4. Grimoire affiche un **lien** et un **QR code**. Ouvrez-les sur une TV connectée, une tablette ou un autre PC du même Wi-Fi, puis cliquez sur **Rejoindre le direct**. Les écrans connectés apparaissent dans la liste *Écrans réseau*.
5. **Chromecast / Google TV** : cliquez sur **Rechercher sur le réseau**, choisissez votre téléviseur, puis **Ouvrir le direct dans Chrome** et confirmez la TV dans le menu *Caster* de Chrome. Les appareils AirPlay sont détectés et affichés.
6. Cliquez sur **Arrêter la diffusion** à la fin de la séance.

- Les voix des PNJ, la musique et les bruitages de la Vue Joueurs passent dans le direct.
- Au premier lancement, Windows peut demander d'autoriser Grimoire dans le pare-feu : acceptez pour les **réseaux privés**, sinon les autres appareils ne pourront pas se connecter.

### 3. Le Moteur IA Intégré
- **Sous Windows**, Grimoire embarque son propre moteur d'IA (llama.cpp) : il n'est plus nécessaire d'installer Ollama.
- À l'ouverture de l'assistant IA, choisissez un modèle selon votre PC : **Qwen 3 (4B)** léger et rapide (~2,5 Go), **Qwen 3 (8B)** plus précis (carte graphique de 8 Go conseillée), **Qwen 3 (14B)** le plus riche (12 Go conseillés).
- Si Ollama est déjà installé, ses modèles sont repris automatiquement et Grimoire s'en sert en secours.
- La transcription du micro de table est aussi **deux fois plus rapide**.

---

## 26. Pilote Automatique pour les Joueurs Absents (v0.8.26)

Quand un joueur ne peut pas venir, son personnage n'a plus besoin de « disparaître » de l'histoire : Grimoire le fait suivre le groupe et propose ses actions en combat. Le MJ valide chaque action.

### 1. Confier un personnage au pilote auto
1. Ouvrez **Joueurs Express** et cliquez sur **🤖** sur la carte du joueur absent. Son pion prend une icône 🤖.
2. Dans la ligne bleue qui apparaît, choisissez sa **posture** :
   - **Prudent** : reste derrière le groupe et se replie dès 40 % de PV.
   - **Équilibré** : tire s'il a une arme à distance et une cible visible, sinon va au contact.
   - **Agressif** : va au contact et ne se replie qu'à 15 % de PV.
   - **Soutien** : soigne en priorité un allié sous 50 % de PV (si sa fiche a une compétence de soin).
3. Choisissez **« Suit … »** pour qu'il reste derrière un autre pion hors combat. Il contourne les autres pions et ne traverse pas les murs. Si vous le déplacez à la main, il arrête de suivre.

Au lancement d'un combat, Grimoire signale les joueurs hors-ligne dont le pion est sur la carte.

### Consignes laissées par le joueur
Le joueur qui sait qu'il manquera une séance ouvre l'onglet **👥 Groupe** de son appli, section **🤖 Si je manque une séance**, et choisit la posture de son personnage ainsi qu'une consigne pour le MJ. À l'activation du pilote, sa posture est reprise et sa consigne s'affiche dans Joueurs Express et sur la carte de combat. Si la consigne demande de protéger un allié nommé (« protège Elanor », « reste près de Gareth »), le personnage reste à son contact et attaque d'abord l'ennemi qui le menace.

### 2. En combat
À chaque tour du personnage, une carte s'ouvre en bas à droite avec une action et sa raison :
- **Appliquer** : le pion se déplace si besoin, le tir ou l'attaque est animé, et Grimoire fait le jet d100 contre sa CC ou sa CT (avec les DR). Si le jet réussit, **💥 Dégâts** ouvre le calculateur ; c'est vous qui appliquez les dégâts.
- **Autre action** : les propositions des autres postures, ou **Attendre**.
- **Passer le tour**, ou **Tour suivant** après avoir appliqué.
- **🗣️** : une réplique courte dans le ton du personnage, dite par l'IA locale et la voix neuronale.

Toutes les actions sont notées dans le journal de combat, avec la mention « (pilote auto) ».

### 3. Le retour du joueur
Quand le joueur se reconnecte à la table, un bandeau propose **Rendre la main** : le pilote se coupe et le joueur reçoit sur son téléphone un résumé de ce que son personnage a fait pendant son absence.

> ℹ️ La portée des armes à distance compte 1 case pour 2 mètres, et le mouvement (M) de la fiche donne le nombre de cases parcourues en un tour.

---

## 27. Clore la Séance : Chronique & Précédemment (v0.8.27)

### 1. En fin de partie
1. Ouvrez le menu **🧙‍♂️ MJ** de la table et choisissez **📜 Clore la séance…**
2. Si vous le souhaitez, notez ce qu'il faut retenir : moments forts, décisions, PNJ marquants. Vous pouvez aussi coller la transcription du micro de table (*💾 Export Session*). Vos notes font foi si elles contredisent autre chose.
3. Cliquez sur **✍️ Écrire la chronique**. Grimoire rassemble le journal de combat, les quêtes (sauf les secrètes et les rumeurs), la chronologie, les actions des personnages en pilote auto et les notes envoyées par les joueurs, puis l'IA locale écrit un récit de 250 à 450 mots.
4. Relisez et corrigez le texte. Le détail **« Ce que Grimoire a noté »** montre les faits utilisés.
5. Cliquez sur **📱 Enregistrer et envoyer aux joueurs** : la chronique est rangée dans `Chroniques/Chronique_AAAA-MM-JJ.md` et apparaît dans l'onglet *Reçus* de l'appli des joueurs. **💾 Enregistrer seulement** la garde pour vous.

### 2. Au début de la séance suivante
Dans le **Studio Cinéma d'Introduction**, cliquez sur **📜 Précédemment** à côté de l'accroche : l'IA résume la dernière chronique en 3 ou 4 phrases. Lancez la **🗣️ Voix-Off IA** pour la faire lire pendant le générique.

---

## 28. Le Jeu Entre Deux Séances (v0.8.27)

### 1. Côté joueur (appli Compagnon)
1. Ouvrez l'onglet **📜 Journal** et descendez jusqu'à **🌙 Entre deux séances**.
2. Choisissez le type d'action (🛒 achat, ⚗️ fabrication, 🏋️ entraînement, ✉️ lettre à un PNJ, 🔎 enquête, ✨ autre), décrivez-la et touchez **➕ Ajouter cette action**.
3. Pas besoin d'être connecté : l'action reste sur le téléphone (*📴 À envoyer*) et part au MJ dès que vous rejoignez la table (*⏳ Chez le MJ*). La décision du MJ s'affiche ensuite (*✅ Validée* ou *❌ Refusée*), avec sa réponse.

### 2. Côté MJ
1. Quand un joueur rejoint la table avec des actions, une notification vous prévient.
2. Ouvrez **👥 Joueurs › 🌙 Entre deux séances** (le nombre d'actions en attente est indiqué).
3. Pour chaque action, écrivez si besoin une réponse (prix payé, résultat d'un jet, conséquence), puis **✅ Valider** ou **❌ Refuser**. La décision part aussitôt sur le téléphone du joueur ; s'il est déconnecté, il la recevra à sa prochaine connexion.
4. **Effacer les actions traitées** fait le ménage une fois la séance préparée.

---

## 29. Lanceur Rapide, Fenêtres Libres & Outils de Séance (v0.8.28)

### 1. Le lanceur rapide
1. Sur la table, appuyez sur **Ctrl+Espace** (ou **Alt+clic droit**) : le lanceur s'ouvre là où se trouve la souris. Il est aussi tout en haut du menu **🧙‍♂️ MJ**.
2. Survolez une catégorie (Combat, PNJ & Social, Monde, Générateurs, Audio, Séance, Divers) ou tapez le nom d'un outil, puis **Entrée**.
3. Les **Focus** ouvrent un groupe d'outils d'un coup (*Combat*, *Exploration*, *Social*). Ouvrez les outils de votre choix, puis **✓ Enregistrer les outils ouverts comme focus…** pour créer le vôtre. **🕘 Reprendre la dernière config** rouvre les derniers outils utilisés. Les Focus sont gardés par profil MJ.

### 2. Les fenêtres libres
Les outils (dégâts, météo, PNJ rapide, butin, rencontres, salles, boutique, carnet, séparer le groupe) ne bloquent plus la carte. Déplacez-les par leur barre de titre, agrandissez-les par le coin en bas à droite, gardez-en plusieurs ouverts : un clic passe une fenêtre devant les autres. Chaque fenêtre retient sa place et sa taille.

### 3. Le suivi de combat
- **+ Ajouter** › **🐉 Ajouter depuis le bestiaire** : tapez un nom (« gob », « troll »), choisissez combien en ajouter, cliquez. Les monstres arrivent avec leurs PV et leur initiative, et leur pion est posé sur la carte (caché aux joueurs).
- Le menu **Tous / PJ / PNJ** à côté des dés relance l'initiative d'un seul camp.
- La fenêtre de combat ne sort plus de l'écran et s'agrandit par son coin.
- Sous le récit épique du journal, **🔊 Écouter le Récit** le lit à voix haute.

### 4. Séparer le groupe
Menu **🧙‍♂️ MJ › ✂️ Séparer le groupe**. Un clic coupe le groupe en deux (jusqu'à 4 groupes). Les flèches envoient un personnage dans un autre groupe ; notez le lieu et ce qui s'y passe. **⏭️ Suivant** passe la main au groupe d'à côté, **🤝 Réunir le groupe** remet tout le monde ensemble.

### 5. Le générateur de boutique
Menu **🧙‍♂️ MJ › 🛍️ Marchand**. Choisissez le genre (bazar, forge, apothicaire, arcaniste, taverne) et la taille de la ville, puis **🎲 Générer** : nom de la boutique, marchand avec son caractère, stock et prix (1 CO = 20 pa = 240 s). **📡 Montrer aux joueurs** l'envoie sur leurs téléphones, **💾 Enregistrer en note** la range dans `Boutiques/`.

### 6. Le carnet de séance
Menu **🧙‍♂️ MJ › 📔 Carnet de séance**. Écrivez une note puis **Ctrl+Entrée** : l'heure est ajoutée toute seule. **🖼️ Image** ajoute une illustration du coffre, **🗺️ Carte actuelle** la carte jouée. Le carnet est gardé même si vous fermez Grimoire. En fin de partie, **💾 Enregistrer dans le coffre** crée la note `Séances/Séance du AAAA-MM-JJ.md`.

---

💖 **Soutenir le projet** : Si vous aimez Grimoire et souhaitez encourager son développement continu, rejoignez la communauté sur [Patreon (LordMad)](https://www.patreon.com/cw/LordMad) !

*Le Grand Grimoire — Conçu et développé avec passion pour tous les Maîtres du Jeu par MadTrix.*
