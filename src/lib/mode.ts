// ── Mode de jeu : MJ humain ou MJ IA ────────────────────────────────────────
// Chaque mode a sa propre application racine (voir main.ts). On recharge la page
// à chaque bascule : aucun état en mémoire ne passe d'un mode à l'autre.

export type Mode = 'humain' | 'ia';
const KEY = 'grimoire_mode';

export function getMode(): Mode {
  try { return localStorage.getItem(KEY) === 'ia' ? 'ia' : 'humain'; } catch { return 'humain'; }
}

export function switchMode(mode: Mode): void {
  localStorage.setItem(KEY, mode);
  window.location.reload();
}
