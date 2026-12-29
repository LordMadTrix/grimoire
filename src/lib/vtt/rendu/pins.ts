// Rendu des épingles de carte, sorti de MapCanvas.svelte (étape 3 du
// découpage) : synchronise les conteneurs PIXI des pins (création,
// suppression, visibilité côté joueur, couleurs des pins secrètes).

import * as PIXI from 'pixi.js';
import type { MapPin } from '$lib/stores/vtt.svelte';

// Ce que le composant prête au rendu des pins : le layer et le cache des
// conteneurs, les pins courants et les callbacks d'interaction.
export interface PinsCtx {
  pinLayer: PIXI.Container | undefined;
  pinContainers: Map<string, PIXI.Container>;
  pins: MapPin[];
  isGM: boolean;
  onPinReveal: (id: string) => void;
  onPinDelete: (id: string) => void;
}

export function renderPins(ctx: PinsCtx) {
  const { pinLayer, pinContainers, pins, isGM, onPinReveal, onPinDelete } = ctx;
  if (!pinLayer) return;

  for (const [id, c] of pinContainers) {
    if (!pins.find(p => p.id === id)) {
      pinLayer.removeChild(c);
      c.destroy({ children: true });
      pinContainers.delete(id);
    }
  }

  pins.forEach(pin => {
    // Côté joueur : masquer les pins non visibles et les pins secrètes non révélées
    if (!isGM && (pin.playerVisible === false || (pin.secret && !pin.revealed))) {
      const existing = pinContainers.get(pin.id);
      if (existing) existing.visible = false;
      return;
    }

    let c = pinContainers.get(pin.id);
    if (!c) {
      c = new PIXI.Container();
      const g = new PIXI.Graphics();
      c.addChild(g);
      const label = new PIXI.Text({
        text: pin.label,
        style: { fontFamily: 'sans-serif', fontSize: 13, fill: 0xffffff, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' }
      });
      label.anchor.set(0.5, 1.5);
      c.addChild(label);

      if (isGM) {
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.on('rightclick', (e) => {
          e.stopPropagation();
          if (pin.secret) {
            onPinReveal?.(pin.id);
          } else {
            onPinDelete?.(pin.id);
          }
        });
      }
      pinLayer.addChild(c);
      pinContainers.set(pin.id, c);
    }

    const g = c.children[0] as PIXI.Graphics;
    const label = c.children[1] as PIXI.Text;

    let col: number;
    if (pin.secret && !pin.revealed) {
      col = 0x888888; // gris — secret non révélé
    } else if (pin.secret && pin.revealed) {
      col = 0x22c55e; // vert — révélé aux joueurs
    } else {
      col = pin.color ?? (isGM ? 0xe5a853 : 0xff6b6b);
    }

    g.clear();
    g.circle(0, -16, 10).fill({ color: col }).stroke();
    g.setStrokeStyle({ width: 2, color: col });
    g.moveTo(0, -6).lineTo(0, 0).stroke();

    // Afficher 🔒 ou 🔓 pour les pins secrètes (GM seulement)
    if (isGM && pin.secret) {
      label.text = (pin.revealed ? '🔓 ' : '🔒 ') + pin.label;
    } else {
      label.text = pin.label;
    }
    c.x = pin.x;
    c.y = pin.y;
    c.visible = true;
  });
}
