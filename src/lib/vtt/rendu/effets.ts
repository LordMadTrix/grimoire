// Effets visuels ponctuels du canvas VTT, sortis de MapCanvas.svelte (étape 2 du
// découpage) : ping, texte flottant des jets, secousse d'écran, mort et sang,
// foudre, flash de dégâts, croquis et animation de projectile.
// Chaque fonction reçoit le contexte du composant (layers PIXI et états
// partagés) en premier paramètre : aucun import retour vers le composant.

import * as PIXI from 'pixi.js';
import type { FloatText, Particle, PingMarker } from '$lib/vtt/mapCanvasConst';
import { emitToPlayerView } from '$lib/api';
import { audioAcoustics } from '$lib/services/audioAcoustics';

// État de la secousse d'écran : écrit par triggerShake, lu par le ticker du composant.
export interface ShakeState {
  intensity: number;
  duration: number;
  start: number;
}

// Ce que le composant prête aux effets : ses layers et ses collections partagées.
// Les tableaux sont mutés en place (push/splice), jamais réassignés, pour que le
// composant et ce module voient toujours les mêmes instances.
export interface EffetsCtx {
  app: PIXI.Application | undefined;
  worldContainer: PIXI.Container | undefined;
  pingLayer: PIXI.Container | undefined;
  particleLayer: PIXI.Container | undefined;
  floatTextLayer: PIXI.Container | undefined;
  pingMarkers: PingMarker[];
  particles: Particle[];
  floatTexts: FloatText[];
  shake: ShakeState;
}

export function spawnPing(ctx: EffetsCtx, x: number, y: number, color?: number | string) {
  const pingLayer = ctx.pingLayer;
  if (!pingLayer) return;
  const g = new PIXI.Graphics();
  pingLayer.addChild(g);
  ctx.pingMarkers.push({ g, born: Date.now() });
  const col = typeof color === 'string' ? parseInt(color.replace('#', ''), 16) : (color ?? 0x38bdf8);
  animatePing(ctx, g, x, y, col);
}

export function animatePing(ctx: EffetsCtx, g: PIXI.Graphics, x: number, y: number, colorNum: number = 0x38bdf8) {
  let start = 0;
  const duration = 2000;
  function step(ts: number) {
    if (!start) start = ts;
    const t = Math.min((ts - start) / duration, 1);
    g.clear();

    // Easing cubic out pour propagation d'onde naturelle
    const ease = 1 - Math.pow(1 - t, 3);
    const alpha = 1 - t;

    // 1. Onde de choc principale expansive
    const r1 = 8 + ease * 46;
    g.setStrokeStyle({ width: 3 * (1 - t * 0.4), color: colorNum, alpha });
    g.circle(x, y, r1).stroke();

    // 2. Onde secondaire en écho avec léger retard temporel
    if (t > 0.12) {
      const t2 = (t - 0.12) / 0.88;
      const ease2 = 1 - Math.pow(1 - t2, 2.5);
      const r2 = 6 + ease2 * 34;
      g.setStrokeStyle({ width: 1.5, color: colorNum, alpha: (1 - t2) * 0.6 });
      g.circle(x, y, r2).stroke();
    }

    // 3. Réticule tactique (4 mires cardinaux N/S/E/W)
    const tickInner = r1 + 3;
    const tickOuter = r1 + 8;
    g.setStrokeStyle({ width: 2, color: colorNum, alpha: alpha * 0.75 });
    g.moveTo(x - tickOuter, y).lineTo(x - tickInner, y).stroke();
    g.moveTo(x + tickInner, y).lineTo(x + tickOuter, y).stroke();
    g.moveTo(x, y - tickOuter).lineTo(x, y - tickInner).stroke();
    g.moveTo(x, y + tickInner).lineTo(x, y + tickOuter).stroke();

    // 4. Balise centrale éclatante (décroissance rapide)
    const coreAlpha = Math.max(0, 1 - t * 3.5);
    if (coreAlpha > 0) {
      g.circle(x, y, 6).fill({ color: 0xffffff, alpha: coreAlpha });
      g.circle(x, y, 11).fill({ color: colorNum, alpha: coreAlpha * 0.5 });
    }

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      ctx.pingLayer?.removeChild(g);
      g.destroy();
      // Retrait en place (l'original réassignait le tableau par filter) : le
      // composant garde la même instance de tableau, contenu identique.
      for (let i = ctx.pingMarkers.length - 1; i >= 0; i--) {
        if (ctx.pingMarkers[i].g === g) ctx.pingMarkers.splice(i, 1);
      }
    }
  }
  requestAnimationFrame(step);
}

export function spawnRollText(ctx: EffetsCtx, text: string) {
  const floatTextLayer = ctx.floatTextLayer;
  const app = ctx.app;
  if (!floatTextLayer || !app) return;
  const t = new PIXI.Text({
    text,
    style: {
      fontFamily: 'Georgia, serif', fontSize: 72, fontWeight: 'bold',
      fill: 0xfbbf24, stroke: { color: 0x000000, width: 8 },
      dropShadow: { color: 0x000000, blur: 12, distance: 4, angle: Math.PI / 4, alpha: 0.8 },
    },
  });
  t.anchor.set(0.5, 0.5);
  t.x = app.screen.width / 2;
  t.y = app.screen.height / 2;
  t.scale.set(0.3);
  floatTextLayer.addChild(t);
  ctx.floatTexts.push({ t, born: Date.now(), duration: 2200 });
}

export function triggerShake(ctx: EffetsCtx, intensity = 12, duration = 400) {
  ctx.shake.intensity = intensity; ctx.shake.duration = duration; ctx.shake.start = Date.now();
}

export function spawnBloodSpatters(ctx: EffetsCtx, wx: number, wy: number, count = 8) {
  const particleLayer = ctx.particleLayer;
  if (!particleLayer) return;
  for (let i = 0; i < count; i++) {
    const g = new PIXI.Graphics().circle(0, 0, 1.5 + Math.random() * 2.5).fill({ color: 0x990000, alpha: 0.9 });
    g.x = wx; g.y = wy;
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 4;
    ctx.particles.push({
      g, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.6 + Math.random() * 0.6, type: 'blood'
    });
    particleLayer.addChild(g);
  }
}

export function spawnDeathEffect(ctx: EffetsCtx, wx: number, wy: number) {
  const pingLayer = ctx.pingLayer;
  if (!pingLayer) return;
  const skull = new PIXI.Text({ text: '💀', style: { fontSize: 34 } });
  skull.anchor.set(0.5); skull.x = wx; skull.y = wy;
  pingLayer.addChild(skull);
  spawnBloodSpatters(ctx, wx, wy, 15);
  let start = 0;
  const dur = 1400;
  function step(ts: number) {
    if (!start) start = ts;
    const t = (ts - start) / dur;
    if (t >= 1) { pingLayer?.removeChild(skull); skull.destroy(); return; }
    skull.y = wy - t * 55; skull.alpha = 1 - t; skull.scale.set(1 + t * 0.6);
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

export function triggerLightning(ctx: EffetsCtx) {
  const app = ctx.app;
  if (!app) return;
  const flash = new PIXI.Graphics().rect(0, 0, app.screen.width, app.screen.height).fill({ color: 0xffffff, alpha: 0.8 });
  app.stage.addChild(flash);
  triggerShake(ctx, 15, 200);
  setTimeout(() => {
    flash.alpha = 0.4;
    setTimeout(() => {
      app.stage.removeChild(flash);
      flash.destroy();
    }, 50);
  }, 100);
}

export function flashTokenDamage(ctx: EffetsCtx, container: PIXI.Container, damage: number) {
  spawnBloodSpatters(ctx, container.x, container.y, 6);
  const flashG = new PIXI.Graphics();
  container.addChild(flashG);
  const dmgText = new PIXI.Text({
    text: `-${damage}`,
    style: { fill: 0xff4444, fontSize: 18, fontWeight: 'bold', stroke: { color: 0x000000, width: 3 } }
  });
  dmgText.anchor.set(0.5); dmgText.y = -40;
  container.addChild(dmgText);
  let start = 0;
  const dur = 700;
  function step(ts: number) {
    if (!start) start = ts;
    const t = (ts - start) / dur;
    if (t >= 1) {
      if (container.children.includes(flashG)) container.removeChild(flashG);
      if (container.children.includes(dmgText)) container.removeChild(dmgText);
      flashG.destroy(); dmgText.destroy(); return;
    }
    flashG.clear();
    flashG.circle(0, 0, 28).fill({ color: 0xff2200, alpha: Math.max(0, 0.55 - t * 0.55) });
    dmgText.y = -40 - t * 28; dmgText.alpha = 1 - t;
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

export function spawnSketch(ctx: EffetsCtx, points: {x:number, y:number}[], color: number | string, name?: string) {
  const app = ctx.app;
  if (!app || points.length < 2) return;
  const g = new PIXI.Graphics();
  const c = typeof color === 'string' ? parseInt(color.replace('#',''), 16) : color;
  g.setStrokeStyle({ width: 4, color: c, alpha: 1, cap: 'round', join: 'round' });
  g.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
  g.stroke();

  const centerX = app.screen.width / 2;
  const centerY = app.screen.height / 2;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  points.forEach(p => {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  });
  const w = maxX - minX; const h = maxY - minY;

  const container = new PIXI.Container();
  container.addChild(g);
  g.x = -minX - w/2; g.y = -minY - h/2;

  container.x = centerX; container.y = centerY;
  app.stage.addChild(container);

  if (name) {
    const t = new PIXI.Text({ text: `Croquis de ${name}`, style: { fill: c, fontSize: 14, fontWeight: 'bold', stroke: { color: 0x000000, width: 3 } } });
    t.anchor.set(0.5); t.y = -h/2 - 20;
    container.addChild(t);
  }

  let start = 0;
  const dur = 4000;
  const stage = app.stage;
  function step(ts: number) {
    if (!start) start = ts;
    const t = (ts - start) / dur;
    if (t >= 1) { stage.removeChild(container); container.destroy({ children: true }); return; }
    if (t > 0.8) container.alpha = (1 - t) / 0.2;
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

export function spawnProjectile(
  ctx: EffetsCtx,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  type: 'arrow' | 'fire' | 'magic' | 'lightning' = 'arrow'
) {
  const worldContainer = ctx.worldContainer;
  if (!worldContainer) return;
  audioAcoustics.playProjectileSound(type);

  const color = type === 'fire' ? 0xf97316 : type === 'lightning' ? 0x06b6d4 : type === 'magic' ? 0xa855f7 : 0xe2e8f0;
  const g = new PIXI.Graphics();
  worldContainer.addChild(g);

  const startTime = performance.now();
  const duration = 280;

  const animate = (time: number) => {
    const elapsed = time - startTime;
    const progress = Math.min(1, elapsed / duration);
    g.clear();

    const curX = fromX + (toX - fromX) * progress;
    const curY = fromY + (toY - fromY) * progress;
    const trailX = fromX + (toX - fromX) * Math.max(0, progress - 0.22);
    const trailY = fromY + (toY - fromY) * Math.max(0, progress - 0.22);

    g.setStrokeStyle({ width: type === 'fire' ? 6 : 4, color, alpha: 0.85 * (1 - progress * 0.3) });
    g.moveTo(trailX, trailY);
    g.lineTo(curX, curY);
    g.stroke();

    g.circle(curX, curY, type === 'fire' ? 8 : 5).fill({ color: 0xffffff, alpha: 0.95 });
    g.circle(curX, curY, type === 'fire' ? 12 : 8).fill({ color, alpha: 0.5 });

    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      g.clear();
      g.circle(toX, toY, 20).fill({ color, alpha: 0.6 });
      g.circle(toX, toY, 10).fill({ color: 0xffffff, alpha: 0.9 });
      setTimeout(() => {
        if (worldContainer) worldContainer.removeChild(g);
        g.destroy();
      }, 120);
    }
  };
  requestAnimationFrame(animate);

  emitToPlayerView('vtt:projectile', { fromX, fromY, toX, toY, type });
}
