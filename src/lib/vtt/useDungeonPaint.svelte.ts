// Peinture de tuiles de donjon de MapCanvas (étape 4 du découpage) :
// les trois outils de pose (pinceau, rectangle, remplissage), l'aperçu
// hover (curseur d'outil, cadre de sélection, fantôme de déplacement)
// et les états d'interaction associés, encapsulés par instance de
// MapCanvas — la vue joueur en monte deux, chacune garde ses états.
// Le RENDU des tuiles elles-mêmes vit dans rendu/donjon.ts ; ici,
// c'est l'interaction : on écrit dans le store (setDungeonTile) et on
// dessine l'aperçu dans le Graphics prêté par le composant.

import type * as PIXI from 'pixi.js';
import { vttStore, setDungeonTile } from '$lib/stores/vtt.svelte';
import type { TileType } from '$lib/stores/vtt.svelte';

// Ce que le composant prête à l'aperçu hover : le Graphics dédié et
// la taille de grille courante (prop du composant).
export interface DungeonPaintCtx {
  hoverG: PIXI.Graphics;
  gridSize: number;
}

export function useDungeonPaint() {
  // Actif pendant un trait de pinceau (pointerdown → pointerup)
  let isDungeonPainting = false;

  // Sélection / déplacement de tuiles (mode d'outil 'move')
  let selectionStartCol = -1;
  let selectionStartRow = -1;
  let isSelectingDungeon = $state(false);
  let isDraggingDungeon = $state(false);
  let dragStartCol = -1;
  let dragStartRow = -1;
  let rectStartCol = $state(-1);
  let rectStartRow = $state(-1);

  // Dernière case survolée par l'aperçu hover
  let lastHoverCol = -1;
  let lastHoverRow = -1;

  function brush(col: number, row: number, type: TileType) {
    const size = vttStore.dungeonBrushSize || 1;
    const half = Math.floor(size / 2);
    for (let dc = -half; dc <= half; dc++) {
      for (let dr = -half; dr <= half; dr++) {
        setDungeonTile(col + dc, row + dr, type);
      }
    }
  }

  function rect(c1: number, r1: number, c2: number, r2: number, type: TileType) {
    const minC = Math.min(c1, c2), maxC = Math.max(c1, c2);
    const minR = Math.min(r1, r2), maxR = Math.max(r1, r2);
    for (let c = minC; c <= maxC; c++) {
      for (let r = minR; r <= maxR; r++) {
        setDungeonTile(c, r, type);
      }
    }
  }

  function fill(startCol: number, startRow: number, fillType: TileType) {
    const tileMap = new Map<string, TileType>();
    for (const t of vttStore.dungeonTiles) tileMap.set(`${t.col},${t.row}`, t.type);
    const targetType = tileMap.get(`${startCol},${startRow}`) ?? 'void';
    if (targetType === fillType) return;

    const visited = new Set<string>();
    const queue: [number, number][] = [[startCol, startRow]];

    while (queue.length > 0) {
      const [c, r] = queue.shift()!;
      const key = `${c},${r}`;
      if (visited.has(key)) continue;
      if (Math.abs(c - startCol) > 40 || Math.abs(r - startRow) > 40) continue;
      
      const cur = tileMap.get(`${c},${r}`) ?? 'void';
      if (cur !== targetType) continue;

      visited.add(key);
      setDungeonTile(c, r, fillType);
      tileMap.set(key, fillType);
      
      queue.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
    }
  }

  function updateHover(ctx: DungeonPaintCtx, col: number, row: number, isErase: boolean) {
    const { hoverG, gridSize } = ctx;
    lastHoverCol = col;
    lastHoverRow = row;
    hoverG.clear();

    const drawMode = vttStore.dungeonDrawMode || 'brush';
    const sel = vttStore.dungeonSelection;

    // 1. Draw existing selection outline (gold)
    if (sel) {
      const color = 0xd4a84b;
      const x = sel.minCol * gridSize;
      const y = sel.minRow * gridSize;
      const w = (sel.maxCol - sel.minCol + 1) * gridSize;
      const h = (sel.maxRow - sel.minRow + 1) * gridSize;
      hoverG.rect(x, y, w, h).fill({ color, alpha: 0.08 });
      hoverG.setStrokeStyle({ width: 2, color, alpha: 0.8 });
      hoverG.rect(x, y, w, h).stroke();
    }

    // 2. Draw current selection box drag preview (blue)
    if (isSelectingDungeon) {
      const color = 0x60a5fa;
      const minC = Math.min(selectionStartCol, col);
      const maxC = Math.max(selectionStartCol, col);
      const minR = Math.min(selectionStartRow, row);
      const maxR = Math.max(selectionStartRow, row);
      const x = minC * gridSize;
      const y = minR * gridSize;
      const w = (maxC - minC + 1) * gridSize;
      const h = (maxR - minR + 1) * gridSize;
      hoverG.rect(x, y, w, h).fill({ color, alpha: 0.15 });
      hoverG.setStrokeStyle({ width: 2, color, alpha: 0.8 });
      hoverG.rect(x, y, w, h).stroke();
      return;
    }

    // 3. Draw current drag offset preview if dragging tiles (green)
    if (isDraggingDungeon && sel) {
      const dC = col - dragStartCol;
      const dR = row - dragStartRow;
      const color = 0x10b981;
      const x = (sel.minCol + dC) * gridSize;
      const y = (sel.minRow + dR) * gridSize;
      const w = (sel.maxCol - sel.minCol + 1) * gridSize;
      const h = (sel.maxRow - sel.minRow + 1) * gridSize;
      hoverG.rect(x, y, w, h).fill({ color, alpha: 0.18 });
      hoverG.setStrokeStyle({ width: 2, color, alpha: 0.9 });
      hoverG.rect(x, y, w, h).stroke();
      return;
    }

    // 4. Draw mode-specific hover cursor
    if (drawMode === 'move') {
      const color = 0x60a5fa;
      hoverG.rect(col * gridSize, row * gridSize, gridSize, gridSize).fill({ color, alpha: 0.12 });
      hoverG.setStrokeStyle({ width: 1.5, color, alpha: 0.5 });
      hoverG.rect(col * gridSize, row * gridSize, gridSize, gridSize).stroke();
      return;
    }

    if (drawMode === 'rect' && rectStartCol !== -1) {
      const color = isErase ? 0xef4444 : 0x3b82f6;
      const minC = Math.min(rectStartCol, col);
      const maxC = Math.max(rectStartCol, col);
      const minR = Math.min(rectStartRow, row);
      const maxR = Math.max(rectStartRow, row);
      const x = minC * gridSize;
      const y = minR * gridSize;
      const w = (maxC - minC + 1) * gridSize;
      const h = (maxR - minR + 1) * gridSize;
      hoverG.rect(x, y, w, h).fill({ color, alpha: 0.25 });
      hoverG.setStrokeStyle({ width: 2, color, alpha: 0.8 });
      hoverG.rect(x, y, w, h).stroke();
      return;
    }

    // Brush paint hover
    const size = vttStore.dungeonBrushSize || 1;
    const half = Math.floor(size / 2);
    const color = isErase ? 0xef4444 : 0x3b82f6;
    const x = (col - half) * gridSize;
    const y = (row - half) * gridSize;
    const w = size * gridSize;
    const h = size * gridSize;
    hoverG.rect(x, y, w, h).fill({ color, alpha: 0.25 });
    hoverG.setStrokeStyle({ width: 2, color, alpha: 1 });
    hoverG.rect(x, y, w, h).stroke();
  }

  function clearHover(ctx: DungeonPaintCtx) {
    ctx.hoverG?.clear();
    lastHoverCol = -1;
    lastHoverRow = -1;
  }

  return {
    // États d'interaction, lus et écrits par les handlers pointeur
    // du composant (pointerdown / move / up)
    get isPainting() { return isDungeonPainting; },
    set isPainting(v: boolean) { isDungeonPainting = v; },
    get isSelecting() { return isSelectingDungeon; },
    set isSelecting(v: boolean) { isSelectingDungeon = v; },
    get isDragging() { return isDraggingDungeon; },
    set isDragging(v: boolean) { isDraggingDungeon = v; },
    get selectionStartCol() { return selectionStartCol; },
    set selectionStartCol(v: number) { selectionStartCol = v; },
    get selectionStartRow() { return selectionStartRow; },
    set selectionStartRow(v: number) { selectionStartRow = v; },
    get dragStartCol() { return dragStartCol; },
    set dragStartCol(v: number) { dragStartCol = v; },
    get dragStartRow() { return dragStartRow; },
    set dragStartRow(v: number) { dragStartRow = v; },
    get rectStartCol() { return rectStartCol; },
    set rectStartCol(v: number) { rectStartCol = v; },
    get rectStartRow() { return rectStartRow; },
    set rectStartRow(v: number) { rectStartRow = v; },
    // Outils de pose et aperçu hover
    brush,
    rect,
    fill,
    updateHover,
    clearHover,
  };
}

export type DungeonPaint = ReturnType<typeof useDungeonPaint>;
