<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import * as PIXI from 'pixi.js';
  import type { FowShape, Token, MapPin, SpellMarker, DrawPath, WallDef, AudioZoneDef, TerrainZone, TileType } from '$lib/stores/vtt.svelte';
  import { vttStore, setWeather, addGmWall, addGmAudioZone, addTerrainZone, pushDungeonUndo, duplicateGmToken } from '$lib/stores/vtt.svelte';
  import ConditionWheel from './ConditionWheel.svelte';
  import TokenContextMenu from './TokenContextMenu.svelte';
  import TokenSettingsModal from './TokenSettingsModal.svelte';
  import { readFileBase64, readFile, fetchBinaryAssetUrl, emitToPlayerView } from '$lib/api';
  import { getVaultPath } from '$lib/stores/vault.svelte';
  import { updateDynamicLighting, hasLineOfSight, isPointInFieldOfView, computeProjectileTarget } from '$lib/vtt/lighting';
  import { TextureCacheManager } from '$lib/vtt/TextureCacheManager';
  import { opticalEngine } from '$lib/vtt/OpticalTrackingEngine';
  import { getOpticalTrackingConfig } from '$lib/vtt/opticalTrackingStore.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { emit } from '@tauri-apps/api/event';
  import { renderCircularPortrait, createVignetteSprite } from '$lib/vtt/rendu/portraits';
  import { CONDITION_EMOJIS, SPELL_COLORS } from '$lib/vtt/mapCanvasConst';
  import type { PingMarker, Particle, WeatherParticle, FloatText } from '$lib/vtt/mapCanvasConst';
  import { spawnPing, spawnRollText, triggerShake, spawnDeathEffect, triggerLightning, flashTokenDamage, spawnSketch, spawnProjectile as spawnProjectileFx } from '$lib/vtt/rendu/effets';
  import type { EffetsCtx, ShakeState } from '$lib/vtt/rendu/effets';
  import { drawGrid } from '$lib/vtt/rendu/grille';
  import { renderFow } from '$lib/vtt/rendu/brouillard';
  import { registerMobileMapSnapshot, renderMobileMapSnapshot, mobileSnapshotSize, mobileVisibleTokens } from '$lib/vtt/mobileSnapshot';
  import { drawTileGraphics } from '$lib/vtt/rendu/tuilesDonjon';
  import { renderPins } from '$lib/vtt/rendu/pins';
  import { renderSpells } from '$lib/vtt/rendu/sorts';
  import { renderDrawPaths } from '$lib/vtt/rendu/dessins';
  import { renderWalls } from '$lib/vtt/rendu/murs';
  import { renderDungeonTiles } from '$lib/vtt/rendu/donjon';
  import { useDungeonPaint } from '$lib/vtt/useDungeonPaint.svelte';
  import type { DungeonPaintCtx } from '$lib/vtt/useDungeonPaint.svelte';
  import { renderTerrain, TERRAIN_COLORS } from '$lib/vtt/rendu/terrain';
  import { renderAudioZones } from '$lib/vtt/rendu/zonesAudio';
  import { createZoneAudioPlayer, playMoveFootstep } from '$lib/vtt/zoneAudio';
  import { renderTokens } from '$lib/vtt/rendu/tokens';
  import type { TokensCtx } from '$lib/vtt/rendu/tokens';
  import { installerBoucleRendu } from '$lib/vtt/boucleRendu';
  import type { BoucleCtx } from '$lib/vtt/boucleRendu';
  import { useMapInteractions } from '$lib/vtt/useMapInteractions.svelte';
  import type { InteractionsCtx } from '$lib/vtt/useMapInteractions.svelte';

  // Svelte 5 — $props() obligatoire (pas export let)
  let {
    mapUrl = null,
    gridEnabled = true,
    gridSize = 50,
    isGM = false,
    fowShapes = [],
    tokens = [],
    pins = [] as MapPin[],
    vaultPath = '',
    vttMode = 'select' as 'select' | 'fog-reveal' | 'fog-hide' | 'fog-rect' | 'measure' | 'ping' | 'pin' | 'spell' | 'zoom-rect' | 'draw' | 'blueprint' | 'audio-zone' | 'terrain' | 'dungeon-paint' | 'calibrate-grid',
    fitRequest = 0,
    activeTokenId = null as string | null,
    externalPing = null as { x: number; y: number; seq: number } | null,
    externalCamera = null as { scaleX: number; scaleY: number; x: number; y: number } | null,
    externalRoll = null as { text: string; seq: number } | null,
    spells = [] as SpellMarker[],
    weather = 'none' as string,
    onFowUpdate = () => {},
    onTokenMove = () => {},
    onTokenUpdate = () => {},
    onTokenDelete = () => {},
    onTokenDrop = (_imageUrl: string, _x: number, _y: number) => {},
    onPlayerTokenDrop = (_playerData: any, _x: number, _y: number) => {},
    onPinPlace = (_x: number, _y: number) => {},
    onPinDelete = (_id: string) => {},
    onSpellPlace = (_x: number, _y: number, _radius?: number, _angle?: number, _length?: number) => {},
    onSpellDelete = (_id: string) => {},
    drawPaths = [] as DrawPath[],
    drawColor = 0xe5a853,
    drawWidth = 4,
    onDrawPath = (_path: DrawPath) => {},
    onPinReveal = (_id: string) => {},
    fowEnabled = true,
    walls = [] as WallDef[],
    audioZones = [] as AudioZoneDef[],
    spotlightTokenId = null as string | null,
    terrainZones = [] as TerrainZone[],
  }: {
    mapUrl?: string | null;
    gridEnabled?: boolean;
    gridSize?: number;
    isGM?: boolean;
    fowShapes?: FowShape[];
    tokens?: Token[];
    pins?: MapPin[];
    spells?: SpellMarker[];
    weather?: string;
    vaultPath?: string;
    vttMode?: 'select' | 'fog-reveal' | 'fog-hide' | 'fog-rect' | 'measure' | 'ping' | 'pin' | 'spell' | 'zoom-rect' | 'draw' | 'blueprint' | 'audio-zone' | 'terrain' | 'dungeon-paint' | 'calibrate-grid';
    fitRequest?: number;
    activeTokenId?: string | null;
    externalPing?: { x: number; y: number; seq: number } | null;
    externalCamera?: { scaleX: number; scaleY: number; x: number; y: number } | null;
    externalRoll?: { text: string; seq: number } | null;
    onFowUpdate?: (shape: FowShape) => void;
    onTokenMove?: (id: string, x: number, y: number) => void;
    onTokenUpdate?: (token: Token) => void;
    onTokenDelete?: (id: string) => void;
    onTokenDrop?: (imageUrl: string, x: number, y: number) => void;
    onPlayerTokenDrop?: (playerData: any, x: number, y: number) => void;
    onPinPlace?: (x: number, y: number) => void;
    onPinDelete?: (id: string) => void;
    onSpellPlace?: (x: number, y: number, radius?: number, angle?: number, length?: number) => void;
    onSpellDelete?: (id: string) => void;
    drawPaths?: DrawPath[];
    drawColor?: number;
    drawWidth?: number;
    onDrawPath?: (path: DrawPath) => void;
    onPinReveal?: (id: string) => void;
    fowEnabled?: boolean;
    walls?: WallDef[];
    audioZones?: AudioZoneDef[];
    spotlightTokenId?: string | null;
    terrainZones?: TerrainZone[];
  } = $props();

  let canvasContainer: HTMLDivElement;
  let minimapCanvas = $state<HTMLCanvasElement | null>(null);
  let minimapImg: HTMLImageElement | null = null;
  let minimapImgReady = false;
  let mobileMapLoadedUrl: string | null = null;
  let mapLoadGeneration = 0;
  let unregisterMobileSnapshot: (() => void) | undefined;
  let app: PIXI.Application;
  let appReady = $state(false);

  // World Container pour Pan/Zoom
  let worldContainer: PIXI.Container;
  let backgroundSprite: PIXI.Sprite | null = null;
  let gridGraphics: PIXI.Graphics;

  let fogLayer: PIXI.Container;
  let fowTexture: PIXI.RenderTexture | null = null;
  let fowSprite: PIXI.Sprite | null = null;

  // Light overlay (above tokens — darkness with holes per lightRadius)
  let lightTexture: PIXI.RenderTexture | null = null;
  let lightSprite: PIXI.Sprite | null = null;
  let dynamicLightLayer: PIXI.Container;

  let tokenLayer: PIXI.Container;
  let tokenSprites: Map<string, PIXI.Container> = new Map();
  let loadingTextures = new Set<string>();

  // Ping markers temporaires
  let pingLayer: PIXI.Container;
  let pingMarkers: PingMarker[] = [];

  // Map pins
  let pinLayer: PIXI.Container;
  let pinContainers: Map<string, PIXI.Container> = new Map();

  // Spell layer
  let spellLayer: PIXI.Container;
  let spellContainers: Map<string, PIXI.Container> = new Map();

  // Particle Layer (Auras, Sang, Magie)
  let particleLayer: PIXI.Container;
  let particles: Particle[] = [];

  // Weather
  let weatherLayer: PIXI.Container;
  let weatherG: PIXI.Graphics;
  const weatherParticles: WeatherParticle[] = [];

  // Dungeon tile layer
  let dungeonLayer: PIXI.Container;
  let dungeonHoverG: PIXI.Graphics;

  // Peinture donjon (étape 4 du découpage) : outils de pose, aperçu
  // hover et états d'interaction, un composable par instance.
  const dungeonPaint = useDungeonPaint();

  // Freehand draw layer
  let drawLayer: PIXI.Container;
  let wallLayer: PIXI.Container;
  let audioZoneLayer: PIXI.Container;
  let terrainLayer: PIXI.Graphics;
  // Lecture des sons de zones (étape 5 du découpage) : lecteurs audio
  // par instance, fabrique dans lib/vtt/zoneAudio.ts.
  const zoneAudio = createZoneAudioPlayer();

  // Vignette torche (dessinée DANS le canvas plutôt qu'en calque DOM au-dessus :
  // un div plein écran en surimpression coûtait 60 → 11 FPS sous WebKitGTK, mesuré)
  let vignetteSprite: PIXI.Sprite | null = null;


  // Floating roll text layer (screen space)
  let floatTextLayer: PIXI.Container;
  const floatTexts: FloatText[] = [];

  // Screen shake : état partagé entre le ticker (lecture) et triggerShake
  // (rendu/effets.ts, écriture), transmis via le contexte d’effets.
  const shakeState: ShakeState = { intensity: 0, duration: 0, start: 0 };

  // Contexte passé aux effets visuels extraits (rendu/effets.ts) : construit
  // à chaque appel pour refléter les layers et états courants du composant.
  function effetsCtx(): EffetsCtx {
    return {
      app, worldContainer, pingLayer, particleLayer, floatTextLayer,
      pingMarkers, particles, floatTexts, shake: shakeState,
    };
  }

  // Contexte passé aux rendus de couches extraits (rendu/grille,
  // brouillard, pins, sorts, dessins, murs, donjon, terrain,
  // zonesAudio) : construit à chaque appel pour refléter les layers,
  // les props et les états courants du composant.
  function couchesCtx() {
    return {
      app, backgroundSprite, gridGraphics, gridEnabled, gridSize, isGM,
      fowTexture, fowSprite, fowShapes, tokens,
      pinLayer, pinContainers, pins, onPinReveal, onPinDelete,
      spellLayer, spellContainers, spells, onSpellDelete,
      drawLayer, drawPaths, wallLayer, walls,
      dungeonLayer, terrainLayer, terrainZones,
      audioZoneLayer, audioZones,
    };
  }

  // Contexte passé au composable de peinture donjon : le Graphics
  // de l'aperçu hover et la taille de grille courante.
  function donjonPaintCtx(): DungeonPaintCtx {
    return { hoverG: dungeonHoverG, gridSize };
  }

  // Contexte passé au rendu des jetons extrait (rendu/tokens.ts) :
  // construit à chaque appel pour refléter les layers, les props et
  // les états courants du composant. Les états que les gestionnaires
  // d’événements des conteneurs écrivent pendant toute la vie des
  // sprites (menu contextuel, survol, redimensionnement) sont exposés
  // en accesseurs : ils atteignent ainsi les variables du composant,
  // pas une copie figée à l’appel.
  function tokensCtx(): TokensCtx {
    return {
      tokenLayer, worldContainer, tokenSprites, loadingTextures,
      tokens, isGM, vaultPath, gridSize, spotlightTokenId,
      selectedTokenIds, dragOffsets: interactions.dragOffsets, draggedTokenId: interactions.draggedTokenId,
      onTokenPointerDown: interactions.onTokenPointerDown, cleanSvgDataUrl,
      get app() { return app; },
      get vttMode() { return vttMode; },
      get hoveredTokenId() { return hoveredTokenId; },
      set hoveredTokenId(v) { hoveredTokenId = v; },
      get editingTokenId() { return editingTokenId; },
      set editingTokenId(v) { editingTokenId = v; },
      get contextMenuTokenId() { return contextMenuTokenId; },
      set contextMenuTokenId(v) { contextMenuTokenId = v; },
      get contextMenuX() { return contextMenuX; },
      set contextMenuX(v) { contextMenuX = v; },
      get contextMenuY() { return contextMenuY; },
      set contextMenuY(v) { contextMenuY = v; },
      get condWheelTokenId() { return condWheelTokenId; },
      set condWheelTokenId(v) { condWheelTokenId = v; },
      get isResizing() { return isResizing; },
      set isResizing(v) { isResizing = v; },
      get resizingTokenId() { return resizingTokenId; },
      set resizingTokenId(v) { resizingTokenId = v; },
    };
  }
  // Contexte passé à la boucle de rendu extraite (lib/vtt/boucleRendu.ts) :
  // le fournisseur est appelé au début de chaque frame, il reflète donc
  // les props et états courants du composant. Les deux états que la
  // boucle écrit (compteur FPS, bulle de dialogue) sont exposés en
  // accesseurs, comme dans tokensCtx().
  function boucleCtx(): BoucleCtx {
    return {
      vignetteSprite, worldContainer, backgroundSprite,
      tokenSprites, dragOffsets: interactions.dragOffsets, draggedTokenId: interactions.draggedTokenId,
      tokens, isGM, gridSize, walls, fowEnabled, fowShapes, weather,
      activeTokenId, singleSelectedToken, minimapImgReady,
      particles, particleLayer, spellContainers, fowSprite,
      dynamicLightLayer, weatherG, weatherParticles,
      floatTexts, floatTextLayer, shakeState,
      minimapCanvas, minimapImg,
      updateSelectedTokenBar, effetsCtx,
      get currentFps() { return currentFps; },
      set currentFps(v) { currentFps = v; },
      get speechBubbleScreen() { return speechBubbleScreen; },
      set speechBubbleScreen(v) { speechBubbleScreen = v; },
    };
  }

  // Damage tracking
  let prevTokenHps = new Map<string, number>();

  let errorMessage = $state<string | null>(null);

  // Multi-select & Barre d'actions immédiate du pion
  let speechBubbleScreen = $state<{ x: number; y: number; text: string; speaker: string; visible: boolean }>({
    x: 0,
    y: 0,
    text: '',
    speaker: '',
    visible: false
  });

  function cleanSvgDataUrl(dataUrl: string): string {
    if (!dataUrl || !dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
    try {
      let svg = '';
      if (dataUrl.includes(';base64,')) {
        const b64 = dataUrl.split(';base64,')[1];
        svg = decodeURIComponent(escape(atob(b64)));
      } else {
        svg = decodeURIComponent(dataUrl.split(',')[1]);
      }
      // S'assurer que le svg a un width et height si absent pour le canvas
      if (!svg.match(/<svg[^>]+(width|height)=/i)) {
        svg = svg.replace(/<svg/i, '<svg width="512" height="512"');
      }
      return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    } catch {
      return dataUrl;
    }
  }


  let lastProjectileSeq = 0;
  // Point d’entrée public du composant : l’animation du projectile vit
  // dans rendu/effets.ts (importée sous le nom spawnProjectileFx).
  export function spawnProjectile(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    type: 'arrow' | 'fire' | 'magic' | 'lightning' = 'arrow'
  ) {
    spawnProjectileFx(effetsCtx(), fromX, fromY, toX, toY, type);
  }

  $effect(() => {
    if (vttStore.activeProjectile && vttStore.activeProjectile.seq > lastProjectileSeq) {
      lastProjectileSeq = vttStore.activeProjectile.seq;
      const p = vttStore.activeProjectile;
      spawnProjectile(p.fromX, p.fromY, p.toX, p.toY, p.type);
    }
  });
  let selectedTokenIds = $state<Set<string>>(new Set());

  const singleSelectedToken = $derived(
    selectedTokenIds.size === 1 ? tokens.find(t => selectedTokenIds.has(t.id)) || null : null
  );

  let tokenBarX = $state(0);
  let tokenBarY = $state(0);

  function updateSelectedTokenBar() {
    if (singleSelectedToken && worldContainer && app?.canvas) {
      const canvasRect = app.canvas.getBoundingClientRect();
      const sx = canvasRect.left + worldContainer.x + singleSelectedToken.x * worldContainer.scale.x;
      const sy = canvasRect.top + worldContainer.y + (singleSelectedToken.y - (singleSelectedToken.size / 2)) * worldContainer.scale.y - 48;
      tokenBarX = sx;
      tokenBarY = Math.max(canvasRect.top + 8, sy);
    }
  }

  // Listeners globaux de drag token
  let onWindowPointerMove: ((ev: PointerEvent) => void) | null = null;
  let onWindowPointerUp: ((ev: PointerEvent) => void) | null = null;

  // Chemin de déplacement
  let movePathG: PIXI.Graphics;

  // État du dessin
  let previewShape: PIXI.Graphics;

  // Throttle pour emitCamera (max 1 envoi / 80ms)
  let _emitCameraTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduledLayerRenders = new Map<string, number>();

  function scheduleLayerRender(key: string, render: () => void) {
    if (scheduledLayerRenders.has(key)) return;
    const frameId = requestAnimationFrame(() => {
      scheduledLayerRenders.delete(key);
      const t0 = performance.now();
      render();
      const t1 = performance.now();
      if (t1 - t0 > 4) console.warn(`[RENDER SLOW: ${key}] ${(t1 - t0).toFixed(1)}ms`);
    });
    scheduledLayerRenders.set(key, frameId);
  }

  // ── Invalidation par signature de couche ───────────────────────────────────
  // La synchro MJ ré-émet update_tokens / update_fow / … toutes les ~250 ms même
  // quand rien n'a changé : sans signature, chaque émission relance renderFow +
  // renderLighting (2 passes pleine résolution de la carte) et renderTokens.
  const layerSignatures = new Map<string, string>();
  function layerSignature(value: unknown): string {
    return JSON.stringify(value, (_k: string, v: unknown) =>
      typeof v === 'string' && v.length > 128 ? `${v.slice(0, 16)}#${v.length}` : v
    );
  }
  function renderIfChanged(key: string, signature: string, render: () => void) {
    if (layerSignatures.get(key) === signature) return;
    layerSignatures.set(key, signature);
    scheduleLayerRender(key, render);
  }

  function emitCameraThrottled() {
    if (_emitCameraTimer) return;
    _emitCameraTimer = setTimeout(() => {
      _emitCameraTimer = null;
      emitCamera();
    }, 80);
  }

  const ZOOM_MIN = 0.05;
  const ZOOM_MAX = 8;

  function emitCamera() {
    if (!isGM || !worldContainer) return;
    if (canvasContainer) {
      const rect = canvasContainer.getBoundingClientRect();
      const center = worldContainer.toLocal(new PIXI.Point(rect.width / 2, rect.height / 2));
      vttStore.cameraCenter = { x: Math.round(center.x), y: Math.round(center.y) };
    }
    emitToPlayerView('sync_camera', {
      scaleX: worldContainer.scale.x,
      scaleY: worldContainer.scale.y,
      x: worldContainer.x,
      y: worldContainer.y,
    });
  }

  // Réagir aux jets de dés externes
  $effect(() => {
    const r = externalRoll;
    if (!appReady || !r) return;
    spawnRollText(effetsCtx(), r.text);
  });

  // Applique la caméra reçue du MJ (côté vue joueur)
  $effect(() => {
    if (isGM || !externalCamera || !appReady || !worldContainer) return;
    worldContainer.scale.set(externalCamera.scaleX, externalCamera.scaleY);
    worldContainer.x = externalCamera.x;
    worldContainer.y = externalCamera.y;
  });

  // Reset zoom — déclenché par fitRequest depuis le toolbar
  $effect(() => {
    if (!fitRequest || !appReady || !worldContainer) return;
    fitMapToScreen();
    if (isGM) emitToPlayerView('fit_camera', {});
    emitCamera();
  });

  // Édition de token
  let editingTokenId = $state<string | null>(null);
  let condWheelTokenId = $state<string | null>(null);
  let condWheelX = $state(0);
  let condWheelY = $state(0);
  let contextMenuTokenId = $state<string | null>(null);
  let contextMenuX = $state(0);
  let contextMenuY = $state(0);
  let currentFps = $state(60);

  // Contexte passé au composable d'interactions pointeur
  // (lib/vtt/useMapInteractions.svelte.ts) : le fournisseur est
  // appelé au début de chaque gestionnaire, il reflète donc les
  // props et états courants du composant. Les états partagés avec
  // le template, le clavier et le rendu des jetons (sélection,
  // menus, survol, redimensionnement) sont exposés en accesseurs,
  // comme dans tokensCtx().
  function interactionsCtx(): InteractionsCtx {
    return {
      worldContainer, backgroundSprite, tokenSprites,
      movePathG, previewShape, drawLayer, wallLayer,
      tokens, gridEnabled, gridSize, isGM, drawColor, drawWidth,
      terrainZones, ZOOM_MIN, ZOOM_MAX,
      onTokenMove, onTokenUpdate, onSpellPlace, onFowUpdate,
      onDrawPath, onPinPlace, onPlayerTokenDrop,
      emitCamera, emitCameraThrottled, effetsCtx, donjonPaintCtx,
      dungeonPaint,
      get app() { return app; },
      get vttMode() { return vttMode; },
      get selectedTokenIds() { return selectedTokenIds; },
      set selectedTokenIds(v) { selectedTokenIds = v; },
      get hoveredTokenId() { return hoveredTokenId; },
      set hoveredTokenId(v) { hoveredTokenId = v; },
      get isResizing() { return isResizing; },
      set isResizing(v) { isResizing = v; },
      get resizingTokenId() { return resizingTokenId; },
      set resizingTokenId(v) { resizingTokenId = v; },
      get editingTokenId() { return editingTokenId; },
      set editingTokenId(v) { editingTokenId = v; },
      get contextMenuTokenId() { return contextMenuTokenId; },
      set contextMenuTokenId(v) { contextMenuTokenId = v; },
      get contextMenuX() { return contextMenuX; },
      set contextMenuX(v) { contextMenuX = v; },
      get contextMenuY() { return contextMenuY; },
      set contextMenuY(v) { contextMenuY = v; },
      get condWheelTokenId() { return condWheelTokenId; },
      set condWheelTokenId(v) { condWheelTokenId = v; },
    };
  }

  // Interactions pointeur de la scène (étape 8 du découpage) :
  // handlers down/move/up et molette, drag de jetons et de carte,
  // sélection, redimensionnement, écouteurs window de fin de drag.
  const interactions = useMapInteractions(interactionsCtx);

  onMount(async () => {
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    app = new PIXI.Application();
    await app.init({
      resizeTo: canvasContainer,
      backgroundColor: 0x0a0c10,
      resolution: dpr,
      autoDensity: true,
      powerPreference: 'high-performance',
      antialias: false,
    });

    canvasContainer.appendChild(app.canvas);

    worldContainer = new PIXI.Container();
    app.stage.addChild(worldContainer);

    gridGraphics = new PIXI.Graphics();
    worldContainer.addChild(gridGraphics);

    dungeonLayer = new PIXI.Container();
    worldContainer.addChild(dungeonLayer);

    fogLayer = new PIXI.Container();
    worldContainer.addChild(fogLayer);

    tokenLayer = new PIXI.Container();
    tokenLayer.cullable = true;
    worldContainer.addChild(tokenLayer);

    pingLayer = new PIXI.Container();
    worldContainer.addChild(pingLayer);

    wallLayer = new PIXI.Container();
    wallLayer.cullable = true;
    worldContainer.addChild(wallLayer);

    audioZoneLayer = new PIXI.Container();
    worldContainer.addChild(audioZoneLayer);

    terrainLayer = new PIXI.Graphics();
    worldContainer.addChild(terrainLayer);

    pinLayer = new PIXI.Container();
    pinLayer.cullable = true;
    worldContainer.addChild(pinLayer);

    spellLayer = new PIXI.Container();
    spellLayer.cullable = true;
    worldContainer.addChild(spellLayer);

    drawLayer = new PIXI.Container();
    worldContainer.addChild(drawLayer);

    dungeonHoverG = new PIXI.Graphics();
    worldContainer.addChild(dungeonHoverG);

    particleLayer = new PIXI.Container();
    worldContainer.addChild(particleLayer);

    weatherLayer = new PIXI.Container();
    app.stage.addChild(weatherLayer);
    weatherG = new PIXI.Graphics();
    weatherLayer.addChild(weatherG);

    floatTextLayer = new PIXI.Container();
    app.stage.addChild(floatTextLayer);

    if (!isGM) {
      vignetteSprite = createVignetteSprite();
      app.stage.addChild(vignetteSprite);
    }

    previewShape = new PIXI.Graphics();
    worldContainer.addChild(previewShape);

    dynamicLightLayer = new PIXI.Container();
    dynamicLightLayer.blendMode = 'add';
    // Décor pur, dessiné au-dessus des pions : il ne doit pas capter les clics qui leur sont destinés
    dynamicLightLayer.eventMode = 'none';
    worldContainer.addChild(dynamicLightLayer);

    movePathG = new PIXI.Graphics();
    worldContainer.addChild(movePathG);

    window.addEventListener('resize', handleResize);

    if (isGM) {
      app.stage.eventMode = 'static';
      app.stage.hitArea = new PIXI.Rectangle(0, 0, 100000, 100000);
      app.stage.on('pointerdown', interactions.onPointerDown);
      app.stage.on('pointerdown', interactions.onPointerDownForPing);
      app.stage.on('pointermove', interactions.onPointerMove);
      app.stage.on('pointerup', interactions.onPointerUp);
      app.stage.on('pointerupoutside', interactions.onPointerUp);
      app.canvas.addEventListener('wheel', interactions.onWheel);
      app.canvas.addEventListener('contextmenu', e => e.preventDefault());
      document.addEventListener('contextmenu', e => e.preventDefault());

      // Écouteurs globaux window pour un drag-and-drop 100% garanti partout sur l'écran :
      // les gestionnaires vivent dans le composable d'interactions
      // (étape 8 du découpage), on ne fait que les brancher ici.
      onWindowPointerMove = interactions.onWindowPointerMove;
      onWindowPointerUp = interactions.onWindowPointerUp;

      window.addEventListener('pointermove', onWindowPointerMove);
      window.addEventListener('pointerup', onWindowPointerUp);
    }

    // Boucle de rendu principale (ticker PIXI) : extraite dans
    // lib/vtt/boucleRendu.ts (étape 7 du découpage), installée sur
    // le ticker avec le fournisseur de contexte du composant.
    installerBoucleRendu(app, boucleCtx);

    appReady = true;
    if (isGM) unregisterMobileSnapshot = registerMobileMapSnapshot(captureSecureMobileSnapshot, mobileSnapshotRevision);
    if (mapUrl) await loadMap(mapUrl);

    if (typeof window !== 'undefined') {
      window.addEventListener('vtt-kill-all-audio', zoneAudio.killAll);
    }
  });

  // Cycle de vie du tracking optique physique (Webcam + ArUco)
  $effect(() => {
    const config = getOpticalTrackingConfig();
    if (appReady && config.enabled && !opticalEngine.isActive()) {
      opticalEngine.start();
    } else if (!config.enabled && opticalEngine.isActive()) {
      opticalEngine.stop();
    }
  });

  onDestroy(() => {
    unregisterMobileSnapshot?.();
    mapLoadGeneration++;
    if (typeof window !== 'undefined') {
      window.removeEventListener('vtt-kill-all-audio', zoneAudio.killAll);
      if (onWindowPointerMove) window.removeEventListener('pointermove', onWindowPointerMove);
      if (onWindowPointerUp) window.removeEventListener('pointerup', onWindowPointerUp);
    }
    opticalEngine.stop();
    window.removeEventListener('resize', handleResize);
    if (_emitCameraTimer) clearTimeout(_emitCameraTimer);
    for (const frameId of scheduledLayerRenders.values()) cancelAnimationFrame(frameId);
    scheduledLayerRenders.clear();
    if (app && isGM) {
      app.canvas.removeEventListener('wheel', interactions.onWheel);
    }
    if (fowTexture) fowTexture.destroy(true);
    if (lightTexture) lightTexture.destroy(true);
    if (app) app.destroy(true, { children: true, texture: true });
    TextureCacheManager.purgeAll();
    zoneAudio.destroy();
  });

  // Réagir aux changements de carte
  $effect(() => {
    const url = mapUrl;
    if (!appReady || url === null) return;
    loadMap(url);
  });

  // Réagir aux changements de grille
  $effect(() => {
    gridEnabled; // track
    gridSize;    // track
    if (!appReady) return;
    drawGrid(couchesCtx());
  });

  // Activer / désactiver le brouillard de guerre
  $effect(() => {
    const enabled = fowEnabled;
    if (!appReady || !fogLayer) return;
    fogLayer.visible = enabled;
  });

  // Réagir aux changements de FOW et tokens (vision dynamique)
  $effect(() => {
    fowShapes; // track
    tokens;    // track
    gridSize;  // track
    if (!appReady) return;
    const visionSig = tokens
      .filter(t => !t.isEnemy && t.visionRange)
      .map(t => `${t.x},${t.y},${t.visionRange},${t.visionAngle ?? 360},${t.rotation ?? t.physicalRotation ?? 0}`)
      .join('|');
    renderIfChanged('fow', `${gridSize}|${layerSignature(fowShapes)}|${visionSig}`, () => renderFow(couchesCtx()));
  });

  // Réagir aux changements de tokens (positions, HP, conditions, etc.)
  $effect(() => {
    tokens; // track
    selectedTokenIds; // track (pour anneaux de sélection)
    spotlightTokenId; // track (pour halo spotlight)
    vttStore.showTokenNames; // track
    vttStore.showTokenHpBars; // track
    if (!appReady) return;
    renderIfChanged(
      'tokens',
      `${vttStore.showTokenNames}|${vttStore.showTokenHpBars}|${spotlightTokenId}|${[...selectedTokenIds].join(',')}|${layerSignature(tokens)}`,
      () => renderTokens(tokensCtx())
    );
  });

  // Ping externe (depuis vue joueur ou autre fenêtre)
  $effect(() => {
    const p = externalPing;
    if (!appReady || !p) return;
    spawnPing(effetsCtx(), p.x, p.y);
  });

  // Épingles sur la carte
  $effect(() => {
    pins; // track
    vttStore.showPins; // track
    if (!appReady) return;
    if (pinLayer) pinLayer.visible = vttStore.showPins;
    renderIfChanged('pins', `${vttStore.showPins}|${layerSignature(pins)}`, () => renderPins(couchesCtx()));
  });

  // Sorts / AOE
  $effect(() => {
    spells; // track
    if (!appReady) return;
    renderIfChanged('spells', layerSignature(spells), () => renderSpells(couchesCtx()));
  });

  // Tracés libres
  $effect(() => {
    drawPaths; // track
    if (!appReady) return;
    renderIfChanged('draw-paths', layerSignature(drawPaths), () => renderDrawPaths(couchesCtx()));
  });

  // Murs (Ligne de vue)
  $effect(() => {
    walls; // track
    if (!appReady) return;
    renderIfChanged('walls', layerSignature(walls), () => renderWalls(couchesCtx()));
  });

  // Zones terrain
  $effect(() => {
    terrainZones; // track
    if (!appReady || !terrainLayer) return;
    renderIfChanged('terrain', layerSignature(terrainZones), () => renderTerrain(couchesCtx()));
  });

  // Dungeon tiles
  $effect(() => {
    vttStore.dungeonTiles; // track
    vttStore.dungeonStyle; // track
    gridSize;              // track
    if (!appReady || !dungeonLayer) return;
    renderDungeonTiles(couchesCtx()).catch(() => {});
  });

  // Dungeon hover / cursor
  $effect(() => {
    if (!appReady) return;
    if (vttMode !== 'dungeon-paint') {
      dungeonPaint.clearHover(donjonPaintCtx());
    }
    if (app?.canvas) {
      (app.canvas as HTMLCanvasElement).style.cursor =
        vttMode === 'dungeon-paint' ? 'crosshair' : '';
    }
  });

  // Export PNG déclenché depuis le toolbar
  $effect(() => {
    const req = vttStore.exportRequest;
    if (!req || !appReady) return;
    exportMapPng();
  });

  // Zones sonores
  $effect(() => {
    audioZones; // track
    if (!appReady) return;
    renderIfChanged('audio-zones', `${vaultPath}|${layerSignature(audioZones)}`, () => {
      renderAudioZones(couchesCtx());
      zoneAudio.manageZoneAudios(audioZones);
    });
  });

  // Éclairage dynamique
  $effect(() => {
    tokens;      // track
    gridSize;    // track
    walls;       // track (projections d'ombre)
    vttStore.lights;        // track
    vttStore.ambientLight;  // track
    vttStore.lightningFlash; // track
    if (!appReady) return;
    const lightSig = tokens
      .filter(t => (t.lightRadius && t.lightRadius > 0) || t.darkvision)
      .map(t => `${t.x},${t.y},${t.lightRadius || 0},${t.darkvision ? 1 : 0},${t.lightFlicker ? 1 : 0},${t.lightColor || ''}`)
      .join('|');
    renderIfChanged(
      'lighting',
      `${gridSize}|${vttStore.ambientLight}|${vttStore.lightningFlash ? 1 : 0}|${layerSignature(vttStore.lights || [])}|${layerSignature(walls)}|${lightSig}`,
      renderLighting
    );
  });

  // Croquis mobiles
  $effect(() => {
    const handler = (e: any) => {
      const { points, color, name } = e.detail;
      spawnSketch(effetsCtx(), points, color || 0xe5a853, name);
    };
    window.addEventListener('vtt-sketch-push' as any, handler);
    return () => window.removeEventListener('vtt-sketch-push' as any, handler);
  });

  // Centrage sur token (vtt-center-token)
  $effect(() => {
    const handler = (e: any) => {
      const { tokenId, playerId } = e.detail || {};
      const targetToken = tokens.find(t => (tokenId && t.id === tokenId) || (playerId && t.playerId === playerId));
      if (targetToken && worldContainer && canvasContainer) {
        const rect = canvasContainer.getBoundingClientRect();
        worldContainer.x = rect.width / 2 - targetToken.x * worldContainer.scale.x;
        worldContainer.y = rect.height / 2 - targetToken.y * worldContainer.scale.y;
      }
    };
    window.addEventListener('vtt-center-token' as any, handler);
    return () => window.removeEventListener('vtt-center-token' as any, handler);
  });

  // Détection de dégâts (flash + shake)
  $effect(() => {
    tokens; // track HP changes
    if (!appReady) return;
    for (const token of tokens) {
      if (token.hp !== undefined) {
        const prev = prevTokenHps.get(token.id);
        if (prev !== undefined && token.hp < prev) {
          const dmg = prev - token.hp;
          const container = tokenSprites.get(token.id);
          if (container) flashTokenDamage(effetsCtx(), container, dmg);
          if (token.hp <= 0) spawnDeathEffect(effetsCtx(), token.x, token.y);
          triggerShake(effetsCtx(), 8, 320);
        }
        prevTokenHps.set(token.id, token.hp);
      }
    }
  });

  async function loadMap(url: string) {
    const generation = ++mapLoadGeneration;
    mobileMapLoadedUrl = null;
    let usedFallback = false;
    try {
      errorMessage = null;
      minimapImgReady = false;

      let effectiveUrl = url;
      if (effectiveUrl.includes('Abandoned%20Fortress') || effectiveUrl.includes('Abandoned Fortress') || effectiveUrl.includes('abandonedFortress.png')) {
        effectiveUrl = '/maps/sanctuaire.png';
        usedFallback = true;
      }

      const isLocalOrData = effectiveUrl.startsWith('/') || effectiveUrl.startsWith('data:') || effectiveUrl.startsWith('blob:');
      const safeUrl = isLocalOrData ? encodeURI(decodeURI(effectiveUrl)) : effectiveUrl;

      let loadedImg: HTMLImageElement;

      // 1. Try standard Image loading
      try {
        loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.referrerPolicy = "no-referrer";
          if (safeUrl.startsWith('http') && typeof window !== 'undefined' && !safeUrl.startsWith(window.location.origin)) {
            img.crossOrigin = "anonymous";
          }
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Image element load failed"));
          img.src = safeUrl;
        });
      } catch {
        // 2. Fallback via fetch -> Blob (bypasses CORS/referrer image decoding issues)
        try {
          const resp = await fetch(safeUrl);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("Blob load failed"));
            img.src = blobUrl;
          });
        } catch {
          // 3. Ultimate fallback: try /maps/sanctuaire.png if different
          if (safeUrl !== '/maps/sanctuaire.png') {
            usedFallback = true;
            const resp = await fetch('/maps/sanctuaire.png');
            if (!resp.ok) throw new Error("Impossible de charger la carte.");
            const blob = await resp.blob();
            const blobUrl = URL.createObjectURL(blob);
            loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () => reject(new Error("L'image n'a pas pu se charger."));
              img.src = blobUrl;
            });
          } else {
            throw new Error("L'image n'a pas pu se charger.");
          }
        }
      }

      // Un chargement ancien ne doit pas remplacer la carte courante (ni être exporté).
      if (generation !== mapLoadGeneration || mapUrl !== url) return;
      minimapImg = loadedImg;
      minimapImgReady = true;

      const texture = PIXI.Texture.from(loadedImg);
      if (backgroundSprite) {
        worldContainer.removeChild(backgroundSprite);
        backgroundSprite.destroy({ texture: true });
      }

      backgroundSprite = new PIXI.Sprite(texture);
      worldContainer.addChildAt(backgroundSprite, 0);

      if (fowTexture) fowTexture.destroy(true);
      if (fowSprite) {
        fogLayer.removeChild(fowSprite);
        fowSprite.destroy();
      }

      fowTexture = PIXI.RenderTexture.create({ width: texture.width, height: texture.height });
      fowSprite = new PIXI.Sprite(fowTexture);
      fowSprite.alpha = isGM ? 0.55 : 0.92;
      fogLayer.addChild(fowSprite);

      // Light overlay setup (darkness mask with light-radius holes)
      if (lightTexture) lightTexture.destroy(true);
      if (lightSprite) { lightSprite.parent?.removeChild(lightSprite); lightSprite.destroy(); }
      lightTexture = PIXI.RenderTexture.create({ width: texture.width, height: texture.height });
      lightSprite = new PIXI.Sprite(lightTexture);
      lightSprite.alpha = isGM ? 0.6 : 0.92;
      lightSprite.visible = false;
      // Voile d'obscurité posé juste au-dessus des pions : sans ceci, la scène étant interactive,
      // il couvre toute la carte et intercepte la sélection et le clic droit des pions (nuit, torches…)
      lightSprite.eventMode = 'none';
      worldContainer.addChildAt(lightSprite, worldContainer.getChildIndex(tokenLayer) + 1);

      fitMapToScreen();
      mobileMapLoadedUrl = usedFallback ? null : url;
    } catch (e: any) {
      if (generation !== mapLoadGeneration) return;
      mobileMapLoadedUrl = null;
      errorMessage = 'PixiJS Error: ' + (e.message || e.toString());
    }
  }

  function fitMapToScreen() {
    if (!backgroundSprite) return;
    const { width, height } = app.screen;
    const mapRatio = backgroundSprite.texture.width / backgroundSprite.texture.height;
    const screenRatio = width / height;

    let scale = 1;
    if (screenRatio > mapRatio) scale = height / backgroundSprite.texture.height;
    else scale = width / backgroundSprite.texture.width;

    worldContainer.scale.set(scale);
    worldContainer.x = (width - backgroundSprite.texture.width * scale) / 2;
    worldContainer.y = (height - backgroundSprite.texture.height * scale) / 2;

    drawGrid(couchesCtx());
    renderFow(couchesCtx());
    renderTokens(tokensCtx());
    renderLighting();
  }

  function handleResize() {
    if (app) app.resize();
  }

  function renderLighting(targetOverride?: PIXI.RenderTexture, publicTokens?: Token[]): boolean {
    const target = targetOverride ?? lightTexture;
    if (!target || !lightSprite || !backgroundSprite || !app) return false;
    const lightTokens = publicTokens ?? tokens;

    const ambient = vttStore.ambientLight || 'day';
    let baseAlpha = ambient === 'day' ? 0 : ambient === 'dusk' ? 0.45 : ambient === 'night' ? 0.8 : 0.95;
    if (vttStore.lightningFlash) baseAlpha = 0.05;

    const hasLights = baseAlpha > 0 || (vttStore.lights && vttStore.lights.length > 0) || lightTokens.some(t => (t.lightRadius && t.lightRadius > 0) || t.darkvision);
    if (!targetOverride) lightSprite.visible = hasLights;
    if (!hasLights) return false;

    const container = new PIXI.Container();
    // Ambient darkness base
    const darkness = new PIXI.Graphics()
      .rect(0, 0, backgroundSprite.texture.width, backgroundSprite.texture.height)
      .fill({ color: 0x02050f, alpha: baseAlpha });
    container.addChild(darkness);

    const now = Date.now();

    // 1. Render lights from tokens
    lightTokens.forEach(token => {
      const isLight = token.lightRadius && token.lightRadius > 0;
      const isDarkvision = token.darkvision;
      if (!isLight && !isDarkvision) return;

      let r = (token.lightRadius || (isDarkvision ? 3 : 0)) * gridSize;
      if (token.lightFlicker) {
        const fMod = 1 + Math.sin(now / 140 + token.x * 0.1) * 0.06 + (Math.random() - 0.5) * 0.04;
        r *= fMod;
      }
      const lx = token.x;
      const ly = token.y;

      const lightCont = new PIXI.Container();
      lightCont.blendMode = 'erase';
      
      const g = new PIXI.Graphics();
      g.circle(lx, ly, r).fill({ color: 0xffffff, alpha: 1 });
      g.circle(lx, ly, r * 1.35).fill({ color: 0xffffff, alpha: 0.35 });

      // Shadow projection against walls
      walls.forEach(wall => {
        if (wall.type === 'door' && wall.isOpen) return;
        for (let i = 0; i < wall.points.length - 1; i++) {
          const p1 = wall.points[i];
          const p2 = wall.points[i+1];
          
          const dx1 = p1.x - lx; const dy1 = p1.y - ly;
          const dx2 = p2.x - lx; const dy2 = p2.y - ly;
          const ext = 5000;
          const p1Ext = { x: p1.x + dx1 * ext, y: p1.y + dy1 * ext };
          const p2Ext = { x: p2.x + dx2 * ext, y: p2.y + dy2 * ext };
          
          g.moveTo(p1.x, p1.y);
          g.lineTo(p2.x, p2.y);
          g.lineTo(p2Ext.x, p2Ext.y);
          g.lineTo(p1Ext.x, p1Ext.y);
          g.closePath();
          g.fill({ color: 0x000000, alpha: 1 });
        }
      });
      
      lightCont.addChild(g);
      container.addChild(lightCont);
    });

    // 2. Render standalone light sources
    (vttStore.lights || []).forEach(light => {
      let r = light.radius || 120;
      if (light.flicker) {
        const fMod = 1 + Math.sin(now / 130 + light.x * 0.1) * 0.08;
        r *= fMod;
      }
      const lx = light.x;
      const ly = light.y;

      const lightCont = new PIXI.Container();
      lightCont.blendMode = 'erase';
      
      const g = new PIXI.Graphics();
      g.circle(lx, ly, r).fill({ color: 0xffffff, alpha: light.intensity ?? 1 });
      g.circle(lx, ly, r * 1.3).fill({ color: 0xffffff, alpha: (light.intensity ?? 1) * 0.4 });

      walls.forEach(wall => {
        if (wall.type === 'door' && wall.isOpen) return;
        for (let i = 0; i < wall.points.length - 1; i++) {
          const p1 = wall.points[i];
          const p2 = wall.points[i+1];
          const dx1 = p1.x - lx; const dy1 = p1.y - ly;
          const dx2 = p2.x - lx; const dy2 = p2.y - ly;
          const ext = 5000;
          g.moveTo(p1.x, p1.y);
          g.lineTo(p2.x, p2.y);
          g.lineTo(p2.x + dx2 * ext, p2.y + dy2 * ext);
          g.lineTo(p1.x + dx1 * ext, p1.y + dy1 * ext);
          g.closePath();
          g.fill({ color: 0x000000, alpha: 1 });
        }
      });

      lightCont.addChild(g);
      container.addChild(lightCont);
    });

    app.renderer.render({ container, target, clear: true });
    container.destroy({ children: true });
    return true;
  }

  // --- Logique d'interaction ---
  // Handlers pointeur extraits dans le composable
  // lib/vtt/useMapInteractions.svelte.ts (étape 8 du découpage) :
  // down/move/up, molette, drag de jetons et de carte, sélection.
  // Restent ici les états d'interaction partagés avec le rendu des
  // jetons (rendu/tokens.ts les écrit via tokensCtx), le clavier et
  // le template : survol et redimensionnement d'un jeton.
  // Token resize
  let hoveredTokenId: string | null = null;
  let isResizing = false;
  let resizingTokenId: string | null = null;

  function onCanvasDragOver(e: DragEvent) {
    if (!isGM) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  }

  function onCanvasDrop(e: DragEvent) {
    if (!isGM || !worldContainer) return;
    e.preventDefault();

    // Déposer un token joueur depuis le panneau PlayerQuickDock ou Hub Joueurs
    let raw = e.dataTransfer?.getData('vtt/player-token');
    if (!raw) {
      const plain = e.dataTransfer?.getData('text/plain');
      if (plain && plain.trim().startsWith('{')) {
        raw = plain;
      }
    }

    if (raw) {
      try {
        const playerData = JSON.parse(raw);
        const rect = canvasContainer.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        const local = worldContainer.toLocal(new PIXI.Point(screenX, screenY));
        let x = local.x;
        let y = local.y;
        if (gridEnabled) {
          x = Math.floor(x / gridSize) * gridSize + gridSize / 2;
          y = Math.floor(y / gridSize) * gridSize + gridSize / 2;
        }
        onPlayerTokenDrop(playerData, x, y);
        spawnPing(effetsCtx(), x, y, 0x22c55e);
        return;
      } catch (err) {
        console.error('Error parsing vtt/player-token drop:', err);
      }
    }

    // Déposer une image de token depuis la sidebar
    const imagePath = e.dataTransfer?.getData('vtt/token-image');
    if (!imagePath) return;
    e.preventDefault();
    const rect = canvasContainer.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const local = worldContainer.toLocal(new PIXI.Point(screenX, screenY));
    let x = local.x;
    let y = local.y;
    if (gridEnabled) {
      x = Math.floor(x / gridSize) * gridSize + gridSize / 2;
      y = Math.floor(y / gridSize) * gridSize + gridSize / 2;
    }
    onTokenDrop(imagePath, x, y);
  }

  // Génère une image PLAYER ONLY, sans capturer la scène ou le DOM MJ.
  // Le masquage est indépendant de l'existence d'une deuxième fenêtre/écran.
  function mobileSnapshotRevision(): string {
    if (!appReady) return 'loading';
    if (vttStore.isBlackout) return 'blackout';
    const ready = !!mapUrl && mapUrl === vttStore.currentMap && mobileMapLoadedUrl === mapUrl && minimapImgReady && !!minimapImg && !!backgroundSprite;
    if (!ready) return 'loading';
    // Limiter la signature du rendu aux propriétés visuelles ; ne pas recopier
    // les portraits/base64, fiches, notes ou chemins privés dans la boucle.
    return JSON.stringify([
      mapLoadGeneration, gridEnabled, gridSize, fowEnabled, fowShapes, walls,
      tokens.map(t => [t.x,t.y,t.size,t.visible,t.isEnemy,t.playerId,t.conditions,t.visionRange,t.visionAngle,t.rotation,t.physicalRotation,t.color,t.name,t.hp,t.maxHp,t.lightRadius,t.darkvision,t.lightColor,t.lightFlicker,(tokenSprites.get(t.id) as any)?.__tokenSprite?.texture?.label]),
      pins.map(p => [p.x,p.y,p.color,p.label,p.playerVisible,p.secret,p.revealed]),
      spells, drawPaths, vttStore.dungeonTiles, vttStore.lights,
      vttStore.ambientLight, vttStore.lightningFlash,
      vttStore.showTokenNames, vttStore.showTokenHpBars, vttStore.showPins,
    ]);
  }

  function captureSecureMobileSnapshot(): string {
    if (!isGM || !appReady) throw new Error('La table du MJ n’est pas prête.');
    const blackout = vttStore.isBlackout;
    if (!blackout && (!mapUrl || mapUrl !== vttStore.currentMap || mobileMapLoadedUrl !== mapUrl || !minimapImgReady || !minimapImg || !backgroundSprite)) {
      throw new Error('La carte demandée n’est pas encore chargée. Aucun aperçu n’a été envoyé.');
    }
    const width = backgroundSprite?.texture.width || 1280;
    const height = backgroundSprite?.texture.height || 720;
    const size = mobileSnapshotSize(width, height);
    // Les seules couches auxiliaires sont recréées à partir des données publiques
    // courantes. Ni mur/porte MJ, ni survol de donjon, ni sélection/notes GM.
    let dungeon: HTMLCanvasElement | null = null;
    let spellsImage: HTMLCanvasElement | null = null;
    let drawings: HTMLCanvasElement | null = null;
    let lighting: HTMLCanvasElement | null = null;
    const portraits=new Map<string,CanvasImageSource>();
    // Les textures de portraits sont des images individuelles, jamais des
    // captures de la vue du MJ. N'utiliser que la texture de la révision actuelle.
    if(!blackout)for(const token of mobileVisibleTokens(tokens,gridSize,walls)){
      const meta=tokenSprites.get(token.id) as any;
      const sprite=meta?.__tokenSprite as PIXI.Sprite | undefined;
      if(!sprite?.visible || !meta.__portraitKey || sprite.texture.label!==meta.__portraitKey)continue;
      if(token.imageUrl?.startsWith('data:') && meta.__portraitSource!==token.imageUrl)continue;
      const source=sprite.texture.source.resource;
      if(source instanceof HTMLCanvasElement || source instanceof HTMLImageElement)portraits.set(token.id,source);
    }
    const extractLayer = (layer: PIXI.Container) => app.renderer.extract.canvas({
      target: layer,
      frame: new PIXI.Rectangle(0, 0, width, height),
      resolution: size.scale,
      clearColor: [0, 0, 0, 0],
    }) as HTMLCanvasElement;
    if (!blackout) {
      if (vttStore.dungeonTiles.length) {
        const layer = new PIXI.Graphics();
        try {
          for (const tile of vttStore.dungeonTiles) {
            if (tile.type === 'void') continue;
            // Les pièges sont des indications MJ sans flag de révélation : ne jamais les dessiner.
            drawTileGraphics(layer, tile.type === 'trap' ? 'floor_stone' : tile.type, tile.col * gridSize, tile.row * gridSize, gridSize);
          }
          dungeon = extractLayer(layer);
        } finally { layer.destroy(); }
      }
      if (spells.length) {
        const layer = new PIXI.Container();
        try {
          renderSpells({ spellLayer: layer, spellContainers: new Map(), spells, isGM: false, onSpellDelete: () => {} });
          spellsImage = extractLayer(layer);
        } finally { layer.destroy({ children: true }); }
      }
      if (drawPaths.length) {
        const layer = new PIXI.Container();
        try { renderDrawPaths({ drawLayer: layer, drawPaths }); drawings = extractLayer(layer); }
        finally { layer.destroy({ children: true }); }
      }
      // Texture d'obscurité indépendante : pas de lumière d'un pion secret,
      // ni modification de la texture utilisée par la vue du MJ.
      const lightTarget = PIXI.RenderTexture.create({ width, height, resolution: size.scale });
      try {
        if (renderLighting(lightTarget, mobileVisibleTokens(tokens, gridSize, walls))) {
          lighting = app.renderer.extract.canvas(lightTarget) as HTMLCanvasElement;
        }
      } finally { lightTarget.destroy(true); }
    }
    const output = renderMobileMapSnapshot({
      width, height, map: blackout ? null : minimapImg,
      dungeon, spells: spellsImage, drawings, lighting, portraits,
      gridSize, showGrid: gridEnabled, showTokenNames: vttStore.showTokenNames,
      showTokenHpBars: vttStore.showTokenHpBars, showPins: vttStore.showPins,
      fowEnabled, fowShapes, tokens, pins, walls, blackout,
    });
    return output.toDataURL('image/png');
  }

  export function exportMapPng() {
    if (!app || !worldContainer) return;
    const texture = app.renderer.extract.texture(worldContainer);
    const canvas = app.renderer.extract.canvas(worldContainer) as HTMLCanvasElement;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url; a.download = 'grimoire-map.png'; a.click();
  }

  // Ticker pour les volumes des zones sonores
  $effect(() => {
    const interval = setInterval(() => {
      zoneAudio.updateVolumes(audioZones, tokens);
    }, 200);
    return () => clearInterval(interval);
  });

  function handleVttKeydown(e: KeyboardEvent) {
    if (!isGM) return;
    const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement)?.isContentEditable) return;

    // 1. Raccourci Duplication : Ctrl + D
    if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
      e.preventDefault();
      const targets = selectedTokenIds.size > 0 
        ? Array.from(selectedTokenIds) 
        : (hoveredTokenId ? [hoveredTokenId] : []);
      if (targets.length > 0) {
        let totalCreated = 0;
        const newIds: string[] = [];
        for (const tid of targets) {
          const copies = duplicateGmToken(tid, 1);
          totalCreated += copies.length;
          copies.forEach(c => newIds.push(c.id));
        }
        if (newIds.length > 0) {
          selectedTokenIds = new Set(newIds);
        }
        notifStore.add('👥', 'Duplication', `${totalCreated} pion${totalCreated > 1 ? 's' : ''} dupliqué${totalCreated > 1 ? 's' : ''} sur la carte !`, 'success', 2000);
      }
      return;
    }

    // 2. Raccourci Suppression : Suppr ou Backspace
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const targets = selectedTokenIds.size > 0 
        ? Array.from(selectedTokenIds) 
        : (hoveredTokenId ? [hoveredTokenId] : []);
      if (targets.length > 0) {
        e.preventDefault();
        for (const tid of targets) {
          onTokenDelete(tid);
        }
        selectedTokenIds = new Set();
        notifStore.add('🗑️', 'Pions', `${targets.length} pion${targets.length > 1 ? 's' : ''} retiré${targets.length > 1 ? 's' : ''}`, 'info', 1800);
      }
      return;
    }

    // 3. Déplacement des pions sélectionnés avec les flèches du clavier
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const targets = selectedTokenIds.size > 0 
        ? Array.from(selectedTokenIds) 
        : (hoveredTokenId ? [hoveredTokenId] : []);
      if (targets.length > 0) {
        e.preventDefault();
        const mult = e.shiftKey ? 2 : 1;
        const step = gridSize * mult;
        let dx = 0;
        let dy = 0;
        if (e.key === 'ArrowUp') dy = -step;
        if (e.key === 'ArrowDown') dy = step;
        if (e.key === 'ArrowLeft') dx = -step;
        if (e.key === 'ArrowRight') dx = step;

        for (const tid of targets) {
          const tok = tokens.find(t => t.id === tid);
          if (tok) {
            let nx = tok.x + dx;
            let ny = tok.y + dy;
            if (gridEnabled && vttStore.snapToGrid) {
              nx = Math.floor(nx / gridSize) * gridSize + gridSize / 2;
              ny = Math.floor(ny / gridSize) * gridSize + gridSize / 2;
            }
            const sprite = tokenSprites.get(tid);
            if (sprite) {
              (sprite as any).__targetX = nx;
              (sprite as any).__targetY = ny;
              if (!vttStore.tokenAnimations) {
                sprite.x = nx;
                sprite.y = ny;
              }
            }
            onTokenMove(tid, nx, ny);
          }
        }
        return;
      }
    }

    // 4. Raccourci Édition : Touche E ou Entrée sur un token sélectionné
    if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
      const targetId = hoveredTokenId || (selectedTokenIds.size === 1 ? Array.from(selectedTokenIds)[0] : null);
      if (targetId) {
        editingTokenId = targetId;
        return;
      }
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'm' || e.key === 'M') {
      vttStore.mode = vttStore.mode === 'measure' ? 'select' : 'measure';
    } else if (e.key === 'f' || e.key === 'F') {
      vttStore.mode = vttStore.mode === 'fog-reveal' ? 'select' : 'fog-reveal';
    } else if (e.key === 's' || e.key === 'S' || e.key === 'Escape') {
      vttStore.mode = 'select';
    } else if (e.key === 'r' || e.key === 'R') {
      const targetId = hoveredTokenId || (selectedTokenIds.size === 1 ? Array.from(selectedTokenIds)[0] : null);
      if (targetId) {
        const tok = tokens.find(t => t.id === targetId);
        if (tok) {
          const curRot = tok.rotation ?? tok.physicalRotation ?? 0;
          const delta = e.shiftKey ? -45 : 45;
          const newRot = (curRot + delta + 360) % 360;
          onTokenUpdate({ ...tok, rotation: newRot });
          notifStore.add('🧭', tok.name, `Orientation : ${newRot}°`, 'info', 1000);
        }
      }
    } else if (e.key === 'h' || e.key === 'H') {
      const targetId = hoveredTokenId || (selectedTokenIds.size === 1 ? Array.from(selectedTokenIds)[0] : null);
      if (targetId) {
        const tok = tokens.find(t => t.id === targetId);
        if (tok) {
          const nextVis = tok.visible === false ? true : false;
          onTokenUpdate({ ...tok, visible: nextVis });
          notifStore.add('👁️', tok.name, nextVis ? 'Révélé aux joueurs' : 'Caché aux joueurs (apparaît en vision PJ)', 'info', 1800);
        }
      }
    } else if (e.key === 'w' || e.key === 'W') {
      const weathers: ('none' | 'rain' | 'snow' | 'fog' | 'embers' | 'storm')[] = ['none', 'rain', 'snow', 'fog', 'embers', 'storm'];
      const curIdx = weathers.indexOf(vttStore.weather as any);
      const nextW = weathers[(curIdx + 1) % weathers.length];
      setWeather(nextW);
    } else if (e.key === 'f' || e.key === 'F') {
      const targetId = hoveredTokenId || (selectedTokenIds.size === 1 ? Array.from(selectedTokenIds)[0] : null);
      if (targetId) {
        const tok = tokens.find(t => t.id === targetId);
        if (tok) quickShootProjectile(tok);
      }
    }
  }

  function quickShootProjectile(tok: Token) {
    const { toX, toY, targetEnemy, mode } = computeProjectileTarget(tok, tokens, 450);
    spawnProjectile(tok.x, tok.y, toX, toY, 'arrow');
    if (targetEnemy) {
      notifStore.add('🎯', tok.name, `Flèche tirée vers ${targetEnemy.name} !`, 'info', 2200);
    } else if (mode === 'fov_direction') {
      const rot = tok.rotation ?? tok.physicalRotation ?? 0;
      notifStore.add('🏹', tok.name, `Flèche tirée dans l'angle de vision (${rot}°) !`, 'info', 2200);
    } else {
      notifStore.add('⚡', tok.name, 'Flèche tirée !', 'info', 2000);
    }
  }
</script>

<svelte:window onkeydown={handleVttKeydown} />

{#if editingTokenId}
  <TokenSettingsModal
    token={tokens.find(t => t.id === editingTokenId) || null}
    onClose={() => (editingTokenId = null)}
    onSave={(t) => {
      onTokenUpdate(t);
      editingTokenId = null;
    }}
    onDelete={(id) => {
      onTokenDelete(id);
      editingTokenId = null;
    }}
  />
{/if}

{#if singleSelectedToken && isGM && !contextMenuTokenId}
  <!-- svelte-ignore a11y_interactive_supports_focus a11y_click_events_have_key_events -->
  <div 
    class="token-floating-bar"
    style="left: {tokenBarX}px; top: {tokenBarY}px;"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.stopPropagation()}
    role="toolbar"
    tabindex="0"
    aria-label="Actions du pion"
  >
    <span class="bar-token-name" title={singleSelectedToken.name}>{singleSelectedToken.name}</span>
    <button class="bar-btn shoot" onclick={() => quickShootProjectile(singleSelectedToken)} title="Tirer un projectile (F) — dans l'angle de vision ou vers l'ennemi le plus proche">
      🏹 Tirer
    </button>
    <button class="bar-btn edit" onclick={() => editingTokenId = singleSelectedToken.id} title="Éditer la fiche (E)">
      ✏️ Éditer
    </button>
    <button class="bar-btn dupl" onclick={() => { duplicateGmToken(singleSelectedToken.id, 1); notifStore.add('👥', singleSelectedToken.name, 'Pion dupliqué !', 'success', 2000); }} title="Dupliquer (Ctrl+D)">
      👥 +1
    </button>
    <button class="bar-btn dupl" onclick={() => { duplicateGmToken(singleSelectedToken.id, 3); notifStore.add('👥', singleSelectedToken.name, '3 pions créés !', 'success', 2000); }} title="Créer 3 copies">
      ✖️ x3
    </button>
    <div class="bar-sep"></div>
    <button class="bar-btn size" onclick={() => onTokenUpdate({ ...singleSelectedToken, size: Math.max(20, Math.round(singleSelectedToken.size * 0.8)) })} title="Réduire la taille (-20%)">
      ➖
    </button>
    <button class="bar-btn size" onclick={() => onTokenUpdate({ ...singleSelectedToken, size: Math.min(600, Math.round(singleSelectedToken.size * 1.25)) })} title="Agrandir la taille (+25%)">
      ➕
    </button>
    <div class="bar-sep"></div>
    <button class="bar-btn danger" onclick={() => { onTokenDelete(singleSelectedToken.id); selectedTokenIds = new Set(); notifStore.add('🗑️', singleSelectedToken.name, 'Pion supprimé de la carte !', 'info', 1800); }} title="Supprimer de la carte (Suppr)">
      🗑️ Supprimer
    </button>
    <button class="bar-close-btn" onclick={() => selectedTokenIds = new Set()} title="Désélectionner">
      ✕
    </button>
  </div>
{/if}

{#if contextMenuTokenId && isGM}
  <TokenContextMenu
    tokenId={contextMenuTokenId}
    x={contextMenuX}
    y={contextMenuY}
    onclose={() => contextMenuTokenId = null}
    onEdit={(tok) => {
      editingTokenId = tok.id;
      contextMenuTokenId = null;
    }}
    onDelete={(id) => {
      onTokenDelete(id);
      contextMenuTokenId = null;
    }}
  />
{/if}

{#if condWheelTokenId && isGM}
  <ConditionWheel
    tokenId={condWheelTokenId}
    x={condWheelX}
    y={condWheelY}
    onclose={() => condWheelTokenId = null}
    onDelete={(id) => { onTokenDelete(id); condWheelTokenId = null; }}
  />
{/if}

<div
  class="canvas-container"
  bind:this={canvasContainer}
  ondragover={onCanvasDragOver}
  ondrop={onCanvasDrop}
  role="region"
  aria-label="Table de jeu VTT"
>
  {#if speechBubbleScreen.visible && speechBubbleScreen.text}
    <div
      class="vtt-speech-bubble-wrapper"
      style="left: {speechBubbleScreen.x}px; top: {speechBubbleScreen.y}px;"
    >
      <div class="vtt-speech-bubble">
        <div class="bubble-speaker">🗣️ {speechBubbleScreen.speaker}</div>
        <div class="bubble-text">{speechBubbleScreen.text}</div>
      </div>
      <div class="bubble-stem"></div>
    </div>
  {/if}
  {#if errorMessage}
    <div class="error-overlay">{errorMessage}</div>
  {/if}

  <!-- Télémétrie FPS en direct (activable via le menu Modules / Carte) -->
  {#if isGM && vttStore.showFps}
    <div class="vtt-fps-badge" class:fps-low={currentFps < 30} class:fps-mid={currentFps >= 30 && currentFps < 55}>
      ⚡ {currentFps} FPS
    </div>
  {/if}

  {#if isGM && vttStore.pendingPlayerPlacement}
    <div class="vtt-placement-banner">
      <span class="vtt-placement-badge">📍 Mode Placement</span>
      <span>Cliquez n'importe où sur la carte pour déposer <strong>{vttStore.pendingPlayerPlacement.name}</strong></span>
      <button type="button" class="vtt-placement-cancel" onclick={() => vttStore.pendingPlayerPlacement = null}>Annuler (Échap)</button>
    </div>
  {/if}

  {#if vttStore.lightningFlash}
    <div class="vtt-lightning-flash"></div>
  {:else if vttStore.ambientLight === 'dusk'}
    <div class="vtt-ambient-dusk"></div>
  {:else if vttStore.ambientLight === 'night'}
    <div class="vtt-ambient-night"></div>
  {:else if vttStore.ambientLight === 'pitch_black'}
    <div class="vtt-ambient-pitch-black"></div>
  {/if}

  {#if isGM && appReady && mapUrl && vttStore.showMinimap}
    <div
      class="minimap-wrapper"
      onclick={() => vttStore.showMinimap = !vttStore.showMinimap}
      onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vttStore.showMinimap = !vttStore.showMinimap; } }}
      title="Minimap (clic pour masquer/afficher)"
      role="button"
      tabindex="0"
      aria-label="Afficher ou masquer la minimap"
    >
      <canvas bind:this={minimapCanvas} class="minimap-canvas" width="180" height="120"></canvas>
    </div>
  {/if}
</div>

<style>
  .canvas-container {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #0a0c10;
  }

  .vtt-lightning-flash {
    position: absolute;
    inset: 0;
    background: rgba(255, 255, 255, 0.88);
    pointer-events: none;
    z-index: 45;
    animation: flashOut 0.18s ease-out forwards;
  }
  @keyframes flashOut {
    0% { opacity: 1; }
    100% { opacity: 0; }
  }

  .vtt-ambient-dusk {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at center, rgba(180, 83, 9, 0.12), rgba(124, 45, 18, 0.28));
    pointer-events: none;
    z-index: 40;
    transition: opacity 0.6s ease;
  }

  .vtt-ambient-night {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at center, rgba(15, 23, 42, 0.35), rgba(2, 6, 23, 0.65));
    pointer-events: none;
    z-index: 40;
    transition: opacity 0.6s ease;
  }

  .vtt-ambient-pitch-black {
    position: absolute;
    inset: 0;
    background: rgba(2, 6, 23, 0.72);
    pointer-events: none;
    z-index: 40;
    transition: opacity 0.6s ease;
  }

  .error-overlay {
    position: absolute;
    top: 20px;
    left: 20px;
    color: #f85149;
    background: #0d1117;
    border: 1px solid #f85149;
    border-radius: 6px;
    padding: 10px 14px;
    z-index: 1000;
    font-size: 13px;
  }

  :global(canvas) {
    display: block;
  }

  .minimap-wrapper {
    position: absolute;
    bottom: 12px;
    right: 12px;
    z-index: 100;
    cursor: pointer;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid rgba(229,168,83,0.4);
    box-shadow: 0 4px 16px rgba(0,0,0,0.5);
    opacity: 0.85;
    transition: opacity 0.15s;
  }
  .minimap-wrapper:hover { opacity: 1; }

  .minimap-canvas {
    display: block;
    width: 180px;
    height: 120px;
  }

  .vtt-fps-badge {
    position: absolute;
    top: 14px;
    left: 14px;
    background: rgba(10, 14, 23, 0.90);
    border: 1px solid rgba(74, 222, 128, 0.4);
    color: #4ade80;
    font-family: ui-monospace, monospace;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 6px;
    pointer-events: none;
    z-index: 1000;
    letter-spacing: 0.5px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  }
  .vtt-fps-badge.fps-mid { color: #facc15; }
  .vtt-fps-badge.fps-low { color: #ef4444; }

  /* ── Bannière Mode Placement Flottante ── */
  .vtt-placement-banner {
    position: absolute;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.95);
    border: 1px solid var(--accent, #e5a853);
    color: #f1f5f9;
    padding: 8px 16px;
    border-radius: 8px;
    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.65);
    z-index: 2000;
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 13px;
    backdrop-filter: blur(8px);
    pointer-events: auto;
    animation: fadeInDown 0.18s ease-out;
  }
  @keyframes fadeInDown {
    from { opacity: 0; transform: translate(-50%, -10px); }
    to { opacity: 1; transform: translate(-50%, 0); }
  }
  .vtt-placement-badge {
    background: var(--accent, #e5a853);
    color: #0f172a;
    font-weight: 700;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 4px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .vtt-placement-cancel {
    background: rgba(239, 68, 68, 0.2);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.4);
    padding: 3px 10px;
    border-radius: 4px;
    font-size: 11px;
    cursor: pointer;
    font-weight: 600;
    transition: all 0.15s;
  }
  .vtt-placement-cancel:hover {
    background: rgba(239, 68, 68, 0.4);
    color: #fff;
  }

  /* Barre Flottante d'Actions Rapides du Pion Sélectionné */
  .token-floating-bar {
    position: fixed;
    transform: translate(-50%, -100%);
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid rgba(245, 158, 11, 0.6);
    border-radius: 8px;
    padding: 4px 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.7), 0 0 12px rgba(245, 158, 11, 0.25);
    z-index: 10001;
    backdrop-filter: blur(8px);
    user-select: none;
    animation: barPopIn 0.15s ease-out;
  }

  @keyframes barPopIn {
    from { opacity: 0; transform: translate(-50%, -85%) scale(0.95); }
    to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
  }

  .bar-token-name {
    font-size: 11px;
    font-weight: 700;
    color: #fbbf24;
    max-width: 110px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding-right: 4px;
    border-right: 1px solid rgba(255, 255, 255, 0.15);
  }

  .bar-btn {
    background: rgba(30, 41, 59, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #f1f5f9;
    border-radius: 5px;
    padding: 3px 7px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 3px;
    transition: all 0.12s;
    white-space: nowrap;
  }

  .bar-btn:hover {
    background: rgba(51, 65, 85, 1);
    color: #fff;
    border-color: rgba(255, 255, 255, 0.3);
  }

  .bar-btn.shoot {
    color: #facc15;
    border-color: rgba(250, 204, 21, 0.4);
    background: rgba(250, 204, 21, 0.1);
  }

  .bar-btn.shoot:hover {
    background: rgba(250, 204, 21, 0.25);
    border-color: #facc15;
    color: #fff;
  }

  .bar-btn.edit {
    color: #60a5fa;
    border-color: rgba(96, 165, 250, 0.4);
  }

  .bar-btn.edit:hover {
    background: rgba(37, 99, 235, 0.3);
    border-color: #60a5fa;
  }

  .bar-btn.dupl {
    color: #34d399;
    border-color: rgba(52, 211, 153, 0.4);
  }

  .bar-btn.dupl:hover {
    background: rgba(16, 185, 129, 0.25);
    border-color: #34d399;
  }

  .bar-btn.size {
    padding: 3px 6px;
    font-size: 10px;
  }

  .bar-btn.danger {
    background: rgba(239, 68, 68, 0.18);
    color: #fca5a5;
    border-color: rgba(239, 68, 68, 0.45);
    font-weight: 700;
  }

  .bar-btn.danger:hover {
    background: #dc2626;
    color: #fff;
    border-color: #ef4444;
  }

  .bar-sep {
    width: 1px;
    height: 14px;
    background: rgba(255, 255, 255, 0.15);
    margin: 0 2px;
  }

  .bar-close-btn {
    background: transparent;
    border: none;
    color: #94a3b8;
    font-size: 12px;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
    transition: color 0.12s;
  }

  .bar-close-btn:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.1);
  }

  /* ── Bulle de Dialogue & Halo Vocal VTT ── */
  .vtt-speech-bubble-wrapper {
    position: fixed;
    transform: translate(-50%, -100%);
    pointer-events: none;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    align-items: center;
    animation: bubblePop 0.22s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    max-width: 340px;
    filter: drop-shadow(0 8px 24px rgba(0, 0, 0, 0.65));
  }

  @keyframes bubblePop {
    from {
      opacity: 0;
      transform: translate(-50%, -85%) scale(0.85);
    }
    to {
      opacity: 1;
      transform: translate(-50%, -100%) scale(1);
    }
  }

  .vtt-speech-bubble {
    background: rgba(15, 23, 42, 0.94);
    backdrop-filter: blur(8px);
    border: 1.5px solid rgba(245, 158, 11, 0.85);
    border-radius: 12px;
    padding: 8px 14px;
    color: #f8fafc;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15), 0 0 16px rgba(245, 158, 11, 0.25);
    text-align: center;
    min-width: 140px;
  }

  .bubble-speaker {
    font-size: 11px;
    font-weight: 700;
    color: #fbbf24;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 3px;
  }

  .bubble-text {
    font-size: 13.5px;
    line-height: 1.4;
    font-weight: 500;
    color: #ffffff;
    word-break: break-word;
  }

  .bubble-stem {
    width: 0;
    height: 0;
    border-left: 8px solid transparent;
    border-right: 8px solid transparent;
    border-top: 9px solid rgba(245, 158, 11, 0.9);
    margin-top: -1px;
  }
</style>
