// ── Réplique d'un personnage par l'IA ───────────────────────────────────────
// Partagé par « Faire parler ce PNJ » (menu du pion) et le pilote auto :
// l'IA écrit une réplique courte, affichée en bulle sur le pion et dite par la voix neuronale.

import { askOllama, emitToPlayerView, isTauri } from '$lib/api';
import { showSpeechBubble } from '$lib/stores/vtt.svelte';
import { notifStore } from '$lib/stores/notifications.svelte';
import { getAiModel } from '$lib/stores/settings.svelte';
import { diffusion } from '$lib/stores/diffusion.svelte';
import { ttsReader } from '$lib/stores/ttsReader.svelte';
import { synthesizeNeuralSpeech } from '$lib/services/edgeTts';
import type { Posture } from './decision.ts';

const CONSIGNE_ACTEUR = 'Tu es un acteur de jeu de rôle d\'élite. Réponds uniquement par la réplique du personnage entre guillemets.';

export interface DemandeReplique {
  nom: string;
  tokenId: string;
  prompt: string;
  /** Faire entendre la voix dans la diffusion de la table plutôt que sur ce PC. */
  diffuser?: boolean;
  /** Réplique utilisée si l'IA ne répond pas. Sans elle, rien n'est dit et le MJ est prévenu. */
  secours?: string;
}

/** Renvoie la réplique dite, ou `null` si aucune IA n'a répondu et qu'il n'y a pas de secours. */
export async function faireParler(d: DemandeReplique): Promise<string | null> {
  const direct = d.diffuser ? diffusion.lien : null;
  let reponse = '';
  try {
    // Hors application de bureau, askOllama renvoie un message d'erreur comme s'il s'agissait d'une réponse.
    if (isTauri()) reponse = await askOllama(d.prompt, getAiModel() || '', CONSIGNE_ACTEUR);
  } catch {
    reponse = '';
  }
  let replique = reponse.replace(/^["'«\s]+|["'»\s]+$/g, '').trim();
  if (!replique) {
    if (!d.secours) {
      notifStore.add('🤖', d.nom, 'IA non configurée : ouvrez l’assistant IA pour choisir un modèle.', 'warn', 4500);
      return null;
    }
    replique = d.secours;
  }

  showSpeechBubble(d.nom, replique, d.tokenId, 6500);
  notifStore.add('🗣️', d.nom, replique, 'success', 4000);

  const voix = ttsReader.selectedVoiceName || 'fr-FR-HenriNeural';
  const audioUrl = await synthesizeNeuralSpeech(replique, voix, 1.0, 1.0);
  if (direct && diffusion.lien?.url === direct.url) {
    try {
      const blob = await (await fetch(audioUrl)).blob();
      const source = await new Promise<string>((resolve, reject) => {
        const lecteur = new FileReader();
        lecteur.onload = () => resolve(String(lecteur.result));
        lecteur.onerror = () => reject(lecteur.error);
        lecteur.readAsDataURL(blob);
      });
      if (diffusion.lien?.url === direct.url) await emitToPlayerView('voix_pnj_diffusion', { source });
    } finally { URL.revokeObjectURL(audioUrl); }
  } else {
    const audio = new Audio(audioUrl);
    const liberer = () => URL.revokeObjectURL(audioUrl);
    audio.addEventListener('ended', liberer, { once: true });
    audio.play().catch(liberer);
  }
  return replique;
}

const TONS: Record<Posture, string> = {
  prudent: 'prudent et méfiant',
  equilibre: 'calme et déterminé',
  agressif: 'fougueux et impatient d’en découdre',
  soutien: 'attentif à ses compagnons',
};

/** Prompt pour le personnage d'un joueur absent, tiré de sa fiche Compagnon. */
export function promptPersonnage(personnage: unknown, nom: string, posture: Posture, situation: string): string {
  const ch = (personnage && typeof personnage === 'object' ? personnage : {}) as Record<string, any>;
  const traits = [
    ch.race && `race : ${ch.race}`,
    (ch.car || ch.voc) && `carrière : ${ch.car || ch.voc}`,
    ch.align && `alignement : ${ch.align}`,
    ch.psycho && `psychologie : ${ch.psycho}`,
    ch.desc && `description : ${String(ch.desc).slice(0, 300)}`,
    ch.pilote?.consigne && `consigne de son joueur : ${String(ch.pilote.consigne).slice(0, 200)}`,
  ].filter(Boolean).join(' ; ');
  return `Tu incarnes le personnage joueur nommé "${ch.nom || nom}"${traits ? ` (${traits})` : ''}, d'humeur ${TONS[posture]}. `
    + `Situation : ${situation}. Réponds avec UNE SEULE réplique orale, courte et dans le ton du personnage (maximum 20 mots). `
    + `Ne prends aucune décision importante, ne promets rien et ne révèle aucun secret : tu restes en retrait. Pas d'explications hors-rôle.`;
}
