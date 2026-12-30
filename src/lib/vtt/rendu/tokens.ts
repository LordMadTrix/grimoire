// Rendu des jetons, sorti de MapCanvas.svelte (étape 6 du découpage) :
// synchronise les conteneurs PIXI des tokens avec la liste courante —
// création des sprites, chargement des textures (data URL, assets,
// fichiers du coffre), cercle et masque, nom, barre de vie, anneaux
// (sélection, concentration, spotlight, marqueur physique, vision),
// badges d'état et de pilote auto, et position cible des pions.
// La fonction reçoit le contexte du composant en premier paramètre :
// aucun import retour vers le composant.
//
// ⚠️ État caché sur les conteneurs : renderTokens pose __targetX et
// __targetY sur chaque conteneur de token (sa position cible), et le
// ticker (lib/vtt/boucleRendu.ts, étape 7 du découpage) les lit pour
// faire glisser les pions en douceur (lerp). Ces propriétés vivent
// sur les objets PIXI, pas dans le contexte ci-dessous : ne pas les
// renommer ni les déplacer sans toucher au ticker.

import * as PIXI from 'pixi.js';
import type { Token } from '$lib/stores/vtt.svelte';
import { vttStore } from '$lib/stores/vtt.svelte';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { readFileBase64, readFile } from '$lib/api';
import { renderCircularPortrait } from '$lib/vtt/rendu/portraits';
import { CONDITION_EMOJIS } from '$lib/vtt/mapCanvasConst';

type VttMode = 'select' | 'fog-reveal' | 'fog-hide' | 'fog-rect' | 'measure' | 'ping' | 'pin' | 'spell' | 'zoom-rect' | 'draw' | 'blueprint' | 'audio-zone' | 'terrain' | 'dungeon-paint' | 'calibrate-grid';

// Ce que le composant prête au rendu des jetons.
// — Layers et caches : des références partagées, mutées en place
//   (sprites ajoutés/retirés, chargements en cours), jamais réassignées,
//   pour que le composant et ce module voient toujours les mêmes
//   instances.
// — Props et états lus au moment de l'appel : le contexte est construit
//   par le composant juste avant chaque appel, il reflète donc les
//   valeurs courantes.
// — Accesseurs (get/set) : les états que les gestionnaires d'événements
//   attachés aux conteneurs (menu contextuel, survol, poignée de
//   redimensionnement) continuent à lire et écrire pendant toute la vie
//   des sprites. Ils doivent atteindre les variables du composant, pas
//   une copie figée à l'appel — d'où les accesseurs plutôt que des
//   champs simples.
export interface TokensCtx {
  tokenLayer: PIXI.Container | undefined;
  worldContainer: PIXI.Container | undefined;
  tokenSprites: Map<string, PIXI.Container>;
  loadingTextures: Set<string>;
  tokens: Token[];
  isGM: boolean;
  vaultPath: string;
  gridSize: number;
  spotlightTokenId: string | null;
  selectedTokenIds: Set<string>;
  dragOffsets: Map<string, { dx: number; dy: number }>;
  draggedTokenId: string | null;
  onTokenPointerDown: (e: any, id: string) => void;
  cleanSvgDataUrl: (dataUrl: string) => string;
  get app(): PIXI.Application | undefined;
  get vttMode(): VttMode;
  get hoveredTokenId(): string | null;
  set hoveredTokenId(value: string | null);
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
  get isResizing(): boolean;
  set isResizing(value: boolean);
  get resizingTokenId(): string | null;
  set resizingTokenId(value: string | null);
}

let portraitRequestSerial=0;

function releasePortrait(container: PIXI.Container) {
  const sprite=(container as any).__tokenSprite as PIXI.Sprite | undefined;
  const old=(container as any).__ownedPortrait as PIXI.Texture | undefined;
  if(sprite){sprite.visible=false;sprite.texture=PIXI.Texture.EMPTY;}
  if(old){old.destroy(true);delete (container as any).__ownedPortrait;}
}

export function renderTokens(ctx: TokensCtx) {
  const {
    tokenLayer, worldContainer, tokenSprites, loadingTextures,
    tokens, isGM, vaultPath, gridSize, spotlightTokenId,
    selectedTokenIds, dragOffsets, draggedTokenId,
    onTokenPointerDown, cleanSvgDataUrl,
  } = ctx;
  if (!tokenLayer || !worldContainer) return;

  // Supprimer les sprites de tokens disparus
  for (const [id, sprite] of tokenSprites) {
    if (!tokens.find(t => t.id === id)) {
      tokenLayer.removeChild(sprite);
      releasePortrait(sprite);
      sprite.destroy({ children: true });
      tokenSprites.delete(id);
    }
  }

  tokens.forEach(token => {
    let container = tokenSprites.get(token.id);
    let circleG: PIXI.Graphics;
    let textT: PIXI.Text;
    let hpBar: PIXI.Graphics;

    if (!container) {
      container = new PIXI.Container();

      circleG = new PIXI.Graphics();
      circleG.eventMode = 'none';
      container.addChild(circleG);
      (container as any).__circleG = circleG;

      // Sprite pour l'image (optionnel)
      const tokenSprite = new PIXI.Sprite();
      tokenSprite.anchor.set(0.5);
      tokenSprite.visible = false;
      tokenSprite.eventMode = 'none';
      container.addChild(tokenSprite);
      (container as any).__tokenSprite = tokenSprite;

      textT = new PIXI.Text({
        text: '',
        style: {
          fontFamily: 'sans-serif',
          fontSize: 14,
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 3 },
        },
      });
      textT.anchor.set(0.5, 1);
      textT.eventMode = 'none';
      container.addChild(textT);
      (container as any).__textT = textT;

      hpBar = new PIXI.Graphics();
      hpBar.eventMode = 'none';
      container.addChild(hpBar);
      (container as any).__hpBar = hpBar;

      if (isGM) {
        container.eventMode = 'static';
        container.cursor = 'grab';
        container.on('pointerdown', (e) => onTokenPointerDown(e, token.id));
        container.on('rightclick', (e) => {
          e.stopPropagation();
          if (e.shiftKey) {
            ctx.editingTokenId = token.id;
          } else {
            const canvasRect = ctx.app?.canvas?.getBoundingClientRect();
            const nativeEv = e.originalEvent as unknown as MouseEvent | undefined;
            ctx.contextMenuX = nativeEv?.clientX ?? (canvasRect ? canvasRect.left + e.global.x : 400);
            ctx.contextMenuY = nativeEv?.clientY ?? (canvasRect ? canvasRect.top + e.global.y : 300);
            ctx.contextMenuTokenId = token.id;
            ctx.condWheelTokenId = null;
          }
        });
        container.on('pointerenter', () => {
          ctx.hoveredTokenId = token.id;
          if (ctx.vttMode === 'select') {
            const rh = (container as any).__resizeHandle as PIXI.Graphics | undefined;
            if (rh) rh.visible = true;
          }
        });
        container.on('pointerleave', () => {
          if (ctx.hoveredTokenId === token.id) ctx.hoveredTokenId = null;
          if (!selectedTokenIds.has(token.id)) {
            const rh = (container as any).__resizeHandle as PIXI.Graphics | undefined;
            if (rh) rh.visible = false;
          }
        });
      }
      tokenLayer.addChild(container);
      tokenSprites.set(token.id, container);
    } else {
      circleG = (container as any).__circleG || (container.children[0] as PIXI.Graphics);
      textT = (container as any).__textT || (container.children[2] as PIXI.Text);
      hpBar = (container as any).__hpBar || (container.children[3] as PIXI.Graphics);
    }

    const r = token.size / 2;
    container.hitArea = new PIXI.Circle(0, 0, Math.max(r, 22));
    const tokenSprite = (container as any).__tokenSprite as PIXI.Sprite;

    // Cercle — API PixiJS v8
    circleG.clear();

    // Aura (dessinée en premier = sous le token)
    if (token.auraRadius && token.auraRadius > 0) {
      const ac = token.auraColor ?? 0x3b82f6;
      circleG.circle(0, 0, r + token.auraRadius).fill({ color: ac, alpha: 0.14 });
      circleG.setStrokeStyle({ width: 2, color: ac, alpha: 0.45 });
      circleG.circle(0, 0, r + token.auraRadius).stroke();
    }

    const color = token.isEnemy ? 0xef4444 : (token.color || 0x3b82f6);
    
    // Toujours centrer le sprite s'il existe
    if (tokenSprite && tokenSprite.anchor) {
      tokenSprite.position.set(0, 0);
      tokenSprite.anchor.set(0.5);
    }

    if (token.imageUrl && tokenSprite) {
      const isDataUrl = token.imageUrl.startsWith('data:');
      const isBuiltin = token.imageUrl.startsWith('/');
      const isHttp = token.imageUrl.startsWith('http://') || token.imageUrl.startsWith('https://');
      const vPath = vaultPath || getVaultPath();
      
      // Pions personnalisés issus de l'Éditeur de Tokens (flag isShaped ou dossier tokens/ avec PNG détouré)
      const isCustomToken = !token.playerId && (
        Boolean((token as any).isShaped) 
        || Boolean((token as any).customShape) 
        || (token.imageUrl && !token.imageUrl.startsWith('data:') && (token.imageUrl.startsWith('tokens/') || token.imageUrl.includes('tokens/')))
      );

      // La source exacte et le style déterminent la révision du portrait.
      // L'ancienne clé utilisait seulement l'id du pion pour les data URLs.
      const sourceKey = isDataUrl || isBuiltin || isHttp ? token.imageUrl : (vPath ? vPath + '/' + token.imageUrl : token.imageUrl);
      const styleKey = (isCustomToken?'custom':'circle') + '|' + Boolean(token.playerId) + '|' + color + '|' + token.name;
      const meta=container as any;
      if(meta.__portraitSource!==sourceKey || meta.__portraitStyle!==styleKey){
        releasePortrait(container);
        meta.__portraitSource=sourceKey;meta.__portraitStyle=styleKey;
        meta.__portraitKey='portrait-'+token.id+'-'+ ++portraitRequestSerial;
      }
      const cacheKey:string=meta.__portraitKey;
      meta.__portraitSize=token.size;

      if (tokenSprite.texture?.label === cacheKey && tokenSprite.texture.width > 0) {
        // Texture déjà en cache — appliquer taille et rendre visible
        tokenSprite.visible = true;
        tokenSprite.width = token.size;
        tokenSprite.height = token.size;
      } else if (!loadingTextures.has(cacheKey)) {
        tokenSprite.visible = false;
        loadingTextures.add(cacheKey);

        const stillCurrent=()=>!container!.destroyed && tokenSprites.get(token.id)===container && meta.__portraitKey===cacheKey;
        const loadingFailed=()=>{
          loadingTextures.delete(cacheKey);
          if(stillCurrent())tokenSprite.visible=false;
        };
        const prepareAndApplyTexture = (imgElement: HTMLImageElement) => {
          // Un chargement lent ne peut pas écraser un portrait plus récent,
          // ni réapparaître après suppression ou changement de scène.
          if (stillCurrent()) {
            const texSource: HTMLImageElement | HTMLCanvasElement = isCustomToken
              ? imgElement
              : renderCircularPortrait(imgElement, Boolean(token.playerId), color, token.name);

            const tex = PIXI.Texture.from(texSource);
            if (tex.source && typeof (tex.source as any).update === 'function') {
              (tex.source as any).update();
            }
            tex.label = cacheKey;
            releasePortrait(container!);
            meta.__ownedPortrait=tex;
            tokenSprite.texture = tex;
            const sizeNow=meta.__portraitSize ?? token.size;
            tokenSprite.width = sizeNow;
            tokenSprite.height = sizeNow;
            tokenSprite.visible = true;
          }
          loadingTextures.delete(cacheKey);
        };

        if (isDataUrl) {
          // Data URL directe (pions personnalisés créés dans l'Éditeur de Tokens ou avatars joueurs)
          const cleanUrl = cleanSvgDataUrl(token.imageUrl);
          const img = new Image();
          img.onload = () => prepareAndApplyTexture(img);
          img.onerror = (e) => {
            console.error('Token dataURL load error:', e);
            loadingFailed();
          };
          img.src = cleanUrl;
        } else if (isBuiltin || isHttp) {
          // Chargement direct pour les assets built-in (/tokens/...) ou HTTP
          const img = new Image();
          if (isHttp) img.crossOrigin = 'anonymous';
          img.onload = () => prepareAndApplyTexture(img);
          img.onerror = () => {
            loadingFailed();
          };
          img.src = token.imageUrl;
        } else if (vPath) {
          // Fichier local dans le coffre de campagne
          const ext = token.imageUrl.split('.').pop()?.toLowerCase() ?? 'png';

          readFileBase64(sourceKey, vPath).then(b64 => {
            if (!b64) throw new Error('Empty base64 content');
            let mime = (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : `image/${ext}`;
            if (b64.startsWith('/9j/')) mime = 'image/jpeg';
            else if (b64.startsWith('iVBORw')) mime = 'image/png';
            else if (b64.startsWith('R0lGOD')) mime = 'image/gif';
            else if (b64.startsWith('UklGR')) mime = 'image/webp';

            const img = new Image();
            img.onload = () => prepareAndApplyTexture(img);
            img.onerror = () => {
              loadingFailed();
            };
            img.src = `data:${mime};base64,${b64}`;
          }).catch(err => {
            if (token.imageUrl && token.imageUrl.startsWith('tokens/')) {
              const jsonRelPath = token.imageUrl.replace(/\.[^.]+$/, '.json');
              readFile(vPath, jsonRelPath).then((raw: string) => {
                const desc = JSON.parse(raw);
                const fallbackDataUrl = desc?.design?.imageUrl;
                if (fallbackDataUrl && container && tokenSprite) {
                  const img = new Image();
                  img.onload = () => prepareAndApplyTexture(img);
                  img.onerror = () => {
                    loadingFailed();
                  };
                  img.src = fallbackDataUrl;
                  return;
                }
                loadingFailed();
              }).catch(loadingFailed);
            } else {
              console.error('Token image load error:', sourceKey, err);
              loadingFailed();
            }
          });
        } else {loadingFailed();}
      }
      
      // Masque circulaire PixiJS systématique pour garantir qu'aucun carré noir ne subsiste
      let maskG = (container as any).__maskG as PIXI.Graphics | undefined;
      if (!maskG) {
        maskG = new PIXI.Graphics();
        container.addChild(maskG);
        (container as any).__maskG = maskG;
      }
      maskG.clear();
      if (!isCustomToken) {
        maskG.circle(0, 0, r).fill(0xffffff);
        tokenSprite.mask = maskG;
      } else {
        tokenSprite.mask = null;
      }

      circleG.clear();
      // Aura sous le token
      if (token.auraRadius && token.auraRadius > 0) {
        const ac = token.auraColor ?? 0x3b82f6;
        circleG.circle(0, 0, r + token.auraRadius).fill({ color: ac, alpha: 0.14 });
        circleG.setStrokeStyle({ width: 2, color: ac, alpha: 0.45 });
        circleG.circle(0, 0, r + token.auraRadius).stroke();
      }

      // Si l'image n'est pas encore prête, dessiner un cercle placeholder
      if (!tokenSprite.visible) {
        circleG.circle(0, 0, r).fill({ color: 0x222222, alpha: 0.8 });
        circleG.setStrokeStyle({ width: 3, color: color, alpha: 1 });
        circleG.circle(0, 0, r).stroke();
      }
    } else {
      // Mode Couleur unie : invalider aussi un éventuel chargement en cours.
      const meta=container as any;
      if(meta.__portraitSource!==undefined){meta.__portraitSource=undefined;meta.__portraitStyle=undefined;meta.__portraitKey=undefined;releasePortrait(container);}
      tokenSprite.visible = false;
      circleG.setStrokeStyle({ width: 3, color: 0xffffff, alpha: 1 });
      circleG.circle(0, 0, r).fill(color).stroke();
    }

    // Texte (nom du pion)
    textT.visible = vttStore.showTokenNames;
    textT.text = token.name || 'Inconnu';
    textT.y = -r - 10;

    // Barre de vie — proportionnelle au token
    hpBar.clear();
    hpBar.visible = vttStore.showTokenHpBars;
    if (vttStore.showTokenHpBars && token.maxHp && token.maxHp > 0) {
      const hp = token.hp ?? token.maxHp;
      const pct = Math.max(0, Math.min(1, hp / token.maxHp));
      const barW = Math.max(30, token.size * 0.85);
      const barH = Math.max(5, token.size * 0.1);
      hpBar.rect(-barW / 2, r + 4, barW, barH);
      hpBar.fill({ color: 0x000000, alpha: 0.8 });
      hpBar.rect(-barW / 2 + 1, r + 5, (barW - 2) * pct, barH - 2);
      hpBar.fill(pct > 0.5 ? 0x22c55e : pct > 0.2 ? 0xeab308 : 0xef4444);
    }

    // Indicateur visuel "caché aux joueurs" — cercle pointillé côté GM
    if (isGM) {
      container.alpha = token.visible === false ? 0.45 : 1;
    }

    // Anneau de sélection (multi-select)
    if (isGM && selectedTokenIds.has(token.id)) {
      let selRing = (container as any).__selRing as PIXI.Graphics | undefined;
      if (!selRing) {
        selRing = new PIXI.Graphics();
        container.addChild(selRing);
        (container as any).__selRing = selRing;
      }
      selRing.clear();
      selRing.setStrokeStyle({ width: 2, color: 0x6366f1, alpha: 0.9 });
      selRing.circle(0, 0, r + 5).stroke();
    } else {
      const selRing = (container as any).__selRing as PIXI.Graphics | undefined;
      if (selRing) { container.removeChild(selRing); selRing.destroy(); delete (container as any).__selRing; }
    }

    // Poignée de redimensionnement (tout token sélectionné ou survolé, mode select)
    if (isGM) {
      let rh = (container as any).__resizeHandle as PIXI.Graphics | undefined;
      if (!rh) {
        rh = new PIXI.Graphics();
        rh.eventMode = 'static';
        rh.cursor = 'nwse-resize';
        rh.on('pointerdown', (ev: PIXI.FederatedPointerEvent) => {
          ev.stopPropagation();
          ctx.isResizing = true;
          ctx.resizingTokenId = token.id;
        });
        container.addChild(rh);
        (container as any).__resizeHandle = rh;
      }
      const hp = r * 0.707 + 4;
      rh.clear();
      rh.circle(hp, hp, 6).fill(0xffffff);
      rh.setStrokeStyle({ width: 2, color: 0x6366f1, alpha: 1 });
      rh.circle(hp, hp, 6).stroke();
      // Visible si sélectionné, ou si survolé en mode select
      rh.visible = ctx.vttMode === 'select' && (selectedTokenIds.has(token.id) || ctx.hoveredTokenId === token.id);
    } else {
      const rh = (container as any).__resizeHandle as PIXI.Graphics | undefined;
      if (rh) rh.visible = false;
    }

    // Anneau de concentration
    let concRing = (container as any).__concRing as PIXI.Graphics | undefined;
    if (token.concentrating) {
      if (!concRing) {
        concRing = new PIXI.Graphics();
        container.addChild(concRing);
        (container as any).__concRing = concRing;
      }
      concRing.clear();
      concRing.setStrokeStyle({ width: 3, color: 0xa855f7, alpha: 0.9 });
      concRing.circle(0, 0, r + 9).stroke();
      concRing.setStrokeStyle({ width: 1, color: 0xa855f7, alpha: 0.4 });
      concRing.circle(0, 0, r + 14).stroke();
    } else if (concRing) {
      container.removeChild(concRing); concRing.destroy(); delete (container as any).__concRing;
    }

    // Spotlight halo (doré pulsant — visible côté joueur et GM)
    let spotRing = (container as any).__spotRing as PIXI.Graphics | undefined;
    if (spotlightTokenId === token.id) {
      if (!spotRing) {
        spotRing = new PIXI.Graphics();
        container.addChildAt(spotRing, 0); // sous tout le reste
        (container as any).__spotRing = spotRing;
      }
      spotRing.clear();
      spotRing.setStrokeStyle({ width: 6, color: 0xe5a853, alpha: 0.85 });
      spotRing.circle(0, 0, r + 16).stroke();
      spotRing.setStrokeStyle({ width: 2, color: 0xfde68a, alpha: 0.4 });
      spotRing.circle(0, 0, r + 26).stroke();
      spotRing.circle(0, 0, r + 16).fill({ color: 0xe5a853, alpha: 0.06 });
    } else if (spotRing) {
      container.removeChild(spotRing); spotRing.destroy(); delete (container as any).__spotRing;
    }

    // Halo Lumineux sous le socle pour les Figurines Physiques Réelles (ArUco)
    let physRing = (container as any).__physRing as PIXI.Graphics | undefined;
    if (token.physicalMarkerId != null) {
      if (!physRing) {
        physRing = new PIXI.Graphics();
        container.addChildAt(physRing, 0); // sous le token
        (container as any).__physRing = physRing;
      }
      physRing.clear();

      // Calcul de couleur selon la santé
      let ringCol = 0x10b981; // Émeraude si en pleine forme
      let ringAlpha = 0.8;
      if (token.maxHp && token.hp !== undefined) {
        const hpPct = token.hp / token.maxHp;
        if (hpPct <= 0.25) {
          ringCol = 0xef4444; // Rouge critique
          ringAlpha = 0.95;
        } else if (hpPct <= 0.5) {
          ringCol = 0xf59e0b; // Ambre blessé
          ringAlpha = 0.85;
        }
      }

      // Anneau projeté sous le socle
      physRing.setStrokeStyle({ width: 4, color: ringCol, alpha: ringAlpha });
      physRing.circle(0, 0, r + 6).stroke();
      physRing.setStrokeStyle({ width: 1.5, color: ringCol, alpha: 0.35 });
      physRing.circle(0, 0, r + 12).stroke();
      physRing.circle(0, 0, r + 6).fill({ color: ringCol, alpha: 0.12 });

      // Flèche / Pointe d'orientation physique (360°)
      if (token.physicalRotation !== undefined) {
        const rotRad = ((token.physicalRotation - 90) * Math.PI) / 180;
        const arrowDist = r + 8;
        const arrowLen = 14;
        const tipX = Math.cos(rotRad) * (arrowDist + arrowLen);
        const tipY = Math.sin(rotRad) * (arrowDist + arrowLen);
        const leftX = Math.cos(rotRad + 0.35) * arrowDist;
        const leftY = Math.sin(rotRad + 0.35) * arrowDist;
        const rightX = Math.cos(rotRad - 0.35) * arrowDist;
        const rightY = Math.sin(rotRad - 0.35) * arrowDist;

        physRing.poly([tipX, tipY, leftX, leftY, rightX, rightY]).fill({ color: ringCol, alpha: 0.95 });
      }
    } else if (physRing) {
      container.removeChild(physRing); physRing.destroy(); delete (container as any).__physRing;
    }

    // Indicateur Visuel de Vision & Regard (orientation et cône de vue au survol/sélection)
    const tokenRot = token.rotation ?? token.physicalRotation;
    const isSelected = selectedTokenIds.has(token.id);
    const isHovered = ctx.hoveredTokenId === token.id;
    const hasVision = token.visionRange && token.visionRange > 0;

    let visionIndicator = (container as any).__visionIndicator as PIXI.Graphics | undefined;
    if (tokenRot !== undefined || (hasVision && (isSelected || isHovered))) {
      if (!visionIndicator) {
        visionIndicator = new PIXI.Graphics();
        container.addChildAt(visionIndicator, 0); // sous le socle
        (container as any).__visionIndicator = visionIndicator;
      }
      visionIndicator.clear();

      const rotDeg = tokenRot ?? 0;
      const rotRad = ((rotDeg - 90) * Math.PI) / 180;
      const fov = token.visionAngle ?? 360;
      const visCol = token.isEnemy ? 0xef4444 : 0x38bdf8;

      // 1. Pointe directionnelle d'orientation du regard
      if (tokenRot !== undefined || isSelected || isHovered) {
        const arrowDist = r + 4;
        const arrowLen = 12;
        const tipX = Math.cos(rotRad) * (arrowDist + arrowLen);
        const tipY = Math.sin(rotRad) * (arrowDist + arrowLen);
        const leftX = Math.cos(rotRad + 0.35) * arrowDist;
        const leftY = Math.sin(rotRad + 0.35) * arrowDist;
        const rightX = Math.cos(rotRad - 0.35) * arrowDist;
        const rightY = Math.sin(rotRad - 0.35) * arrowDist;

        visionIndicator.poly([tipX, tipY, leftX, leftY, rightX, rightY]).fill({ color: visCol, alpha: 0.95 });
      }

      // 2. Halo / Cône de portée de vue projeté au sol quand sélectionné ou survolé
      if (hasVision && (isSelected || isHovered)) {
        const visPixelRadius = token.visionRange! * gridSize;
        visionIndicator.setStrokeStyle({ width: 1.5, color: visCol, alpha: 0.5 });

        if (fov >= 360) {
          visionIndicator.circle(0, 0, visPixelRadius).stroke();
          visionIndicator.circle(0, 0, visPixelRadius).fill({ color: visCol, alpha: 0.04 });
        } else {
          const halfAngle = (fov * Math.PI) / 360;
          const startAngle = rotRad - halfAngle;
          const endAngle = rotRad + halfAngle;

          visionIndicator.moveTo(0, 0);
          visionIndicator.arc(0, 0, visPixelRadius, startAngle, endAngle);
          visionIndicator.lineTo(0, 0);
          visionIndicator.stroke();
          visionIndicator.fill({ color: visCol, alpha: 0.06 });
        }
      }
    } else if (visionIndicator) {
      container.removeChild(visionIndicator);
      visionIndicator.destroy();
      delete (container as any).__visionIndicator;
    }

    // Conditions
    const condStr = (token.conditions ?? []).map(c => CONDITION_EMOJIS[c] ?? '').join('');
    let condText = (container as any).__condText as PIXI.Text | undefined;
    if (condStr) {
      if (!condText) {
        condText = new PIXI.Text({ text: condStr, style: { fontFamily: 'sans-serif', fontSize: 14, fill: 0xffffff, stroke: { color: 0x000000, width: 2 } } });
        condText.anchor.set(0.5, 0);
        container.addChild(condText);
        (container as any).__condText = condText;
      }
      condText.text = condStr;
      condText.y = r + 13;
    } else if (condText) {
      container.removeChild(condText); condText.destroy(); delete (container as any).__condText;
    }

    // Pilote auto : le personnage d'un joueur absent est joué par Grimoire
    let pilotBadge = (container as any).__pilotBadge as PIXI.Text | undefined;
    if (token.autopilot) {
      if (!pilotBadge) {
        pilotBadge = new PIXI.Text({ text: '🤖', style: { fontSize: Math.max(18, r * 0.6) } });
        pilotBadge.anchor.set(0.5);
        container.addChild(pilotBadge);
        (container as any).__pilotBadge = pilotBadge;
      }
      pilotBadge.x = r * 0.75;
      pilotBadge.y = -r * 0.75;
    } else if (pilotBadge) {
      container.removeChild(pilotBadge); pilotBadge.destroy(); delete (container as any).__pilotBadge;
    }

    if (token.id !== draggedTokenId && !dragOffsets.has(token.id)) {
      if ((container as any).__targetX === undefined) {
        container.x = token.x;
        container.y = token.y;
      }
      (container as any).__targetX = token.x;
      (container as any).__targetY = token.y;
    }
  });
}
