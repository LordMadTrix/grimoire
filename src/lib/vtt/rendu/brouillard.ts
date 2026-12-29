// Rendu du brouillard de guerre (FoW), sorti de MapCanvas.svelte (étape 3
// du découpage) : compose hors-écran les formes révélées/masquées et la
// vision dynamique des pions alliés, puis rend le tout dans la
// RenderTexture du brouillard.

import * as PIXI from 'pixi.js';
import type { FowShape, Token } from '$lib/stores/vtt.svelte';

// Ce que le composant prête au rendu du brouillard : la texture et le
// sprite du brouillard, le sprite de fond, les formes FoW, les pions et
// les réglages courants.
export interface BrouillardCtx {
  app: PIXI.Application | undefined;
  backgroundSprite: PIXI.Sprite | null;
  fowTexture: PIXI.RenderTexture | null;
  fowSprite: PIXI.Sprite | null;
  fowShapes: FowShape[];
  tokens: Token[];
  gridSize: number;
  isGM: boolean;
}

export function renderFow(ctx: BrouillardCtx) {
  const { app, backgroundSprite, fowTexture, fowSprite, fowShapes, tokens, gridSize, isGM } = ctx;
  if (!fowTexture || !backgroundSprite || !app) return;

  const container = new PIXI.Container();
  // Couleur brouillard : navy sombre avec nuance bleue/violette
  const bg = new PIXI.Graphics()
    .rect(0, 0, backgroundSprite.texture.width, backgroundSprite.texture.height)
    .fill(0x0a0e1a);
  container.addChild(bg);

  fowShapes.forEach(shape => {
    const g = new PIXI.Graphics();
    if (shape.type === 'circle') g.circle(shape.x, shape.y, shape.radius || 0);
    else if (shape.type === 'rect') g.rect(shape.x, shape.y, shape.width || 0, shape.height || 0);

    if ((shape.op || 'reveal') === 'reveal') {
      g.fill(0xffffff);
      g.blendMode = 'erase';
    } else {
      g.fill(0x000000);
      g.blendMode = 'normal';
    }
    container.addChild(g);
  });

  // Vision dynamique des pions (seulement les pions alliés/visibles, comme le filtre
  // de visibilité ci-dessus — sinon un monstre caché révèle le brouillard autour de lui)
  tokens.forEach(token => {
    if (!token.isEnemy && token.visible !== false && token.visionRange && token.visionRange > 0) {
      const radius = token.visionRange * gridSize;
      const fov = token.visionAngle ?? 360;
      const g = new PIXI.Graphics();
      
      if (fov >= 360) {
        g.circle(token.x, token.y, radius).fill(0xffffff);
      } else {
        const rot = token.rotation ?? token.physicalRotation ?? 0;
        const dirRad = ((rot - 90) * Math.PI) / 180;
        const halfAngle = (fov * Math.PI) / 360;
        const startAngle = dirRad - halfAngle;
        const endAngle = dirRad + halfAngle;
        // Rayon immédiat pour ne pas être aveugle sur son propre corps
        g.circle(token.x, token.y, Math.min(radius, gridSize * 0.8)).fill(0xffffff);
        // Cône de vision orienté
        g.moveTo(token.x, token.y);
        g.arc(token.x, token.y, radius, startAngle, endAngle);
        g.lineTo(token.x, token.y);
        g.fill(0xffffff);
      }

      g.blendMode = 'erase';
      container.addChild(g);
    }
  });

  app.renderer.render({ container, target: fowTexture, clear: true });
  container.destroy({ children: true }); // libérer la mémoire GPU

  if (fowSprite) {
    fowSprite.alpha = isGM ? 0.6 : 1.0;
  }
}
