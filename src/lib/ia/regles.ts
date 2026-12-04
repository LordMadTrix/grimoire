// ── Règles du MJ IA : dés, fiches et seuils (logique pure) ──────────────────

export type Regles = 'simple' | 'warhammer';
export type Force = 'faible' | 'moyen' | 'fort' | 'redoutable';
export type De = (faces: number) => number;

export interface Fiche {
  concept: string; pv: number; pvMax: number;
  competences: Record<string, number>;
  /** Warhammer : compétences apprises (sinon le test se fait à la moitié). */
  formations: string[];
  armure: number;
  /** Ce que les autres voient : lu au tour de table. */
  apparence: string;
  /** Warhammer : points de Destin, et points de Chance qui se rechargent au repos. */
  destin: number; chance: number;
}

/**
 * Coupe un texte sans casser un emoji en deux : un demi-caractère est refusé par le moteur IA
 * et par Rust. Retire aussi ceux que le texte contiendrait déjà.
 */
export const couper = (v: unknown, max: number): string => typeof v !== 'string' ? ''
  : v.slice(0, max).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').trim();

/** Dé équitable (rejet du biais de modulo). */
export const deAleatoire: De = (faces) => {
  const max = Math.floor(0x100000000 / faces) * faces;
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return (b[0] % faces) + 1;
};

export const borne = (n: unknown, min: number, max: number, defaut: number) => {
  const v = Math.round(Number(n));
  return n !== null && n !== '' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut;
};

export const CARACTERISTIQUES = ['CC', 'CT', 'F', 'E', 'Ag', 'Int', 'FM', 'Soc'];

/** Compétence Warhammer → caractéristique testée. */
export const LIEES: Record<string, string> = {
  'Discrétion': 'Ag', 'Dissimulation': 'Ag', 'Esquive': 'Ag', 'Crochetage': 'Ag', 'Équitation': 'Ag', 'Escamotage': 'Ag',
  'Perception': 'Int', 'Fouille': 'Int', 'Pistage': 'Int', 'Survie': 'Int', 'Soins': 'Int', 'Évaluation': 'Int', 'Savoir': 'Int',
  'Charisme': 'Soc', 'Baratin': 'Soc', 'Commandement': 'Soc', 'Marchandage': 'Soc', 'Commérage': 'Soc',
  'Intimidation': 'F', 'Escalade': 'F', 'Natation': 'F', 'Endurance': 'E', 'Sang-froid': 'FM',
};

const meme = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;
const trouver = (o: Record<string, number>, nom: string) => Object.entries(o).find(([n]) => meme(n, nom))?.[1];
export const carac = (f: Fiche, nom: string) => trouver(f.competences, nom) ?? 30;

/** Nettoie la fiche d'un téléphone. PV, Chance et Destin courants restent ceux de Grimoire. */
export function lireFiche(brut: any, actuelle?: Fiche): Fiche {
  const pvMax = borne(brut?.pvMax, 1, 200, 12);
  const competences: Record<string, number> = {};
  for (const [nom, val] of Object.entries(brut?.competences ?? {}).slice(0, 24)) {
    const n = couper(nom.trim(), 30);
    if (n) competences[n] = borne(val, 1, 99, 30);
  }
  const formations = (Array.isArray(brut?.formations) ? brut.formations : [])
    .filter((x: unknown) => typeof x === 'string' && x.trim()).map((x: string) => couper(x.trim(), 30)).slice(0, 24);
  const destin = actuelle ? actuelle.destin : borne(brut?.destin, 0, 5, 2);
  return {
    concept: couper(brut?.concept, 300), apparence: couper(brut?.apparence, 300), pvMax, competences, formations,
    armure: borne(brut?.armure, 0, 5, 0), destin,
    chance: actuelle ? actuelle.chance : destin,
    pv: actuelle ? Math.min(actuelle.pv, pvMax) : pvMax,
  };
}

/** Compétences que l'arbitre peut demander. */
export function competencesPossibles(r: Regles, fiches: Fiche[]): string[] {
  if (r === 'warhammer') return [...CARACTERISTIQUES, ...Object.keys(LIEES)];
  const noms = [...new Set(fiches.flatMap(f => Object.keys(f.competences)))];
  return noms.length ? noms : ['Perception'];
}

export function seuil(r: Regles, f: Fiche, competence: string, modificateur: number): number {
  let base = trouver(f.competences, competence) ?? 30;
  if (r === 'warhammer' && trouver(f.competences, competence) === undefined) {
    const liee = Object.entries(LIEES).find(([n]) => meme(n, competence))?.[1];
    if (liee) {
      base = carac(f, liee);
      if (!f.formations.some(n => meme(n, competence))) base = Math.floor(base / 2);
    }
  }
  return Math.min(95, Math.max(5, base + modificateur));
}

export function tester(r: Regles, cible: number, de: De) {
  const d = de(100);
  const reussi = d <= cible;
  const degres = Math.floor(Math.abs(cible - d) / 10);
  const critique = d <= 5 || d >= 96 ? ' critique' : '';
  const texte = `${d} sur ${cible}, ${reussi ? 'réussite' : 'échec'}${critique}${r === 'warhammer' && degres ? ` de ${degres} degré${degres > 1 ? 's' : ''}` : ''}`;
  return { reussi, texte };
}

// ── Profils d'ennemis ────────────────────────────────────────────────────────

export interface Profil { attaque: number; pv: number; armure: number; de: number; bonus: number; endurance: number; agilite: number; attaques: number }

const PROFILS: Record<Regles, Record<Force, Profil>> = {
  simple: {
    faible: { attaque: 30, pv: 5, armure: 0, de: 6, bonus: 0, endurance: 0, agilite: 0, attaques: 1 },
    moyen: { attaque: 40, pv: 10, armure: 0, de: 8, bonus: 0, endurance: 0, agilite: 0, attaques: 1 },
    fort: { attaque: 50, pv: 18, armure: 1, de: 10, bonus: 0, endurance: 0, agilite: 0, attaques: 1 },
    redoutable: { attaque: 55, pv: 32, armure: 2, de: 12, bonus: 0, endurance: 0, agilite: 0, attaques: 1 },
  },
  warhammer: {
    faible: { attaque: 25, pv: 8, armure: 0, de: 10, bonus: 3, endurance: 3, agilite: 30, attaques: 1 },
    moyen: { attaque: 35, pv: 11, armure: 1, de: 10, bonus: 3, endurance: 3, agilite: 30, attaques: 1 },
    fort: { attaque: 45, pv: 15, armure: 2, de: 10, bonus: 4, endurance: 4, agilite: 35, attaques: 1 },
    redoutable: { attaque: 55, pv: 26, armure: 3, de: 10, bonus: 5, endurance: 5, agilite: 40, attaques: 2 },
  },
};
export const FORCES = Object.keys(PROFILS.simple) as Force[];
export const profil = (r: Regles, f: Force): Profil => ({ ...PROFILS[r][f] });

export function profilJoueur(r: Regles, f: Fiche, tir: boolean): Profil {
  if (r === 'warhammer') return {
    attaque: carac(f, tir ? 'CT' : 'CC'), pv: f.pv, armure: f.armure, de: 10,
    bonus: tir ? 3 : Math.floor(carac(f, 'F') / 10), endurance: Math.floor(carac(f, 'E') / 10), agilite: carac(f, 'Ag'), attaques: 1,
  };
  return { attaque: carac(f, tir ? 'Tir' : 'Combat'), pv: f.pv, armure: f.armure, de: 8, bonus: 0, endurance: 0, agilite: 0, attaques: 1 };
}

/** Attaque d100. Warhammer : 1d10 + bonus − (endurance + armure), avec la Fureur sur un 10. */
export function attaquer(r: Regles, att: Profil, def: Profil, modificateur: number, de: De): { degats: number; texte: string } {
  const cible = Math.min(95, Math.max(5, att.attaque + modificateur));
  const t = tester(r, cible, de);
  if (!t.reussi) return { degats: 0, texte: t.texte };
  let jet = de(att.de);
  let fureur = '';
  if (r === 'warhammer' && jet === 10 && de(100) <= cible) {
    for (let encore = 10; encore === 10 && jet < 40;) { encore = de(10); jet += encore; }
    fureur = ', Fureur !';
  }
  const degats = Math.max(r === 'warhammer' ? 0 : 1, jet + att.bonus - def.endurance - def.armure);
  return { degats, texte: `${t.texte}${fureur}, ${degats ? `${degats} dégât${degats > 1 ? 's' : ''}` : 'coup encaissé'}` };
}
