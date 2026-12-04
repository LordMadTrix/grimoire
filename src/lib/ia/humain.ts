// ── Petites habitudes d'un MJ humain ────────────────────────────────────────
// Ce qu'un meneur dit pendant qu'il réfléchit : pas de silence de machine.

import { deAleatoire, type De } from './regles.ts';
import type { Caractere } from './engine.ts';

const REACTIONS: Record<Caractere, { debut: string[]; attente: string[] }> = {
  sarcastique: {
    debut: ['Hmm… voyons voir.', 'Ah. Intéressant. Très… intéressant.', "D'accord, d'accord… laissez-moi regarder ça.", 'Je le sens mal, mais allons-y.', "Ah oui. Bien sûr. Évidemment.", 'Mmh. Vous êtes sûrs de vous ? Bon.'],
    attente: ['Attendez, je regarde mes notes.', 'Une seconde, je vérifie un truc derrière l’écran.', 'Patience, je savoure le moment.'],
  },
  farceur: {
    debut: ['Oh oh oh ! Alors là…', 'Attendez, attendez, ça me plaît !', 'Ha ! Je ne l’avais pas vue venir, celle-là.', 'Ooooh. Excellent. Excellent !'],
    attente: ['Je cherche la meilleure façon de vous embêter…', 'Deux secondes, je me retiens de rire.'],
  },
  chaleureux: {
    debut: ['Très bien, voyons ça ensemble.', 'Bonne idée ! Laissez-moi réfléchir.', 'Ah, j’aime bien. Voyons ce qui se passe.'],
    attente: ['Je regarde mes notes, une petite seconde.', 'Presque, je vous prépare ça.'],
  },
  grave: {
    debut: ['…', 'Bien.', 'Je vois.'],
    attente: ['Un instant.', 'Silence. Écoutez.'],
  },
};

/** Une réaction, jamais la même que la précédente. */
export function reaction(caractere: Caractere, moment: 'debut' | 'attente', derniere = '', de: De = deAleatoire): string {
  const choix = REACTIONS[caractere][moment].filter(r => r !== derniere);
  return choix[de(choix.length) - 1];
}

/** À la reprise d'une séance, comme autour d'une vraie table. */
export const ACCUEIL = 'Bon, tout le monde est installé ? On reprend là où on s’était arrêtés.';
/** À la fin : un vrai MJ demande ce qui a plu. */
export const AVIS = 'Allez, à vous : qu’est-ce qui vous a plu ce soir, et qu’est-ce que je dois changer ? Dites-le-moi dans « Entre nous ».';

/** Ce que le MJ retient de chaque joueur (la personne, pas le personnage), d'une partie à l'autre. */
export type Souvenirs = Record<string, string[]>;
const cle = (nom: string) => nom.trim().toLowerCase();

export function retenir(tous: Souvenirs, nouveaux: { joueur: string; souvenir: string }[], max = 8): Souvenirs {
  const r: Souvenirs = { ...tous };
  for (const { joueur, souvenir } of nouveaux) {
    const k = cle(joueur);
    r[k] = [...new Set([...(r[k] ?? []), souvenir])].slice(-max);
  }
  return r;
}

export const souvenirsDe = (tous: Souvenirs, noms: string[]): Souvenirs =>
  Object.fromEntries(noms.filter(n => tous[cle(n)]?.length).map(n => [n, tous[cle(n)]]));
