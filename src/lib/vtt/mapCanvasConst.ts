// ── Constantes et types partagés du canvas VTT ──────────────────────────────
// Extraits de MapCanvas.svelte (étape 1 du découpage) : émojis des états,
// couleurs des sorts et types des marqueurs/particules/textes flottants.

import * as PIXI from 'pixi.js';

export interface PingMarker { g: PIXI.Graphics; born: number }

export interface Particle { g: PIXI.Graphics; vx: number; vy: number; life: number; type: 'blood' | 'aura' }

export interface WeatherParticle { x: number; y: number; vx: number; vy: number; alpha: number; size: number; }

export interface FloatText { t: PIXI.Text; born: number; duration: number }

export const CONDITION_EMOJIS: Record<string, string> = {
  poisoned: '🤢', stunned: '⚡', bleeding: '🩸', burning: '🔥',
  frozen: '❄️', frightened: '😱', charmed: '💫', invisible: '👻',
  prone: '⬇️', silenced: '🔇', blinded: '🙈', dead: '💀',
};

export const SPELL_COLORS: Record<string, number> = {
  fire: 0xff4400, ice: 0x44ccff, lightning: 0xffee00,
  poison: 0x44ff44, silence: 0xaa44ff, divine: 0xffffaa, darkness: 0x4400aa,
};
