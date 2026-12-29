// Rendu des murs et portes (ligne de vue), sorti de MapCanvas.svelte
// (étape 3 du découpage) : redessine les segments de murs, les icônes de
// portes et leur bascule au clic côté MJ ; la couche est masquée côté
// joueur (les murs ne servent alors qu'au calcul des ombres).

import * as PIXI from 'pixi.js';
import type { WallDef } from '$lib/stores/vtt.svelte';
import { toggleGmDoor } from '$lib/stores/vtt.svelte';

// Ce que le composant prête au rendu des murs : le layer cible, les murs
// courants et le rôle de la vue.
export interface MursCtx {
  wallLayer: PIXI.Container | undefined;
  walls: WallDef[];
  isGM: boolean;
}

export function renderWalls(ctx: MursCtx) {
  const { wallLayer, walls, isGM } = ctx;
  if (!wallLayer) return;
  wallLayer.removeChildren();
  for (const wall of walls) {
    if (wall.points.length < 2) continue;
    const g = new PIXI.Graphics();
    const isDoor = wall.type === 'door';
    const color = isDoor ? (wall.isOpen ? 0x22c55e : 0xef4444) : 0x00ffff;
    
    g.setStrokeStyle({ width: 3, color: color, cap: 'round', join: 'round', alpha: isGM ? 1 : 0 });
    g.moveTo(wall.points[0].x, wall.points[0].y);
    for (let i = 1; i < wall.points.length; i++) g.lineTo(wall.points[i].x, wall.points[i].y);
    g.stroke();
    
    if (isDoor) {
      // Icone de porte
      const t = new PIXI.Text({ text: wall.isOpen ? '🔓' : '🚪', style: { fontSize: 16 } });
      t.anchor.set(0.5);
      t.position.set(wall.points[0].x, wall.points[0].y);
      g.addChild(t);
      
      if (isGM) {
        g.eventMode = 'static'; g.cursor = 'pointer';
        g.on('click', (e) => { e.stopPropagation(); toggleGmDoor(wall.id); });
      }
    } else {
      g.circle(wall.points[0].x, wall.points[0].y, 3).fill(color);
      g.circle(wall.points[wall.points.length - 1].x, wall.points[wall.points.length - 1].y, 3).fill(color);
    }
    wallLayer.addChild(g);
  }
  // Si on n'est pas MJ, on cache les murs (ils servent juste physiquement à l'ombre)
  wallLayer.visible = isGM;
}
