// ── Combat tour par tour sur grille (logique pure) ──────────────────────────
// Grimoire résout déplacements, attaques et tours des ennemis. L'IA raconte la
// manche une fois qu'elle est finie.

import { attaquer, carac, couper, FORCES, profil, profilJoueur, deAleatoire, type De, type Force, type Profil } from './regles.ts';
import { zoneDe } from './cartes.ts';
import type { Partie } from './engine.ts';

export const LARGEUR = 12;
export const HAUTEUR = 8;
export const PAS = 4;
const PORTEE = 8;
const MAX_ENNEMIS = 8;

export interface Case { x: number; y: number }
export interface Ennemi extends Case { id: string; nom: string; pvMax: number; pv: number; distance: boolean; profil: Profil }
export interface Combat {
  ennemis: Ennemi[];
  joueurs: Record<string, Case>;
  decor: (Case & { nom: string })[];
  ordre: string[];      // « j:Nom » ou « e:id »
  courant: number;
  manche: number;
  bouge: boolean;       // le joueur courant s'est déjà déplacé
  defense: string[];    // joueurs en défense jusqu'à leur prochain tour
  phase: 'tours' | 'recit';
}
/** Carte du lieu, hors combat. Le combat reprend ses positions et son décor. */
export interface Lieu {
  nom: string;
  /** Image de carte, relative au dossier choisi ; absente : grille simple. */
  image?: string;
  decor: (Case & { nom: string })[];
  joueurs: Record<string, Case>;
  pnj: (Case & { nom: string })[];
}
export interface Rencontre { ennemis: { nom: string; force: Force; nombre: number; distance: boolean }[]; decor: string[] }
export type Ordre =
  | { type: 'bouger'; x: number; y: number } | { type: 'attaquer'; cible: string }
  | { type: 'defendre' } | { type: 'passer' } | { type: 'libre'; texte: string };

const ecart = (a: Case, b: Case) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const cle = (c: Case) => c.y * LARGEUR + c.x;
const journal = (p: Partie, texte: string) => { p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte }); };
const debout = (p: Partie) => Object.keys(p.combat?.joueurs ?? {}).filter(n => (p.fiches[n]?.pv ?? 0) > 0);
const vivants = (c: Combat) => c.ennemis.filter(e => e.pv > 0);

function occupees(p: Partie): Set<number> {
  const c = p.combat!;
  return new Set([...c.decor, ...(p.lieu?.pnj ?? []), ...vivants(c), ...debout(p).map(n => c.joueurs[n])].map(cle));
}

/** Cases atteignables et chemin le plus court, en contournant les obstacles. */
function parcourir(p: Partie, depart: Case, pas: number): Map<number, Case & { pas: number }> {
  const bloque = occupees(p);
  const vu = new Map([[cle(depart), { ...depart, pas: 0 }]]);
  const file = [{ ...depart, pas: 0 }];
  for (let i = 0; i < file.length; i++) {
    const c = file[i];
    if (c.pas === pas) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const n = { x: c.x + dx, y: c.y + dy, pas: c.pas + 1 };
      if (n.x < 0 || n.y < 0 || n.x >= LARGEUR || n.y >= HAUTEUR || bloque.has(cle(n)) || vu.has(cle(n))) continue;
      vu.set(cle(n), n);
      file.push(n);
    }
  }
  return vu;
}

export function casesAtteignables(p: Partie, nom: string): Case[] {
  const c = p.combat;
  if (!c || !c.joueurs[nom] || c.bouge) return [];
  return [...parcourir(p, c.joueurs[nom], PAS).values()].filter(k => k.pas > 0).map(({ x, y }) => ({ x, y }));
}

export function ciblesPossibles(p: Partie, nom: string): string[] {
  const c = p.combat;
  if (!c || !c.joueurs[nom]) return [];
  return vivants(c).filter(e => ecart(e, c.joueurs[nom]) <= PORTEE).map(e => e.id);
}

/** « j:Nom » si c'est à un joueur d'agir. */
export function joueurActif(p: Partie): string | null {
  const o = p.combat?.phase === 'tours' ? p.combat.ordre[p.combat.courant] : undefined;
  return o?.startsWith('j:') ? o.slice(2) : null;
}

const POIDS: Record<Force, number> = { faible: 1, moyen: 2, fort: 3, redoutable: 5 };

/** Ramène la rencontre à la portée du groupe : l'IA dose mal la difficulté. */
export function equilibrer(forces: Force[], joueurs: number): Force[] {
  const budget = Math.ceil(1.5 * joueurs);
  const f = [...forces];
  const total = () => f.reduce((n, x) => n + POIDS[x], 0);
  while (total() > budget) {
    const i = f.reduce((fort, x, k) => POIDS[x] > POIDS[f[fort]] ? k : fort, 0);
    if (f[i] === 'faible') f.pop();
    else f[i] = FORCES[FORCES.indexOf(f[i]) - 1];
  }
  return f;
}

// ── Lieu hors combat ─────────────────────────────────────────────────────────

const memeNom = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' }) === 0;

/** Case libre au hasard dans des colonnes, sinon la première libre de la grille. */
function caseLibre(pris: Set<number>, x0: number, colonnes: number, de: De): Case {
  for (let essai = 0; essai < 60; essai++) {
    const c = { x: x0 + de(colonnes) - 1, y: de(HAUTEUR) - 1 };
    if (!pris.has(cle(c))) { pris.add(cle(c)); return c; }
  }
  let k = 0;
  while (pris.has(k)) k++;
  pris.add(k);
  return { x: k % LARGEUR, y: Math.floor(k / LARGEUR) };
}

const prises = (l: Lieu) => new Set([...l.decor, ...l.pnj, ...Object.values(l.joueurs)].map(cle));

/** Nom d'attente, avant que l'IA ait nommé un endroit : il ne compte pas comme un vrai lieu. */
export const LIEU_PROVISOIRE = 'Point de départ';
export const lieuConnu = (p: Partie): Lieu | null => p.lieu && !memeNom(p.lieu.nom, LIEU_PROVISOIRE) ? p.lieu : null;

/** Crée la carte au besoin et y place les joueurs qui n'y sont pas. */
export function assurerLieu(p: Partie, de: De = deAleatoire): Lieu {
  // Deux étapes : avec $state, l'objet affecté est copié, il faut relire p.lieu pour le modifier.
  if (!p.lieu) p.lieu = { nom: LIEU_PROVISOIRE, decor: [], joueurs: {}, pnj: [] };
  const l = p.lieu;
  const pris = prises(l);
  for (const n of Object.keys(p.fiches).slice(0, 12)) l.joueurs[n] ??= caseLibre(pris, 0, 3, de);
  return p.lieu!;
}

/** Nouveau lieu : nouvelle carte. Même lieu : seuls les PNJ arrivent ou partent. */
export function majLieu(p: Partie, nom: string, decor: string[], presents: string[], de: De = deAleatoire, image = ''): void {
  const connu = lieuConnu(p);
  if (nom && !(connu && memeNom(connu.nom, nom))) {
    // `undefined` : aucune image trouvée pour l'instant ; '' : grille simple voulue par le joueur.
    const neuf: Lieu = { nom, image: image || undefined, decor: [], joueurs: {}, pnj: [] };
    const pris = new Set<number>();
    // Sur une vraie carte, des obstacles posés au hasard contrediraient le dessin.
    if (!image) neuf.decor = decor.slice(0, 6).map(d => ({ nom: d, ...caseLibre(pris, 3, LARGEUR - 6, de) }));
    p.lieu = neuf;
  }
  const l = assurerLieu(p, de);
  // Même lieu, mais resté sans image (dossier choisi après coup) : on l'habille sans bouger personne.
  if (image && l.image === undefined) poserImage(p, image);
  l.pnj = l.pnj.filter(x => presents.some(n => memeNom(n, x.nom)));
  const pris = prises(l);
  for (const n of presents.slice(0, 6)) {
    if (!l.pnj.some(x => memeNom(x.nom, n))) l.pnj.push({ nom: n, ...caseLibre(pris, 4, LARGEUR - 4, de) });
  }
}

/** Change l'image du lieu. Une vraie carte n'a pas d'obstacles posés au hasard. */
export function poserImage(p: Partie, image: string): void {
  const l = assurerLieu(p);
  l.image = image;
  if (!image) return;
  l.decor = [];
  if (p.combat) p.combat.decor = [];
}

/** Déplacement libre, hors combat : n'importe quelle case vide. */
export function deplacer(p: Partie, nom: string, x: number, y: number): boolean {
  const l = p.lieu;
  if (p.combat || !l?.joueurs[nom] || !(p.fiches[nom]?.pv > 0) || !Number.isInteger(x) || !Number.isInteger(y)
    || x < 0 || y < 0 || x >= LARGEUR || y >= HAUTEUR || prises(l).has(cle({ x, y }))) return false;
  l.joueurs[nom] = { x, y };
  return true;
}

/** Pour l'IA : ce qui touche un personnage sur la carte. */
export function pres(p: Partie, nom: string): string {
  const ici = p.lieu?.joueurs[nom];
  if (!ici || p.combat) return '';
  const voisins = [...p.lieu!.pnj, ...p.lieu!.decor].filter(o => ecart(o, ici) <= 1).map(o => o.nom);
  return `${p.lieu!.image ? ` ; placé au ${zoneDe(ici)} du plan` : ''}${voisins.length ? ` ; à côté de ${voisins.join(', ')}` : ''}`;
}

// ── Combat ───────────────────────────────────────────────────────────────────

/** `exact` : rencontre choisie à la main sur le PC, donc pas rééquilibrée. */
export function lancerCombat(p: Partie, r: Rencontre, de: De = deAleatoire, exact = false): boolean {
  const noms = Object.keys(p.fiches).filter(n => p.fiches[n].pv > 0);
  if (p.combat || !noms.length || !r.ennemis.length) return false;
  const l = assurerLieu(p, de);
  const pris = prises(l);
  if (!l.decor.length && !l.image) l.decor = r.decor.slice(0, 6).map(nom => ({ nom, ...caseLibre(pris, 3, LARGEUR - 6, de) }));
  const joueurs: Record<string, Case> = {};
  for (const n of noms) if (l.joueurs[n]) joueurs[n] = { ...l.joueurs[n] };
  /** Un PNJ qui se bat part de sa place ; les autres arrivent par la droite. */
  const placer = (nom: string): Case => {
    const i = l.pnj.findIndex(x => memeNom(x.nom, nom) || memeNom(x.nom, nom.replace(/ \d+$/, '')));
    if (i < 0) return caseLibre(pris, LARGEUR - 3, 3, de);
    const [{ x, y }] = l.pnj.splice(i, 1);
    return { x, y };
  };
  const ennemis: Ennemi[] = [];
  const prevus = r.ennemis.flatMap(g => Array.from({ length: g.nombre }, (_, i) => ({ g, i: i + 1 }))).slice(0, MAX_ENNEMIS);
  const voulues = prevus.map(x => x.g.force);
  const forces = exact ? voulues : equilibrer(voulues, noms.length);
  for (const [k, { g, i }] of prevus.slice(0, forces.length).entries()) {
    const pr = profil(p.regles, forces[k]);
    const nom = g.nombre > 1 ? `${g.nom} ${i}` : g.nom;
    ennemis.push({ id: `e${ennemis.length + 1}`, nom, pv: pr.pv, pvMax: pr.pv, distance: g.distance, profil: pr, ...placer(nom) });
  }
  const decor = l.decor.map(d => ({ ...d }));
  const initiative = [
    ...Object.keys(joueurs).map(n => ({ k: `j:${n}`, i: de(10) + (p.regles === 'warhammer' ? carac(p.fiches[n], 'Ag') : 0) })),
    ...ennemis.map(e => ({ k: `e:${e.id}`, i: de(10) + e.profil.agilite })),
  ].sort((a, b) => b.i - a.i);
  p.combat = { ennemis, joueurs, decor, ordre: initiative.map(x => x.k), courant: 0, manche: 1, bouge: false, defense: [], phase: 'tours' };
  p.jets = [];
  p.actions = [];
  journal(p, `Combat ! Ennemis : ${ennemis.map(e => e.nom).join(', ')}.`);
  avancer(p, de);
  return true;
}

function blesserJoueur(p: Partie, nom: string, degats: number) {
  const f = p.fiches[nom];
  f.pv = Math.max(0, f.pv - degats);
  if (degats) journal(p, `${nom} : ${f.pv}/${f.pvMax} PV${f.pv ? '' : ', hors de combat'}.`);
}

function tourEnnemi(p: Partie, e: Ennemi, de: De) {
  const c = p.combat!;
  const proche = () => debout(p).sort((a, b) => ecart(e, c.joueurs[a]) - ecart(e, c.joueurs[b]))[0];
  let cible = proche();
  if (!cible) return;
  const aPortee = () => ecart(e, c.joueurs[cible]) <= (e.distance ? PORTEE : 1);
  if (!aPortee()) {
    const but = c.joueurs[cible];
    const [mieux] = [...parcourir(p, e, PAS).values()].sort((a, b) => ecart(a, but) - ecart(b, but) || a.pas - b.pas);
    e.x = mieux.x; e.y = mieux.y;
    cible = proche();
  }
  if (!aPortee()) { journal(p, `${e.nom} se rapproche.`); return; }
  for (let i = 0; i < e.profil.attaques && cible && aPortee(); i++) {
    const a = attaquer(p.regles, e.profil, profilJoueur(p.regles, p.fiches[cible], false), c.defense.includes(cible) ? -20 : 0, de);
    journal(p, `${e.nom} attaque ${cible} : ${a.texte}.`);
    blesserJoueur(p, cible, a.degats);
    cible = proche();
  }
}

/** Joue les ennemis jusqu'au prochain joueur, ou jusqu'à la fin de la manche. */
function avancer(p: Partie, de: De) {
  const c = p.combat!;
  while (c.phase === 'tours') {
    if (!vivants(c).length || !debout(p).length || c.courant >= c.ordre.length) { c.phase = 'recit'; return; }
    const o = c.ordre[c.courant];
    const id = o.slice(2);
    if (o.startsWith('j:')) {
      if (p.fiches[id]?.pv > 0) {
        c.bouge = false;
        c.defense = c.defense.filter(n => n !== id);
        return;
      }
    } else {
      const e = c.ennemis.find(x => x.id === id);
      if (e && e.pv > 0) tourEnnemi(p, e, de);
    }
    c.courant++;
  }
}

/** Applique l'ordre d'un joueur. Retourne false s'il n'est pas permis. */
export function agir(p: Partie, nom: string, o: Ordre, de: De = deAleatoire): boolean {
  const c = p.combat;
  if (!c || joueurActif(p) !== nom) return false;
  const ici = c.joueurs[nom];
  if (o.type === 'bouger') {
    if (!casesAtteignables(p, nom).some(k => k.x === o.x && k.y === o.y)) return false;
    c.joueurs[nom] = { x: o.x, y: o.y };
    c.bouge = true;
    return true;
  }
  if (o.type === 'attaquer') {
    const e = c.ennemis.find(x => x.id === o.cible);
    if (!e || !ciblesPossibles(p, nom).includes(e.id)) return false;
    const tir = ecart(ici, e) > 1;
    const a = attaquer(p.regles, profilJoueur(p.regles, p.fiches[nom], tir), e.profil, 0, de);
    e.pv = Math.max(0, e.pv - a.degats);
    journal(p, `${nom} ${tir ? 'tire sur' : 'attaque'} ${e.nom} : ${a.texte}${e.pv ? '' : `. ${e.nom} est vaincu`}.`);
  } else if (o.type === 'defendre') {
    c.defense.push(nom);
    journal(p, `${nom} se défend.`);
  } else if (o.type === 'libre') {
    const texte = couper(String(o.texte ?? '').trim(), 500);
    if (!texte) return false;
    p.actions.push({ joueur: nom, texte });
  } else if (o.type === 'passer') {
    journal(p, `${nom} attend.`);
  } else return false;
  c.courant++;
  avancer(p, de);
  return true;
}

/** Après le récit de la manche : nouvelle manche, ou fin du combat. */
export function apresRecit(p: Partie, finDemandee: boolean, de: De = deAleatoire): void {
  const c = p.combat;
  if (!c || c.phase !== 'recit' || p.jets.length) return;
  const gagne = !vivants(c).length;
  if (gagne || !debout(p).length || finDemandee) {
    journal(p, gagne ? 'Fin du combat : victoire.' : debout(p).length ? 'Fin du combat.' : 'Fin du combat : le groupe est à terre.');
    // Les joueurs restent où le combat les a laissés.
    if (p.lieu) {
      const pris = new Set([...p.lieu.decor, ...p.lieu.pnj].map(cle));
      for (const [n, k] of Object.entries(c.joueurs)) p.lieu.joueurs[n] = pris.has(cle(k)) ? caseLibre(pris, 0, 3, de) : (pris.add(cle(k)), { ...k });
    }
    p.combat = null;
    return;
  }
  c.manche++;
  c.courant = 0;
  c.phase = 'tours';
  avancer(p, de);
}

/** Un joueur relevé par le Destin change de case si un ennemi a pris la sienne. */
export function replacer(p: Partie, nom: string): void {
  const c = p.combat;
  const ici = c?.joueurs[nom];
  if (!c || !ici) return;
  const autres = new Set([...c.decor, ...(p.lieu?.pnj ?? []), ...vivants(c), ...debout(p).filter(n => n !== nom).map(n => c.joueurs[n])].map(cle));
  if (!autres.has(cle(ici))) return;
  const libres: Case[] = [];
  for (let y = 0; y < HAUTEUR; y++) for (let x = 0; x < LARGEUR; x++) if (!autres.has(cle({ x, y }))) libres.push({ x, y });
  c.joueurs[nom] = libres.sort((a, b) => ecart(a, ici) - ecart(b, ici))[0];
}

/** Vue envoyée aux téléphones et à l'écran : sans les PV exacts des ennemis. */
export function vueCarte(p: Partie, nom?: string) {
  const c = p.combat;
  const l = p.lieu;
  const commun = { largeur: LARGEUR, hauteur: HAUTEUR, lieu: l?.nom ?? '', pnj: l?.pnj ?? [] };
  if (!c) {
    if (!l) return null;
    const pris = prises(l);
    const cases: Case[] = [];
    if (nom && l.joueurs[nom] && p.fiches[nom]?.pv > 0) {
      for (let y = 0; y < HAUTEUR; y++) for (let x = 0; x < LARGEUR; x++) if (!pris.has(cle({ x, y }))) cases.push({ x, y });
    }
    return {
      ...commun, combat: false, manche: 0, actif: null as string | null, monTour: false, decor: l.decor,
      joueurs: Object.entries(l.joueurs).map(([n, k]) => ({ nom: n, ...k, aTerre: !(p.fiches[n]?.pv > 0) })),
      ennemis: [] as { id: string; nom: string; x: number; y: number; etat: string }[], cases, cibles: [] as string[],
    };
  }
  const monTour = !!nom && joueurActif(p) === nom;
  return {
    ...commun, combat: true, manche: c.manche, actif: joueurActif(p), monTour, decor: c.decor,
    joueurs: Object.entries(c.joueurs).map(([n, k]) => ({ nom: n, ...k, aTerre: !(p.fiches[n]?.pv > 0) })),
    ennemis: vivants(c).map(e => ({ id: e.id, nom: e.nom, x: e.x, y: e.y, etat: e.pv > e.pvMax / 2 ? 'en forme' : e.pv > e.pvMax / 4 ? 'blessé' : 'mal en point' })),
    cases: monTour ? casesAtteignables(p, nom!) : [],
    cibles: monTour ? ciblesPossibles(p, nom!) : [],
  };
}
