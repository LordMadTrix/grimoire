// Fenêtres libres : calculs de position (logique pure, testable avec node --test).

export interface Rect { x: number; y: number; w: number; h: number }
export type Disposition = Record<string, Partial<Rect>>;

/** Garde au moins `visible` px de la fenêtre à l'écran, et sa barre de titre sous la barre d'outils (`haut`). */
export function borner(r: Rect, ecranL: number, ecranH: number, visible = 60, haut = 0): Rect {
  const w = Math.min(r.w, ecranL), h = Math.min(r.h, ecranH - haut);
  return {
    x: Math.max(visible - w, Math.min(r.x, ecranL - visible)),
    y: Math.max(haut, Math.min(r.y, ecranH - 40)),
    w, h,
  };
}

/** Position par défaut : centrée, décalée en cascade selon le nombre de fenêtres déjà ouvertes. */
export function positionCascade(w: number, h: number, ecranL: number, ecranH: number, rang: number): { x: number; y: number } {
  const pas = 32, d = (rang % 8) * pas;
  return {
    x: Math.max(10, Math.round((ecranL - w) / 2) + d),
    y: Math.max(10, Math.round((ecranH - h) / 2) - 60 + d),
  };
}

export function lireDisposition(brut: string | null): Disposition {
  try {
    const d = JSON.parse(brut ?? '{}');
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
}

/** Ne garde que des nombres finis (évite de restaurer une position abîmée). */
export function nettoyerRect(r: Partial<Rect> | undefined): Partial<Rect> {
  const out: Partial<Rect> = {};
  if (!r) return out;
  for (const k of ['x', 'y', 'w', 'h'] as const) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
  }
  return out;
}
