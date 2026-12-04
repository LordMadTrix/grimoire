// ── Moteur du MJ IA (logique pure, sans interface ni réseau) ────────────────
// L'IA raconte et demande ; Grimoire lance les dés, compte les PV et mène le combat.

import { borne, couper, deAleatoire, FORCES, seuil, tester, type De, type Fiche, type Force, type Regles } from './regles.ts';
import type { Combat, Lieu, Rencontre } from './combat.ts';
import type { Prepa } from './prepa.ts';
import { ACCUEIL, AVIS, type Souvenirs } from './humain.ts';

export type Genre = 'neutre' | 'homme' | 'femme';
export type Caractere = 'sarcastique' | 'farceur' | 'chaleureux' | 'grave';
/** `table` : discussion entre joueurs. `question` / `reponse` : aparté rapide, qui ne fait pas avancer l'histoire. */
export type TypeLigne = 'mj' | 'joueur' | 'systeme' | 'table' | 'question' | 'reponse';
/** `qui` : « Narrateur », « MJ » (remarque à la table) ou le nom d'un PNJ. */
export interface Segment { qui: string; genre: Genre; texte: string }
export interface Ligne { auteur: string; texte: string; type: TypeLigne; segments?: Segment[] }
/** `parole` : le personnage parle, donc pas de dés. */
export interface Action { joueur: string; texte: string; parole?: boolean }
/** `choix` : jet raté que le joueur peut encore relancer avec la Chance. */
export interface Jet { joueur: string; competence: string; modificateur: number; enjeu?: string; resultat?: string; choix?: boolean }
export interface Partie {
  version: 2; id: string; titre: string; maj: string; regles: Regles; caractere: Caractere;
  univers: string; scenario: string; modele: string;
  /** Aventure préparée par le MJ, jamais affichée. */
  prepa: Prepa | null;
  fiches: Record<string, Fiche>;
  journal: Ligne[]; actions: Action[]; jets: Jet[];
  memoire: string[];
  /** Résumé du journal jusqu'à la ligne `resumeJusque`. */
  resume: string; resumeJusque: number;
  /** Voix attribuée à chaque PNJ, pour qu'il garde la même. */
  voix: Record<string, string>;
  combat: Combat | null;
  /** Carte du lieu actuel, affichée hors combat. */
  lieu: Lieu | null;
  /** Un joueur vient d'attaquer : le prochain récit doit ouvrir le combat. */
  attaque: boolean;
  /** Joueurs dont l'action est dangereuse : le MJ leur demande d'abord s'ils sont sûrs. */
  confirmer: string[];
  /** Tours d'affilée sans que le joueur s'exprime. */
  silence: Record<string, number>;
  /** Ce que le MJ sait des joueurs eux-mêmes (copie du carnet commun). */
  souvenirs: Souvenirs;
  /** Le groupe s'en va : le prochain récit doit se passer dans un autre lieu. */
  depart: boolean;
  /** Joueur à qui le MJ vient de s'adresser ; vide : toute la table. */
  interpelle: string;
  /** Nombre de fois où chacun a eu la vedette. */
  projecteur: Record<string, number>;
  /** Tours d'affilée sans dés ni danger. */
  calme: number;
  /** Événement préparé à faire surgir au prochain récit. */
  evenement: string;
  seance: number;
  seanceFinie: boolean;
  /** « Dans l'épisode précédent », lu à la reprise. */
  recap: string;
}

type Gravite = 'legere' | 'grave' | 'critique';
export interface TourIa {
  segments: Segment[];
  degats: { joueur: string; gravite: Gravite }[];
  soins: { joueur: string; gravite: Gravite }[];
  prives: { joueur: string; message: string }[];
  memoire: string[];
  rencontre: Rencontre;
  lieu: string;
  typeLieu: string;
  presents: string[];
  interpelle: string;
  finCombat: boolean;
}

/** Titre d'attente : le MJ le remplace en préparant l'aventure. */
export const SANS_TITRE = 'Aventure surprise';
export const MAX_SCENARIO = 20000;
/** Un petit modèle prend parfois les champs techniques pour des personnages, secrets compris. */
const CHAMPS = new Set(['lieu_libre', 'evenement', 'type_lieu', 'interpelle', 'lieu', 'presents', 'présents', 'segments', 'degats', 'dégâts', 'soins', 'prives', 'privés', 'memoire', 'mémoire', 'ennemis', 'decor', 'décor', 'fin_combat', 'grimoire', '[grimoire]']);
const DES: Record<Gravite, number> = { legere: 4, grave: 8, critique: 12 };

// ── Partie ───────────────────────────────────────────────────────────────────

export function nouvellePartie(
  titre: string, univers: string, scenario: string, modele: string,
  regles: Regles = 'simple', caractere: Caractere = 'sarcastique',
): Partie {
  titre ||= SANS_TITRE;
  const base = titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'partie';
  return {
    version: 2, id: `${base}-${Date.now().toString(36)}`, titre, maj: new Date().toISOString(), regles, caractere,
    univers, scenario, modele, prepa: null, fiches: {}, journal: [], actions: [], jets: [], memoire: [],
    resume: '', resumeJusque: 0, voix: {}, combat: null, lieu: null, attaque: false, depart: false, confirmer: [], silence: {}, souvenirs: {},
    interpelle: '', projecteur: {}, calme: 0, evenement: '', seance: 1, seanceFinie: false, recap: '',
  };
}

/** Complète une partie enregistrée par une version précédente. */
export function migrer(brut: any): Partie {
  const p: Partie = { ...nouvellePartie(brut.titre ?? 'Partie', '', '', ''), ...brut, version: 2 };
  for (const f of Object.values(p.fiches)) {
    f.formations ??= [];
    p.confirmer ??= []; p.silence ??= {}; p.souvenirs ??= {};
    f.apparence ??= '';
    f.armure ??= 0;
    f.destin ??= 0;
    f.chance ??= 0;
  }
  return p;
}

/** Aucune scène n'a encore été racontée. */
export const ouverture = (p: Partie) => !p.journal.some(l => l.type === 'mj');

/** Comme à une vraie table : chacun décrit ce que les autres voient, avant la première scène. */
export function tourDeTable(p: Partie): void {
  if (p.journal.length) return;
  for (const [nom, f] of Object.entries(p.fiches)) {
    if (f.apparence) p.journal.push({ auteur: nom, type: 'joueur', texte: `(se présente) ${f.apparence}` });
  }
}

/** Verse jets et actions dans le journal. Retourne les actions à arbitrer. */
export function ouvrirTour(p: Partie): Action[] {
  if (p.jets.length) p.calme = 0;
  p.interpelle = '';
  const ontLance = new Set(p.jets.map(j => j.joueur));
  for (const j of p.jets) {
    p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: j.resultat ?? `${j.joueur} renonce au jet de ${j.competence}.` });
  }
  const actions = p.actions;
  for (const a of actions) p.journal.push({ auteur: a.joueur, type: 'joueur', texte: a.parole ? `« ${a.texte} »` : a.texte });
  p.jets = [];
  p.actions = [];
  return actions.filter(a => !a.parole && !ontLance.has(a.joueur) && p.fiches[a.joueur]);
}

// ── Lecture des réponses de l'IA ─────────────────────────────────────────────

export const texteDe = (segments: Segment[]) =>
  segments.map(s => s.qui === 'Narrateur' ? s.texte : s.qui === 'MJ' ? `(${s.texte})` : `${s.qui} dit : « ${s.texte} »`).join('\n\n');

function analyser(brut: string): any {
  try { return JSON.parse(brut) ?? {}; } catch { throw new Error("L'IA a renvoyé une réponse illisible."); }
}
const tableau = (l: unknown): any[] => Array.isArray(l) ? l.filter(x => x !== null && x !== undefined) : [];
const chaine = (v: unknown, max: number) => couper(typeof v === 'string' ? v.trim() : '', max);

/** Ne garde que ce qui vise un vrai joueur, avec son nom exact. */
function pourJoueurs(p: Partie, l: unknown): any[] {
  const noms = new Map(Object.keys(p.fiches).map(n => [n.toLowerCase(), n]));
  return tableau(l).map(x => ({ ...x, joueur: noms.get(String(x.joueur ?? '').trim().toLowerCase()) })).filter(x => x.joueur);
}

export function lireJets(brut: string, p: Partie): Jet[] {
  const vus = new Set<string>();
  return pourJoueurs(p, analyser(brut).jets)
    .filter(x => x.necessaire !== false && x.attaque !== true && x.fou !== true && chaine(x.competence, 30) && p.fiches[x.joueur].pv > 0 && !vus.has(x.joueur) && vus.add(x.joueur))
    .map(x => ({ joueur: x.joueur, competence: chaine(x.competence, 30), modificateur: borne(x.modificateur, -30, 30, 0),
      ...(chaine(x.echec, 80) && !/^aucune/i.test(x.echec.trim()) ? { enjeu: chaine(x.echec, 80) } : {}) }));
}

/** L'arbitre a-t-il vu une attaque ? */
export const lireAttaque = (brut: string, p: Partie): boolean =>
  !p.combat && pourJoueurs(p, analyser(brut).jets).some(x => x.attaque === true);

/** Tous ceux qui agissent veulent-ils quitter les lieux ? Un seul qui reste, et le groupe reste. */
/** Actions jugées suicidaires : pas de dés, le MJ demande d'abord confirmation. */
export const lireDanger = (brut: string, p: Partie): string[] =>
  p.combat ? [] : pourJoueurs(p, analyser(brut).jets).filter(x => x.fou === true).map(x => x.joueur);

/** Qui ne s'est pas exprimé depuis la dernière scène (actions, paroles, discussions, questions). */
export function compterSilences(p: Partie, presents: string[]): void {
  if (p.combat) return;
  // À appeler avant ouvrirTour : les actions du tour sont encore en attente.
  const depuis = p.journal.slice(p.journal.findLastIndex(l => l.type === 'mj') + 1);
  const parles = new Set([...p.actions.map(a => a.joueur), ...p.jets.map(j => j.joueur),
    ...depuis.filter(l => ['joueur', 'table', 'question'].includes(l.type)).map(l => l.auteur)]);
  for (const n of presents) {
    if (!(p.fiches[n]?.pv > 0)) continue;
    p.silence[n] = parles.has(n) ? 0 : (p.silence[n] ?? 0) + 1;
  }
}

export function lireDepart(brut: string, p: Partie): boolean {
  const l = pourJoueurs(p, analyser(brut).jets);
  return !p.combat && l.length > 0 && l.every(x => x.part === true);
}

/** « Bravo, Ana, tu as réussi… » à chaque tour : on coupe le tic, la pique reste. */
const sansBravo = (texte: string): string => {
  const reste = texte.replace(/^(bravo|félicitations)\b[^,.!:…]*[,.!:…]+\s*/i, '').replace(/^\p{Lu}[\p{L}'-]*,\s*/u, '');
  return reste.length > 15 ? reste[0].toUpperCase() + reste.slice(1) : texte;
};

export function lireTour(brut: string, p: Partie): TourIa {
  const r = analyser(brut);
  const joueurs = new Set(Object.keys(p.fiches).map(n => n.toLowerCase()));
  const nommer = (qui: string) => /^narrat(eur|rice)$/i.test(qui) || !qui ? 'Narrateur' : /^(mj|ma[iî]tre du jeu)$/i.test(qui) ? 'MJ' : qui;
  const segments: Segment[] = tableau(r.segments).map(s => ({
    // L'annonce « dit : » est ajoutée par Grimoire : on l'enlève si le modèle l'a recopiée.
    qui: nommer(chaine(s.qui, 40).replace(/\s+dit\s*:?$|\s*:$/i, '')),
    genre: (p.prepa?.pnj.find(n => n.nom.toLowerCase() === chaine(s.qui, 40).toLowerCase())?.genre
      ?? (['homme', 'femme'].includes(s.genre) ? s.genre : 'neutre')) as Genre,
    texte: chaine(s.texte, 3000).replace(/^[«"“]\s*([^«»"“”]*?)\s*[»"”]$/, '$1'),
  })).filter(s => s.texte && !joueurs.has(s.qui.toLowerCase()) // l'IA ne parle jamais pour un joueur
    && !CHAMPS.has(s.qui.toLowerCase()))
    .map(s => s.qui === 'MJ' && /^(bravo|félicitations)/i.test(s.texte) ? { ...s, texte: sansBravo(s.texte) } : s);
  if (!segments.some(s => s.qui !== 'MJ')) throw new Error("L'IA n'a rien raconté.");
  const blessures = (l: unknown) => p.combat ? [] : pourJoueurs(p, l).filter(x => Object.hasOwn(DES, x.gravite))
    .map(x => ({ joueur: x.joueur, gravite: x.gravite as Gravite }));
  return {
    segments, degats: blessures(r.degats), soins: blessures(r.soins),
    prives: pourJoueurs(p, r.prives).map(x => ({ joueur: x.joueur, message: chaine(x.message, 600) })).filter(x => x.message),
    memoire: tableau(r.memoire).map(m => chaine(m, 300)).filter(Boolean),
    rencontre: {
      ennemis: p.combat || ouverture(p) ? [] : tableau(r.ennemis)
        .filter(e => chaine(e.nom, 30) && !joueurs.has(chaine(e.nom, 30).toLowerCase()))
        .map(e => ({ nom: chaine(e.nom, 30), force: (FORCES.includes(e.force) ? e.force : 'moyen') as Force, nombre: borne(e.nombre, 1, 6, 1), distance: e.distance === true })),
      decor: tableau(r.decor).map(d => chaine(d, 24)).filter(Boolean),
    },
    lieu: p.combat ? '' : chaine(/^ailleurs$/i.test(chaine(r.lieu, 40)) ? r.lieu_libre : r.lieu, 40),
    typeLieu: chaine(r.type_lieu, 20),
    presents: tableau(r.presents).map(n => chaine(n, 30)).filter(n => n && !joueurs.has(n.toLowerCase()) && !/^(narrat(eur|rice)|mj)$/i.test(n)),
    interpelle: Object.keys(p.fiches).find(n => p.fiches[n].pv > 0 && n.toLowerCase() === chaine(r.interpelle, 40).toLowerCase()) ?? '',
    finCombat: !!p.combat && r.fin_combat === true,
  };
}

/** Récit, dégâts et mémoire. Le combat éventuel est lancé ensuite (voir combat.ts). */
export function appliquerTour(p: Partie, t: TourIa, de: De = deAleatoire): void {
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: texteDe(t.segments), segments: t.segments });
  for (const [l, signe] of [[t.degats, -1], [t.soins, 1]] as const) {
    for (const { joueur, gravite } of l) {
      const f = p.fiches[joueur];
      const n = de(DES[gravite]);
      f.pv = Math.min(f.pvMax, Math.max(0, f.pv + signe * n));
      p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: `${joueur} ${signe < 0 ? 'perd' : 'récupère'} ${n} PV (1d${DES[gravite]}) : ${f.pv}/${f.pvMax}${f.pv === 0 ? ', hors de combat' : ''}.` });
    }
  }
  p.memoire = [...new Set([...p.memoire, ...t.memoire])].slice(-60);
  const prevu = p.prepa?.evenements.find(e => e.quoi === p.evenement);
  if (prevu) prevu.joue = true;
  p.evenement = '';
  p.depart = false;
  p.confirmer = [];
  p.attaque = false;
  p.interpelle = p.combat || t.rencontre.ennemis.length ? '' : t.interpelle;
  if (p.interpelle) p.projecteur[p.interpelle] = (p.projecteur[p.interpelle] ?? 0) + 1;
  // Après un rappel à l'ordre du rythme (voir demanderRecit), on repart de zéro.
  p.calme = p.combat || t.degats.length || t.rencontre.ennemis.length || p.calme >= SEUIL_CALME ? 0 : p.calme + 1;
}

/** Au-delà, le monde bouge sans attendre les joueurs. */
export const SEUIL_CALME = 4;

/** Joueurs debout, du moins au plus mis en avant. */
export const parVedette = (p: Partie): string[] =>
  Object.keys(p.fiches).filter(n => p.fiches[n].pv > 0).sort((a, b) => (p.projecteur[a] ?? 0) - (p.projecteur[b] ?? 0));

// ── Séances ──────────────────────────────────────────────────────────────────

/** Accroche finale, moment fort de chacun et résumé pour la prochaine fois. */
/** Retourne ce que le MJ retient des joueurs, à ajouter à son carnet. */
export function finirSeance(p: Partie, brut: string): { joueur: string; souvenir: string }[] {
  const r = analyser(brut);
  const accroche = chaine(r.accroche, 1200);
  p.recap = chaine(r.recap, 1500);
  if (!accroche || !p.recap) throw new Error("L'IA n'a pas conclu la séance.");
  const moments = pourJoueurs(p, r.moments).map(m => `${m.joueur} : ${chaine(m.moment, 300)}`).join(' ');
  const segments: Segment[] = [{ qui: 'Narrateur', genre: 'neutre', texte: accroche }];
  if (moments) segments.push({ qui: 'MJ', genre: 'neutre', texte: moments });
  segments.push({ qui: 'MJ', genre: 'neutre', texte: AVIS });
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: texteDe(segments), segments });
  p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: `Fin de la séance ${p.seance}.` });
  p.seanceFinie = true;
  p.interpelle = '';
  return pourJoueurs(p, r.souvenirs).map(x => ({ joueur: x.joueur, souvenir: chaine(x.souvenir, 160) })).filter(x => x.souvenir);
}

export function reprendreSeance(p: Partie): Segment[] {
  p.seance++;
  p.seanceFinie = false;
  p.calme = 0;
  const segments: Segment[] = [{ qui: 'MJ', genre: 'neutre', texte: ACCUEIL }, { qui: 'Narrateur', genre: 'neutre', texte: `Dans l'épisode précédent. ${p.recap}` }];
  p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: `Séance ${p.seance}.` });
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: texteDe(segments), segments });
  return segments;
}

// ── Jets des joueurs ─────────────────────────────────────────────────────────

export function lancerJet(p: Partie, joueur: string, de: De = deAleatoire): Jet | null {
  const j = p.jets.find(x => x.joueur === joueur && !x.resultat);
  const f = p.fiches[joueur];
  if (!j || !f) return null;
  const t = tester(p.regles, seuil(p.regles, f, j.competence, j.modificateur), de);
  j.resultat = `${joueur}, ${j.competence} : ${t.texte}.`;
  j.choix = p.regles === 'warhammer' && !t.reussi && f.chance > 0;
  return j;
}

/** Warhammer : relancer un jet raté coûte un point de Chance ; sinon on garde le résultat. */
export function trancherJet(p: Partie, joueur: string, relancer: boolean, de: De = deAleatoire): boolean {
  const j = p.jets.find(x => x.joueur === joueur && x.choix);
  if (!j) return false;
  j.choix = false;
  if (relancer) {
    const f = p.fiches[joueur];
    f.chance--;
    const t = tester(p.regles, seuil(p.regles, f, j.competence, j.modificateur), de);
    j.resultat = `${joueur}, ${j.competence} : ${t.texte} (relancé avec la Chance).`;
  }
  return true;
}

export function utiliserDestin(p: Partie, joueur: string): boolean {
  const f = p.fiches[joueur];
  if (p.regles !== 'warhammer' || !f || f.pv > 0 || f.destin < 1) return false;
  f.destin--;
  f.chance = Math.min(f.chance, f.destin);
  f.pv = 1;
  p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: `${joueur} échappe à la mort grâce au Destin : 1/${f.pvMax} PV.` });
  return true;
}

export function reposer(p: Partie): void {
  if (p.combat) return;
  for (const f of Object.values(p.fiches)) {
    f.pv = p.regles === 'warhammer' ? Math.min(f.pvMax, f.pv + 1) : f.pvMax;
    f.chance = f.destin;
  }
  p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: "Le groupe se repose jusqu'au lendemain." });
}

/** Le tour du MJ part seul quand plus rien n'est attendu des joueurs. */
export function tourPret(p: Partie, presents: string[]): boolean {
  if (p.seanceFinie || (ouverture(p) && !p.combat)) return false;
  if (p.jets.length) return p.jets.every(j => j.resultat && !j.choix);
  if (p.combat) return p.combat.phase === 'recit';
  const joueurs = presents.filter(n => p.fiches[n]?.pv > 0);
  // Le MJ s'est adressé à quelqu'un : sa réponse suffit, les autres peuvent se greffer.
  if (joueurs.includes(p.interpelle)) return p.actions.some(a => a.joueur === p.interpelle);
  return joueurs.length > 0 && joueurs.every(n => p.actions.some(a => a.joueur === n));
}

// ── Voix ─────────────────────────────────────────────────────────────────────

const VOIX: Record<Genre, string[]> = {
  homme: ['fr-CA-AntoineNeural', 'fr-CA-ThierryNeural', 'fr-BE-GerardNeural', 'fr-CA-JeanNeural', 'fr-CH-FabriceNeural'],
  femme: ['fr-FR-DeniseNeural', 'fr-CH-ArianeNeural', 'fr-BE-CharlineNeural', 'fr-CA-SylvieNeural', 'fr-FR-VivienneMultilingualNeural'],
  neutre: ['fr-FR-EloiseNeural', 'fr-CH-FabriceNeural'],
};

/** À voix haute, le narrateur annonce le PNJ : « Capitaine Vex dit : ». Une seule fois s'il enchaîne. */
export const annoncer = (segments: Segment[]): Segment[] => segments.flatMap((s, i) =>
  s.qui === 'Narrateur' || s.qui === 'MJ' || segments[i - 1]?.qui === s.qui
    ? [s] : [{ qui: 'Narrateur', genre: 'neutre' as Genre, texte: `${s.qui} dit :` }, s]);

/** Chaque PNJ garde sa voix pendant toute la partie. Le MJ commente avec la sienne. */
export function voixDe(p: Partie, s: Segment): string {
  if (s.qui === 'Narrateur') return 'fr-FR-HenriNeural';
  if (s.qui === 'MJ') return 'fr-FR-RemyMultilingualNeural';
  const choix = VOIX[s.genre];
  const prises = Object.values(p.voix);
  return p.voix[s.qui] ??= choix.find(v => !prises.includes(v)) ?? choix[Object.keys(p.voix).length % choix.length];
}
