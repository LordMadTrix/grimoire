// Générateur de boutique : nom, marchand, stock et prix (logique pure, testable).
// Monnaie à la Warhammer : 1 Couronne d'or (CO) = 20 pistoles d'argent (pa) = 240 sous (s).

export type TypeBoutique = 'general' | 'forge' | 'apothicaire' | 'arcaniste' | 'taverne';
export type Taille = 'village' | 'bourg' | 'cite';
export type Rarete = 'Commun' | 'Peu commun' | 'Rare';

export interface Article { nom: string; rarete: Rarete; prix: number; stock: number }
export interface Marchand { nom: string; peuple: string; trait: string }
export interface Boutique { nom: string; type: TypeBoutique; taille: Taille; marchand: Marchand; articles: Article[] }

type Hasard = () => number;

export const TYPES: Record<TypeBoutique, { libelle: string; icone: string }> = {
  general: { libelle: 'Bazar général', icone: '🧺' },
  forge: { libelle: 'Forge & armurerie', icone: '⚒️' },
  apothicaire: { libelle: 'Apothicaire', icone: '⚗️' },
  arcaniste: { libelle: 'Boutique arcanique', icone: '🔮' },
  taverne: { libelle: 'Taverne & auberge', icone: '🍺' },
};

export const TAILLES: Record<Taille, { libelle: string; nbArticles: [number, number]; rares: boolean; facteur: number }> = {
  village: { libelle: 'Village', nbArticles: [4, 6], rares: false, facteur: 0.9 },
  bourg: { libelle: 'Bourg', nbArticles: [6, 9], rares: false, facteur: 1 },
  cite: { libelle: 'Cité', nbArticles: [8, 12], rares: true, facteur: 1.25 },
};

// [nom, rareté, prix de base en sous]
const CATALOGUE: Record<TypeBoutique, [string, Rarete, number][]> = {
  general: [
    ['Corde de chanvre (10 m)', 'Commun', 24], ['Rations (1 jour)', 'Commun', 10], ['Torche', 'Commun', 2],
    ['Lanterne à capote', 'Commun', 60], ['Huile de lampe (flasque)', 'Commun', 12], ['Sac à dos', 'Commun', 40],
    ['Couverture de laine', 'Commun', 30], ['Pied-de-biche', 'Commun', 48], ['Silex et briquet', 'Commun', 6],
    ['Outre', 'Commun', 8], ['Grappin', 'Peu commun', 120], ['Longue-vue', 'Rare', 1200],
    ['Cadenas de qualité', 'Peu commun', 160], ['Tente pour deux', 'Peu commun', 200],
  ],
  forge: [
    ['Dague', 'Commun', 60], ['Épée', 'Commun', 240], ['Hache de bataille', 'Commun', 200],
    ['Lance', 'Commun', 120], ['Bouclier', 'Commun', 120], ['Veste de cuir', 'Commun', 240],
    ['Casque', 'Commun', 180], ['Arbalète', 'Peu commun', 600], ['Cotte de mailles', 'Peu commun', 1800],
    ['Épée à deux mains', 'Peu commun', 720], ['Pierre à aiguiser', 'Commun', 12],
    ['Plastron d\'acier nain', 'Rare', 4800], ['Lame de Tilée finement équilibrée', 'Rare', 2400],
  ],
  apothicaire: [
    ['Bandages (lot de 5)', 'Commun', 20], ['Herbes de guérison', 'Commun', 36], ['Onguent contre la fièvre', 'Commun', 48],
    ['Sels revigorants', 'Commun', 30], ['Antidote simple', 'Peu commun', 240], ['Potion de soins', 'Peu commun', 600],
    ['Somnifère', 'Peu commun', 180], ['Racine de mandragore', 'Peu commun', 300], ['Élixir de vigueur', 'Rare', 1500],
    ['Thériaque des anciens', 'Rare', 2400], ['Trousse de chirurgien', 'Peu commun', 480],
  ],
  arcaniste: [
    ['Craie consacrée', 'Commun', 24], ['Bougies de cire noire', 'Commun', 18], ['Encre de seiche', 'Commun', 30],
    ['Parchemin vierge (5)', 'Commun', 40], ['Grimoire vierge', 'Peu commun', 480], ['Poudre d\'argent', 'Peu commun', 360],
    ['Amulette de protection', 'Peu commun', 900], ['Pierre de lune', 'Peu commun', 720], ['Baguette de sureau', 'Rare', 2400],
    ['Parchemin de sort', 'Rare', 1800], ['Cristal de vision', 'Rare', 3600],
  ],
  taverne: [
    ['Chope de bière', 'Commun', 2], ['Pichet de vin', 'Commun', 12], ['Ragoût du jour', 'Commun', 6],
    ['Pain et fromage', 'Commun', 4], ['Lit en dortoir (nuit)', 'Commun', 10], ['Chambre privée (nuit)', 'Commun', 40],
    ['Écurie (nuit)', 'Commun', 8], ['Bouteille de vin de Bretonnie', 'Peu commun', 120], ['Eau-de-vie naine', 'Peu commun', 90],
    ['Repas de fête', 'Peu commun', 60], ['Suite du maître (nuit)', 'Rare', 240],
  ],
};

const NOMS_DEBUT: Record<TypeBoutique, string[]> = {
  general: ['Au Panier', 'Le Comptoir', 'L\'Échoppe', 'Le Bazar', 'La Malle'],
  forge: ['L\'Enclume', 'Le Marteau', 'La Forge', 'Le Fer', 'L\'Étincelle'],
  apothicaire: ['La Fiole', 'Le Mortier', 'L\'Alambic', 'La Racine', 'Le Remède'],
  arcaniste: ['L\'Œil', 'La Chandelle', 'Le Sceau', 'Le Grimoire', 'La Lune'],
  taverne: ['Le Sanglier', 'La Chope', 'Le Griffon', 'Le Tonneau', 'La Lanterne'],
};
const NOMS_FIN = ['Dorée', 'd\'Argent', 'Fumante', 'Borgne', 'du Voyageur', 'Rouillée', 'Joyeuse', 'des Brumes', 'Ébréchée', 'du Pendu'];
const PRENOMS = ['Gunther', 'Ilsa', 'Otto', 'Margarethe', 'Bruno', 'Helga', 'Dieter', 'Annelise', 'Fritz', 'Rosamund', 'Gottri', 'Elric'];
// Surnoms sans genre : ils vont avec tous les prénoms
const SURNOMS = ['Main-Leste', 'Barbe-Grise', 'Deux-Doigts', 'Œil-de-Pie', 'Sans-Souci', 'Cœur-de-Pierre', 'Bourse-Pleine', 'Nez-Rouge'];
const PEUPLES = ['Humain', 'Humain', 'Humain', 'Nain', 'Halfling', 'Elfe'];
const TRAITS = [
  'marchande chaque sou avec passion', 'vous fait crédit si vous lui plaisez', 'se méfie des étrangers',
  'parle sans arrêt des rumeurs du coin', 'cache un objet rare sous le comptoir', 'a des dettes envers la pègre',
  'offre un verre aux bons clients', 'jure que tout vient de la capitale', 'connaît tout le monde en ville',
];

function choisir<T>(liste: T[], h: Hasard): T { return liste[Math.floor(h() * liste.length) % liste.length]; }
function entre(a: number, b: number, h: Hasard): number { return a + Math.floor(h() * (b - a + 1)); }

/** Les noms "féminins" d'adjectifs ne vont qu'avec un début féminin (La/L'…). */
function accorder(debut: string, fin: string): string {
  const masc = /^(Le |Au )/.test(debut);
  const m: Record<string, string> = { 'Dorée': 'Doré', 'Fumante': 'Fumant', 'Rouillée': 'Rouillé', 'Joyeuse': 'Joyeux', 'Ébréchée': 'Ébréché' };
  return `${debut} ${masc && m[fin] ? m[fin] : fin}`;
}

export function nomBoutique(type: TypeBoutique, h: Hasard = Math.random): string {
  return accorder(choisir(NOMS_DEBUT[type], h), choisir(NOMS_FIN, h));
}

export function marchand(h: Hasard = Math.random): Marchand {
  return { nom: `${choisir(PRENOMS, h)} ${choisir(SURNOMS, h)}`, peuple: choisir(PEUPLES, h), trait: choisir(TRAITS, h) };
}

/** Prix final en sous : variation de ±20 % et facteur de taille de ville, jamais moins de 1 sou. */
export function prixFinal(base: number, facteur: number, h: Hasard = Math.random): number {
  return Math.max(1, Math.round(base * facteur * (0.8 + h() * 0.4)));
}

export function formaterPrix(sous: number): string {
  const co = Math.floor(sous / 240), pa = Math.floor((sous % 240) / 12), s = sous % 12;
  const parts = [co && `${co} CO`, pa && `${pa} pa`, s && `${s} s`].filter(Boolean);
  return parts.length ? parts.join(' ') : '0 s';
}

export function genererBoutique(type: TypeBoutique, taille: Taille, h: Hasard = Math.random): Boutique {
  const t = TAILLES[taille];
  const dispo = CATALOGUE[type].filter(([, r]) => r !== 'Rare' || t.rares || h() < 0.15);
  const melange = [...dispo].sort(() => h() - 0.5);
  const n = Math.min(melange.length, entre(t.nbArticles[0], t.nbArticles[1], h));
  const articles = melange.slice(0, n).map(([nom, rarete, base]) => ({
    nom, rarete,
    prix: prixFinal(base, t.facteur, h),
    stock: rarete === 'Rare' ? 1 : rarete === 'Peu commun' ? entre(1, 3, h) : entre(2, 12, h),
  })).sort((a, b) => a.prix - b.prix);
  return { nom: nomBoutique(type, h), type, taille, marchand: marchand(h), articles };
}

/** Texte prêt à coller dans une note du coffre. */
export function boutiqueEnMarkdown(b: Boutique): string {
  const lignes = [
    `# ${TYPES[b.type].icone} ${b.nom}`,
    '',
    `*${TYPES[b.type].libelle} · ${TAILLES[b.taille].libelle}*`,
    '',
    `**Marchand :** ${b.marchand.nom} (${b.marchand.peuple}), ${b.marchand.trait}.`,
    '',
    '| Objet | Rareté | Prix | Stock |',
    '|---|---|---|---|',
    ...b.articles.map(a => `| ${a.nom} | ${a.rarete} | ${formaterPrix(a.prix)} | ${a.stock} |`),
  ];
  return lignes.join('\n') + '\n';
}
