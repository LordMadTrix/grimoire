// Tests de régression de la chasse aux bugs : node --test scripts/tests/chasse-bugs.test.mjs
// Chaque bloc couvre un bug prouvé par les sondes (atelier-chasse) et échoue sur l'ancien code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDiceFromText } from '../../src/lib/services/diceDetector.ts';
import { timeStore, advanceTime, IMPERIAL_MONTHS } from '../../src/lib/stores/timeStore.ts';
import { detectDestination } from '../../src/lib/stores/celestialCache.ts';
import { isPointInFieldOfView, computeProjectileTarget } from '../../src/lib/vtt/geometrie.ts';

// ── B1 : advanceTime — recul du temps et entrées fractionnaires ─────────────

function setDate(d) { timeStore.set({ ...d }); }
function getDate() { let v; const u = timeStore.subscribe(x => { v = x; }); u(); return v; }

test('B1 : reculer de 9 h emprunte jour, mois et année', () => {
  setDate({ year: 2522, month: 1, day: 1, hour: 8, minute: 0 });
  advanceTime(-9, 0);
  assert.deepEqual(getDate(), { year: 2521, month: 12, day: 33, hour: 23, minute: 0 });
});

test('B1 : reculer de 30 minutes emprunte une heure, minute toujours positive', () => {
  setDate({ year: 2522, month: 1, day: 1, hour: 8, minute: 0 });
  advanceTime(0, -30);
  assert.deepEqual(getDate(), { year: 2522, month: 1, day: 1, hour: 7, minute: 30 });
});

test('B1 : grand recul (-960 h) retombe sur une date valide', () => {
  setDate({ year: 2522, month: 3, day: 10, hour: 8, minute: 0 });
  advanceTime(-960, 0);
  assert.deepEqual(getDate(), { year: 2522, month: 2, day: 3, hour: 8, minute: 0 });
});

test('B1 : entrée fractionnaire arrondie en minutes entières', () => {
  setDate({ year: 2522, month: 1, day: 1, hour: 8, minute: 0 });
  advanceTime(1.5, 0);
  const d = getDate();
  assert.deepEqual(d, { year: 2522, month: 1, day: 1, hour: 9, minute: 30 });
  assert.ok(Number.isInteger(d.hour) && Number.isInteger(d.minute));
});

test('B1 : les plages du contrat ImperialDate tiennent après un recul', () => {
  setDate({ year: 2522, month: 6, day: 15, hour: 12, minute: 15 });
  advanceTime(-5000, -1234);
  const d = getDate();
  assert.ok(d.minute >= 0 && d.minute <= 59, `minute=${d.minute}`);
  assert.ok(d.hour >= 0 && d.hour <= 23, `hour=${d.hour}`);
  assert.ok(d.month >= 1 && d.month <= 12, `month=${d.month}`);
  assert.ok(d.day >= 1 && d.day <= IMPERIAL_MONTHS[d.month - 1].days, `day=${d.day}`);
});

test('B1 : comportement en positif inchangé (franchissement de mois)', () => {
  setDate({ year: 2522, month: 1, day: 32, hour: 23, minute: 30 });
  advanceTime(1, 45);
  assert.deepEqual(getDate(), { year: 2522, month: 2, day: 1, hour: 1, minute: 15 });
});

// ── B2 : extractDiceFromText — déduplication sur la formule normalisée ──────

test('B2 : « 1d20 », « 1d20+0 » et « 1d20-0 » ne donnent qu\u2019une entrée', () => {
  const res = extractDiceFromText('Test 1d20 puis 1d20+0 puis 1d20-0');
  assert.equal(res.length, 1);
  assert.equal(res[0].formula, '1d20');
});

test('B2 : ordre d\u2019apparition préservé, formules distinctes conservées', () => {
  const res = extractDiceFromText('2d6+3 puis 1d20 puis 2d6 + 3 et 1d20');
  assert.deepEqual(res.map(r => r.formula), ['2d6+3', '1d20']);
});

// ── B3 : detectDestination — routage par segments, pas par préfixes ─────────

test('B3 : les noms voisins ne déclenchent plus de fausse destination', () => {
  assert.equal(detectDestination('pdf-de-la-carte.png'), 'maps');
  assert.equal(detectDestination('bookshelf/carte.png'), 'maps');
  assert.equal(detectDestination('audiovisuel/carte.png'), 'maps');
  assert.equal(detectDestination('maps/pdf-version.png'), 'maps');
  assert.equal(detectDestination('audio/pdf/chant.mp3'), 'assets/audio');
});

test('B3 : les routages normaux restent corrects', () => {
  assert.equal(detectDestination('maps/foret.png'), 'maps');
  assert.equal(detectDestination('pdf/regles.pdf'), 'books');
  assert.equal(detectDestination('livres/grimoire.pdf'), 'books');
  assert.equal(detectDestination('Token/dragon.png'), 'tokens');
  assert.equal(detectDestination('textures/mur.png'), 'tiles/custom');
  assert.equal(detectDestination('audio/musique.mp3'), 'assets/audio');
  assert.equal(detectDestination('C:\\pdf\\regles.pdf'), 'books');
  assert.equal(detectDestination('AUDIO\\MUSIQUE.MP3'), 'assets/audio');
  assert.equal(detectDestination(''), 'maps');
});

// ── B4 : géométrie — point confondu et entrées non finies ───────────────────

test('B4 : un point confondu avec l\u2019observateur est dans son champ de vision', () => {
  for (const rot of [0, 90, 180, 270]) {
    assert.equal(isPointInFieldOfView(5, 5, rot, 90, 5, 5), true, `rotation=${rot}`);
  }
});

test('B4 : l\u2019ennemi sur la case du tireur est visé quelle que soit la rotation', () => {
  const tireur = { id: 's', name: 'S', x: 10, y: 10, rotation: 0, isEnemy: false };
  const ennemi = { id: 'e', name: 'E', x: 10, y: 10, isEnemy: true };
  const out = computeProjectileTarget(tireur, [tireur, ennemi], 420);
  assert.equal(out.mode, 'fov_enemy');
  assert.equal(out.toX, 10);
  assert.equal(out.toY, 10);
});

test('B4 : les entrées non finies ne se propagent pas dans le résultat', () => {
  const cas = [
    { id: 's', name: 'S', x: 0, y: 0, rotation: NaN },
    { id: 's', name: 'S', x: 0, y: 0, rotation: 90, visionRange: Infinity },
    { id: 's', name: 'S', x: NaN, y: Infinity, rotation: 90 },
    { id: 's', name: 'S', x: 0, y: 0, rotation: Infinity }
  ];
  for (const tireur of cas) {
    const out = computeProjectileTarget(tireur, [tireur], 420);
    assert.ok(Number.isFinite(out.toX) && Number.isFinite(out.toY), JSON.stringify(out));
  }
});

test('B4 : rotation NaN ne masque plus physicalRotation', () => {
  const tireur = { id: 's', name: 'S', x: 0, y: 0, rotation: NaN, physicalRotation: 90 };
  const out = computeProjectileTarget(tireur, [tireur], 420);
  assert.equal(out.mode, 'fov_direction');
  assert.deepEqual([out.toX, out.toY], [420, 0]);
});
