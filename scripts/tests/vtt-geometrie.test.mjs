// Tests de la géométrie VTT (segments, ligne de vue, champ de vision, projectiles) : node --test scripts/tests/vtt-geometrie.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentsIntersect, hasLineOfSight, isPointInFieldOfView, computeProjectileTarget } from '../../src/lib/vtt/geometrie.ts';

// Mur vertical x=50, de y=-50 à y=50 : barre un regard porté de (0,0) vers (100,0).
const MUR_VERTICAL = { points: [{ x: 50, y: -50 }, { x: 50, y: 50 }] };

const pion = (id, x, y, extra = {}) => ({ id, name: id, x, y, ...extra });

// ── segmentsIntersect ────────────────────────────────────────────────────────

test('segments qui se croisent franchement : intersection', () => {
  assert.equal(segmentsIntersect(0, 0, 100, 100, 0, 100, 100, 0), true);
  assert.equal(segmentsIntersect(0, 0, 100, 0, 30, -40, 70, 60), true);
});

test('segments parallèles, colinéaires ou disjoints : pas d\'intersection', () => {
  assert.equal(segmentsIntersect(0, 0, 100, 0, 0, 10, 100, 10), false);
  assert.equal(segmentsIntersect(0, 0, 100, 0, 50, 0, 150, 0), false);
  assert.equal(segmentsIntersect(0, 0, 10, 0, 20, -10, 20, 10), false);
});

test('contact à une extrémité : pas d\'intersection (test strict)', () => {
  // Le second segment touche le premier exactement à son extrémité (t = 1).
  assert.equal(segmentsIntersect(0, 0, 100, 0, 100, -50, 100, 50), false);
  // Le second segment démarre sur le premier (u = 0).
  assert.equal(segmentsIntersect(0, 0, 100, 0, 50, 0, 50, 100), false);
});

// ── hasLineOfSight ───────────────────────────────────────────────────────────

test('sans mur ou mur dégénéré : vue dégagée', () => {
  assert.equal(hasLineOfSight(0, 0, 100, 0, []), true);
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ points: [{ x: 50, y: 0 }] }]), true);
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ points: [] }]), true);
});

test('un mur opaque qui croise la vue la bloque', () => {
  assert.equal(hasLineOfSight(0, 0, 100, 0, [MUR_VERTICAL]), false);
  // Mur hors trajectoire : la vue passe.
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ points: [{ x: 150, y: -50 }, { x: 150, y: 50 }] }]), true);
  // Polyline : le second segment suffit à bloquer.
  const poly = { points: [{ x: 150, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 50 }] };
  assert.equal(hasLineOfSight(0, 0, 100, 0, [poly]), false);
});

test('les portes ouvertes laissent passer la vue, pas les fermées', () => {
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ ...MUR_VERTICAL, type: 'door', isOpen: true }]), true);
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ ...MUR_VERTICAL, type: 'door', isOpen: false }]), false);
  // Un mur ordinaire reste opaque même marqué ouvert : seuls les type 'door' sont ignorés.
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ ...MUR_VERTICAL, type: 'wall', isOpen: true }]), false);
});

// ── isPointInFieldOfView (0° = Nord, 90° = Est) ──────────────────────────────

test('champ de vision 360° ou nul : tout est visible', () => {
  assert.equal(isPointInFieldOfView(0, 0, 0, 360, 0, 100), true);
  assert.equal(isPointInFieldOfView(0, 0, 0, 0, 0, 100), true);
});

test('cône de 90° vers le nord : devant oui, côtés et dos non', () => {
  assert.equal(isPointInFieldOfView(0, 0, 0, 90, 0, -100), true);
  assert.equal(isPointInFieldOfView(0, 0, 0, 90, 100, -100), true); // bord du cône, inclus
  assert.equal(isPointInFieldOfView(0, 0, 0, 90, 100, 0), false);
  assert.equal(isPointInFieldOfView(0, 0, 0, 90, 0, 100), false);
});

test('le cône suit la rotation de l\'observateur', () => {
  assert.equal(isPointInFieldOfView(0, 0, 90, 90, 100, 0), true);
  assert.equal(isPointInFieldOfView(0, 0, 90, 90, 0, -100), false);
  assert.equal(isPointInFieldOfView(0, 0, 180, 90, 0, 100), true);
  assert.equal(isPointInFieldOfView(0, 0, 270, 90, -100, 0), true);
});

// ── computeProjectileTarget ──────────────────────────────────────────────────

test('projectile : ennemi dans le champ de vision, le plus proche d\'abord', () => {
  const tireur = pion('pj', 100, 100, { rotation: 90 });
  const loin = pion('e1', 400, 100, { isEnemy: true });
  const proche = pion('e2', 200, 100, { isEnemy: true });
  const r = computeProjectileTarget(tireur, [tireur, loin, proche]);
  assert.equal(r.mode, 'fov_enemy');
  assert.equal(r.targetEnemy, proche);
  assert.deepEqual({ toX: r.toX, toY: r.toY }, { toX: 200, toY: 100 });
});

test('projectile : le champ de vision prime sur la proximité', () => {
  const tireur = pion('pj', 100, 100, { rotation: 90 });
  const procheDerriere = pion('e1', 50, 100, { isEnemy: true });
  const loinDevant = pion('e2', 400, 100, { isEnemy: true });
  const r = computeProjectileTarget(tireur, [tireur, procheDerriere, loinDevant]);
  assert.equal(r.mode, 'fov_enemy');
  assert.equal(r.targetEnemy, loinDevant);
});

test('projectile : aucun ennemi dans le cône, tir droit devant', () => {
  const tireur = pion('pj', 100, 100, { rotation: 90 });
  const derriere = pion('e1', 0, 100, { isEnemy: true });
  const r = computeProjectileTarget(tireur, [tireur, derriere]);
  assert.equal(r.mode, 'fov_direction');
  assert.deepEqual({ toX: r.toX, toY: r.toY }, { toX: 520, toY: 100 });
});

test('projectile : la portée de vision allonge le tir droit devant, avec plancher', () => {
  const longueVue = pion('pj', 100, 100, { rotation: 90, visionRange: 10 });
  assert.equal(computeProjectileTarget(longueVue, [longueVue]).toX, 600); // max(420, 10*50)
  const courteVue = pion('pj', 100, 100, { rotation: 90, visionRange: 4 });
  assert.equal(computeProjectileTarget(courteVue, [courteVue]).toX, 520); // max(420, 4*50) = 420
});

test('projectile : sans angle de regard, ennemi le plus proche, alliés ignorés', () => {
  const tireur = pion('pj', 100, 100);
  const allie = pion('a1', 105, 100);
  const loin = pion('e1', 300, 100, { isEnemy: true });
  const proche = pion('e2', 150, 100, { isEnemy: true });
  const r = computeProjectileTarget(tireur, [tireur, allie, loin, proche]);
  assert.equal(r.mode, 'nearest_enemy');
  assert.equal(r.targetEnemy, proche);
});

test('projectile : un tireur ennemi vise les personnages joueurs', () => {
  const tireur = pion('e1', 100, 100, { isEnemy: true });
  const autreEnnemi = pion('e2', 110, 100, { isEnemy: true });
  const pj = pion('pj1', 200, 100);
  const r = computeProjectileTarget(tireur, [tireur, autreEnnemi, pj]);
  assert.equal(r.mode, 'nearest_enemy');
  assert.equal(r.targetEnemy, pj);
});

test('projectile : aucun ennemi, tir par défaut vers l\'est', () => {
  const tireur = pion('pj', 100, 100);
  const r = computeProjectileTarget(tireur, [tireur, pion('a1', 200, 200)]);
  assert.equal(r.mode, 'default_direction');
  assert.deepEqual({ toX: r.toX, toY: r.toY }, { toX: 520, toY: 100 });
  assert.equal(computeProjectileTarget(tireur, [tireur], 100).toX, 200);
});

test('projectile : physicalRotation sert d\'angle quand rotation est absent', () => {
  const tireur = pion('pj', 100, 100, { physicalRotation: 0 });
  const auNord = pion('e1', 100, 0, { isEnemy: true });
  const r = computeProjectileTarget(tireur, [tireur, auNord]);
  assert.equal(r.mode, 'fov_enemy');
  assert.equal(r.targetEnemy, auNord);
});
