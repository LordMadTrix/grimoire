// ── Vraies cartes : choix d'une image selon le type de lieu ─────────────────
// Les images restent dans le dossier du joueur ; rien n'est embarqué dans Grimoire.

import { couper, deAleatoire, type De } from './regles.ts';

/** Type de lieu → mots cherchés dans le nom du fichier et de ses dossiers (français et anglais). */
export const TYPES_LIEU: Record<string, string[]> = {
  taverne: ['tavern', 'taverne', 'inn', 'auberge', 'brewery', 'brazier'],
  maison: ['house', 'maison', 'cottage', 'mansion', 'manor', 'manoir', 'lodge', 'farm', 'ferme'],
  ville: ['town', 'ville', 'city', 'district', 'market', 'alleys', 'street', 'rue'],
  village: ['village', 'farm', 'ferme', 'town'],
  port: ['docks', 'dock', 'port', 'harbor', 'fishing', 'coastal'],
  navire: ['ship', 'navire', 'bateau', 'deck', 'shipwreck'],
  plage: ['beach', 'plage', 'island', 'coast', 'shipwreck'],
  route: ['crossroads', 'road', 'route', 'bridge', 'pont', 'caravan'],
  camp: ['camp', 'encampment', 'campement', 'caravan'],
  foret: ['forest', 'foret', 'woods', 'jungle', 'feywild', 'archfey'],
  riviere: ['river', 'riviere', 'waterfall', 'dam', 'oasis', 'swamp', 'marais'],
  montagne: ['mountain', 'montagne', 'snow', 'arctic', 'winter', 'glacial', 'volcanic'],
  desert: ['desert', 'oasis', 'pyramid'],
  grotte: ['cave', 'grotte', 'cavern', 'sinkhole', 'den'],
  souterrain: ['dungeon', 'donjon', 'crypt', 'crypte', 'underground', 'labyrinth', 'egouts', 'sewer'],
  cimetiere: ['cemetery', 'cimetiere', 'graveyard', 'mausoleum', 'crypt'],
  temple: ['temple', 'monastery', 'monastere', 'church', 'eglise', 'ritual', 'cultist', 'hallowed'],
  chateau: ['castle', 'chateau', 'fortress', 'forteresse', 'tower', 'tour'],
  ruines: ['ruins', 'ruines', 'abandoned', 'abandonne'],
};

const plier = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** « seaGhost_01 » → « sea ghost 01 » : les mots sont comparés entiers (« inn » ≠ « dinner »). */
const mots = (s: string) => new Set(plier(s.replace(/([a-z])([A-Z])/g, '$1 $2')).split(/[^a-z]+/).flatMap(m => m.endsWith('s') ? [m, m.slice(0, -1)] : [m]));

/** Toits, vues 3D, légendes, science-fiction : inutilisables comme plateau. */
const ECARTEES = /isometric|roof|3d ?view|\bkey\b|lancer|hex ?\d|blank|preview|cover|thumb|token|logo|\btrain\b/i;

export const utilisables = (cartes: string[]) => cartes.filter(c => !ECARTEES.test(c) || /no key/i.test(c));

function note(chemin: string, cles: string[]): number {
  const coupe = chemin.lastIndexOf('/');
  const fichier = mots(chemin.slice(coupe + 1));
  const dossier = mots(chemin.slice(0, Math.max(0, coupe)));
  // Le nom du fichier prime : « Winter Snow / Snowy Village » est d'abord un village.
  const n = cles.some(k => fichier.has(k)) ? 10 : cles.some(k => dossier.has(k)) ? 6 : 0;
  if (!n) return 0;
  const c = chemin.toLowerCase();
  const grille = /no ?grid|nogrid|gridless|ungridded/.test(c) ? 1 : /grid/.test(c) ? -1 : 0.5;
  return n + grille - (/print/.test(c) ? 1.5 : 0) - (/night|nuit/.test(c) ? 0.5 : 0) - (/floor|etage|basement|upper/.test(c) ? 1 : 0);
}

/** Une image adaptée, au hasard parmi les meilleures ; '' si aucune ne convient. */
export function choisirCarte(cartes: string[], type: string, de: De = deAleatoire): string {
  const cles = TYPES_LIEU[type];
  if (!cles) return '';
  const notees = utilisables(cartes).map(c => ({ c, n: note(c, cles) })).filter(x => x.n > 0);
  if (!notees.length) return '';
  const max = Math.max(...notees.map(x => x.n));
  const bonnes = notees.filter(x => x.n >= max - 0.6);
  return bonnes[de(bonnes.length) - 1].c;
}

// ── Plans proposés au MJ ─────────────────────────────────────────────────────

/** Ce que le modèle de vision a vu : une phrase, et le contenu des six parties du plan. */
export interface Vue { description: string; zones: string[] }
export interface Plan { nom: string; chemin: string; vue?: Vue }

/** Deux rangées de trois : la grille de 12 × 8 cases se découpe en parties de 4 × 4. */
export const ZONES = ['nord-ouest', 'nord', 'nord-est', 'sud-ouest', 'sud', 'sud-est'];
export const zoneDe = (c: { x: number; y: number }) => ZONES[(c.y < 4 ? 0 : 3) + Math.floor(c.x / 4)];

const zone = { type: 'string', maxLength: 110 };
export const SCHEMA_VUE = {
  type: 'object', required: ['description', ...ZONES],
  properties: { description: { type: 'string', maxLength: 260 }, ...Object.fromEntries(ZONES.map(z => [z, zone])) },
};
export const consigneVue = (nom: string) => `La première image est un plan de jeu de rôle vu du dessus, nommé « ${nom} », le nord en haut. Les six suivantes en sont les parties, dans l'ordre : ${ZONES.join(', ')}.
En français : "description" dit en une ou deux phrases quel lieu c'est. Puis, pour chaque partie, les éléments visibles importants en quelques mots (portes, escaliers, eau, ponts, meubles, murs, arbres, passages). N'invente rien. Ignore les textes, logos et créatures.`;

export function lireVue(brut: string): Vue | undefined {
  try {
    const r = JSON.parse(brut);
    const t = (v: unknown, n: number) => couper(typeof v === 'string' ? v.trim() : '', n);
    const vue = { description: t(r.description, 260), zones: ZONES.map(z => t(r[z], 110)) };
    return vue.description ? vue : undefined;
  } catch { return undefined; }
}

const BRUIT = /\b(no|grid|nogrid|gridded|gridless|day|night|evening|daytime|nighttime|digital|print|ground|clutter|full|battlemaps?|battle|maps?|ttrpg|packs?|free|starter|files?|vtt|ppi|dpi|px|en|fr|bw|color|retro|\d+x?\d*\w*)\b/gi;
const propre = (t: string) => t.replace(/\.\w+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^\p{L}\d']+/gu, ' ')
  .replace(BRUIT, ' ').replace(/\s+/g, ' ').trim();

/**
 * Une entrée par carte réelle (jour, nuit et grille regroupés), avec un nom parlant.
 * Tirage au hasard : le MJ ne bâtit pas toujours ses aventures sur les mêmes plans.
 * `varies` : un plan par type de lieu d'abord, pour un petit tirage équilibré.
 */
export function plansPourMj(cartes: string[], max = 40, varies = false, de: De = deAleatoire): Plan[] {
  const tous = Object.values(TYPES_LIEU).flat();
  const groupes = new Map<string, { chemin: string; n: number }>();
  for (const chemin of utilisables(cartes)) {
    const n = note(chemin, tous);
    if (n <= 0) continue; // nom incompréhensible : le MJ ne saurait pas ce que c'est
    const dossier = propre(chemin.includes('/') ? chemin.split('/')[0] : '');
    const fichier = propre(chemin.slice(chemin.lastIndexOf('/') + 1));
    const nom = (fichier && dossier && !dossier.toLowerCase().includes(fichier.toLowerCase()) ? `${fichier} (${dossier})` : dossier || fichier).slice(0, 60);
    if (nom && !(groupes.get(nom)?.n! >= n)) groupes.set(nom, { chemin, n });
  }
  const liste = [...groupes].map(([nom, g]) => ({ nom, chemin: g.chemin }));
  for (let i = liste.length - 1; i > 0; i--) {
    const j = de(i + 1) - 1;
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  if (!varies) return liste.slice(0, max);
  const choisis = new Set<Plan>();
  const types = Object.values(TYPES_LIEU);
  for (let k = types.length; k > 0 && choisis.size < max; k--) {
    const [cles] = types.splice(de(k) - 1, 1);
    const plan = liste.find(x => !choisis.has(x) && note(x.chemin, cles) >= 6);
    if (plan) choisis.add(plan);
  }
  for (const x of liste) if (choisis.size < max) choisis.add(x);
  return [...choisis];
}
