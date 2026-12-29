// Rendu des zones audio, sorti de MapCanvas.svelte (étape 3 du
// découpage) : dessine les cercles des zones sonores, visibles du seul
// MJ, avec suppression au clic droit. La lecture des sons de zone reste
// dans le composant (manageZoneAudios, étape 5 du découpage).

import * as PIXI from 'pixi.js';
import type { AudioZoneDef } from '$lib/stores/vtt.svelte';
import { removeGmAudioZone } from '$lib/stores/vtt.svelte';

// Ce que le composant prête au rendu des zones audio : le layer cible et
// les zones courantes.
export interface ZonesAudioCtx {
  audioZoneLayer: PIXI.Container | undefined;
  audioZones: AudioZoneDef[];
  isGM: boolean;
}

export function renderAudioZones(ctx: ZonesAudioCtx) {
  const { audioZoneLayer, audioZones, isGM } = ctx;
  if (!audioZoneLayer) return;
  audioZoneLayer.removeChildren();
  if (!isGM) return; // Les zones sont invisibles pour les joueurs
  for (const zone of audioZones) {
    const g = new PIXI.Graphics();
    g.setStrokeStyle({ width: 2, color: 0xaa00ff, alpha: 0.6 });
    g.circle(zone.x, zone.y, zone.radius).stroke();
    g.fill({ color: 0xaa00ff, alpha: 0.1 });
    
    const t = new PIXI.Text({ text: '🔊', style: { fontSize: 20 } });
    t.anchor.set(0.5); t.position.set(zone.x, zone.y);
    
    g.eventMode = 'static'; g.cursor = 'pointer';
    g.on('rightclick', (e) => { e.stopPropagation(); removeGmAudioZone(zone.id); });

    audioZoneLayer.addChild(g);
    audioZoneLayer.addChild(t);
  }
}
