// ── Pilote automatique : personnages des joueurs absents ────────────────────
// Qui est piloté, avec quelle posture, et ce que le personnage a fait pendant l'absence.
// Enregistré par profil MJ et par campagne.

import { stockageProfilMj } from '$lib/profils/profils';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { emitToPlayerView } from '$lib/api';
import { vttStore, type Token } from '$lib/stores/vtt.svelte';
import type { Posture } from '$lib/pilotAuto/decision.ts';

export interface EntreeJournal {
  quand: number;
  texte: string;
}

export interface Pilote {
  nom: string;
  actif: boolean;
  posture: Posture;
  /** Dernière fiche connue du joueur (appli Compagnon). */
  personnage: unknown;
  /** Pion que le personnage suit hors combat. */
  suitPionId?: string;
  journal: EntreeJournal[];
}

export const POSTURES: { id: Posture; libelle: string; aide: string }[] = [
  { id: 'prudent', libelle: 'Prudent', aide: 'Reste derrière le groupe et se replie tôt.' },
  { id: 'equilibre', libelle: 'Équilibré', aide: 'Tire s’il peut, sinon va au contact.' },
  { id: 'agressif', libelle: 'Agressif', aide: 'Va au contact et tient jusqu’au bout.' },
  { id: 'soutien', libelle: 'Soutien', aide: 'Soigne les alliés blessés en priorité.' },
];

const cle = (nom: string) => nom.trim().toLowerCase();
const cleStockage = () => `pilote_auto:${getVaultPath() || 'sans_campagne'}`;

export const pilotAuto = $state<{ pilotes: Record<string, Pilote> }>({ pilotes: {} });

let campagneChargee: string | null = null;

/** Recharge les pilotes de la campagne ouverte. À appeler depuis un `$effect` ou un clic, jamais pendant le rendu. */
export function chargerPilotes(): void {
  const stockage = cleStockage();
  if (campagneChargee === stockage) return;
  campagneChargee = stockage;
  try {
    const brut = JSON.parse(stockageProfilMj.getItem(stockage) ?? '{}');
    pilotAuto.pilotes = brut && typeof brut === 'object' ? brut : {};
  } catch {
    pilotAuto.pilotes = {};
  }
}

function enregistrer(): void {
  campagneChargee = cleStockage();
  stockageProfilMj.setItem(campagneChargee, JSON.stringify(pilotAuto.pilotes));
}

/** Ne recharge pas le stockage : lisible depuis un `$derived` ou le balisage. */
export function piloteDe(nom: string): Pilote | undefined {
  const p = pilotAuto.pilotes[cle(nom)];
  return p?.actif ? p : undefined;
}

/** Le pilote d'un pion de joueur, retrouvé par `playerId` ou par son nom. */
export function piloteDuPion(pion: Pick<Token, 'name' | 'playerId'> | undefined): Pilote | undefined {
  if (!pion) return undefined;
  return (pion.playerId ? piloteDe(pion.playerId) : undefined) ?? piloteDe(pion.name);
}

export function pionDuJoueur(nom: string): Token | undefined {
  const n = cle(nom);
  return vttStore.tokens.find(t => (t.playerId && cle(t.playerId) === n) || cle(t.name) === n);
}

function marquerPion(nom: string, actif: boolean): void {
  const pion = pionDuJoueur(nom);
  if (!pion || !!pion.autopilot === actif) return;
  pion.autopilot = actif || undefined;
  vttStore.tokens = [...vttStore.tokens];
  emitToPlayerView('update_tokens', vttStore.tokens);
}

/** Consignes laissées par le joueur dans sa fiche (appli Compagnon, onglet Groupe). */
export function consignesDuJoueur(personnage: unknown): { posture?: Posture; consigne?: string } {
  const p = (personnage as any)?.pilote;
  if (!p || typeof p !== 'object') return {};
  const posture = POSTURES.some(x => x.id === p.posture) ? (p.posture as Posture) : undefined;
  const consigne = typeof p.consigne === 'string' && p.consigne.trim() ? p.consigne.trim().slice(0, 200) : undefined;
  return { posture, consigne };
}

export function activerPilote(nom: string, personnage: unknown): void {
  chargerPilotes();
  const existant = pilotAuto.pilotes[cle(nom)];
  pilotAuto.pilotes[cle(nom)] = {
    nom,
    actif: true,
    // La posture choisie par le joueur l'emporte ; le MJ peut toujours la changer ensuite.
    posture: consignesDuJoueur(personnage).posture ?? existant?.posture ?? 'equilibre',
    personnage: personnage ?? existant?.personnage ?? null,
    suitPionId: existant?.suitPionId,
    journal: existant?.actif ? existant.journal : [],
  };
  marquerPion(nom, true);
  noter(nom, 'Pilote auto activé.');
}

export function desactiverPilote(nom: string): void {
  chargerPilotes();
  const p = pilotAuto.pilotes[cle(nom)];
  if (!p) return;
  p.actif = false;
  marquerPion(nom, false);
  enregistrer();
}

export function changerPosture(nom: string, posture: Posture): void {
  const p = piloteDe(nom);
  if (!p) return;
  p.posture = posture;
  enregistrer();
}

export function suivre(nom: string, pionId: string | undefined): void {
  const p = piloteDe(nom);
  if (!p) return;
  p.suitPionId = pionId || undefined;
  enregistrer();
}

export function noter(nom: string, texte: string): void {
  const p = pilotAuto.pilotes[cle(nom)];
  if (!p) return;
  p.journal = [...p.journal, { quand: Date.now(), texte }].slice(-200);
  enregistrer();
}
