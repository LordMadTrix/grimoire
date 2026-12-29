// Rendu des zones de sorts (AOE), sorti de MapCanvas.svelte (étape 3 du
// découpage) : synchronise les conteneurs PIXI des marqueurs de sorts et
// dessine leur forme (cercle, cône, ligne, cube) dans leur couleur de type.

import * as PIXI from 'pixi.js';
import type { SpellMarker } from '$lib/stores/vtt.svelte';
import { SPELL_COLORS } from '$lib/vtt/mapCanvasConst';

// Ce que le composant prête au rendu des sorts : le layer et le cache des
// conteneurs, les marqueurs courants et le callback de suppression.
export interface SortsCtx {
  spellLayer: PIXI.Container | undefined;
  spellContainers: Map<string, PIXI.Container>;
  spells: SpellMarker[];
  isGM: boolean;
  onSpellDelete: (id: string) => void;
}

export function renderSpells(ctx: SortsCtx) {
  const { spellLayer, spellContainers, spells, isGM, onSpellDelete } = ctx;
  if (!spellLayer) return;
  for (const [id, c] of spellContainers) {
    if (!spells.find(s => s.id === id)) {
      spellLayer.removeChild(c); c.destroy({ children: true }); spellContainers.delete(id);
    }
  }
  spells.forEach(spell => {
    let c = spellContainers.get(spell.id);
    if (!c) {
      c = new PIXI.Container();
      const g = new PIXI.Graphics();
      c.addChild(g);
      if (isGM) {
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.on('rightclick', (e) => { e.stopPropagation(); onSpellDelete(spell.id); });
        c.on('pointerdown', (e) => {
          if (e.button === 0 && e.shiftKey) {
            e.stopPropagation();
            onSpellDelete(spell.id);
          }
        });
      }
      if (spell.label) {
        const t = new PIXI.Text({ text: spell.label, style: { fill: 0xffffff, fontSize: 13, stroke: { color: 0x000000, width: 3 } } });
        t.anchor.set(0.5); t.y = -(spell.radius + 14);
        c.addChild(t);
      }
      spellLayer.addChild(c);
      spellContainers.set(spell.id, c);
    }

    const g = c.children[0] as PIXI.Graphics;
    g.clear();
    const col = SPELL_COLORS[spell.type] ?? 0xffffff;
    const shape = spell.shape ?? 'circle';

    if (shape === 'cone') {
      const angle = spell.angle ?? 0;
      const halfCone = (spell.coneAngle ?? Math.PI / 3) / 2;
      const r = spell.radius;
      g.moveTo(0, 0);
      g.lineTo(Math.cos(angle - halfCone) * r, Math.sin(angle - halfCone) * r);
      g.arc(0, 0, r, angle - halfCone, angle + halfCone);
      g.lineTo(0, 0);
      g.fill({ color: col, alpha: 0.35 });
      g.setStrokeStyle({ width: 2, color: col, alpha: 0.8 });
      g.moveTo(0, 0);
      g.lineTo(Math.cos(angle - halfCone) * r, Math.sin(angle - halfCone) * r);
      g.arc(0, 0, r, angle - halfCone, angle + halfCone);
      g.lineTo(0, 0);
      g.stroke();
    } else if (shape === 'line') {
      const angle = spell.angle ?? 0;
      const len = spell.length ?? 200;
      const w = spell.radius / 4;
      const cosA = Math.cos(angle); const sinA = Math.sin(angle);
      const perpX = -sinA * w; const perpY = cosA * w;
      g.moveTo(perpX, perpY);
      g.lineTo(cosA * len + perpX, sinA * len + perpY);
      g.lineTo(cosA * len - perpX, sinA * len - perpY);
      g.lineTo(-perpX, -perpY);
      g.closePath();
      g.fill({ color: col, alpha: 0.35 });
      g.setStrokeStyle({ width: 2, color: col, alpha: 0.8 });
      g.moveTo(perpX, perpY);
      g.lineTo(cosA * len + perpX, sinA * len + perpY);
      g.lineTo(cosA * len - perpX, sinA * len - perpY);
      g.lineTo(-perpX, -perpY);
      g.closePath();
      g.stroke();
    } else if (shape === 'cube') {
      g.rect(-spell.radius, -spell.radius, spell.radius * 2, spell.radius * 2).fill({ color: col, alpha: 0.25 });
      g.setStrokeStyle({ width: 2, color: col, alpha: 0.8 });
      g.rect(-spell.radius, -spell.radius, spell.radius * 2, spell.radius * 2).stroke();
    } else {
      // Cercle par défaut
      g.circle(0, 0, spell.radius).fill({ color: col, alpha: 0.25 });
      g.setStrokeStyle({ width: 2, color: col, alpha: 0.8 });
      g.circle(0, 0, spell.radius).stroke();
    }

    c.x = spell.x; c.y = spell.y;
  });
}
