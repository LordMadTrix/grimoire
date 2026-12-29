// Rendu des tracés libres, sorti de MapCanvas.svelte (étape 3 du
// découpage) : redessine l'ensemble des chemins à main levée dans le
// layer de dessin.

import * as PIXI from 'pixi.js';
import type { DrawPath } from '$lib/stores/vtt.svelte';

// Ce que le composant prête au rendu des tracés : le layer cible et les
// chemins courants.
export interface DessinsCtx {
  drawLayer: PIXI.Container | undefined;
  drawPaths: DrawPath[];
}

export function renderDrawPaths(ctx: DessinsCtx) {
  const { drawLayer, drawPaths } = ctx;
  if (!drawLayer) return;
  drawLayer.removeChildren();
  for (const path of drawPaths) {
    if (path.points.length < 2) continue;
    const g = new PIXI.Graphics();
    g.setStrokeStyle({ width: path.width, color: path.color, cap: 'round', join: 'round' });
    g.moveTo(path.points[0].x, path.points[0].y);
    for (let i = 1; i < path.points.length; i++) g.lineTo(path.points[i].x, path.points[i].y);
    g.stroke();
    drawLayer.addChild(g);
  }
}
