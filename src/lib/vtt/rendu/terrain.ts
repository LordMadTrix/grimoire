// Rendu des zones de terrain, sorti de MapCanvas.svelte (étape 3 du
// découpage) : dessine les zones typées (difficile, eau, feu…) avec leur
// couleur et leur étiquette. Les tables de couleurs et de libellés par
// type vivent ici ; le composant importe TERRAIN_COLORS pour la
// création de zones au pointeur.

import * as PIXI from 'pixi.js';
import type { TerrainZone } from '$lib/stores/vtt.svelte';

export const TERRAIN_COLORS: Record<string, number> = {
  difficult: 0x7f4f00, water: 0x0088cc, fire: 0xff4400, poison: 0x00aa00, safe: 0x00ff88, custom: 0x8844ff,
};
export const TERRAIN_LABELS: Record<string, string> = {
  difficult:'Terrain Difficile', water:'Eau', fire:'Feu', poison:'Poison', safe:'Zone Sûre', custom:'Personnalisé',
};

// Ce que le composant prête au rendu du terrain : le Graphics cible et
// les zones courantes.
export interface TerrainCtx {
  terrainLayer: PIXI.Graphics | undefined;
  terrainZones: TerrainZone[];
}

export function renderTerrain(ctx: TerrainCtx) {
  const { terrainLayer, terrainZones } = ctx;
  if (!terrainLayer) return;
  terrainLayer.clear();
  for (const zone of terrainZones) {
    const color = zone.color ?? TERRAIN_COLORS[zone.type] ?? 0xffffff;
    terrainLayer.rect(zone.x, zone.y, zone.w, zone.h);
    terrainLayer.fill({ color, alpha: 0.22 });
    terrainLayer.setStrokeStyle({ width: 2, color, alpha: 0.6 });
    terrainLayer.rect(zone.x, zone.y, zone.w, zone.h).stroke();
    // Label
    if (!terrainLayer.children.find((c: any) => c.__zoneId === zone.id)) {
      const t = new PIXI.Text({
        text: zone.label || TERRAIN_LABELS[zone.type] || zone.type,
        style: { fontFamily: 'sans-serif', fontSize: 11, fill: color, stroke: { color: 0x000000, width: 2 } }
      });
      t.anchor.set(0.5);
      t.position.set(zone.x + zone.w / 2, zone.y + zone.h / 2);
      (t as any).__zoneId = zone.id;
      terrainLayer.addChild(t);
    }
  }
}
