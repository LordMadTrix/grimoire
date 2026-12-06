# Pilote Automatique pour le Personnage d'un Joueur Absent

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** quand un joueur manque une séance, son personnage continue de suivre le groupe. En combat, Grimoire propose à chaque tour une action simple tirée de sa fiche. Le MJ la valide d'un clic ou la change. Le personnage garde sa progression, et le joueur trouve un résumé de ce qu'il a fait à son retour.

**Principe directeur : le MJ reste aux commandes.** Le pilote auto *propose*, il ne joue jamais seul. Il ne prend aucune décision d'histoire : pas de choix de camp, pas de coffre ouvert, pas d'objet vendu ni dépensé. Un personnage ne peut pas mourir « à cause du bot » sans que le MJ ait validé chaque action.

**Architecture :**
1. **Moteur de décision pur** (`src/lib/pilotAuto/decision.ts`) : une fonction sans effet de bord. Elle reçoit le pion, la fiche, les pions de la carte, les murs et la posture, et rend une **proposition** (action, cible, destination, arme, raison lisible). Pas d'IA, uniquement des règles : rapide, prévisible et testable.
2. **Store** (`src/lib/stores/pilotAuto.svelte.ts`) : quels personnages sont pilotés, leur posture, le pion qu'ils suivent et le journal de ce qu'ils ont fait. Enregistré par profil MJ et par campagne.
3. **Carte de proposition MJ** (`src/components/PilotAutoCard.svelte`) : elle s'affiche quand vient le tour d'un personnage piloté. Boutons *Appliquer*, *Autre action*, *Passer le tour*.
4. **IA seulement pour la couleur** : un bouton « Faire parler » génère une réplique dans le ton de la fiche, en réutilisant la logique de « Faire parler ce PNJ » (`askOllama`, moteur intégré ou Ollama).

**Tech Stack :** Svelte 5 (Runes), TypeScript, store VTT existant (`vtt.svelte.ts`), géométrie de `lighting.ts`, serveur joueurs Axum (`player_server.rs`) pour le résumé envoyé au téléphone.

---

## Ce qui existe déjà et sera réutilisé

| Besoin | Existant |
|---|---|
| Pions, PV, ennemi ou PJ, lien au joueur | `Token` dans `src/lib/stores/vtt.svelte.ts` (`isEnemy`, `hp`, `maxHp`, `playerId`) |
| Tours de combat | `nextTurn()`, `vttStore.combatants`, `vttStore.currentTurn` |
| Journal de combat | `addCombatLogEntry()` |
| Ciblage « ennemi le plus proche » ou « dans le champ de vision » | `computeProjectileTarget()` dans `src/lib/vtt/lighting.ts` |
| Ligne de vue et murs | `hasLineOfSight()`, `segmentsIntersect()` dans `lighting.ts` |
| Animations de tir et d'attaque | `triggerVttProjectile()`, `triggerTokenAnimation()` |
| Test opposé WFRP (SL net, dégâts) | `calcSL()` et la formule de dégâts de `DamageCalculator.svelte` |
| Fiche du personnage | `PlayerAccountSummary.character` : `car` (M, CC, CT, F, E…), `ac` (armes de contact), `ad` (armes de distance), `hp`, `maxhp`, `nom`, `profil`, `desc`, `psycho` |
| Réplique IA d'un personnage | `generateAndSpeakNpc()` dans `TokenContextMenu.svelte` |
| Volet joueurs du MJ | `PlayerQuickDock.svelte` |

## Contraintes

- **Aucune action sans validation du MJ** en combat. Le suivi du groupe hors combat se coupe d'un clic.
- **Zéro régression** : un personnage non piloté se comporte exactement comme aujourd'hui. `nextTurn()` ne change de comportement que si le combattant actif est piloté.
- **Premier système : celui de la fiche actuelle** (caractéristiques WFRP : CC, CT, E, armes `ac`/`ad`). Le moteur lit la fiche à travers un petit **adaptateur** (`lireFiche()`). Si la fiche est vide ou d'un autre système, il retombe sur des valeurs neutres (attaque au contact, pas de test chiffré) sans planter.
- **Pas de recherche de chemin en v1** : déplacement en ligne droite, qui s'arrête devant un mur ou à la portée de déplacement. Le MJ peut toujours déplacer le pion à la main.
- **Données par profil MJ** : les clés passent par `cleProfilMj()` (`src/lib/profils/`).

---

## Tâches

### Tâche 1 : Isoler la géométrie pure de `lighting.ts`
`lighting.ts` importe PixiJS, ce qui empêche de tester le moteur de décision avec Node.
- [x] **1.1** Déplacer `segmentsIntersect`, `hasLineOfSight`, `isPointInFieldOfView` et `computeProjectileTarget` dans un nouveau fichier `src/lib/vtt/geometrie.ts`, sans aucun import de PixiJS.
- [x] **1.2** Les réexporter depuis `lighting.ts` pour ne casser aucun import existant (`export { ... } from './geometrie'`).
- [x] **1.3** Node n'accepte que les imports avec extension (`'../vtt/geometrie.ts'`). Remettre `"allowImportingTsExtensions": true` dans `tsconfig.app.json` (le projet compile avec `noEmit`, c'est sans effet sur le build), et écrire les imports internes de `src/lib/pilotAuto/` avec l'extension `.ts`.
- [x] **1.4** `npm run check` : 0 erreur.

### Tâche 2 : Moteur de décision (`src/lib/pilotAuto/decision.ts`)
- [x] **2.1** Types :
  - `Posture = 'prudent' | 'equilibre' | 'agressif' | 'soutien'`
  - `Proposition = { action: 'attaque_contact' | 'tir' | 'repli' | 'soin' | 'rapprochement' | 'attendre'; cibleId?: string; destination?: { x: number; y: number }; arme?: string; raison: string }`
- [x] **2.2** `lireFiche(character)` : extrait `{ cc, ct, endurance, mouvement, armesContact[], armesDistance[], pv, pvMax }` avec des valeurs par défaut sûres.
- [x] **2.3** `proposerAction({ pion, fiche, pions, murs, tailleCase, posture })`, avec les règles dans cet ordre :
  1. **Blessé** (PV ≤ 25 % du max, ou ≤ 40 % en posture *prudent*) : se replier vers l'allié le plus proche, hors de portée de contact des ennemis. Si un allié a « soin » dans ses compétences et que la posture est *soutien*, proposer `soin` sur l'allié le plus blessé à portée.
  2. **Ennemi au contact** (case adjacente) : `attaque_contact` avec la meilleure arme `ac`.
  3. **Arme à distance et ennemi en ligne de vue** (`hasLineOfSight`), hors posture *agressif* : `tir` sur la cible de `computeProjectileTarget`.
  4. **Sinon** : `rapprochement` vers l'ennemi le plus proche, limité à `mouvement` cases, arrêté avant un mur (`segmentsIntersect`). En posture *prudent*, s'arrêter une case derrière l'allié le plus avancé.
  5. **Aucun ennemi** : `attendre`.
- [x] **2.4** Chaque proposition porte une **raison courte en français**, affichée au MJ (ex. « Gobelin 2 au contact : attaque à l'épée »).
- [x] **2.5** Tests `scripts/tests/pilot-auto.test.mjs` (`node --test`, Node 24 lit le TypeScript directement) : un scénario par règle, plus le cas d'une fiche vide et le cas d'un mur entre le pion et l'ennemi.

### Tâche 3 : Store du pilote auto (`src/lib/stores/pilotAuto.svelte.ts`)
- [x] **3.1** État : `pilotes: Record<nomJoueur, { actif: boolean; posture: Posture; suitPionId?: string; journal: EntreeJournal[] }>`.
- [x] **3.2** Persistance par profil MJ et par campagne (clé passant par `cleProfilMj`, suffixée du chemin du vault, comme les autres stores).
- [x] **3.3** `activerPilote(nom)`, `desactiverPilote(nom)`, `changerPosture(nom, posture)`, `suivre(nom, pionId)`, `noter(nom, texte)`.
- [x] **3.4** Ajouter `autopilot?: boolean` au type `Token`, mis à jour à l'activation, pour afficher l'icône sur la carte et sur la Vue Joueurs.

### Tâche 4 : Activation depuis le volet Joueurs Express
- [x] **4.1** Dans `PlayerQuickDock.svelte`, sur chaque carte de joueur : bouton `🤖` (activer ou couper le pilote) et, une fois activé, un sélecteur de posture (Prudent, Équilibré, Agressif, Soutien) et « Suivre : [pion] ».
- [x] **4.2** Proposer d'office le pilote quand un joueur a un pion sur la carte mais est **hors-ligne** au lancement du combat (`startCombat`) : un toast « Thorgal est absent : activer le pilote auto ? ».
- [x] **4.3** Icône 🤖 discrète sur le pion piloté dans `MapCanvas.svelte` et `PlayerView.svelte`, pour que toute la table sache qui joue en automatique.

### Tâche 5 : Carte de proposition au tour du personnage
- [x] **5.1** Brancher sur le changement de tour : un `$effect` sur `vttStore.currentTurn` dans le nouveau composant. Si le combattant actif a un `tokenId` piloté, appeler `proposerAction()`. Ne pas modifier `nextTurn()`.
- [x] **5.2** `PilotAutoCard.svelte` (carte flottante près de l'initiative), avec l'action, la cible, la raison et une flèche de prévisualisation sur la carte :
  - **Appliquer** :
    - déplacer le pion (`updateGmToken`) ;
    - jouer l'animation (`triggerTokenAnimation` ou `triggerVttProjectile`) ;
    - lancer le test (d100 contre CC ou CT, avec le SL) et l'afficher ;
    - ouvrir le calculateur de dégâts prérempli si le test réussit.
  - **Autre action** : liste des autres actions possibles (autre cible, tir plutôt que contact, repli, attendre).
  - **Passer le tour** : `nextTurn()`.
  - **Faire parler** : voir tâche 7 (bouton pas encore ajouté).
- [x] **5.3** Chaque action appliquée s'inscrit au journal de combat (`addCombatLogEntry`, acteur « Thorgal (pilote auto) ») et au journal du pilote.
- [x] **5.4** Les dégâts subis par l'ennemi restent appliqués **par le MJ**, comme aujourd'hui. Les ennemis n'ont pas de caractéristiques complètes, le pilote ne fait donc pas le test opposé à leur place.

### Tâche 6 : Suivre le groupe hors combat
- [ ] **6.1** Quand le pion suivi bouge (`updateGmToken`) et qu'aucun combat n'est en cours, déplacer le pion piloté pour rester à une case derrière lui. Il ne traverse pas de mur : s'il est bloqué, il reste sur place et une petite alerte prévient le MJ.
- [ ] **6.2** Le suivi s'arrête dès que le MJ déplace le pion piloté à la main, et reprend avec le bouton « Suivre ».

### Tâche 7 : Réplique du personnage par l'IA
- [ ] **7.1** Extraire de `TokenContextMenu.svelte` une fonction `faireParler(personnage, situation)` dans `src/lib/pilotAuto/replique.ts`. Le prompt contient le nom, la race, le profil, la description, la psychologie et la posture, et demande une seule réplique courte.
- [ ] **7.2** La réutiliser dans le menu contextuel existant (comportement inchangé) et dans la carte de proposition.
- [ ] **7.3** Si aucune IA n'est disponible, afficher « IA non configurée » sans bloquer le reste.

### Tâche 8 : Retour du joueur
- [ ] **8.1** Quand le joueur se reconnecte (`player_accounts_updated`, `is_online` qui passe à vrai), afficher au MJ : « Thorgal est de retour : rendre la main ? ». Accepter coupe le pilote.
- [ ] **8.2** Envoyer au téléphone du joueur un **résumé** construit depuis le journal du pilote (actions, PV perdus, XP reçue), par le canal des murmures existant.
- [ ] **8.3** L'XP et le butin attribués pendant l'absence passent par les mécanismes actuels (`pending_xp`, fiche) : aucun changement côté serveur.

### Tâche 9 : Documentation et notes de version
- [ ] **9.1** README (fonctionnalités), TUTORIEL (nouvelle section), fenêtre « Nouveautés » (`src/lib/releaseNotes.ts`).

---

## Phase 2 (après retours de table)

- **Consignes laissées par le joueur** : dans l'appli Compagnon, le joueur choisit à l'avance sa posture et une phrase de consigne (« protège la prêtresse »). Elles sont envoyées au MJ et prises en compte par le moteur.
- **Autres systèmes de jeu** : un adaptateur `lireFiche` par système (d20…).
- **Recherche de chemin** autour des murs (A* sur la grille).

## Hors périmètre

- Un personnage qui joue seul sans validation.
- Des décisions d'histoire ou de dialogue engageantes : le personnage ne négocie pas et ne promet rien.
- Le pilotage des ennemis (le MJ les joue déjà).

## Vérification

- `npm run check` : 0 erreur.
- `node --test scripts/tests/pilot-auto.test.mjs` : tous les scénarios passent.
- À la main dans `npm run vite-dev`, avec la campagne de démo (`gameSessionDemoStore`) : piloter un PJ et vérifier quatre choses :
  - lancer un combat contre deux ennemis ;
  - vérifier les propositions (contact, tir, repli à faible PV) ;
  - appliquer, changer et passer une action ;
  - couper le pilote et contrôler qu'un PJ non piloté n'est pas affecté.
- Dans l'app Tauri : reconnexion d'un joueur, message de retour et résumé reçu sur le téléphone.
