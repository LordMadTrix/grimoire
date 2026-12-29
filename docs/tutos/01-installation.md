# 01 · Installer Grimoire et créer son premier coffre

> Démarrage · [⬅ Sommaire](README.md)

**À quoi ça sert :** installer l'application sur votre PC et ouvrir le dossier (le « coffre ») qui contiendra toute votre campagne.

## Pas à pas
1. Allez sur la page [Releases](https://github.com/LordMadTrix/grimoire/releases/latest).
2. Téléchargez la version de votre système :
   - **Windows** : le `.msi` ou le `.exe` ;
   - **Linux** : le `.AppImage` (rendez-le exécutable avec `chmod +x Grimoire*.AppImage`) ou le `.deb` ;
   - **macOS** : le `.dmg`.
3. Lancez l'installateur.
   - Si Windows affiche *« Windows a protégé votre ordinateur »*, cliquez sur **Informations complémentaires** puis **Exécuter quand même**.
   - Si Chrome affiche *« Fichier non couramment téléchargé »*, choisissez **Conserver**.
4. Ouvrez Grimoire. Au premier lancement, choisissez :
   - **Créer un nouveau coffre** : sélectionnez un dossier vide, Grimoire y crée l'arborescence conseillée ;
   - ou **Ouvrir un coffre existant** : un ancien coffre Grimoire ou un dossier Obsidian.
5. Grimoire retient ce dossier et le rouvre automatiquement aux lancements suivants.

## Organisation conseillée du coffre
```text
mon-univers/
├── notes/      ← PNJ, lieux, factions, quêtes
├── assets/
│   ├── maps/   ← cartes de bataille
│   ├── tokens/ ← portraits des pions
│   └── audio/  ← musiques et bruitages
└── journal/    ← comptes rendus de séance
```

## Astuces
- Le coffre n'est qu'un dossier de fichiers texte et d'images : vous pouvez le sauvegarder ou le synchroniser comme n'importe quel dossier.
- Pour les développeurs et sous Linux, `./launch.sh` vérifie les dépendances (Node, Rust, WebKit2GTK…) puis démarre Grimoire.
- Le pare-feu Windows peut demander d'autoriser Grimoire : acceptez pour les **réseaux privés**, sinon les téléphones des joueurs ne pourront pas se connecter.
