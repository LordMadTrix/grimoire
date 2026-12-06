// ── Chronique de séance ─────────────────────────────────────────────────────
// En fin de séance, l'IA locale écrit une chronique à partir de ce que Grimoire a noté
// (combats, quêtes, chronologie, pilote auto, notes des joueurs et du MJ).
// Elle est rangée dans le coffre (Chroniques/), envoyée aux téléphones et sert de
// « Précédemment… » au début de la séance suivante.

import { askOllama, broadcastToPlayers, createDirectory, readFile, writeFile } from '$lib/api';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { getAiModel } from '$lib/stores/settings.svelte';
import { vttStore } from '$lib/stores/vtt.svelte';
import { combatLogStore } from '$lib/stores/combatLogStore.svelte';
import { pilotAuto } from '$lib/stores/pilotAuto.svelte';

export const DOSSIER_CHRONIQUES = 'Chroniques';
const INDEX = '.grimoire/chroniques.json';

export interface EntreeChronique {
  /** Date ISO de la séance (AAAA-MM-JJ). */
  date: string;
  titre: string;
  chemin: string;
}

const aujourdhui = () => new Date().toISOString().slice(0, 10);

async function lireJson<T>(chemin: string, defaut: T): Promise<T> {
  const vp = getVaultPath();
  if (!vp) return defaut;
  try { return JSON.parse(await readFile(vp, chemin)) ?? defaut; } catch { return defaut; }
}

async function lireTexte(chemin: string): Promise<string> {
  const vp = getVaultPath();
  if (!vp) return '';
  try { return await readFile(vp, chemin); } catch { return ''; }
}

/** Début de la séance : le chrono de séance s'il tourne, sinon minuit. */
function debutDeSeance(): number {
  const chrono = (vttStore as any).sessionTimerStart as number | null | undefined;
  if (chrono) return chrono;
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Faits bruts de la séance, en texte, pour le prompt.
 * Les quêtes secrètes et les rumeurs sont exclues : la chronique part chez les joueurs.
 */
export async function rassemblerFaits(notesMj: string): Promise<string> {
  const parts: string[] = [];
  const debut = debutDeSeance();

  if (vttStore.campaignTitle) parts.push(`Campagne : ${vttStore.campaignTitle}.`);
  const carte = vttStore.currentMapRelPath?.split('/').pop()?.replace(/\.[^.]+$/, '');
  if (carte) parts.push(`Lieu (carte) : ${carte}.`);

  const heros = vttStore.tokens.filter(t => !t.isEnemy && t.visible !== false).map(t => t.name);
  if (heros.length) parts.push(`Personnages joueurs : ${heros.join(', ')}.`);

  const combat = vttStore.combatLog
    .filter(e => e.timestamp >= debut)
    .slice(-60)
    .map(e => `[Round ${e.round}] ${e.actor}${e.target ? ` → ${e.target}` : ''} : ${e.detail ?? e.type}`);
  const bataille = [...combatLogStore.entries].reverse().slice(-40).map(e => `[Round ${e.round}] ${e.actor} : ${e.action}`);
  const lignesCombat = combat.length ? combat : bataille;
  if (lignesCombat.length) parts.push(`Journal de combat :\n${lignesCombat.join('\n')}`);

  const quetes = await lireJson<any[]>('.grimoire/quests.json', []);
  const publiques = quetes.filter(q => q && q.category !== 'secret' && q.category !== 'rumor');
  const actives = publiques.filter(q => q.status === 'active');
  const finies = publiques.filter(q => q.status === 'completed');
  if (finies.length) parts.push(`Quêtes accomplies : ${finies.map(q => q.title).join(' ; ')}.`);
  if (actives.length) {
    parts.push(`Quêtes en cours : ${actives.map(q => {
      const etapes = (q.stages ?? []).filter((s: any) => s.done).map((s: any) => s.text);
      return etapes.length ? `${q.title} (étapes franchies : ${etapes.join(', ')})` : q.title;
    }).join(' ; ')}.`);
  }

  const chronologie = await lireJson<any[]>('.grimoire/timeline.json', []);
  if (chronologie.length) {
    parts.push(`Événements récents de la chronologie : ${chronologie.slice(-12)
      .map(e => `${e.title ?? ''}${e.description ? ` (${e.description})` : ''}`).join(' ; ')}.`);
  }

  for (const pilote of Object.values(pilotAuto.pilotes)) {
    const actions = pilote.journal.filter(j => j.quand >= debut && j.texte !== 'Pilote auto activé.');
    if (actions.length) parts.push(`${pilote.nom} (joueur absent, joué par le groupe) :\n${actions.map(a => `- ${a.texte}`).join('\n')}`);
  }

  const date = new Date().toLocaleDateString('fr-FR').replace(/\//g, '-');
  const notesJoueurs = (await lireTexte(`Journal/Journal_${date}.md`)).trim();
  if (notesJoueurs) parts.push(`Notes prises par les joueurs pendant la séance :\n${notesJoueurs.slice(-3000)}`);

  if (notesMj.trim()) parts.push(`Notes du MJ (font foi) :\n${notesMj.trim().slice(-6000)}`);

  return parts.join('\n\n');
}

/** La chronique, écrite par l'IA locale. Lève une erreur si aucune IA n'a répondu. */
export async function ecrireChronique(faits: string): Promise<string> {
  const prompt = `Tu es le scribe d'une campagne de jeu de rôle. À partir des FAITS DE LA SÉANCE ci-dessous, rédige la chronique de la séance, en français, au passé, pour les joueurs (250 à 450 mots).
Structure : un titre évocateur sur la première ligne, puis 3 à 5 paragraphes qui racontent ce qui s'est passé, puis une dernière ligne « À suivre… » avec une accroche.
Règles : appuie-toi UNIQUEMENT sur les faits fournis, n'invente aucun événement, aucun nom et aucun secret. Si les notes du MJ contredisent un autre fait, suis les notes du MJ. Pas de chiffres de jeu (PV, jets, rounds) : raconte.

FAITS DE LA SÉANCE :
${faits || 'Aucun fait enregistré : écris une chronique très courte qui le dit sobrement.'}`;
  const reponse = (await askOllama(prompt, getAiModel() || '', 'Tu es un chroniqueur de jeu de rôle sobre et précis.')).trim();
  if (!reponse || /requiert l'application de bureau/i.test(reponse)) {
    throw new Error('Aucune IA disponible : ouvrez l’assistant IA pour choisir un modèle.');
  }
  return reponse;
}

export function titreDe(chronique: string): string {
  const premiere = chronique.split('\n').find(l => l.trim()) ?? '';
  return premiere.replace(/^#+\s*/, '').replace(/[*_«»"]/g, '').trim().slice(0, 120) || 'Chronique de séance';
}

/** Enregistre la chronique dans le coffre et l'ajoute à l'index. Renvoie son chemin. */
export async function enregistrerChronique(chronique: string): Promise<string> {
  const vp = getVaultPath();
  if (!vp) throw new Error('Ouvrez une campagne pour enregistrer la chronique.');
  const date = aujourdhui();
  const index = await lireJson<EntreeChronique[]>(INDEX, []);
  const memeJour = index.filter(e => e.date === date).length;
  const chemin = `${DOSSIER_CHRONIQUES}/Chronique_${date}${memeJour ? `_${memeJour + 1}` : ''}.md`;
  const titre = titreDe(chronique);
  const corps = chronique.trim().replace(/^#*\s*/, '');
  const markdown = `# ${titre}\n\n*Séance du ${new Date().toLocaleDateString('fr-FR', { dateStyle: 'long' })}*\n\n${corps.slice(corps.indexOf('\n') + 1).trim()}\n`;
  await createDirectory(vp, DOSSIER_CHRONIQUES).catch(() => {});
  await writeFile(vp, chemin, markdown);
  await createDirectory(vp, '.grimoire').catch(() => {});
  await writeFile(vp, INDEX, JSON.stringify([...index, { date, titre, chemin }], null, 2));
  return chemin;
}

/** Envoie la chronique sur les téléphones (onglet « Reçus » de l'appli Compagnon). */
export async function envoyerAuxJoueurs(chronique: string): Promise<void> {
  await broadcastToPlayers('handout', { title: `📜 ${titreDe(chronique)}`, text: chronique });
}

export async function derniereChronique(): Promise<{ entree: EntreeChronique; texte: string } | null> {
  const index = await lireJson<EntreeChronique[]>(INDEX, []);
  const entree = index[index.length - 1];
  if (!entree) return null;
  const texte = await lireTexte(entree.chemin);
  return texte ? { entree, texte } : null;
}

/** « Précédemment… » : 3 ou 4 phrases tirées de la dernière chronique, pour l'introduction. */
export async function ecrirePrecedemment(chronique: string): Promise<string> {
  const prompt = `Voici la chronique de la dernière séance d'une campagne de jeu de rôle :

${chronique}

Écris le « Précédemment… » qui ouvrira la prochaine séance : 3 ou 4 phrases rythmées, à lire à voix haute, qui rappellent l'essentiel et finissent sur l'enjeu du moment.
Commence par « Précédemment… ». Réponds UNIQUEMENT avec ce texte, sans titre ni guillemets. N'invente rien.`;
  const reponse = (await askOllama(prompt, getAiModel() || '', 'Tu es un narrateur de série qui résume l\'épisode précédent.')).trim();
  if (!reponse || /requiert l'application de bureau/i.test(reponse)) {
    throw new Error('Aucune IA disponible : ouvrez l’assistant IA pour choisir un modèle.');
  }
  return reponse.replace(/^["«\s]+|["»\s]+$/g, '');
}
