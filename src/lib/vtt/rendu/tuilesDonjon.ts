// Dessin des tuiles du générateur de donjon, sorti de MapCanvas.svelte (sans état).

import * as PIXI from 'pixi.js';
import type { TileType } from '$lib/stores/vtt.svelte';

// ── Dungeon Tiles ─────────────────────────────────────────────────
export function drawTileGraphics(g: PIXI.Graphics, type: TileType, x: number, y: number, size: number) {
  switch (type) {
    case 'floor_stone':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.setStrokeStyle({ width: 1, color: 0x6b7280, alpha: 0.5 });
      g.moveTo(x + size / 2, y).lineTo(x + size / 2, y + size).stroke();
      g.moveTo(x, y + size / 2).lineTo(x + size, y + size / 2).stroke();
      break;
    case 'wall_stone':
      g.rect(x, y, size, size).fill(0x374151);
      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.rect(x + 2, y + 2, size / 2 - 3, size / 2 - 3).fill(0x4b5563).stroke();
      g.rect(x + size / 2 + 1, y + 2, size / 2 - 3, size / 2 - 3).fill(0x4b5563).stroke();
      g.rect(x + 2, y + size / 2 + 1, size / 2 - 3, size / 2 - 3).fill(0x4b5563).stroke();
      g.rect(x + size / 2 + 1, y + size / 2 + 1, size / 2 - 3, size / 2 - 3).fill(0x4b5563).stroke();
      break;
    case 'wall_horizontal':
    case 'wall_horizontal_torch': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const wallH = size * 0.4;
      const wallY = y + size * 0.3;
      g.rect(x, wallY, size, wallH).fill(0x374151);
      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.moveTo(x, wallY).lineTo(x + size, wallY).stroke();
      g.moveTo(x, wallY + wallH).lineTo(x + size, wallY + wallH).stroke();

      if (type === 'wall_horizontal_torch') {
        g.circle(x + size * 0.5, y + size * 0.15, size * 0.35).fill({ color: 0xf59e0b, alpha: 0.3 });
        g.rect(x + size * 0.44, y + size * 0.22, size * 0.12, size * 0.12).fill(0x1f2937);
        g.moveTo(x + size * 0.44, y + size * 0.22).lineTo(x + size * 0.5, y + size * 0.08).lineTo(x + size * 0.56, y + size * 0.22).fill({ color: 0xea580c });
        g.circle(x + size * 0.5, y + size * 0.18, size * 0.04).fill({ color: 0xf59e0b });
      }
      break;
    }
    case 'wall_vertical':
    case 'wall_vertical_torch': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const wallW = size * 0.4;
      const wallX = x + size * 0.3;
      g.rect(wallX, y, wallW, size).fill(0x374151);
      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.moveTo(wallX, y).lineTo(wallX, y + size).stroke();
      g.moveTo(wallX + wallW, y).lineTo(wallX + wallW, y + size).stroke();

      if (type === 'wall_vertical_torch') {
        g.circle(x + size * 0.15, y + size * 0.5, size * 0.35).fill({ color: 0xf59e0b, alpha: 0.3 });
        g.rect(x + size * 0.22, y + size * 0.44, size * 0.12, size * 0.12).fill(0x1f2937);
        g.moveTo(x + size * 0.22, y + size * 0.44).lineTo(x + size * 0.08, y + size * 0.5).lineTo(x + size * 0.22, y + size * 0.56).fill({ color: 0xea580c });
        g.circle(x + size * 0.18, y + size * 0.5, size * 0.04).fill({ color: 0xf59e0b });
      }
      break;
    }
    case 'wall_corner_tl': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const x03 = x + size * 0.3;
      const x07 = x + size * 0.7;
      const y03 = y + size * 0.3;
      const y07 = y + size * 0.7;

      g.moveTo(x03, y + size)
       .lineTo(x03, y03)
       .lineTo(x + size, y03)
       .lineTo(x + size, y07)
       .lineTo(x07, y07)
       .lineTo(x07, y + size)
       .closePath()
       .fill(0x374151);

      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.moveTo(x03, y + size).lineTo(x03, y03).lineTo(x + size, y03).stroke();
      g.moveTo(x07, y + size).lineTo(x07, y07).lineTo(x + size, y07).stroke();
      break;
    }
    case 'wall_corner_tr': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const x03 = x + size * 0.3;
      const x07 = x + size * 0.7;
      const y03 = y + size * 0.3;
      const y07 = y + size * 0.7;

      g.moveTo(x, y03)
       .lineTo(x07, y03)
       .lineTo(x07, y + size)
       .lineTo(x03, y + size)
       .lineTo(x03, y07)
       .lineTo(x, y07)
       .closePath()
       .fill(0x374151);

      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.moveTo(x, y03).lineTo(x07, y03).lineTo(x07, y + size).stroke();
      g.moveTo(x, y07).lineTo(x03, y07).lineTo(x03, y + size).stroke();
      break;
    }
    case 'wall_corner_bl': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const x03 = x + size * 0.3;
      const x07 = x + size * 0.7;
      const y03 = y + size * 0.3;
      const y07 = y + size * 0.7;

      g.moveTo(x03, y)
       .lineTo(x03, y07)
       .lineTo(x + size, y07)
       .lineTo(x + size, y03)
       .lineTo(x07, y03)
       .lineTo(x07, y)
       .closePath()
       .fill(0x374151);

      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.moveTo(x03, y).lineTo(x03, y07).lineTo(x + size, y07).stroke();
      g.moveTo(x07, y).lineTo(x07, y03).lineTo(x + size, y03).stroke();
      break;
    }
    case 'wall_corner_br': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const x03 = x + size * 0.3;
      const x07 = x + size * 0.7;
      const y03 = y + size * 0.3;
      const y07 = y + size * 0.7;

      g.moveTo(x, y07)
       .lineTo(x07, y07)
       .lineTo(x07, y)
       .lineTo(x03, y)
       .lineTo(x03, y03)
       .lineTo(x, y03)
       .closePath()
       .fill(0x374151);

      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.moveTo(x, y07).lineTo(x07, y07).lineTo(x07, y).stroke();
      g.moveTo(x, y03).lineTo(x03, y03).lineTo(x03, y).stroke();
      break;
    }
    case 'door_horizontal': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const wallH = size * 0.4;
      const wallY = y + size * 0.3;
      g.rect(x, wallY, size * 0.15, wallH).fill(0x374151);
      g.rect(x + size * 0.85, wallY, size * 0.15, wallH).fill(0x374151);

      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.rect(x, wallY, size * 0.15, wallH).stroke();
      g.rect(x + size * 0.85, wallY, size * 0.15, wallH).stroke();

      const doorY = y + size * 0.35;
      const doorH = size * 0.3;
      g.rect(x + size * 0.15, doorY, size * 0.7, doorH).fill(0x8b5a2b);
      g.rect(x + size * 0.15, doorY, size * 0.7, doorH).stroke();

      g.circle(x + size * 0.5, y + size * 0.5, size * 0.04).fill(0xfbbf24);
      break;
    }
    case 'door_vertical': {
      g.rect(x, y, size, size).fill(0x9ca3af);
      const wallW = size * 0.4;
      const wallX = x + size * 0.3;
      g.rect(wallX, y, wallW, size * 0.15).fill(0x374151);
      g.rect(wallX, y + size * 0.85, wallW, size * 0.15).fill(0x374151);

      g.setStrokeStyle({ width: 2, color: 0x1f2937, alpha: 1 });
      g.rect(wallX, y, wallW, size * 0.15).stroke();
      g.rect(wallX, y + size * 0.85, wallW, size * 0.15).stroke();

      const doorX = x + size * 0.35;
      const doorW = size * 0.3;
      g.rect(doorX, y + size * 0.15, doorW, size * 0.7).fill(0x8b5a2b);
      g.rect(doorX, y + size * 0.15, doorW, size * 0.7).stroke();

      g.circle(x + size * 0.5, y + size * 0.5, size * 0.04).fill(0xfbbf24);
      break;
    }
    case 'floor_wood':
      g.rect(x, y, size, size).fill(0x92400e);
      g.setStrokeStyle({ width: 1, color: 0xb45309, alpha: 0.6 });
      for (let i = 1; i < 4; i++) {
        g.moveTo(x, y + size * i / 4).lineTo(x + size, y + size * i / 4).stroke();
      }
      break;
    case 'wall_wood':
      g.rect(x, y, size, size).fill(0x713f12);
      g.setStrokeStyle({ width: 2, color: 0x92400e, alpha: 1 });
      for (let i = 1; i < 4; i++) {
        g.moveTo(x + size * i / 4, y).lineTo(x + size * i / 4, y + size).stroke();
      }
      break;
    case 'water':
      g.rect(x, y, size, size).fill(0x1d4ed8);
      g.setStrokeStyle({ width: 1, color: 0x3b82f6, alpha: 0.7 });
      g.moveTo(x, y + size * 0.3).bezierCurveTo(x + size * 0.3, y + size * 0.2, x + size * 0.7, y + size * 0.4, x + size, y + size * 0.3).stroke();
      g.moveTo(x, y + size * 0.6).bezierCurveTo(x + size * 0.3, y + size * 0.5, x + size * 0.7, y + size * 0.7, x + size, y + size * 0.6).stroke();
      break;
    case 'lava':
      g.rect(x, y, size, size).fill(0xea580c);
      g.ellipse(x + size * 0.3, y + size * 0.4, size * 0.2, size * 0.15).fill(0xc2410c);
      g.ellipse(x + size * 0.7, y + size * 0.6, size * 0.15, size * 0.12).fill(0xc2410c);
      break;
    case 'void':
      g.rect(x, y, size, size).fill(0x111827);
      break;
    case 'door_closed':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.rect(x + size * 0.2, y + size * 0.1, size * 0.6, size * 0.8).fill(0x92400e);
      g.setStrokeStyle({ width: 1, color: 0x713f12, alpha: 1 });
      g.rect(x + size * 0.2, y + size * 0.1, size * 0.6, size * 0.8).stroke();
      g.circle(x + size * 0.65, y + size * 0.5, size * 0.05).fill(0xfbbf24);
      break;
    case 'door_open':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.rect(x + size * 0.05, y + size * 0.1, size * 0.15, size * 0.8).fill(0x92400e);
      g.setStrokeStyle({ width: 1, color: 0x111827, alpha: 0.5 });
      g.rect(x + size * 0.05, y + size * 0.1, size * 0.15, size * 0.8).stroke();
      break;
    case 'stairs_down':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.setStrokeStyle({ width: 2, color: 0x4b5563, alpha: 1 });
      for (let i = 0; i < 5; i++) {
        const step = size / 5;
        g.rect(x + i * step * 0.5, y + i * step, size - i * step * 0.5, step).fill(i % 2 === 0 ? 0x9ca3af : 0x6b7280).stroke();
      }
      break;
    case 'stairs_up':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.setStrokeStyle({ width: 2, color: 0x4b5563, alpha: 1 });
      for (let i = 0; i < 5; i++) {
        const step = size / 5;
        g.rect(x, y + i * step, size - i * step * 0.5, step).fill(i % 2 === 0 ? 0x9ca3af : 0x6b7280).stroke();
      }
      break;
    case 'pillar':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.circle(x + size / 2, y + size / 2, size * 0.35).fill(0x4b5563);
      g.setStrokeStyle({ width: 2, color: 0x374151, alpha: 1 });
      g.circle(x + size / 2, y + size / 2, size * 0.35).stroke();
      break;
    case 'floor_dirt':
      g.rect(x, y, size, size).fill(0xd97706);
      g.circle(x + size * 0.2, y + size * 0.3, 2).fill(0xb45309);
      g.circle(x + size * 0.7, y + size * 0.6, 2).fill(0xb45309);
      g.circle(x + size * 0.5, y + size * 0.8, 2).fill(0xb45309);
      break;
    case 'chest':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.rect(x + size * 0.1, y + size * 0.3, size * 0.8, size * 0.5).fill(0x92400e);
      g.setStrokeStyle({ width: 1, color: 0x713f12, alpha: 1 });
      g.rect(x + size * 0.1, y + size * 0.3, size * 0.8, size * 0.25).fill(0xb45309).stroke();
      g.rect(x + size * 0.4, y + size * 0.45, size * 0.2, size * 0.15).fill(0xfbbf24);
      break;
    case 'trap':
      g.rect(x, y, size, size).fill(0x9ca3af);
      g.setStrokeStyle({ width: 3, color: 0xef4444, alpha: 0.9 });
      g.moveTo(x + size * 0.2, y + size * 0.2).lineTo(x + size * 0.8, y + size * 0.8).stroke();
      g.moveTo(x + size * 0.8, y + size * 0.2).lineTo(x + size * 0.2, y + size * 0.8).stroke();
      break;
  }
}

// Cache des textures pour les tiles de donjon
const dungeonTexCache = new Map<string, PIXI.Texture>();

export async function getDungeonTex(type: string, style: string): Promise<PIXI.Texture | null> {
  if (style === 'solid') return null;
  const cacheKey = `${style}_${type}`;
  if (dungeonTexCache.has(cacheKey)) return dungeonTexCache.get(cacheKey)!;
  try {
    const url = `/tiles/${style}/${type}.png`;
    const tex = await PIXI.Assets.load(url);
    tex.source.scaleMode = style === 'kenney' ? 'nearest' : 'linear';
    dungeonTexCache.set(cacheKey, tex);
    return tex;
  } catch { return null; }
}
