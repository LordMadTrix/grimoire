// Interactions pointeur de MapCanvas (étape 8 du découpage, la
// dernière) : handlers de la scène PIXI (pointerdown / move / up et
// molette), drag de jetons et de carte, sélection, redimensionnement,
// mesure et chemin de déplacement, plus les écouteurs window qui
// garantissent la fin du drag de jeton même hors du canvas.
// Encapsulé par instance de MapCanvas — la vue joueur en monte deux,
// chacune garde ses états de drag.
//
// Le composant prête, via le fournisseur de contexte, ses layers,
// ses props et ses callbacks. Les états qu'il partage avec le
// template, le clavier et le rendu des jetons (sélection, menus,
// survol, redimensionnement) restent chez lui : le contexte les
// expose en accesseurs. Les états purement pointeur (drag, pan,
// dessin en cours) vivent ici. La peinture donjon reste dans
// useDungeonPaint : ces handlers ne font que la piloter.

import * as PIXI from 'pixi.js';
import { emit } from '@tauri-apps/api/event';
import { emitToPlayerView } from '$lib/api';
import { vttStore, addGmWall, addGmAudioZone, addTerrainZone, pushDungeonUndo } from '$lib/stores/vtt.svelte';
import type { Token, DrawPath, FowShape, TerrainZone } from '$lib/stores/vtt.svelte';
import { SPELL_COLORS } from '$lib/vtt/mapCanvasConst';
import { TERRAIN_COLORS } from '$lib/vtt/rendu/terrain';
import { spawnPing } from '$lib/vtt/rendu/effets';
import type { EffetsCtx } from '$lib/vtt/rendu/effets';
import { playMoveFootstep } from '$lib/vtt/zoneAudio';
import type { DungeonPaint, DungeonPaintCtx } from '$lib/vtt/useDungeonPaint.svelte';

type VttMode = 'select' | 'fog-reveal' | 'fog-hide' | 'fog-rect' | 'measure' | 'ping' | 'pin' | 'spell' | 'zoom-rect' | 'draw' | 'blueprint' | 'audio-zone' | 'terrain' | 'dungeon-paint' | 'calibrate-grid';

// Ce que le composant prête aux handlers : layers PIXI, props et
// callbacks, construits à chaque appel du fournisseur (donc toujours
// courants). Les états partagés avec le reste du composant sont en
// accesseurs : les handlers écrivent dans les variables du
// composant, pas dans une copie figée à l'appel.
export interface InteractionsCtx {
  worldContainer: PIXI.Container;
  backgroundSprite: PIXI.Sprite | null;
  tokenSprites: Map<string, PIXI.Container>;
  movePathG: PIXI.Graphics;
  previewShape: PIXI.Graphics;
  drawLayer: PIXI.Container;
  wallLayer: PIXI.Container;
  tokens: Token[];
  gridEnabled: boolean;
  gridSize: number;
  isGM: boolean;
  drawColor: number;
  drawWidth: number;
  terrainZones: TerrainZone[];
  ZOOM_MIN: number;
  ZOOM_MAX: number;
  onTokenMove: (id: string, x: number, y: number) => void;
  onTokenUpdate: (token: Token) => void;
  onSpellPlace: (x: number, y: number, radius?: number, angle?: number, length?: number) => void;
  onFowUpdate: (shape: FowShape) => void;
  onDrawPath: (path: DrawPath) => void;
  onPinPlace: (x: number, y: number) => void;
  onPlayerTokenDrop: (playerData: any, x: number, y: number) => void;
  emitCamera: () => void;
  emitCameraThrottled: () => void;
  effetsCtx: () => EffetsCtx;
  donjonPaintCtx: () => DungeonPaintCtx;
  dungeonPaint: DungeonPaint;
  get app(): PIXI.Application;
  get vttMode(): VttMode;
  get selectedTokenIds(): Set<string>;
  set selectedTokenIds(value: Set<string>);
  get hoveredTokenId(): string | null;
  set hoveredTokenId(value: string | null);
  get isResizing(): boolean;
  set isResizing(value: boolean);
  get resizingTokenId(): string | null;
  set resizingTokenId(value: string | null);
  get editingTokenId(): string | null;
  set editingTokenId(value: string | null);
  get contextMenuTokenId(): string | null;
  set contextMenuTokenId(value: string | null);
  get contextMenuX(): number;
  set contextMenuX(value: number);
  get contextMenuY(): number;
  set contextMenuY(value: number);
  get condWheelTokenId(): string | null;
  set condWheelTokenId(value: string | null);
}

export function useMapInteractions(fourni: () => InteractionsCtx) {
  // Jeton en cours de glisser-déplacer : posé par onTokenPointerDown,
  // suivi par onPointerMove et les écouteurs window, soldé par
  // onPointerUp ou l'écouteur window pointerup.
  let draggedTokenId: string | null = null;
  let dragOffsets = new Map<string, { dx: number; dy: number }>();
  let movePathStart: { x: number; y: number } | null = null;

  // État du dessin en cours (formes, mesure, sorts, brouillard...)
  let isDrawing = false;
  let drawStartX = 0;
  let drawStartY = 0;

  // État du pan (déplacement de la carte à la souris)
  let isPanning = false;
  let lastPanX = 0;
  let lastPanY = 0;
  let panStartX = 0;
  let panStartY = 0;

  // Dessin libre en cours (outils draw et blueprint)
  let currentFreeDrawG: PIXI.Graphics | null = null;
  let currentFreeDrawPoints: { x: number; y: number }[] = [];
  let isFreeDraw = false;

  function onWheel(e: WheelEvent) {
    const c = fourni();
    const { worldContainer, tokens, isGM, ZOOM_MIN, ZOOM_MAX, vttMode, onTokenUpdate, emitCameraThrottled } = c;
    e.preventDefault();
    if (!worldContainer) return;

    // Alt + hover over token → resize token
    if (e.altKey && c.hoveredTokenId && isGM && vttMode === 'select') {
      const tok = tokens.find(t => t.id === c.hoveredTokenId);
      if (tok) {
        const step = Math.max(5, Math.round(tok.size * 0.1));
        const newSize = Math.max(10, Math.min(400, tok.size + (e.deltaY > 0 ? -step : step)));
        if (newSize !== tok.size) onTokenUpdate({ ...tok, size: newSize });
        return;
      }
    }

    // Shift + molette sur token (survolé ou sélectionné) → pivoter l'orientation du regard (cône FOV) de 15°
    if (e.shiftKey && isGM && vttMode === 'select') {
      const targetId = c.hoveredTokenId || (c.selectedTokenIds.size === 1 ? Array.from(c.selectedTokenIds)[0] : null);
      if (targetId) {
        const tok = tokens.find(t => t.id === targetId);
        if (tok) {
          const curRot = tok.rotation ?? tok.physicalRotation ?? 0;
          const deltaDeg = e.deltaY > 0 ? 15 : -15;
          const newRot = (curRot + deltaDeg + 360) % 360;
          onTokenUpdate({ ...tok, rotation: newRot });
          return;
        }
      }
    }

    const rawDelta = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, worldContainer.scale.x * rawDelta));
    const zoomDelta = newScale / worldContainer.scale.x;

    const globalPos = new PIXI.Point(e.offsetX, e.offsetY);
    const localPos = worldContainer.toLocal(globalPos);

    worldContainer.scale.x = newScale;
    worldContainer.scale.y = newScale;

    worldContainer.x = globalPos.x - localPos.x * worldContainer.scale.x;
    worldContainer.y = globalPos.y - localPos.y * worldContainer.scale.y;

    emitCameraThrottled();
  }

  // Double-clic sur un jeton (ouverture de l'éditeur de jeton)
  let lastTokenClickTime = 0;
  let lastTokenClickId: string | null = null;

  function onTokenPointerDown(e: any, id: string) {
    const c = fourni();
    const { app, tokens, vttMode } = c;
    e.stopPropagation();
    if (e.button === 2) {
      if (e.shiftKey) {
        c.editingTokenId = id;
        return;
      }
      const canvasRect = app?.canvas?.getBoundingClientRect();
      const nativeEv = e.originalEvent as unknown as MouseEvent | undefined;
      c.contextMenuX = nativeEv?.clientX ?? (canvasRect ? canvasRect.left + (e.global?.x || 0) : 400);
      c.contextMenuY = nativeEv?.clientY ?? (canvasRect ? canvasRect.top + (e.global?.y || 0) : 300);
      c.contextMenuTokenId = id;
      c.condWheelTokenId = null;
    } else {
      // Détection Double-clic gauche pour ouvrir l'éditeur de token
      const now = Date.now();
      if (lastTokenClickId === id && now - lastTokenClickTime < 320) {
        c.editingTokenId = id;
        draggedTokenId = null;
        lastTokenClickTime = 0;
        lastTokenClickId = null;
        return;
      }
      lastTokenClickTime = now;
      lastTokenClickId = id;

      // Clic gauche sur un token : si un autre outil était actif, on bascule en mode 'select'
      if (vttMode !== 'select') {
        vttStore.mode = 'select';
      }
      if (e.shiftKey) {
        const newSel = new Set(c.selectedTokenIds);
        if (newSel.has(id)) newSel.delete(id); else newSel.add(id);
        c.selectedTokenIds = newSel;
      } else {
        if (!c.selectedTokenIds.has(id)) c.selectedTokenIds = new Set([id]);
        draggedTokenId = id;
        if (app?.canvas) app.canvas.style.cursor = 'grabbing';
        const mainToken = tokens.find(t => t.id === id);
        if (mainToken) {
          movePathStart = { x: mainToken.x, y: mainToken.y };
          dragOffsets = new Map();
          for (const selId of c.selectedTokenIds) {
            if (selId === id) continue;
            const st = tokens.find(t => t.id === selId);
            if (st) dragOffsets.set(selId, { dx: st.x - mainToken.x, dy: st.y - mainToken.y });
          }
        }
      }
    }
  }

  function onPointerDown(e: PIXI.FederatedPointerEvent) {
    const c = fourni();
    const { worldContainer, drawLayer, wallLayer, gridEnabled, gridSize, vttMode, onPlayerTokenDrop, effetsCtx, donjonPaintCtx, dungeonPaint } = c;
    // Mode Placement Rapide d'un Joueur (depuis Joueurs Express ou Mobile Manager)
    if (vttStore.pendingPlayerPlacement && e.button === 0) {
      const localPos = worldContainer.toLocal(e.global);
      let x = localPos.x;
      let y = localPos.y;
      if (gridEnabled) {
        x = Math.floor(x / gridSize) * gridSize + gridSize / 2;
        y = Math.floor(y / gridSize) * gridSize + gridSize / 2;
      }
      onPlayerTokenDrop(vttStore.pendingPlayerPlacement, x, y);
      spawnPing(effetsCtx(), x, y, 0x22c55e);
      vttStore.pendingPlayerPlacement = null;
      return;
    }

    if (vttMode === 'dungeon-paint') {
      const localPos = worldContainer.toLocal(e.global);
      const col = Math.floor(localPos.x / gridSize);
      const row = Math.floor(localPos.y / gridSize);
      const isErase = e.button === 2;
      const drawMode = vttStore.dungeonDrawMode || 'brush';

      if (drawMode === 'move') {
        const sel = vttStore.dungeonSelection;
        if (sel && col >= sel.minCol && col <= sel.maxCol && row >= sel.minRow && row <= sel.maxRow) {
          dungeonPaint.isDragging = true;
          dungeonPaint.dragStartCol = col;
          dungeonPaint.dragStartRow = row;
        } else {
          dungeonPaint.isSelecting = true;
          dungeonPaint.selectionStartCol = col;
          dungeonPaint.selectionStartRow = row;
          vttStore.dungeonSelection = null;
        }
        dungeonPaint.updateHover(donjonPaintCtx(), col, row, isErase);
        return;
      }

      if (drawMode === 'rect') {
        if (dungeonPaint.rectStartCol === -1) {
          dungeonPaint.rectStartCol = col;
          dungeonPaint.rectStartRow = row;
        } else {
          pushDungeonUndo();
          dungeonPaint.rect(dungeonPaint.rectStartCol, dungeonPaint.rectStartRow, col, row, isErase ? 'void' : vttStore.dungeonBrush);
          dungeonPaint.rectStartCol = -1;
          dungeonPaint.rectStartRow = -1;
        }
        dungeonPaint.updateHover(donjonPaintCtx(), col, row, isErase);
        return;
      }

      if (drawMode === 'fill') {
        pushDungeonUndo();
        dungeonPaint.fill(col, row, isErase ? 'void' : vttStore.dungeonBrush);
        dungeonPaint.updateHover(donjonPaintCtx(), col, row, isErase);
        return;
      }

      // Default brush painting
      dungeonPaint.isPainting = true;
      pushDungeonUndo();
      dungeonPaint.brush(col, row, isErase ? 'void' : vttStore.dungeonBrush);
      dungeonPaint.updateHover(donjonPaintCtx(), col, row, isErase);
      return;
    }

    c.contextMenuTokenId = null;

    if (e.button === 1 || e.button === 2) {
      isPanning = true;
      lastPanX = e.global.x;
      lastPanY = e.global.y;
      panStartX = e.global.x;
      panStartY = e.global.y;
      return;
    }

    // Clic sur zone vide en mode select → désélectionner tout
    if (vttMode === 'select') {
      c.selectedTokenIds = new Set();
      return;
    }

    if (vttMode === 'ping' || vttMode === 'pin') return;

    if (vttMode === 'draw' || vttMode === 'blueprint') {
      const localPos = worldContainer.toLocal(e.global);
      isFreeDraw = true;
      currentFreeDrawPoints = [{ x: localPos.x, y: localPos.y }];
      currentFreeDrawG = new PIXI.Graphics();
      if (vttMode === 'draw') drawLayer.addChild(currentFreeDrawG);
      else wallLayer.addChild(currentFreeDrawG);
      return;
    }

    const localPos = worldContainer.toLocal(e.global);
    isDrawing = true;
    drawStartX = localPos.x;
    drawStartY = localPos.y;
  }

  function zoomToRect(x1: number, y1: number, x2: number, y2: number) {
    const c = fourni();
    const { app, worldContainer, emitCamera } = c;
    const rectX = Math.min(x1, x2);
    const rectY = Math.min(y1, y2);
    const rectW = Math.abs(x2 - x1);
    const rectH = Math.abs(y2 - y1);
    if (rectW < 10 || rectH < 10) return;
    const { width, height } = app.screen;
    const newScale = Math.min(width / rectW, height / rectH) * 0.95;
    worldContainer.scale.set(newScale);
    worldContainer.x = width / 2 - (rectX + rectW / 2) * newScale;
    worldContainer.y = height / 2 - (rectY + rectH / 2) * newScale;
    emitCamera();
  }

  function onPointerMove(e: PIXI.FederatedPointerEvent) {
    const c = fourni();
    const { worldContainer, backgroundSprite, tokenSprites, movePathG, previewShape, tokens, gridSize, drawColor, drawWidth, vttMode, onTokenUpdate, emitCameraThrottled, donjonPaintCtx, dungeonPaint } = c;
    if (c.isResizing && c.resizingTokenId) {
      const tok = tokens.find(t => t.id === c.resizingTokenId);
      if (tok) {
        const localPos = worldContainer.toLocal(e.global);
        const dx = localPos.x - tok.x;
        const dy = localPos.y - tok.y;
        const newSize = Math.max(10, Math.min(400, Math.round(Math.sqrt(dx * dx + dy * dy) * 2)));
        if (newSize !== tok.size) onTokenUpdate({ ...tok, size: newSize });
      }
      return;
    }

    if (vttMode === 'dungeon-paint') {
      const localPos = worldContainer.toLocal(e.global);
      const col = Math.floor(localPos.x / gridSize);
      const row = Math.floor(localPos.y / gridSize);
      const isErase = e.buttons === 2;
      const drawMode = vttStore.dungeonDrawMode || 'brush';

      if (dungeonPaint.isPainting && drawMode === 'brush') {
        dungeonPaint.brush(col, row, isErase ? 'void' : vttStore.dungeonBrush);
      }
      dungeonPaint.updateHover(donjonPaintCtx(), col, row, isErase);
      return;
    }

    if (isPanning) {
      const dx = e.global.x - lastPanX;
      const dy = e.global.y - lastPanY;
      worldContainer.x += dx;
      worldContainer.y += dy;
      lastPanX = e.global.x;
      lastPanY = e.global.y;
      emitCameraThrottled();
      return;
    }

    if (isFreeDraw && currentFreeDrawG && (vttMode === 'draw' || vttMode === 'blueprint')) {
      const localPos = worldContainer.toLocal(e.global);
      currentFreeDrawPoints.push({ x: localPos.x, y: localPos.y });
      currentFreeDrawG.clear();
      const color = vttMode === 'blueprint' ? 0x00ffff : drawColor;
      const width = vttMode === 'blueprint' ? 3 : drawWidth;
      currentFreeDrawG.setStrokeStyle({ width, color, cap: 'round', join: 'round' });
      currentFreeDrawG.moveTo(currentFreeDrawPoints[0].x, currentFreeDrawPoints[0].y);
      for (let i = 1; i < currentFreeDrawPoints.length; i++) {
        currentFreeDrawG.lineTo(currentFreeDrawPoints[i].x, currentFreeDrawPoints[i].y);
      }
      currentFreeDrawG.stroke();
      if (vttMode === 'blueprint') {
        currentFreeDrawG.circle(currentFreeDrawPoints[0].x, currentFreeDrawPoints[0].y, 4).fill(color);
        currentFreeDrawG.circle(localPos.x, localPos.y, 4).fill(color);
      }
      return;
    }

    if (draggedTokenId && worldContainer) {
      const localPos = worldContainer.toLocal(e.global);
      const sprite = tokenSprites.get(draggedTokenId);
      if (sprite) {
        sprite.x = localPos.x;
        sprite.y = localPos.y;
        (sprite as any).__targetX = localPos.x;
        (sprite as any).__targetY = localPos.y;
        for (const [selId, off] of dragOffsets) {
          const sel = tokenSprites.get(selId);
          if (sel) {
            sel.x = localPos.x + off.dx;
            sel.y = localPos.y + off.dy;
            (sel as any).__targetX = sel.x;
            (sel as any).__targetY = sel.y;
          }
        }

  // Chemin de déplacement
        if (movePathStart && movePathG) {
          const dx = localPos.x - movePathStart.x;
          const dy = localPos.y - movePathStart.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const cases = Math.round((dist / gridSize) * 10) / 10;
          movePathG.clear();
          movePathG.setStrokeStyle({ width: 2, color: 0xfbbf24, alpha: 0.85 });
          // Ligne pointillée
          const steps = Math.ceil(dist / 12);
          for (let i = 0; i < steps; i++) {
            const t0 = i / steps;
            const t1 = Math.min(1, (i + 0.55) / steps);
            movePathG.moveTo(movePathStart.x + dx * t0, movePathStart.y + dy * t0);
            movePathG.lineTo(movePathStart.x + dx * t1, movePathStart.y + dy * t1);
          }
          movePathG.stroke();
          movePathG.circle(movePathStart.x, movePathStart.y, 4).fill({ color: 0xfbbf24, alpha: 0.9 });
          if (!movePathG.children[0]) {
            const distText = new PIXI.Text({ text: '', style: { fontFamily: 'sans-serif', fontSize: 13, fontWeight: 'bold', fill: 0xfbbf24, stroke: { color: 0x000000, width: 3 } } });
            distText.anchor.set(0.5);
            movePathG.addChild(distText);
          }
          const distLabel = movePathG.children[0] as PIXI.Text;
          distLabel.text = `${cases} case${cases !== 1 ? 's' : ''}`;
          distLabel.x = movePathStart.x + dx / 2;
          distLabel.y = movePathStart.y + dy / 2 - 14;
        }
      }
    } else if (isDrawing && previewShape && backgroundSprite) {
      const localPos = worldContainer.toLocal(e.global);
      previewShape.clear();

      if (vttMode === 'measure') {
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        const pxDistance = Math.sqrt(dx * dx + dy * dy);
        const gridDistance = Math.round((pxDistance / gridSize) * 1.5 * 10) / 10;

        // API PixiJS v8
        previewShape.setStrokeStyle({ width: 2, color: 0xffaa00, alpha: 1 });
        previewShape.moveTo(drawStartX, drawStartY);
        previewShape.lineTo(localPos.x, localPos.y);
        previewShape.stroke();

        if (!previewShape.children[0]) {
          const t = new PIXI.Text({
            text: '',
            style: {
              fill: 0xffaa00,
              fontSize: 16,
              stroke: { color: 0x000000, width: 3 },
              fontWeight: 'bold',
            },
          });
          t.anchor.set(0.5);
          previewShape.addChild(t);
        }
        const textObj = previewShape.children[0] as PIXI.Text;
        textObj.text = `${gridDistance} m`;
        textObj.x = drawStartX + dx / 2;
        textObj.y = drawStartY + dy / 2 - 15;
        textObj.visible = true;
      } else if (vttMode === 'spell') {
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const cases = Math.round((dist / gridSize) * 10) / 10;
        const col = SPELL_COLORS[vttStore.spellType] ?? 0xe5a853;
        const shape = vttStore.spellShape ?? 'circle';

        if (shape === 'cone') {
          const angle = Math.atan2(dy, dx);
          const halfCone = (vttStore.spellConeAngle ?? Math.PI / 3) / 2;
          const r = Math.max(gridSize / 2, dist);
          previewShape.setStrokeStyle({ width: 2, color: col, alpha: 0.9 });
          previewShape.moveTo(drawStartX, drawStartY);
          previewShape.lineTo(drawStartX + Math.cos(angle - halfCone) * r, drawStartY + Math.sin(angle - halfCone) * r);
          previewShape.arc(drawStartX, drawStartY, r, angle - halfCone, angle + halfCone);
          previewShape.lineTo(drawStartX, drawStartY);
          previewShape.fill({ color: col, alpha: 0.25 });
          previewShape.stroke();
        } else if (shape === 'line') {
          const angle = Math.atan2(dy, dx);
          const len = Math.max(gridSize, dist);
          const w = (vttStore.spellRadius || 60) / 4;
          const cosA = Math.cos(angle); const sinA = Math.sin(angle);
          const perpX = -sinA * w; const perpY = cosA * w;
          previewShape.setStrokeStyle({ width: 2, color: col, alpha: 0.9 });
          previewShape.moveTo(drawStartX + perpX, drawStartY + perpY);
          previewShape.lineTo(drawStartX + cosA * len + perpX, drawStartY + sinA * len + perpY);
          previewShape.lineTo(drawStartX + cosA * len - perpX, drawStartY + sinA * len - perpY);
          previewShape.lineTo(drawStartX - perpX, drawStartY - perpY);
          previewShape.closePath();
          previewShape.fill({ color: col, alpha: 0.25 });
          previewShape.stroke();
        } else if (shape === 'cube') {
          const r = Math.max(gridSize / 2, dist);
          previewShape.setStrokeStyle({ width: 2, color: col, alpha: 0.9 });
          previewShape.rect(drawStartX - r, drawStartY - r, r * 2, r * 2);
          previewShape.fill({ color: col, alpha: 0.25 });
          previewShape.stroke();
        } else {
          const r = Math.max(gridSize / 2, dist);
          previewShape.setStrokeStyle({ width: 2, color: col, alpha: 0.9 });
          previewShape.circle(drawStartX, drawStartY, r);
          previewShape.fill({ color: col, alpha: 0.25 });
          previewShape.stroke();
        }

        if (!previewShape.children[0]) {
          const t = new PIXI.Text({
            text: '',
            style: { fill: 0xffffff, fontSize: 14, stroke: { color: 0x000000, width: 4 }, fontWeight: 'bold' }
          });
          t.anchor.set(0.5);
          previewShape.addChild(t);
        }
        const textObj = previewShape.children[0] as PIXI.Text;
        textObj.text = `✨ ${cases} case${cases > 1 ? 's' : ''} (${Math.round(cases * 1.5)} m)`;
        textObj.x = drawStartX + dx / 2;
        textObj.y = drawStartY + dy / 2 - 16;
        textObj.visible = true;
      } else if (vttMode === 'fog-rect') {
        if (previewShape.children[0]) previewShape.children[0].visible = false;
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        previewShape.setStrokeStyle({ width: 2, color: 0x00aaff, alpha: 0.9 });
        previewShape.rect(drawStartX, drawStartY, dx, dy);
        previewShape.fill({ color: 0x00aaff, alpha: 0.15 });
        previewShape.stroke();
      } else if (vttMode === 'zoom-rect') {
        if (previewShape.children[0]) previewShape.children[0].visible = false;
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        previewShape.setStrokeStyle({ width: 2, color: 0xf59e0b, alpha: 1 });
        previewShape.rect(drawStartX, drawStartY, dx, dy);
        previewShape.fill({ color: 0xf59e0b, alpha: 0.12 });
        previewShape.stroke();
      } else if (vttMode === 'calibrate-grid') {
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        previewShape.setStrokeStyle({ width: 2, color: 0x38bdf8, alpha: 1 });
        previewShape.rect(drawStartX, drawStartY, dx, dy);
        previewShape.fill({ color: 0x38bdf8, alpha: 0.15 });
        for (let i = 1; i < 3; i++) {
          previewShape.moveTo(drawStartX + (dx * i) / 3, drawStartY);
          previewShape.lineTo(drawStartX + (dx * i) / 3, drawStartY + dy);
          previewShape.moveTo(drawStartX, drawStartY + (dy * i) / 3);
          previewShape.lineTo(drawStartX + dx, drawStartY + (dy * i) / 3);
        }
        previewShape.stroke();

        if (!previewShape.children[0]) {
          const t = new PIXI.Text({
            text: '',
            style: { fill: 0x38bdf8, fontSize: 14, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' }
          });
          t.anchor.set(0.5);
          previewShape.addChild(t);
        }
        const textObj = previewShape.children[0] as PIXI.Text;
        textObj.text = `Zone 3x3 : ${Math.abs(Math.round(dx))}x${Math.abs(Math.round(dy))} px`;
        textObj.x = drawStartX + dx / 2;
        textObj.y = drawStartY + dy / 2;
        textObj.visible = true;
      } else if (vttMode === 'terrain') {
        if (previewShape.children[0]) previewShape.children[0].visible = false;
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        const tColor = TERRAIN_COLORS[vttStore.terrainType] ?? 0x7f4f00;
        previewShape.setStrokeStyle({ width: 2, color: tColor, alpha: 0.9 });
        previewShape.rect(drawStartX, drawStartY, dx, dy);
        previewShape.fill({ color: tColor, alpha: 0.22 });
        previewShape.stroke();
      } else {
        if (previewShape.children[0]) previewShape.children[0].visible = false;
        const isReveal = vttMode === 'fog-reveal';
        const dx = localPos.x - drawStartX;
        const dy = localPos.y - drawStartY;
        const radius = Math.sqrt(dx * dx + dy * dy);

        previewShape.setStrokeStyle({ width: 2, color: isReveal ? 0x00ff00 : 0xff0000, alpha: 0.8 });
        previewShape.circle(drawStartX, drawStartY, radius);
        previewShape.fill({ color: isReveal ? 0x00ff00 : 0xff0000, alpha: 0.2 });
        previewShape.stroke();
      }
    }
  }

  function onPointerUp(e: PIXI.FederatedPointerEvent) {
    const c = fourni();
    const { app, worldContainer, backgroundSprite, tokenSprites, movePathG, previewShape, drawLayer, wallLayer, tokens, gridEnabled, gridSize, drawColor, drawWidth, terrainZones, vttMode, onTokenMove, onSpellPlace, onFowUpdate, onDrawPath, emitCamera, donjonPaintCtx, dungeonPaint } = c;
    if (c.isResizing) {
      c.isResizing = false;
      c.resizingTokenId = null;
      return;
    }

    if (vttMode === 'dungeon-paint') {
      const localPos = worldContainer.toLocal(e.global);
      const col = Math.floor(localPos.x / gridSize);
      const row = Math.floor(localPos.y / gridSize);
      const drawMode = vttStore.dungeonDrawMode || 'brush';

      if (drawMode === 'move') {
        if (dungeonPaint.isSelecting) {
          dungeonPaint.isSelecting = false;
          const minCol = Math.min(dungeonPaint.selectionStartCol, col);
          const maxCol = Math.max(dungeonPaint.selectionStartCol, col);
          const minRow = Math.min(dungeonPaint.selectionStartRow, row);
          const maxRow = Math.max(dungeonPaint.selectionStartRow, row);
          
          const hasTiles = vttStore.dungeonTiles.some(t => t.col >= minCol && t.col <= maxCol && t.row >= minRow && t.row <= maxRow);
          if (hasTiles) {
            vttStore.dungeonSelection = { minCol, maxCol, minRow, maxRow };
          } else {
            vttStore.dungeonSelection = null;
          }
        } else if (dungeonPaint.isDragging) {
          dungeonPaint.isDragging = false;
          const dC = col - dungeonPaint.dragStartCol;
          const dR = row - dungeonPaint.dragStartRow;
          const sel = vttStore.dungeonSelection;
          
          if ((dC !== 0 || dR !== 0) && sel) {
            pushDungeonUndo();
            vttStore.dungeonTiles = vttStore.dungeonTiles.map(t => {
              if (t.col >= sel.minCol && t.col <= sel.maxCol && t.row >= sel.minRow && t.row <= sel.maxRow) {
                return { ...t, col: t.col + dC, row: t.row + dR };
              }
              return t;
            });
            vttStore.dungeonSelection = {
              minCol: sel.minCol + dC,
              maxCol: sel.maxCol + dC,
              minRow: sel.minRow + dR,
              maxRow: sel.maxRow + dR
            };
          }
        }
        dungeonPaint.updateHover(donjonPaintCtx(), col, row, e.buttons === 2);
        return;
      }

      if (dungeonPaint.isPainting) {
        dungeonPaint.isPainting = false;
        return;
      }
    }

    if (isPanning) {
      isPanning = false;
      const panDist = Math.hypot(e.global.x - panStartX, e.global.y - panStartY);
      emitCamera();

      // Simple clic droit (sans draguer la caméra, panDist < 6px) :
      // Déplacer les tokens actuellement sélectionnés vers cette destination !
      if (e.button === 2 && panDist < 6 && c.selectedTokenIds.size > 0 && worldContainer) {
        let targetPos = worldContainer.toLocal(e.global);
        if (gridEnabled) {
          targetPos.x = Math.floor(targetPos.x / gridSize) * gridSize + gridSize / 2;
          targetPos.y = Math.floor(targetPos.y / gridSize) * gridSize + gridSize / 2;
        }

        const firstId = [...c.selectedTokenIds][0];
        const firstToken = tokens.find(t => t.id === firstId);
        if (firstToken) {
          const dx = targetPos.x - firstToken.x;
          const dy = targetPos.y - firstToken.y;

          for (const selId of c.selectedTokenIds) {
            const tok = tokens.find(t => t.id === selId);
            if (tok) {
              let nx = tok.x + dx;
              let ny = tok.y + dy;
              if (gridEnabled) {
                nx = Math.floor(nx / gridSize) * gridSize + gridSize / 2;
                ny = Math.floor(ny / gridSize) * gridSize + gridSize / 2;
              }
              const sprite = tokenSprites.get(selId);
              if (sprite) {
                sprite.x = nx;
                sprite.y = ny;
                (sprite as any).__targetX = nx;
                (sprite as any).__targetY = ny;
              }
              onTokenMove(selId, nx, ny);
            }
          }
        }
      }
      return;
    }

    if (isFreeDraw && (vttMode === 'draw' || vttMode === 'blueprint')) {
      isFreeDraw = false;
      if (currentFreeDrawPoints.length >= 2) {
        if (vttMode === 'draw') {
          const path: DrawPath = {
            id: Math.random().toString(36).slice(2),
            points: [...currentFreeDrawPoints],
            color: drawColor,
            width: drawWidth,
          };
          if (currentFreeDrawG) { drawLayer.removeChild(currentFreeDrawG); currentFreeDrawG.destroy(); currentFreeDrawG = null; }
          onDrawPath(path);
        } else {
          // Blueprint Wall
          addGmWall([...currentFreeDrawPoints]);
          if (currentFreeDrawG) { wallLayer.removeChild(currentFreeDrawG); currentFreeDrawG.destroy(); currentFreeDrawG = null; }
        }
      } else {
        if (currentFreeDrawG) {
          if (vttMode === 'draw') drawLayer.removeChild(currentFreeDrawG);
          else wallLayer.removeChild(currentFreeDrawG);
          currentFreeDrawG.destroy(); currentFreeDrawG = null;
        }
      }
      currentFreeDrawPoints = [];
      return;
    }

    if (draggedTokenId && worldContainer) {
      let localPos = worldContainer.toLocal(e.global);
      if (gridEnabled && vttStore.snapToGrid) {
        localPos.x = Math.floor(localPos.x / gridSize) * gridSize + gridSize / 2;
        localPos.y = Math.floor(localPos.y / gridSize) * gridSize + gridSize / 2;
      }
      const sprite = tokenSprites.get(draggedTokenId);
      if (sprite) {
        sprite.x = localPos.x;
        sprite.y = localPos.y;
        (sprite as any).__targetX = localPos.x;
        (sprite as any).__targetY = localPos.y;
      }
      onTokenMove(draggedTokenId, localPos.x, localPos.y);
      playMoveFootstep(terrainZones, localPos.x, localPos.y);
      // Finaliser le déplacement groupé
      for (const [selId, off] of dragOffsets) {
        let sx = localPos.x + off.dx;
        let sy = localPos.y + off.dy;
        if (gridEnabled && vttStore.snapToGrid) {
          sx = Math.floor(sx / gridSize) * gridSize + gridSize / 2;
          sy = Math.floor(sy / gridSize) * gridSize + gridSize / 2;
        }
        const selSprite = tokenSprites.get(selId);
        if (selSprite) {
          selSprite.x = sx;
          selSprite.y = sy;
          (selSprite as any).__targetX = sx;
          (selSprite as any).__targetY = sy;
        }
        onTokenMove(selId, sx, sy);
        playMoveFootstep(terrainZones, sx, sy);
      }
      dragOffsets = new Map();
      draggedTokenId = null;
      movePathStart = null;
      if (movePathG) movePathG.clear();
      if (app?.canvas) app.canvas.style.cursor = 'default';
    } else if (isDrawing && backgroundSprite) {
      isDrawing = false;
      const localPos = worldContainer.toLocal(e.global);
      const dx = localPos.x - drawStartX;
      const dy = localPos.y - drawStartY;

      if (vttMode === 'measure') {
        const pxDistance = Math.sqrt(dx * dx + dy * dy);
        previewShape.clear();
        if (pxDistance > 8) {
          const gridDistance = Math.round((pxDistance / gridSize) * 1.5 * 10) / 10;
          const cases = Math.round((pxDistance / gridSize) * 10) / 10;
          previewShape.setStrokeStyle({ width: 3, color: 0xffaa00, alpha: 0.95 });
          previewShape.moveTo(drawStartX, drawStartY);
          previewShape.lineTo(localPos.x, localPos.y);
          previewShape.stroke();
          previewShape.circle(drawStartX, drawStartY, 4).fill(0xffaa00);
          previewShape.circle(localPos.x, localPos.y, 4).fill(0xffaa00);
          if (!previewShape.children[0]) {
            const t = new PIXI.Text({
              text: '',
              style: { fill: 0xffaa00, fontSize: 14, stroke: { color: 0x000000, width: 4 }, fontWeight: 'bold' }
            });
            t.anchor.set(0.5);
            previewShape.addChild(t);
          }
          const textObj = previewShape.children[0] as PIXI.Text;
          textObj.text = `📏 ${gridDistance} m (${cases} case${cases > 1 ? 's' : ''})`;
          textObj.x = drawStartX + dx / 2;
          textObj.y = drawStartY + dy / 2 - 16;
          textObj.visible = true;
        }
        return;
      }

      previewShape.clear();

      if (vttMode === 'spell') {
        const dist = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx);
        if (dist > 15) {
          onSpellPlace(drawStartX, drawStartY, dist, angle, dist);
        } else {
          onSpellPlace(drawStartX, drawStartY);
        }
        return;
      }

      if (vttMode === 'zoom-rect') {
        zoomToRect(drawStartX, drawStartY, localPos.x, localPos.y);
        return;
      }
      if (vttMode === 'calibrate-grid') {
        const width = Math.abs(dx);
        const height = Math.abs(dy);
        if (width > 20 && height > 20) {
          const newSize = Math.max(10, Math.min(200, Math.round(width / 3)));
          vttStore.gridSize = newSize;
          vttStore.showGrid = true;
          vttStore.mode = 'select';
          emitToPlayerView('toggle_player_grid', { show: true, size: newSize });
          alert(`📐 Grille calibrée avec succès : ${newSize} px par case (zone 3x3 = ${Math.round(width)}px) !`);
        } else {
          vttStore.mode = 'select';
        }
        return;
      }
      if (vttMode === 'audio-zone') {
        const radius = Math.sqrt(dx*dx + dy*dy);
        if (radius > 10) {
          // Utiliser la musique actuelle comme source par défaut ou demander ?
          // Pour l'instant on utilise une source placeholder ou la piste 1
          addGmAudioZone(drawStartX, drawStartY, radius, vttStore.audioSrc || '');
        }
        return;
      }

      if (vttMode === 'fog-rect') {
        if (Math.abs(dx) > 5 && Math.abs(dy) > 5) {
          onFowUpdate({ type: 'rect', op: 'reveal', x: drawStartX, y: drawStartY, width: dx, height: dy });
        }
        return;
      }

      if (vttMode === 'terrain') {
        if (Math.abs(dx) > 10 && Math.abs(dy) > 10) {
          addTerrainZone({
            id: Math.random().toString(36).slice(2),
            x: dx > 0 ? drawStartX : drawStartX + dx,
            y: dy > 0 ? drawStartY : drawStartY + dy,
            w: Math.abs(dx),
            h: Math.abs(dy),
            type: vttStore.terrainType,
          });
        }
        return;
      }

      const radius = Math.sqrt(dx * dx + dy * dy);
      if (radius > 5) {
        onFowUpdate({
          type: 'circle',
          op: vttMode === 'fog-reveal' ? 'reveal' : 'hide',
          x: drawStartX,
          y: drawStartY,
          radius,
        });
      }
    }
  }

  function onPointerDownForPing(e: PIXI.FederatedPointerEvent) {
    const c = fourni();
    const { worldContainer, gridEnabled, gridSize, vttMode, onPinPlace, onPlayerTokenDrop, effetsCtx } = c;
    if (e.button !== 0) return;
    if (vttStore.pendingPlayerPlacement) {
      const localPos = worldContainer.toLocal(e.global);
      let x = localPos.x;
      let y = localPos.y;
      if (gridEnabled) {
        x = Math.floor(x / gridSize) * gridSize + gridSize / 2;
        y = Math.floor(y / gridSize) * gridSize + gridSize / 2;
      }
      onPlayerTokenDrop(vttStore.pendingPlayerPlacement, x, y);
      spawnPing(effetsCtx(), x, y, 0x22c55e);
      vttStore.pendingPlayerPlacement = null;
      return;
    }
    if (vttMode === 'ping') {
      const localPos = worldContainer.toLocal(e.global);
      spawnPing(effetsCtx(), localPos.x, localPos.y);
      emit('player_ping', { x: localPos.x, y: localPos.y }).catch(() => {});
    } else if (vttMode === 'pin') {
      const localPos = worldContainer.toLocal(e.global);
      onPinPlace(localPos.x, localPos.y);
    }
  }

  function onWindowPointerMove(ev: PointerEvent) {
    const c = fourni();
    const { app, worldContainer, tokenSprites } = c;
    if (!draggedTokenId || !worldContainer || !app?.canvas) return;
    const rect = app.canvas.getBoundingClientRect();
    const clientX = ev.clientX - rect.left;
    const clientY = ev.clientY - rect.top;
    const localPos = worldContainer.toLocal({ x: clientX, y: clientY });
    const sprite = tokenSprites.get(draggedTokenId);
    if (sprite) {
      sprite.x = localPos.x;
      sprite.y = localPos.y;
      (sprite as any).__targetX = localPos.x;
      (sprite as any).__targetY = localPos.y;
      for (const [selId, off] of dragOffsets) {
        const sel = tokenSprites.get(selId);
        if (sel) {
          sel.x = localPos.x + off.dx;
          sel.y = localPos.y + off.dy;
          (sel as any).__targetX = sel.x;
          (sel as any).__targetY = sel.y;
        }
      }
    }
  }

  function onWindowPointerUp(ev: PointerEvent) {
    const c = fourni();
    const { app, worldContainer, tokenSprites, movePathG, gridEnabled, gridSize, terrainZones, onTokenMove } = c;
    if (!draggedTokenId || !worldContainer || !app?.canvas) return;
    const rect = app.canvas.getBoundingClientRect();
    const clientX = ev.clientX - rect.left;
    const clientY = ev.clientY - rect.top;
    let localPos = worldContainer.toLocal({ x: clientX, y: clientY });
    if (gridEnabled && vttStore.snapToGrid) {
      localPos.x = Math.floor(localPos.x / gridSize) * gridSize + gridSize / 2;
      localPos.y = Math.floor(localPos.y / gridSize) * gridSize + gridSize / 2;
    }
    const sprite = tokenSprites.get(draggedTokenId);
    if (sprite) {
      sprite.x = localPos.x;
      sprite.y = localPos.y;
      (sprite as any).__targetX = localPos.x;
      (sprite as any).__targetY = localPos.y;
    }
    onTokenMove(draggedTokenId, localPos.x, localPos.y);
    for (const [selId, off] of dragOffsets) {
      let sx = localPos.x + off.dx;
      let sy = localPos.y + off.dy;
      if (gridEnabled && vttStore.snapToGrid) {
        sx = Math.floor(sx / gridSize) * gridSize + gridSize / 2;
        sy = Math.floor(sy / gridSize) * gridSize + gridSize / 2;
      }
      const selSprite = tokenSprites.get(selId);
      if (selSprite) {
        selSprite.x = sx;
        selSprite.y = sy;
        (selSprite as any).__targetX = sx;
        (selSprite as any).__targetY = sy;
      }
      onTokenMove(selId, sx, sy);
      playMoveFootstep(terrainZones, sx, sy);
    }
    dragOffsets = new Map();
    draggedTokenId = null;
    movePathStart = null;
    if (movePathG) movePathG.clear();
    if (app?.canvas) app.canvas.style.cursor = 'default';
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onWheel,
    onTokenPointerDown,
    onPointerDownForPing,
    onWindowPointerMove,
    onWindowPointerUp,
    // État de drag, lu par le composant pour le rendu des jetons
    // (tokensCtx) et la boucle de rendu (boucleCtx), qui le
    // reçoivent par valeur à chaque appel de leur fournisseur.
    get draggedTokenId() { return draggedTokenId; },
    get dragOffsets() { return dragOffsets; },
  };
}

export type MapInteractions = ReturnType<typeof useMapInteractions>;
