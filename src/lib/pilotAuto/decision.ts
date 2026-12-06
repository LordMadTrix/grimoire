// ── Pilote automatique : moteur de décision ─────────────────────────────────
// Propose une action simple pour le personnage d'un joueur absent. Fonction pure :
// aucune modification de la carte, aucune IA. Le MJ valide ou change la proposition.

import type { WallDef } from '$lib/stores/vtt.svelte';
import { hasLineOfSight, isPointInFieldOfView } from '../vtt/geometrie.ts';

export type Posture = 'prudent' | 'equilibre' | 'agressif' | 'soutien';

export type TypeAction = 'attaque_contact' | 'tir' | 'repli' | 'soin' | 'rapprochement' | 'attendre';

export interface Proposition {
  action: TypeAction;
  /** Pion visé (ennemi attaqué ou allié soigné). */
  cibleId?: string;
  /** Case où poser le pion avant d'agir, si le personnage se déplace. */
  destination?: { x: number; y: number };
  arme?: string;
  /** Seuil du test d100 (caractéristique + bonus de l'arme), si l'action en demande un. */
  seuil?: number;
  /** Explication courte affichée au MJ. */
  raison: string;
}

/** Ce que le moteur a besoin de savoir d'un pion. Compatible avec `Token`. */
export interface PionPilotable {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Diamètre du pion en pixels, comme `Token.size` (une case par défaut). */
  size?: number;
  hp?: number;
  maxHp?: number;
  isEnemy?: boolean;
  visible?: boolean;
  rotation?: number;
  physicalRotation?: number;
  visionAngle?: number;
}

export interface Arme {
  nom: string;
  /** Bonus ajouté à la caractéristique pour le test. */
  bonus: number;
  /** Valeur de dégâts estimée, pour choisir la meilleure arme. */
  degats: number;
  /** Portée maximale en cases (armes à distance). */
  porteeCases: number;
}

export interface FicheLue {
  cc: number;
  ct: number;
  /** Cases parcourues en un tour. */
  mouvement: number;
  armesContact: Arme[];
  armesDistance: Arme[];
  pv?: number;
  pvMax?: number;
  peutSoigner: boolean;
}

export interface SituationPilote {
  pion: PionPilotable;
  fiche: FicheLue;
  pions: PionPilotable[];
  murs: WallDef[];
  tailleCase: number;
  posture: Posture;
  /** Allié à protéger, tiré de la consigne du joueur (voir `allieAProteger`). */
  protegeId?: string;
}

const MOUVEMENT_PAR_DEFAUT = 4;
const PORTEE_PAR_DEFAUT = 12;
const COMPETENCES_DE_SOIN = /soin|médecin|medecin|chirurg|guérison|guerison|premiers secours/i;

function nombre(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return undefined;
  const m = v.replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

/** Estime les dégâts d'une arme : « 4 », « D6+2 », « 2d8 » ou « F+1 ». */
function estimerDegats(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string' || !v.trim()) return 0;
  const des = v.match(/(\d*)\s*[dD]\s*(\d+)\s*([+-]\s*\d+)?/);
  if (des) {
    const nb = Number(des[1] || 1);
    const faces = Number(des[2]);
    const bonus = des[3] ? Number(des[3].replace(/\s/g, '')) : 0;
    return nb * (faces + 1) / 2 + bonus;
  }
  return nombre(v) ?? 0;
}

/**
 * Lit la fiche de l'appli Compagnon (`profil.act`, armes `ac` et `ad`, `comps`).
 * Une fiche vide ou d'un autre système donne des valeurs neutres : le moteur
 * propose alors une attaque au contact sans test chiffré.
 */
export function lireFiche(personnage: unknown): FicheLue {
  const ch = (personnage && typeof personnage === 'object' ? personnage : {}) as Record<string, any>;
  const stat = (cle: string) => nombre(ch.profil?.act?.[cle]) ?? nombre(ch.profil?.init?.[cle]) ?? 0;

  const armesContact: Arme[] = (Array.isArray(ch.ac) ? ch.ac : [])
    .filter((a: any) => a && String(a.nom ?? '').trim())
    .map((a: any) => ({ nom: String(a.nom).trim(), bonus: nombre(a.cc) ?? 0, degats: estimerDegats(a.d), porteeCases: 1 }));

  const armesDistance: Arme[] = (Array.isArray(ch.ad) ? ch.ad : [])
    .filter((a: any) => a && String(a.nom ?? '').trim())
    .map((a: any) => {
      // Portée longue en mètres ; une case de la grille vaut 2 m.
      const longue = nombre(a.pl) ?? nombre(a.pc);
      return {
        nom: String(a.nom).trim(),
        bonus: 0,
        degats: estimerDegats(a.fe),
        porteeCases: longue ? Math.max(2, Math.round(longue / 2)) : PORTEE_PAR_DEFAUT,
      };
    });

  const competences: string[] = Array.isArray(ch.comps) ? ch.comps.map(String) : [];
  const mouvement = stat('m');

  return {
    cc: stat('cc'),
    ct: stat('ct'),
    mouvement: mouvement > 0 ? mouvement : MOUVEMENT_PAR_DEFAUT,
    armesContact,
    armesDistance,
    pv: nombre(ch.hp),
    pvMax: nombre(ch.maxhp) ?? nombre(ch.profil?.act?.b),
    peutSoigner: competences.some(c => COMPETENCES_DE_SOIN.test(c)),
  };
}

// ── Géométrie sur la grille ─────────────────────────────────────────────────

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Taille d'un pion en cases (`size` est en pixels). */
function tailleEnCases(p: PionPilotable, tailleCase: number): number {
  return p.size && p.size > 0 ? p.size / tailleCase : 1;
}

/** Écart en cases entre les bords de deux pions (0 = au contact). */
function ecartCases(a: PionPilotable, b: PionPilotable, tailleCase: number): number {
  const centre = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / tailleCase;
  return centre - (tailleEnCases(a, tailleCase) + tailleEnCases(b, tailleCase)) / 2;
}

function auContact(a: PionPilotable, b: PionPilotable, tailleCase: number): boolean {
  // Une case d'écart au plus entre les centres de deux pions d'une case : diagonale comprise.
  return ecartCases(a, b, tailleCase) <= 0.05;
}

function centreDeCase(v: number, tailleCase: number): number {
  return Math.floor(v / tailleCase) * tailleCase + tailleCase / 2;
}

/**
 * Passage libre entre deux points pour un pion : la ligne de vue ignore les contacts exacts,
 * ce qui laisserait passer un trajet en diagonale par le coin où deux murs se rejoignent.
 * On vérifie donc aussi deux lignes décalées de quelques pixels de part et d'autre.
 */
function passage(a: { x: number; y: number }, b: { x: number; y: number }, murs: WallDef[]): boolean {
  if (!hasLineOfSight(a.x, a.y, b.x, b.y, murs)) return false;
  const d = distance(a, b);
  if (d < 1) return true;
  const nx = ((b.y - a.y) / d) * 3;
  const ny = (-(b.x - a.x) / d) * 3;
  return hasLineOfSight(a.x + nx, a.y + ny, b.x + nx, b.y + ny, murs)
    && hasLineOfSight(a.x - nx, a.y - ny, b.x - nx, b.y - ny, murs);
}

/**
 * Avance en ligne droite de `depart` vers `but`, sur `maxCases` cases au plus,
 * sans traverser de mur ni s'arrêter sur un autre pion. Renvoie la case atteinte.
 */
function avancer(
  depart: PionPilotable,
  but: { x: number; y: number },
  maxCases: number,
  s: SituationPilote,
): { x: number; y: number } {
  const total = distance(depart, but);
  if (total < 1) return { x: depart.x, y: depart.y };
  const longueur = Math.min(total, maxCases * s.tailleCase);
  const pas = s.tailleCase / 4;
  const moi = tailleEnCases(depart, s.tailleCase);
  // Deux pions se chevauchent si leurs centres sont plus proches que la moitié de leurs tailles cumulées.
  const occupe = (x: number, y: number) =>
    s.pions.some(p => p.id !== depart.id && (p.hp ?? 1) > 0
      && Math.max(Math.abs(p.x - x), Math.abs(p.y - y))
        < ((moi + tailleEnCases(p, s.tailleCase)) / 2) * s.tailleCase * 0.9);

  let atteint = { x: depart.x, y: depart.y };
  for (let d = pas; d <= longueur + 0.01; d += pas) {
    const x = depart.x + (but.x - depart.x) * (d / total);
    const y = depart.y + (but.y - depart.y) * (d / total);
    if (!passage(depart, { x, y }, s.murs)) break;
    atteint = { x, y };
  }

  // Se caler au centre d'une case libre : la case atteinte ou une voisine, la plus proche du but.
  // Si toutes sont prises, reculer le long du trajet.
  const portee = longueur + s.tailleCase * 0.75;
  for (let recul = 0; recul <= longueur; recul += pas) {
    const f = total ? Math.max(0, distance(depart, atteint) - recul) / total : 0;
    const cx = centreDeCase(depart.x + (but.x - depart.x) * f, s.tailleCase);
    const cy = centreDeCase(depart.y + (but.y - depart.y) * f, s.tailleCase);
    const libres: { x: number; y: number }[] = [];
    for (const dx of [0, -1, 1]) {
      for (const dy of [0, -1, 1]) {
        const x = cx + dx * s.tailleCase;
        const y = cy + dy * s.tailleCase;
        if (distance(depart, { x, y }) <= portee && !occupe(x, y) && passage(depart, { x, y }, s.murs)) {
          libres.push({ x, y });
        }
      }
    }
    if (libres.length) return libres.sort((a, b) => distance(a, but) - distance(b, but))[0];
  }
  return { x: depart.x, y: depart.y };
}

/** Point situé à `cases` cases de `cible`, du côté de `depuis`. */
function pres(cible: { x: number; y: number }, depuis: { x: number; y: number }, cases: number, tailleCase: number) {
  const d = distance(cible, depuis);
  if (d < 1) return { x: cible.x, y: cible.y };
  const r = Math.min(1, (cases * tailleCase) / d);
  return { x: cible.x + (depuis.x - cible.x) * r, y: cible.y + (depuis.y - cible.y) * r };
}

function plusProche<T extends { x: number; y: number }>(depuis: { x: number; y: number }, liste: T[]): T | undefined {
  return [...liste].sort((a, b) => distance(depuis, a) - distance(depuis, b))[0];
}

function meilleure(armes: Arme[]): Arme | undefined {
  return [...armes].sort((a, b) => b.degats - a.degats)[0];
}

function ratioPv(p: PionPilotable, fiche?: FicheLue): number | undefined {
  const pv = p.hp ?? fiche?.pv;
  const max = p.maxHp ?? fiche?.pvMax;
  if (pv === undefined || !max) return undefined;
  return pv / max;
}

// ── Décision ────────────────────────────────────────────────────────────────

const sansAccents = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VERBES_PROTECTION = /prot[eè]g|d[eé]fend|couvr|garde|reste (pr[eè]s|avec|a cote)|accompagn|veill/i;

/**
 * Allié nommé dans une consigne de protection (« protège Elanor », « reste près de Gareth »).
 * On compare les mots de 3 lettres ou plus du nom de chaque allié à la consigne.
 */
export function allieAProteger<T extends PionPilotable>(consigne: string | undefined, allies: T[]): T | undefined {
  if (!consigne || !VERBES_PROTECTION.test(sansAccents(consigne))) return undefined;
  const texte = sansAccents(consigne);
  const mots = new Set(texte.split(/[^a-z0-9]+/));
  return allies.find(a => sansAccents(a.name).split(/[^a-z0-9]+/).some(mot => mot.length >= 3 && mots.has(mot)));
}

export function proposerAction(s: SituationPilote): Proposition {
  const { pion, fiche, tailleCase, posture } = s;
  const vivant = (p: PionPilotable) => (p.hp ?? 1) > 0;
  const ennemis = s.pions.filter(p => p.id !== pion.id && !!p.isEnemy !== !!pion.isEnemy && vivant(p) && p.visible !== false);
  const allies = s.pions.filter(p => p.id !== pion.id && !!p.isEnemy === !!pion.isEnemy && vivant(p));
  const protege = s.protegeId ? allies.find(a => a.id === s.protegeId) : undefined;

  if (ennemis.length === 0) {
    return { action: 'attendre', raison: 'Aucun ennemi visible : le personnage reste avec le groupe.' };
  }

  const auxPrises = ennemis.filter(e => auContact(pion, e, tailleCase));
  const ratio = ratioPv(pion, fiche);
  const seuilBlessure = posture === 'prudent' ? 0.4 : posture === 'agressif' ? 0.15 : 0.25;

  // 1. Soutien : soigner l'allié le plus blessé à portée de déplacement.
  if (posture === 'soutien' && fiche.peutSoigner && auxPrises.length === 0) {
    const blesse = allies
      .map(a => ({ a, r: ratioPv(a) }))
      .filter((x): x is { a: PionPilotable; r: number } => x.r !== undefined && x.r < 0.5)
      .sort((x, y) => (x.a === protege ? -1 : y.a === protege ? 1 : x.r - y.r))
      .find(x => ecartCases(pion, x.a, tailleCase) <= fiche.mouvement);
    if (blesse) {
      const destination = auContact(pion, blesse.a, tailleCase)
        ? undefined
        : avancer(pion, pres(blesse.a, pion, 1, tailleCase), fiche.mouvement, s);
      return {
        action: 'soin', cibleId: blesse.a.id, destination,
        raison: `${blesse.a.name} est gravement blessé : premiers soins.`,
      };
    }
  }

  // 2. Trop blessé : se replier vers les alliés, loin des ennemis.
  if (ratio !== undefined && ratio <= seuilBlessure) {
    const menace = plusProche(pion, ennemis)!;
    const refuge = plusProche(pion, allies.filter(a => !ennemis.some(e => auContact(a, e, tailleCase))));
    const but = refuge
      ? pres(refuge, menace, 1, tailleCase)
      : { x: pion.x + (pion.x - menace.x), y: pion.y + (pion.y - menace.y) };
    return {
      action: 'repli', destination: avancer(pion, but, fiche.mouvement, s),
      raison: `Plus que ${Math.round(ratio * 100)} % de ses PV : il se replie${refuge ? ` vers ${refuge.name}` : ''}.`,
    };
  }

  // 3. Un ennemi au contact : attaque avec la meilleure arme de contact.
  if (auxPrises.length > 0) {
    // Consigne de protection : d'abord l'ennemi qui menace l'allié protégé.
    const menacePourProtege = (e: PionPilotable) => (protege && auContact(e, protege, tailleCase) ? 0 : 1);
    const cible = [...auxPrises].sort((a, b) => menacePourProtege(a) - menacePourProtege(b) || (ratioPv(a) ?? 1) - (ratioPv(b) ?? 1))[0];
    const arme = meilleure(fiche.armesContact);
    return {
      action: 'attaque_contact', cibleId: cible.id, arme: arme?.nom ?? 'mains nues',
      seuil: fiche.cc ? fiche.cc + (arme?.bonus ?? 0) : undefined,
      raison: `${cible.name} au contact${protege && menacePourProtege(cible) === 0 ? `, il menace ${protege.name}` : ''} : attaque ${arme ? `à ${arme.nom}` : 'à mains nues'}.`,
    };
  }

  // 3 bis. Consigne de protection : rester au contact de l'allié protégé.
  if (protege && !auContact(pion, protege, tailleCase)) {
    const destination = avancer(pion, pres(protege, pion, (tailleEnCases(pion, tailleCase) + tailleEnCases(protege, tailleCase)) / 2, tailleCase), fiche.mouvement, s);
    if (destination.x !== pion.x || destination.y !== pion.y) {
      return { action: 'rapprochement', cibleId: protege.id, destination, raison: `Consigne du joueur : rester près de ${protege.name}.` };
    }
  }

  // 4. Une arme à distance et une cible visible à portée : tir (sauf posture agressive avec arme de contact).
  const armeDistance = meilleure(fiche.armesDistance);
  const prefereContact = posture === 'agressif' && fiche.armesContact.length > 0;
  if (armeDistance && !prefereContact) {
    const regard = pion.rotation ?? pion.physicalRotation;
    const cibles = ennemis
      .filter(e => ecartCases(pion, e, tailleCase) <= armeDistance.porteeCases)
      .filter(e => hasLineOfSight(pion.x, pion.y, e.x, e.y, s.murs))
      .sort((a, b) => {
        const vue = (e: PionPilotable) => regard === undefined
          || isPointInFieldOfView(pion.x, pion.y, regard, pion.visionAngle ?? 360, e.x, e.y) ? 0 : 1;
        return vue(a) - vue(b) || distance(pion, a) - distance(pion, b);
      });
    if (cibles[0]) {
      return {
        action: 'tir', cibleId: cibles[0].id, arme: armeDistance.nom,
        seuil: fiche.ct || undefined,
        raison: `${cibles[0].name} en vue : tir à ${armeDistance.nom}.`,
      };
    }
  }

  // 5. Sinon : se rapprocher de l'ennemi le plus proche (en restant derrière le groupe si prudent).
  const cible = plusProche(pion, ennemis)!;
  let but = pres(cible, pion, (tailleEnCases(pion, tailleCase) + tailleEnCases(cible, tailleCase)) / 2, tailleCase);
  let raison = `Se rapproche de ${cible.name}.`;
  if (posture === 'prudent' || posture === 'soutien') {
    const enTete = plusProche(cible, allies);
    if (enTete && distance(enTete, cible) < distance(pion, cible)) {
      but = pres(enTete, pion, 1, tailleCase);
      raison = `Reste derrière ${enTete.name}, face à ${cible.name}.`;
    }
  }
  const destination = avancer(pion, but, fiche.mouvement, s);
  if (destination.x === pion.x && destination.y === pion.y) {
    return { action: 'attendre', raison: `Aucun passage vers ${cible.name} : le personnage attend.` };
  }
  return { action: 'rapprochement', cibleId: cible.id, destination, raison };
}

// ── Suivi du groupe hors combat ─────────────────────────────────────────────

/**
 * Case où poser le personnage pour rester juste derrière `guide`, sans traverser de mur.
 * Renvoie `null` s'il est déjà au contact du guide, ou s'il ne peut pas avancer (bloqué).
 */
export function positionDeSuivi(s: Omit<SituationPilote, 'fiche' | 'posture'>, guide: PionPilotable): { x: number; y: number } | null {
  const { pion, tailleCase } = s;
  if (auContact(pion, guide, tailleCase)) return null;
  const ecart = (tailleEnCases(pion, tailleCase) + tailleEnCases(guide, tailleCase)) / 2;
  const but = pres(guide, pion, ecart, tailleCase);
  const maxCases = Math.ceil(distance(pion, but) / tailleCase) + 1;
  const situation: SituationPilote = { ...s, fiche: lireFiche(null), posture: 'equilibre' };
  const arrivee = avancer(pion, but, maxCases, situation);
  return arrivee.x === pion.x && arrivee.y === pion.y ? null : arrivee;
}
