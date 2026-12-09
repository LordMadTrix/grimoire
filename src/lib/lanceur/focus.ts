// Lanceur rapide : "Focus" = un groupe d'outils MJ ouverts ensemble (ex. Combat, Social).
// Logique pure (sans Svelte) pour pouvoir la tester avec node --test.

export interface Focus {
  nom: string;
  outils: string[];
}

export interface OutilLanceur {
  id: string;
  icone: string;
  nom: string;
  categorie: string;
  /** true si on connaît l'état ouvert/fermé : l'outil peut alors faire partie d'un focus. */
  focusable: boolean;
  ouvert?: boolean;
  ouvrir: () => void;
}

export interface Stockage {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
}

export const CLE_FOCUS = 'lanceur_focus';
export const CLE_DERNIER = 'lanceur_dernier_focus';

export const FOCUS_PAR_DEFAUT: Focus[] = [
  { nom: 'Combat', outils: ['degats', 'logCombat', 'durees'] },
  { nom: 'Exploration', outils: ['meteo', 'rencontres', 'salles'] },
  { nom: 'Social', outils: ['pnj', 'butin', 'quetes'] },
];

function nettoyer(donnees: unknown): Focus[] | null {
  if (!Array.isArray(donnees)) return null;
  return donnees
    .filter((f): f is Focus =>
      !!f && typeof f.nom === 'string' && f.nom.trim() !== '' && Array.isArray(f.outils))
    .map(f => ({ nom: f.nom.trim(), outils: f.outils.filter((o: unknown) => typeof o === 'string') }));
}

export function lireFocus(stockage: Stockage): Focus[] {
  try {
    const brut = stockage.getItem(CLE_FOCUS);
    if (brut === null) return FOCUS_PAR_DEFAUT.map(f => ({ ...f, outils: [...f.outils] }));
    return nettoyer(JSON.parse(brut)) ?? [];
  } catch {
    return [];
  }
}

/** Ajoute ou remplace (même nom, sans tenir compte des majuscules) un focus. */
export function enregistrerFocus(stockage: Stockage, nom: string, outils: string[]): Focus[] {
  const propre = nom.trim();
  if (!propre) return lireFocus(stockage);
  const liste = lireFocus(stockage).filter(f => f.nom.toLowerCase() !== propre.toLowerCase());
  liste.push({ nom: propre, outils: [...new Set(outils)] });
  stockage.setItem(CLE_FOCUS, JSON.stringify(liste));
  return liste;
}

export function supprimerFocus(stockage: Stockage, nom: string): Focus[] {
  const liste = lireFocus(stockage).filter(f => f.nom.toLowerCase() !== nom.toLowerCase());
  stockage.setItem(CLE_FOCUS, JSON.stringify(liste));
  return liste;
}

export function retenirDernier(stockage: Stockage, outils: string[]): void {
  stockage.setItem(CLE_DERNIER, JSON.stringify([...new Set(outils)]));
}

export function lireDernier(stockage: Stockage): string[] {
  try {
    const d: unknown = JSON.parse(stockage.getItem(CLE_DERNIER) ?? '[]');
    return Array.isArray(d) ? d.filter(o => typeof o === 'string') : [];
  } catch {
    return [];
  }
}

/** Garde le menu entièrement visible dans la fenêtre. */
export function positionMenu(x: number, y: number, largeur: number, hauteur: number,
                             fenetreL: number, fenetreH: number): { x: number; y: number } {
  return {
    x: Math.max(8, Math.min(x, fenetreL - largeur - 8)),
    y: Math.max(8, Math.min(y, fenetreH - hauteur - 8)),
  };
}
