// ── Entre deux séances ──────────────────────────────────────────────────────
// Les joueurs déclarent sur leur téléphone ce que font leurs personnages avant la prochaine partie
// (achats, artisanat, entraînement, lettres…). Le téléphone les envoie dès qu'il rejoint la table ;
// le MJ les valide ou les refuse avec un mot, et la décision repart vers le téléphone.
// Enregistré dans le coffre : .grimoire/entre-seances.json

import { broadcastToPlayers, createDirectory, readFile, writeFile } from '$lib/api';
import { listen } from '$lib/tauriEvent';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { notifStore } from '$lib/stores/notifications.svelte';

export type TypeAction = 'achat' | 'artisanat' | 'entrainement' | 'lettre' | 'enquete' | 'autre';
export type Statut = 'en_attente' | 'validee' | 'refusee';

export interface ActionEntreSeances {
  id: string;
  joueur: string;
  type: TypeAction;
  texte: string;
  /** Date de déclaration sur le téléphone (ISO). */
  date: string;
  statut: Statut;
  reponse?: string;
}

export const TYPES: Record<TypeAction, { icone: string; libelle: string }> = {
  achat: { icone: '🛒', libelle: 'Achat' },
  artisanat: { icone: '⚗️', libelle: 'Artisanat' },
  entrainement: { icone: '🏋️', libelle: 'Entraînement' },
  lettre: { icone: '✉️', libelle: 'Lettre à un PNJ' },
  enquete: { icone: '🔎', libelle: 'Enquête' },
  autre: { icone: '✨', libelle: 'Autre' },
};

const FICHIER = '.grimoire/entre-seances.json';

export const entreSeances = $state<{ actions: ActionEntreSeances[] }>({ actions: [] });

let campagne: string | null = null;

export async function chargerEntreSeances(): Promise<void> {
  const vp = getVaultPath();
  if (!vp || campagne === vp) return;
  campagne = vp;
  try {
    const brut = JSON.parse(await readFile(vp, FICHIER));
    entreSeances.actions = Array.isArray(brut) ? brut : [];
  } catch {
    entreSeances.actions = [];
  }
}

async function enregistrer(): Promise<void> {
  const vp = getVaultPath();
  if (!vp) return;
  await createDirectory(vp, '.grimoire').catch(() => {});
  await writeFile(vp, FICHIER, JSON.stringify(entreSeances.actions, null, 2));
}

function decisionPour(a: ActionEntreSeances) {
  return { player: a.joueur, id: a.id, statut: a.statut, reponse: a.reponse ?? '' };
}

/** Actions reçues d'un téléphone. Une action déjà décidée renvoie sa décision (le téléphone l'avait peut-être manquée). */
export async function recevoirActions(joueur: string, recues: unknown): Promise<void> {
  await chargerEntreSeances();
  if (!Array.isArray(recues)) return;
  let nouvelles = 0;
  for (const r of recues as any[]) {
    if (!r || typeof r.id !== 'string' || typeof r.texte !== 'string' || !r.texte.trim()) continue;
    const existante = entreSeances.actions.find(a => a.id === r.id);
    if (existante) {
      if (existante.statut !== 'en_attente') await broadcastToPlayers('downtime_result', decisionPour(existante)).catch(() => {});
      continue;
    }
    entreSeances.actions.push({
      id: r.id,
      joueur,
      type: (r.type in TYPES ? r.type : 'autre') as TypeAction,
      texte: r.texte.trim().slice(0, 1000),
      date: typeof r.date === 'string' ? r.date : new Date().toISOString(),
      statut: 'en_attente',
    });
    nouvelles++;
  }
  if (nouvelles) {
    await enregistrer();
    notifStore.add('🌙', joueur, `${nouvelles} action${nouvelles > 1 ? 's' : ''} entre deux séances à valider (menu 👥 Joueurs).`, 'info', 6000);
  }
}

export async function decider(id: string, statut: 'validee' | 'refusee', reponse: string): Promise<void> {
  const a = entreSeances.actions.find(x => x.id === id);
  if (!a) return;
  a.statut = statut;
  a.reponse = reponse.trim() || undefined;
  await enregistrer();
  await broadcastToPlayers('downtime_result', decisionPour(a)).catch(() => {});
}

/** Retire les actions déjà validées ou refusées. */
export async function effacerTraitees(): Promise<void> {
  entreSeances.actions = entreSeances.actions.filter(a => a.statut === 'en_attente');
  await enregistrer();
}

let ecoute = false;
/** Écoute les téléphones. À appeler une fois au démarrage de l'app. */
export async function ecouterEntreSeances(): Promise<void> {
  if (ecoute) return;
  ecoute = true;
  try {
    await listen<{ name: string; actions: unknown }>('player_downtime', (e) => {
      recevoirActions(e.payload.name, e.payload.actions).catch(err => console.warn('Entre deux séances :', err));
    });
  } catch { /* Hors Tauri : pas de téléphones */ }
}
