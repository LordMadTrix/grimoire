// Rendus canvas sans état, sortis de MapCanvas.svelte : portraits ronds des pions et vignette de bord d'écran.

import * as PIXI from 'pixi.js';

export function renderCircularPortrait(img: HTMLImageElement | null, isPlayer: boolean, playerColor: number = 0x22c55e, playerName: string = ''): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;

  // Découpe circulaire nette
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 256, 248, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  // Fond de couleur pour éviter tout trou noir
  ctx.fillStyle = isPlayer ? '#166534' : ('#' + (playerColor || 0x1e293b).toString(16).padStart(6, '0'));
  ctx.fillRect(0, 0, 512, 512);

  let hasDrawn = false;
  if (img && img.complete && img.naturalWidth > 0) {
    try {
      ctx.drawImage(img, 0, 0, 512, 512);
      hasDrawn = true;
    } catch (e) {
      console.warn('Canvas drawImage portrait error:', e);
    }
  }

  // Fallback avec l'initiale si l'image est manquante ou vide
  if (!hasDrawn && playerName) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 240px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(playerName.charAt(0).toUpperCase(), 256, 266);
  }
  ctx.restore();

  // Anneau de couleur lumineux
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.strokeStyle = isPlayer ? '#22c55e' : ('#' + (playerColor || 0x3b82f6).toString(16).padStart(6, '0'));
  ctx.lineWidth = 14;
  ctx.stroke();

  // Filet doré intérieur
  ctx.beginPath();
  ctx.arc(256, 256, 238, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  return cv;
}

export function createVignetteSprite(): PIXI.Sprite {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.22, s / 2, s / 2, s * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.40)');
    g.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  const sprite = new PIXI.Sprite(PIXI.Texture.from(cv));
  sprite.eventMode = 'none';
  return sprite;
}
