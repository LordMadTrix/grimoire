// Rendu de la grille de la carte, sorti de MapCanvas.svelte (étape 3 du
// découpage) : tracé des lignes verticales et horizontales sur le Graphics
// dédié, au pas de la grille courante.

import * as PIXI from 'pixi.js';

// Ce que le composant prête au rendu de grille : le Graphics cible, le
// sprite de fond (pour ses dimensions) et les réglages de grille courants.
export interface GrilleCtx {
  gridGraphics: PIXI.Graphics | undefined;
  backgroundSprite: PIXI.Sprite | null;
  gridEnabled: boolean;
  gridSize: number;
}

export function drawGrid(ctx: GrilleCtx) {
  const { gridGraphics, backgroundSprite, gridEnabled, gridSize } = ctx;
  if (!gridGraphics || !backgroundSprite) return;
  gridGraphics.clear();
  if (!gridEnabled) return;

  const w = backgroundSprite.texture.width;
  const h = backgroundSprite.texture.height;

  // API PixiJS v8 : setStrokeStyle + stroke() obligatoire
  gridGraphics.setStrokeStyle({ width: 1, color: 0xffffff, alpha: 0.15 });
  for (let x = 0; x <= w; x += gridSize) {
    gridGraphics.moveTo(x, 0);
    gridGraphics.lineTo(x, h);
  }
  for (let y = 0; y <= h; y += gridSize) {
    gridGraphics.moveTo(0, y);
    gridGraphics.lineTo(w, y);
  }
  gridGraphics.stroke(); // manquait → grille invisible sans ça
}
