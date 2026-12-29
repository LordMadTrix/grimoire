// Boucle de rendu principale (ticker PIXI), sortie de MapCanvas.svelte
// (étape 7 du découpage) : glissement fluide des pions (lerp), animations
// actives des jetons, visibilité côté joueur, particules, anneau de tour,
// halo et bulle de dialogue, halo des sorts, dérive du brouillard,
// éclairage dynamique throttlé, secousse d'écran, météo et foudre,
// textes flottants et minimap.
// Le composant installe la boucle une fois l'application PIXI créée ;
// le fournisseur de contexte est appelé au début de chaque frame, pour
// refléter les props et états courants du composant — aucun import
// retour vers le composant.
//
// ⚠️ État caché sur les conteneurs : la boucle lit __targetX/__targetY,
// posés par rendu/tokens.ts sur chaque conteneur de jeton (sa position
// cible), pour interpoler la position affichée (lerp × 0,25 par frame,
// saut direct sous 0,8 px d'écart, ou copie immédiate si les animations
// de jetons sont coupées). Ne pas renommer ni déplacer ces propriétés
// sans toucher aux deux modules à la fois.

import * as PIXI from 'pixi.js';
import type { FowShape, Token, WallDef } from '$lib/stores/vtt.svelte';
import { vttStore } from '$lib/stores/vtt.svelte';
import { updateDynamicLighting, hasLineOfSight, isPointInFieldOfView } from '$lib/vtt/lighting';
import { triggerLightning } from '$lib/vtt/rendu/effets';
import type { EffetsCtx, ShakeState } from '$lib/vtt/rendu/effets';
import type { FloatText, Particle, WeatherParticle } from '$lib/vtt/mapCanvasConst';

// Position et contenu de la bulle de dialogue VTT, projetés en
// coordonnées écran par la boucle et consommés par le template du
// composant.
export interface SpeechBubbleState {
  x: number;
  y: number;
  text: string;
  speaker: string;
  visible: boolean;
}

// Ce que le composant prête à la boucle de rendu.
// — Layers et collections partagées : des références mutées en place
//   (sprites déplacés, particules ajoutées et retirées), jamais
//   réassignées, pour que le composant et ce module voient toujours
//   les mêmes instances.
// — Props et états lus à chaque frame : le fournisseur de contexte
//   est appelé au début de chaque frame, il reflète donc les valeurs
//   courantes.
// — Accesseurs (get/set) : les deux états réactifs que la boucle
//   écrit (compteur FPS affiché par le template, bulle de dialogue)
//   doivent atteindre les $state du composant, pas une copie figée.
// — Fonctions du composant : la barre d'actions du pion sélectionné
//   (positionnée en DOM) et le fournisseur du contexte des effets,
//   pour déclencher la foudre météo sans import retour.
export interface BoucleCtx {
  vignetteSprite: PIXI.Sprite | null;
  worldContainer: PIXI.Container | undefined;
  backgroundSprite: PIXI.Sprite | null;
  tokenSprites: Map<string, PIXI.Container>;
  dragOffsets: Map<string, { dx: number; dy: number }>;
  particles: Particle[];
  particleLayer: PIXI.Container;
  spellContainers: Map<string, PIXI.Container>;
  fowSprite: PIXI.Sprite | null;
  dynamicLightLayer: PIXI.Container | undefined;
  weatherG: PIXI.Graphics | undefined;
  weatherParticles: WeatherParticle[];
  floatTexts: FloatText[];
  floatTextLayer: PIXI.Container | undefined;
  shakeState: ShakeState;
  minimapCanvas: HTMLCanvasElement | null;
  minimapImg: HTMLImageElement | null;
  tokens: Token[];
  isGM: boolean;
  gridSize: number;
  walls: WallDef[];
  fowEnabled: boolean;
  fowShapes: FowShape[];
  weather: string;
  activeTokenId: string | null;
  draggedTokenId: string | null;
  singleSelectedToken: Token | null;
  minimapImgReady: boolean;
  updateSelectedTokenBar: () => void;
  effetsCtx: () => EffetsCtx;
  get currentFps(): number;
  set currentFps(value: number);
  get speechBubbleScreen(): SpeechBubbleState;
  set speechBubbleScreen(value: SpeechBubbleState);
}

// Un jeton est-il révélé à la position (tx, ty) par le brouillard de
// guerre ? Fonction pure des formes de brouillard. Son seul appelant
// était la boucle (visibilité côté joueur) : elle l'a donc suivie ici
// plutôt que de rester dans le composant comme un rappel de plus dans
// le contexte.
export function isTokenRevealed(fowEnabled: boolean, fowShapes: FowShape[], tx: number, ty: number): boolean {
  if (!fowEnabled) return true;
  function covers(s: FowShape): boolean {
    if (s.type === 'circle') {
      const dx = tx - s.x, dy = ty - s.y;
      return Math.sqrt(dx * dx + dy * dy) <= (s.radius ?? 0);
    }
    const w = s.width ?? 0, h = s.height ?? 0;
    const x1 = w >= 0 ? s.x : s.x + w;
    const y1 = h >= 0 ? s.y : s.y + h;
    return tx >= x1 && tx <= x1 + Math.abs(w) && ty >= y1 && ty <= y1 + Math.abs(h);
  }
  // Le token est révélé s'il est dans une zone reveal ET pas dans une zone hide (hide masque un reveal)
  const inReveal = fowShapes.some(s => s.op === 'reveal' && covers(s));
  if (!inReveal) return false;
  const inHide = fowShapes.some(s => s.op === 'hide' && covers(s));
  return !inHide;
}

// Installe la boucle de rendu sur le ticker de l'application PIXI.
// Les trois compteurs de throttle (visibilité joueur 150 ms, éclairage
// dynamique ~33 ms, télémétrie FPS 2 s) vivent dans cette closure :
// la boucle était leur seul usage dans le composant.
// L'initialisation PIXI (création de l'application et des layers)
// reste dans l'onMount du composant : seule la boucle est installée
// ici, pas le montage.
export function installerBoucleRendu(app: PIXI.Application, fournirCtx: () => BoucleCtx) {
  let lastVisibilityCheck = 0;
  let lastLightingTime = 0;
  let lastFpsCalc = 0;

  app.ticker.add(() => {
    const ctx = fournirCtx();
    const {
      vignetteSprite, worldContainer, backgroundSprite,
      tokenSprites, dragOffsets, particles, particleLayer,
      spellContainers, fowSprite, dynamicLightLayer,
      weatherG, weatherParticles, floatTexts, floatTextLayer,
      shakeState, minimapCanvas, minimapImg,
      tokens, isGM, gridSize, walls, fowEnabled, fowShapes, weather,
      activeTokenId, draggedTokenId, singleSelectedToken, minimapImgReady,
      updateSelectedTokenBar, effetsCtx,
    } = ctx;
    const now = Date.now();
    const tStart = performance.now();

    if (vignetteSprite) {
      vignetteSprite.visible = vttStore.showVignette;
      if (vignetteSprite.visible && (vignetteSprite.width !== app.screen.width || vignetteSprite.height !== app.screen.height)) {
        vignetteSprite.width = app.screen.width;
        vignetteSprite.height = app.screen.height;
        vignetteSprite.x = 0;
        vignetteSprite.y = 0;
      }
    }
    if (vttStore.showFps && now - lastFpsCalc >= 2000) {
      lastFpsCalc = now;
      ctx.currentFps = Math.round(app.ticker.FPS);
      if (typeof window !== 'undefined') (window as any).__VTT_FPS = ctx.currentFps;
      console.warn(`[VTT TELEMETRY] FPS: ${ctx.currentFps} | Delta: ${app.ticker.deltaMS.toFixed(1)}ms | Screen: ${app.screen.width}x${app.screen.height}`);
    }

    if (singleSelectedToken) {
      updateSelectedTokenBar();
    }

    // ── Glissement fluide des pions vers leur position cible (Lerp 60 FPS ou saut direct) ──
    for (const [id, c] of tokenSprites) {
      // IMPORTANT: Ne pas interpoler si le token est actuellement attrapé et déplacé par le MJ !
      if (id === draggedTokenId || dragOffsets.has(id)) continue;
      const tx = (c as any).__targetX;
      const ty = (c as any).__targetY;
      if (tx !== undefined && ty !== undefined) {
        if (!vttStore.tokenAnimations) {
          c.x = tx;
          c.y = ty;
          continue;
        }
        const dx = tx - c.x;
        const dy = ty - c.y;
        if (Math.abs(dx) > 0.8 || Math.abs(dy) > 0.8) {
          c.x += dx * 0.25;
          c.y += dy * 0.25;
        } else {
          c.x = tx;
          c.y = ty;
        }
      }
    }

    // ── Animations actives des Tokens ───────────────────────
    const shouldCheckVisibility = !isGM && (now - lastVisibilityCheck >= 150);
    if (shouldCheckVisibility) lastVisibilityCheck = now;

    for (const token of tokens) {
      const container = tokenSprites.get(token.id);
      if (!container) continue;

      // Animations actives ciblées (sans osciller inutilement tous les pions inactifs)
      if (token.animation === 'attack') {
        const progress = (now % 350) / 350;
        const jump = Math.sin(progress * Math.PI) * 14;
        container.pivot.y = jump;
      } else if (token.animation === 'hit' || (token as any).animation === 'shake' || (token as any).animation === 'damage') {
        const shake = (Math.random() - 0.5) * 8;
        container.pivot.x = shake;
        container.alpha = Math.sin(now / 40) > 0 ? 0.6 : 1;
      } else if ((token as any).animation === 'cast') {
        const levitate = Math.sin(now / 150) * 8;
        container.pivot.y = -6 + levitate;
      } else {
        container.pivot.x = 0;
        container.pivot.y = 0;
        if (isGM) {
          container.alpha = token.visible === false ? 0.45 : 1;
          // Badge discret '👁️‍🗨️' pour le MJ indiquant que le token est dissimulé aux joueurs
          let stealthBadge = (container as any).__stealthBadge as PIXI.Text | undefined;
          if (token.visible === false) {
            if (!stealthBadge) {
              stealthBadge = new PIXI.Text({
                text: '👁️‍🗨️',
                style: { fontSize: 13, stroke: { color: 0x000000, width: 2 } }
              });
              stealthBadge.anchor.set(0.5);
              stealthBadge.y = -token.size / 2 - 13;
              stealthBadge.alpha = 0.8;
              container.addChild(stealthBadge);
              (container as any).__stealthBadge = stealthBadge;
            }
            stealthBadge.visible = true;
          } else if (stealthBadge) {
            stealthBadge.visible = false;
          }
        } else {
          container.alpha = 1;
        }
      }

      // ── Visibilité côté joueur (vue joueur ou vue mobile - throttlé à 150ms) ──
      if (!isGM && shouldCheckVisibility) {
        const isCondInvisible = token.conditions?.includes('invisible');
        const gmForcedVisible = token.visible === true;
        const inFow = isTokenRevealed(fowEnabled, fowShapes, token.x, token.y);
        const inVision = tokens.some(t => {
          // Seuls les tokens alliés / PJ qui ont une vision révèlent les tokens aux joueurs
          if (t.isEnemy || !t.visionRange || t.visionRange <= 0) return false;
          const dist = Math.sqrt((token.x - t.x) ** 2 + (token.y - t.y) ** 2);
          if (dist > t.visionRange * gridSize) return false;

          // Champ de vision conique (FOV) si le token PJ a un angle défini (< 360°)
          const fov = t.visionAngle ?? 360;
          const rot = t.rotation ?? t.physicalRotation ?? 0;
          if (dist > gridSize * 0.8 && !isPointInFieldOfView(t.x, t.y, rot, fov, token.x, token.y)) {
            return false;
          }

          // Ligne de vue directe bloquée par les murs (Line of Sight)
          if (!hasLineOfSight(t.x, t.y, token.x, token.y, walls)) {
            return false;
          }

          return true;
        });

        if (isCondInvisible) {
          container.visible = false;
        } else if (gmForcedVisible) {
          // Révélé explicitement par le MJ : visible si découvert dans le brouillard ou sans FOW
          container.visible = fowEnabled ? (inFow || inVision) : true;
        } else {
          // Dissimulé par défaut (ajouté par le MJ) : apparaît UNIQUEMENT en portée visuelle directe d'un PJ !
          container.visible = inVision;
        }
      }
    }

    // ── Particles (Blood, Auras) ─────────────────────────────
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= 0.02;
      p.g.x += p.vx;
      p.g.y += p.vy;
      p.g.alpha = Math.max(0, p.life);
      if (p.life <= 0) {
        particleLayer.removeChild(p.g);
        p.g.destroy();
        particles.splice(i, 1);
      }
    }

    // ── Turn ring ────────────────────────────────────────────
    const activeId = activeTokenId;
    for (const [id, c] of tokenSprites) {
      const ring = (c as any).__turnRing as PIXI.Graphics | undefined;
      if (ring && id !== activeId) {
        c.removeChild(ring); ring.destroy(); delete (c as any).__turnRing;
      }
    }
    if (activeId) {
      const container = tokenSprites.get(activeId);
      const token = tokens.find(t => t.id === activeId);
      if (container && token) {
        let ring = (container as any).__turnRing as PIXI.Graphics | undefined;
        if (!ring) {
          ring = new PIXI.Graphics();
          const r = token.size / 2;
          ring.setStrokeStyle({ width: 5, color: 0xfbbf24, alpha: 1 });
          ring.circle(0, 0, r + 7).stroke();
          container.addChildAt(ring, 0);
          (container as any).__turnRing = ring;
        }
        ring.alpha = 0.45 + 0.55 * Math.sin(now / 320);
      }
    }

    // ── Halo Vocal & Positionnement Bulle de Dialogue VTT ─────
    const speakingTokenId = vttStore.activeSpeechBubble?.tokenId;
    for (const [id, c] of tokenSprites) {
      const halo = (c as any).__speechHalo as PIXI.Graphics | undefined;
      if (halo && id !== speakingTokenId) {
        c.removeChild(halo); halo.destroy(); delete (c as any).__speechHalo;
      }
    }
    if (speakingTokenId) {
      const container = tokenSprites.get(speakingTokenId);
      const token = tokens.find(t => t.id === speakingTokenId);
      if (container && token) {
        let halo = (container as any).__speechHalo as PIXI.Graphics | undefined;
        if (!halo) {
          halo = new PIXI.Graphics();
          container.addChildAt(halo, 0);
          (container as any).__speechHalo = halo;
        }
        halo.clear();
        const r = token.size / 2;
        const pulse = (Math.sin(now / 160) + 1) * 0.5; // 0..1
        halo.circle(0, 0, r + 8 + pulse * 10).fill({ color: 0x38bdf8, alpha: 0.18 + pulse * 0.2 });
        halo.setStrokeStyle({ width: 3, color: 0x67e8f9, alpha: 0.7 + pulse * 0.3 });
        halo.circle(0, 0, r + 6 + pulse * 6).stroke();
      }
    }

    // Synchroniser la position écran de la bulle de dialogue
    if (vttStore.activeSpeechBubble && worldContainer && app?.canvas) {
      const bubble = vttStore.activeSpeechBubble;
      let bx = bubble.x;
      let by = bubble.y;
      let bSize = 50;
      if (bubble.tokenId) {
        const tok = tokens.find(t => t.id === bubble.tokenId);
        if (tok) {
          bx = tok.x;
          by = tok.y;
          bSize = tok.size;
        }
      }
      if (bx !== undefined && by !== undefined) {
        const canvasRect = app.canvas.getBoundingClientRect();
        ctx.speechBubbleScreen = {
          x: canvasRect.left + worldContainer.x + bx * worldContainer.scale.x,
          y: canvasRect.top + worldContainer.y + (by - bSize / 2) * worldContainer.scale.y - 12,
          text: bubble.text,
          speaker: bubble.speakerName,
          visible: true
        };
      } else {
        ctx.speechBubbleScreen.visible = false;
      }
    } else if (ctx.speechBubbleScreen.visible) {
      ctx.speechBubbleScreen.visible = false;
    }

    // ── Spell glow (Modulation alpha GPU pure sans aucune réallocation) ──
    for (const [, c] of spellContainers) {
      c.alpha = 0.75 + 0.25 * Math.sin(now / 350);
    }

    // ── Fog drift (mouvement subtil du brouillard sans invalidation de filtre) ──
    if (fowSprite && fowSprite.visible) {
      fowSprite.alpha = isGM ? 0.55 : 0.90;
    }

    // ── Dynamic Lighting & Torch Flicker (throttlé à 30 FPS pour soulager le GPU) ──
    if (dynamicLightLayer) {
      const hasLights = tokens.some(t => (t.lightRadius && t.lightRadius > 0) || t.darkvision) || (vttStore.lights && vttStore.lights.length > 0);
      if (hasLights) {
        if (now - lastLightingTime >= 33) {
          lastLightingTime = now;
          updateDynamicLighting(dynamicLightLayer, tokens, vttStore.lights || [], now / 1000);
        }
      } else if (dynamicLightLayer.children.length > 0) {
        dynamicLightLayer.removeChildren().forEach(c => c.destroy());
      }
    }



    // ── Screen shake ─────────────────────────────────────────
    if (shakeState.intensity > 0) {
      const elapsed = now - shakeState.start;
      if (elapsed < shakeState.duration) {
        const current = shakeState.intensity * (1 - elapsed / shakeState.duration);
        app.stage.x = (Math.random() - 0.5) * 2 * current;
        app.stage.y = (Math.random() - 0.5) * 2 * current;
      } else {
        app.stage.x = 0; app.stage.y = 0; shakeState.intensity = 0;
      }
    }


    // ── Weather particles & Lightning ─────────────────────────
    if (weather !== 'none' && weatherG) {
      const W = app.screen.width;
      const H = app.screen.height;

      if (weather === 'storm' && Math.random() < 0.004) {
        triggerLightning(effetsCtx());
      }

      if (weather === 'rain' || weather === 'storm') {
        for (let i = 0; i < 7; i++) {
          weatherParticles.push({ x: Math.random() * W * 1.3 - W * 0.15, y: -15, vx: -2, vy: 22, alpha: 0.4 + Math.random() * 0.4, size: 0.5 });
        }
      } else if (weather === 'snow') {
        if (weatherParticles.length < 180) {
          weatherParticles.push({ x: Math.random() * W, y: -8, vx: (Math.random() - 0.5), vy: 0.8 + Math.random() * 0.8, alpha: 0.6 + Math.random() * 0.4, size: 2 + Math.random() * 3 });
        }
      } else if (weather === 'fog') {
        if (weatherParticles.length < 25) {
          weatherParticles.push({ x: -100, y: Math.random() * H * 0.8 + H * 0.1, vx: 0.4 + Math.random() * 0.4, vy: (Math.random() - 0.5) * 0.3, alpha: 0, size: 80 + Math.random() * 100 });
        }
      } else if (weather === 'embers') {
        if (Math.random() < 0.35) {
          weatherParticles.push({ x: Math.random() * W, y: H + 8, vx: (Math.random() - 0.5) * 1.5, vy: -2.5 - Math.random() * 2, alpha: 0.7 + Math.random() * 0.3, size: 2 + Math.random() * 2 });
        }
      }
      weatherG.clear();
      for (let i = weatherParticles.length - 1; i >= 0; i--) {
        const p = weatherParticles[i];
        p.x += p.vx; p.y += p.vy;
        if (weather === 'rain' || weather === 'storm') {
          if (p.y > H + 15) { weatherParticles.splice(i, 1); continue; }
          weatherG.setStrokeStyle({ width: weather === 'storm' ? 2.0 : 1.5, color: 0x88aaff, alpha: p.alpha });
          weatherG.moveTo(p.x, p.y).lineTo(p.x + p.vx * 2.5, p.y + p.vy * 2.5).stroke();
        } else if (weather === 'snow') {
          if (p.y > H + 10) { weatherParticles.splice(i, 1); continue; }
          p.vx += (Math.random() - 0.5) * 0.08;
          weatherG.circle(p.x, p.y, p.size).fill({ color: 0xffffff, alpha: p.alpha });
        } else if (weather === 'fog') {
          p.alpha = Math.min(0.07, p.alpha + 0.0008);
          if (p.x - p.size > W) { weatherParticles.splice(i, 1); continue; }
          weatherG.circle(p.x, p.y, p.size).fill({ color: 0x8899cc, alpha: p.alpha });
        } else if (weather === 'embers') {
          p.alpha -= 0.004;
          p.vy += (Math.random() - 0.5) * 0.15;
          if (p.y < -10 || p.alpha <= 0) { weatherParticles.splice(i, 1); continue; }
          const flicker = 0.7 + 0.3 * Math.sin(now / 120 + p.x);
          weatherG.circle(p.x, p.y, p.size).fill({ color: 0xff5500, alpha: p.alpha * flicker });
        }
      }
      if (weatherParticles.length > 600) weatherParticles.splice(0, weatherParticles.length - 600);
    } else if (weatherG && weatherParticles.length > 0) {
      weatherG.clear();
      for (let i = weatherParticles.length - 1; i >= 0; i--) {
        const p = weatherParticles[i];
        p.alpha -= 0.04; p.x += p.vx; p.y += p.vy;
        if (p.alpha <= 0) { weatherParticles.splice(i, 1); continue; }
        weatherG.circle(p.x, p.y, p.size).fill({ color: 0xffffff, alpha: p.alpha });
      }
    } else if (weatherG) {
      weatherG.clear();
    }

    // ── Float texts (dice rolls) ─────────────────────────────
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      const elapsed = now - ft.born;
      const progress = elapsed / ft.duration;
      if (progress >= 1) {
        floatTextLayer?.removeChild(ft.t);
        ft.t.destroy();
        floatTexts.splice(i, 1);
        continue;
      }
      // Pop in (0→0.3s) then float up and fade (0.3→1)
      if (progress < 0.15) {
        ft.t.scale.set(0.3 + progress / 0.15 * 0.7);
        ft.t.alpha = progress / 0.15;
      } else {
        ft.t.scale.set(1 - (progress - 0.15) * 0.3);
        ft.t.alpha = 1 - ((progress - 0.15) / 0.85) * 0.95;
        ft.t.y -= 0.8;
      }
    }

    // ── Minimap ──────────────────────────────────────────────
    if (isGM && vttStore.showMinimap && minimapCanvas && minimapImgReady && minimapImg && backgroundSprite && worldContainer) {
      const mCtx = minimapCanvas.getContext('2d');
      if (mCtx) {
        const mW = minimapCanvas.width;
        const mH = minimapCanvas.height;
        const imgW = backgroundSprite.texture.width;
        const imgH = backgroundSprite.texture.height;

        // Fit image in minimap
        const ratio = Math.min(mW / imgW, mH / imgH);
        const dw = imgW * ratio;
        const dh = imgH * ratio;
        const ox = (mW - dw) / 2;
        const oy = (mH - dh) / 2;

        mCtx.clearRect(0, 0, mW, mH);
        mCtx.fillStyle = '#0a0c10';
        mCtx.fillRect(0, 0, mW, mH);
        mCtx.drawImage(minimapImg, ox, oy, dw, dh);

        // Viewport rectangle in minimap space
        const wScale = worldContainer.scale.x;
        const vx = ox + (-worldContainer.x / wScale) * ratio;
        const vy = oy + (-worldContainer.y / wScale) * ratio;
        const vw = (app.screen.width / wScale) * ratio;
        const vh = (app.screen.height / wScale) * ratio;

        mCtx.strokeStyle = 'rgba(229,168,83,0.9)';
        mCtx.lineWidth = 1.5;
        mCtx.strokeRect(vx, vy, vw, vh);
        mCtx.fillStyle = 'rgba(229,168,83,0.06)';
        mCtx.fillRect(vx, vy, vw, vh);
      }
    }

    const tEnd = performance.now();
    if (tEnd - tStart > 5) {
      console.warn(`[TICKER SLOW] ${(tEnd - tStart).toFixed(1)}ms`);
    }
  });
}
