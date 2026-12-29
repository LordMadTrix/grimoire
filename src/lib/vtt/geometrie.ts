// ── Géométrie Vision, Line of Sight & Champ de Vue (FOV) ─────────────────────
// Fonctions pures, sans PixiJS : utilisables par le moteur du pilote auto et ses tests Node.

import type { WallDef } from '$lib/stores/vtt.svelte';

/**
 * Détermine si deux segments [p1, p2] et [p3, p4] s'intersectent strictement
 */
export function segmentsIntersect(
  p1x: number, p1y: number, p2x: number, p2y: number,
  p3x: number, p3y: number, p4x: number, p4y: number
): boolean {
  const d = (p2x - p1x) * (p4y - p3y) - (p2y - p1y) * (p4x - p3x);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((p3x - p1x) * (p4y - p3y) - (p3y - p1y) * (p4x - p3x)) / d;
  const u = ((p3x - p1x) * (p2y - p1y) - (p3y - p1y) * (p2x - p1x)) / d;
  return t > 0.002 && t < 0.998 && u > 0.002 && u < 0.998;
}

/**
 * Vérifie si la ligne de vue directe entre deux points (ex: observateur et cible)
 * est dégagée ou bloquée par un mur opaque (Line of Sight). Les portes ouvertes laissent passer la vue.
 */
export function hasLineOfSight(
  x1: number, y1: number,
  x2: number, y2: number,
  walls: WallDef[]
): boolean {
  if (!walls || walls.length === 0) return true;
  for (const wall of walls) {
    if (wall.type === 'door' && wall.isOpen) continue;
    if (!wall.points || wall.points.length < 2) continue;
    for (let i = 0; i < wall.points.length - 1; i++) {
      const a = wall.points[i];
      const b = wall.points[i + 1];
      if (segmentsIntersect(x1, y1, x2, y2, a.x, a.y, b.x, b.y)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Vérifie si un point cible (tx, ty) se situe à l'intérieur du champ de vision
 * orienté de l'observateur (ox, oy).
 * @param rotDeg Orientation du regard en degrés (0 = Nord, 90 = Est, 180 = Sud, 270 = Ouest)
 * @param fovAngle Angle d'ouverture en degrés (360 = cercle omnidirectionnel)
 */
export function isPointInFieldOfView(
  ox: number, oy: number, rotDeg: number, fovAngle: number,
  tx: number, ty: number
): boolean {
  if (!fovAngle || fovAngle >= 360) return true;
  // Point confondu avec l'observateur : aucune direction à comparer,
  // la cible est sur la même case et compte comme dans le champ de vision.
  if (tx === ox && ty === oy) return true;
  // Angle du vecteur (ox, oy) -> (tx, ty) en radians
  const angleRad = Math.atan2(ty - oy, tx - ox);
  // Direction de visée du token (0° = Nord = -PI/2)
  const dirRad = ((rotDeg - 90) * Math.PI) / 180;
  // Différence d'angle normalisée dans [-PI, PI]
  let diff = angleRad - dirRad;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const halfFovRad = (fovAngle * Math.PI) / 360;
  return Math.abs(diff) <= halfFovRad;
}

export interface ProjectileShooterLike {
  id: string;
  name: string;
  x: number;
  y: number;
  isEnemy?: boolean;
  rotation?: number;
  physicalRotation?: number;
  visionAngle?: number;
  visionRange?: number;
}

/**
 * Calcule la cible d'un tir de projectile :
 * 1. Dans l'angle de vision du tireur :
 *    - Vers l'ennemi situé dans son champ de vision si présent.
 *    - Sinon tout droit le long de son angle de regard.
 * 2. Si le tireur n'a pas d'angle défini (rotation indéterminée) :
 *    - Vise l'ennemi le plus proche sur la carte.
 * 3. Si aucun ennemi : tir droit devant.
 */
export function computeProjectileTarget<T extends ProjectileShooterLike>(
  shooter: T,
  tokens: T[],
  rangeDistance: number = 420
): { toX: number; toY: number; targetEnemy?: T; mode: 'fov_enemy' | 'fov_direction' | 'nearest_enemy' | 'default_direction' } {
  // Garde sur les entrées non finies (NaN / Infinity) : repli sur des valeurs
  // saines par défaut plutôt que de propager NaN/Infinity dans le résultat.
  const fini = (v: number | undefined | null, repli: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : repli;
  const sx = fini(shooter.x, 0);
  const sy = fini(shooter.y, 0);
  const portee = fini(rangeDistance, 420);
  // rotation NaN ne masque plus physicalRotation : premier angle fini gagne.
  const rotDeg = [shooter.rotation, shooter.physicalRotation]
    .find(v => typeof v === 'number' && Number.isFinite(v));
  const hasAngle = rotDeg !== undefined;
  const visionRange = typeof shooter.visionRange === 'number' && Number.isFinite(shooter.visionRange) && shooter.visionRange > 0
    ? shooter.visionRange
    : undefined;

  // Filtrer les ennemis du tireur (un PJ vise un ennemi, un ennemi vise un PJ) ;
  // les jetons aux coordonnées non finies sont écartés, ils ne sont pas visables.
  const enemies = tokens.filter(t =>
    t.id !== shooter.id && !!t.isEnemy !== !!shooter.isEnemy &&
    Number.isFinite(t.x) && Number.isFinite(t.y)
  );

  if (hasAngle) {
    const dirRad = ((rotDeg - 90) * Math.PI) / 180;
    const fov = (shooter.visionAngle && shooter.visionAngle < 360) ? shooter.visionAngle : 90;

    // 1. Chercher un ennemi dans le champ de vision du tireur
    const enemiesInFov = enemies.filter(e =>
      isPointInFieldOfView(sx, sy, rotDeg, fov, e.x, e.y)
    );

    if (enemiesInFov.length > 0) {
      // Ennemi le plus proche dans le champ de vision
      enemiesInFov.sort((a, b) => {
        const da = Math.hypot(a.x - sx, a.y - sy);
        const db = Math.hypot(b.x - sx, b.y - sy);
        return da - db;
      });
      const target = enemiesInFov[0];
      return { toX: target.x, toY: target.y, targetEnemy: target, mode: 'fov_enemy' };
    }

    // 2. Pas d'ennemi dans le champ de vision : tire dans l'angle de vision du tireur
    const dist = visionRange ? Math.max(portee, visionRange * 50) : portee;
    return {
      toX: Math.round(sx + Math.cos(dirRad) * dist),
      toY: Math.round(sy + Math.sin(dirRad) * dist),
      mode: 'fov_direction'
    };
  }

  // 3. Pas d'angle de vision défini : tirer vers l'ennemi le plus proche sur la carte
  if (enemies.length > 0) {
    enemies.sort((a, b) => {
      const da = Math.hypot(a.x - sx, a.y - sy);
      const db = Math.hypot(b.x - sx, b.y - sy);
      return da - db;
    });
    const target = enemies[0];
    return { toX: target.x, toY: target.y, targetEnemy: target, mode: 'nearest_enemy' };
  }

  // 4. Aucun ennemi : tir par défaut vers l'avant (Est)
  return {
    toX: sx + portee,
    toY: sy,
    mode: 'default_direction'
  };
}
