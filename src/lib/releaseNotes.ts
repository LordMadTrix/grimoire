/**
 * Notes de version affichées dans Grimoire (fenêtre « Nouveautés ») une fois
 * après chaque mise à jour. Ajouter une entrée en tête à chaque release.
 */
export interface ReleaseNote {
  version: string;
  title: string;
  items: { icon: string; title: string; text: string }[];
  warning?: string;
}

const COMPANION_NOTES: ReleaseNote['items'] = [
  {
    icon: '🤖',
    title: 'QR Code « Télécharger l’appli Android »',
    text: 'Dans le Hub mobile, à côté du QR de connexion, un second QR mène directement à la dernière appli Grimoire Compagnon. Les joueurs la scannent et l’installent.',
  },
  {
    icon: '🧙',
    title: 'La table trouvée par son nom',
    text: 'Dans l’appli, « 🔍 Trouver » affiche votre table sous la forme « Campagne (PC) » au lieu d’une adresse IP. Si l’IP change, l’appli la retrouve seule.',
  },
  {
    icon: '📂',
    title: 'Fiche gardée dans le téléphone',
    text: 'La fiche est copiée dans Documents › Grimoire : elle survit à une désinstallation et se restaure en un geste. Elle reste aussi sauvegardée chez vous.',
  },
  {
    icon: '⚔️',
    title: 'Sons et actions de combat reçus',
    text: 'Les sons (Cor, Choc, Sort) et les actions de combat envoyés depuis les téléphones s’affichent chez vous, avec notification et log de combat.',
  },
];

const COMPANION_WARNING =
  'Une seule fois, pour passer à la nouvelle appli Android, vos joueurs devront peut-être désinstaller l’ancienne. Leur fiche revient en rejoignant la table avec le même nom et le même mot de passe.';

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '0.8.28',
    title: 'Lanceur rapide, fenêtres libres et outils de séance',
    items: [
      {
        icon: '⚡',
        title: 'Lanceur rapide',
        text: 'Ctrl+Espace (ou Alt+clic droit) ouvre tous les outils du MJ là où est la souris. Les Focus ouvrent un groupe d’outils d’un coup.',
      },
      {
        icon: '🪟',
        title: 'Fenêtres libres',
        text: 'Les outils ne bloquent plus la carte : déplacez-les, agrandissez-les, gardez-en plusieurs ouverts. Chacun retient sa place.',
      },
      {
        icon: '⚔️',
        title: 'Combat plus rapide',
        text: 'Ajoutez des monstres du bestiaire (avec leur pion sur la carte), relancez l’initiative des PJ ou des PNJ seulement, et écoutez le récit de bataille.',
      },
      {
        icon: '✂️',
        title: 'Séparer le groupe',
        text: 'Quand les joueurs se séparent : chaque groupe a ses PJ, son lieu et ses notes. Menu 🧙‍♂️ MJ › Séparer le groupe.',
      },
      {
        icon: '🛍️',
        title: 'Générateur de boutique',
        text: 'Nom, marchand, stock et prix d’un clic, selon le genre de boutique et la taille de la ville.',
      },
      {
        icon: '📔',
        title: 'Carnet de séance',
        text: 'Notez la partie au fil de l’eau, avec images et carte jouée, puis rangez tout dans une note de séance.',
      },
    ],
  },
  {
    version: '0.8.27',
    title: 'Chronique de séance et jeu entre deux séances',
    items: [
      {
        icon: '📜',
        title: 'Clore la séance',
        text: 'Menu 🧙‍♂️ MJ › Clore la séance : l’IA écrit la chronique de la partie à partir de ce que Grimoire a noté. Vous la relisez, puis elle part sur les téléphones.',
      },
      {
        icon: '🎬',
        title: 'Précédemment…',
        text: 'Dans le Studio d’introduction, un clic résume la dernière chronique pour ouvrir la séance suivante.',
      },
      {
        icon: '🌙',
        title: 'Entre deux séances',
        text: 'Les joueurs déclarent achats, artisanat ou lettres dans leur appli, même hors connexion. Validez-les dans 👥 Joueurs › Entre deux séances.',
      },
      {
        icon: '🤖',
        title: 'Consignes pour le pilote auto',
        text: 'Le joueur qui sera absent choisit sa posture et laisse une consigne (« protège Elanor ») depuis son téléphone.',
      },
    ],
    warning: 'L’appli Android des joueurs a changé : invitez-les à la mettre à jour avec le QR Code du Hub mobile.',
  },
  {
    version: '0.8.26',
    title: 'Pilote auto pour les joueurs absents',
    items: [
      {
        icon: '🤖',
        title: 'Le personnage continue sans son joueur',
        text: 'Dans Joueurs Express, le bouton 🤖 confie le personnage d’un absent au pilote auto. Choisissez sa posture : prudent, équilibré, agressif ou soutien.',
      },
      {
        icon: '⚔️',
        title: 'Vous validez chaque action',
        text: 'À son tour de combat, Grimoire propose une action tirée de sa fiche et fait le jet. Appliquez-la, choisissez-en une autre ou passez le tour.',
      },
      {
        icon: '👣',
        title: 'Il suit le groupe',
        text: 'Hors combat, il reste derrière le pion de votre choix, sans traverser les murs.',
      },
      {
        icon: '📱',
        title: 'Un résumé au retour',
        text: 'Quand le joueur revient, rendez-lui la main : il reçoit sur son téléphone ce que son personnage a fait.',
      },
    ],
  },
  {
    version: '0.8.25',
    title: 'Profils MJ et diffusion de la table',
    items: [
      {
        icon: '🔐',
        title: 'Un profil par MJ',
        text: 'Au démarrage, choisissez votre profil ou créez-en un. Chacun garde ses campagnes et réglages, avec un mot de passe facultatif. Vos données actuelles sont dans « MJ principal ».',
      },
      {
        icon: '📺',
        title: 'La table sur une TV ou une tablette',
        text: 'Dans 🖥️ Multi-Écran, « Diffuser l’image et le son » donne un lien et un QR code à ouvrir sur un appareil du même Wi-Fi. Les Chromecast passent par le menu Caster de Chrome.',
      },
      {
        icon: '🤖',
        title: 'IA intégrée, sans Ollama',
        text: 'Sous Windows, Grimoire fait tourner l’IA lui-même : choisissez un modèle Qwen 3 dans l’assistant IA. Les modèles Ollama déjà installés restent utilisables.',
      },
      {
        icon: '🎙️',
        title: 'Micro de table plus rapide',
        text: 'La transcription de la séance est deux fois plus rapide.',
      },
    ],
    warning: 'Au premier partage de la table, Windows peut demander d’autoriser Grimoire dans le pare-feu : acceptez pour les réseaux privés, sinon la TV ne pourra pas se connecter.',
  },
  {
    version: '0.8.23',
    title: 'Appli Android : plus rapide et plus fiable',
    items: [
      {
        icon: '⚡',
        title: 'Table trouvée en moins d’une seconde',
        text: 'Quand le Hub mobile est démarré, Grimoire annonce votre table sur le Wi-Fi. L’appli des joueurs la trouve aussitôt, sans balayer le réseau.',
      },
      {
        icon: '📷',
        title: 'Scanner de QR Code fiable',
        text: 'L’appli utilise le scanner de Google, qui marche sur tous les téléphones Android. Plus de caméra bloquée sans message.',
      },
      {
        icon: '🛡️',
        title: 'Vraie icône Grimoire',
        text: 'L’appli affiche maintenant le blason de Grimoire sur l’écran d’accueil du téléphone.',
      },
      {
        icon: '↩️',
        title: 'Bouton Retour d’Android',
        text: 'Il ferme la fenêtre ouverte ou revient au premier onglet au lieu de quitter l’appli ; la connexion à la table reste active.',
      },
    ],
    warning: 'Si un joueur ne voit pas votre table, vérifiez que le pare-feu Windows autorise Grimoire sur les réseaux privés. Le QR Code de connexion reste disponible.',
  },
  {
    version: '0.8.22',
    title: 'Le Compagnon Joueur passe un cap',
    items: COMPANION_NOTES,
    warning: COMPANION_WARNING,
  },
];
