// Rendu des tuiles de donjon, sorti de MapCanvas.svelte (étape 3 du
// découpage) : peuple la couche donjon avec les tuiles du store, en
// texture quand elle existe, sinon en dessin vectoriel de repli
// (rendu/tuilesDonjon, qui fournit textures et dessin d'une tuile).
// Le compteur de génération vit ici, au niveau du module : il n'est lu
// et écrit que par renderDungeonTiles, et un appel périmé doit
// s'arrêter dès qu'un appel plus récent a pris le relais.

import * as PIXI from 'pixi.js';
import { vttStore } from '$lib/stores/vtt.svelte';
import { drawTileGraphics, getDungeonTex } from '$lib/vtt/rendu/tuilesDonjon';

// Ce que le composant prête au rendu du donjon : le layer cible et la
// taille de grille courante.
export interface DonjonCtx {
  dungeonLayer: PIXI.Container | undefined;
  gridSize: number;
}

let dungeonRenderGen = 0;

export async function renderDungeonTiles(ctx: DonjonCtx) {
  const { dungeonLayer, gridSize } = ctx;
  if (!dungeonLayer) return;
  // Jeton de génération : si un appel plus récent démarre pendant qu'on est encore
  // dans la boucle async ci-dessous (glisser-peindre déclenche un appel par case),
  // cet appel périmé doit s'arrêter au lieu de continuer à peupler dungeonLayer
  // après qu'un appel plus récent l'a déjà vidé.
  const myGen = ++dungeonRenderGen;
  dungeonLayer.removeChildren().forEach(c => c.destroy());
  if (vttStore.dungeonTiles.length === 0) return;

  // Fallback graphics pour les tiles sans texture
  const gFallback = new PIXI.Graphics();

  for (const tile of vttStore.dungeonTiles) {
    if (tile.type === 'void') continue;
    const x = tile.col * gridSize;
    const y = tile.row * gridSize;
    const tex = await getDungeonTex(tile.type, vttStore.dungeonStyle);
    if (myGen !== dungeonRenderGen) return; // un appel plus récent a pris le relais
    if (tex && tex.width > 16) {
      const sprite = new PIXI.Sprite(tex);
      sprite.x = x; sprite.y = y;
      sprite.width = gridSize; sprite.height = gridSize;
      dungeonLayer.addChild(sprite);
    } else {
      drawTileGraphics(gFallback, tile.type, x, y, gridSize);
    }
  }
  if (myGen === dungeonRenderGen) dungeonLayer.addChild(gFallback);
}
