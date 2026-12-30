# Grimoire v0.8.33 — Compagnon, carte en direct et portraits

**30 décembre 2026**

Cette version améliore le Compagnon des joueurs sur smartphone et tablette, tout en laissant au maître du jeu le contrôle de ce qui est partagé.

## Nouveautés

- **Navigation mobile** : cinq onglets fixes (Héros, Combat, Dés, Carte, Plus), accès rapide aux PV, actions et paramètres. Les panneaux existants restent accessibles.
- **Carte en direct** : activation et pause depuis la barre du MJ, envoi automatique des changements, zoom et déplacement conservés côté joueur. Les aperçus sont générés indépendamment de la vue du MJ : brouillard opaque, murs et portes, éléments secrets filtrés, écran noir respecté. Les pions joueurs explicitement publics restent visibles sans révéler le décor caché.
- **Portraits Célestes** : 1 924 tokens de la galerie existante, recherche, catégories et pages. Aucun catalogue de cartes ou accès aux dossiers privés n'est proposé aux joueurs.
- **Ma photo** : import JPG, PNG ou WebP depuis le téléphone, redimensionnement à 384 pixels maximum et suppression des métadonnées via réencodage PNG. Le portrait est conservé dans la fiche.
- **Synchronisation VTT** : portrait et PV du pion suivent la fiche, y compris après reconnexion ou changement de scène ; correction des textures qui conservaient une ancienne image. Placement répété sans créer de doublon.
- **Garder l'écran allumé** : préférence mémorisée, maintien natif de l'écran Android tant que le Compagnon est au premier plan, reconnexion améliorée après veille ou rupture du réseau. L'économie d'énergie du téléphone reste sous le contrôle du joueur.
- **Éditeur de cartes** : génération des catalogues nécessaires avant le contrôle TypeScript/Svelte, y compris sur un checkout propre.

## Test et utilisation

Le partage en direct nécessite la version PC et le Compagnon compatibles. Sur PC, ouvrir une carte puis activer **Carte en direct** ; le téléphone se connecte au même réseau local. Le bouton **Ma photo** et la galerie de tokens sont dans la fiche du personnage.

Les contrôles locaux couvrent 103 tests JavaScript, l'analyse Svelte/TypeScript, les aperçus de carte au pixel près (dont le rendu PixiJS), la synchronisation, les flux PWA et APK simulés, le transport WebSocket local et les compilations PC et Android signée. La version de test a également été validée sur PC et GSM par le créateur du projet.

Aucune modification de campagne n'est nécessaire pour installer cette mise à jour. Effectuez toutefois une sauvegarde de vos fiches et coffres avant toute mise à jour.

## Téléchargements

- Windows : installateur de la release.
- Android : **Grimoire_Compagnon.apk** (signature officielle conservée).
- Autres plateformes : utilisez les fichiers proposés dans les assets de la release, ou le Compagnon web via l'adresse du Hub Mobile.

Merci à tous pour vos retours et bons jeux !
