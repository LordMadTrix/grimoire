// Tests des fenêtres libres : node --test scripts/tests/fenetres.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { borner, positionCascade, lireDisposition, nettoyerRect } from '../../src/lib/fenetres/disposition.ts';

test('une fenêtre poussée hors écran revient en partie visible', () => {
  assert.deepEqual(borner({ x: 5000, y: 5000, w: 400, h: 300 }, 1280, 720), { x: 1220, y: 680, w: 400, h: 300 });
  assert.deepEqual(borner({ x: -900, y: -50, w: 400, h: 300 }, 1280, 720), { x: -340, y: 0, w: 400, h: 300 });
});

test('la barre de titre ne passe pas sous la barre d\'outils', () => {
  assert.equal(borner({ x: 100, y: 10, w: 400, h: 300 }, 1280, 720, 60, 56).y, 56);
  assert.equal(borner({ x: 0, y: 0, w: 400, h: 900 }, 1280, 720, 60, 56).h, 664);
});

test('une fenêtre plus grande que l\'écran est réduite', () => {
  const r = borner({ x: 0, y: 0, w: 3000, h: 2000 }, 1280, 720);
  assert.equal(r.w, 1280); assert.equal(r.h, 720);
});

test('cascade : chaque nouvelle fenêtre est décalée', () => {
  const a = positionCascade(400, 300, 1280, 720, 0);
  const b = positionCascade(400, 300, 1280, 720, 1);
  assert.equal(b.x - a.x, 32); assert.equal(b.y - a.y, 32);
  assert.deepEqual(positionCascade(400, 300, 1280, 720, 8), a);
});

test('disposition abîmée ignorée', () => {
  assert.deepEqual(lireDisposition('{oups'), {});
  assert.deepEqual(lireDisposition('[1,2]'), {});
  assert.deepEqual(nettoyerRect({ x: 10.4, y: NaN, w: 'a', h: 99.6 }), { x: 10, h: 100 });
});
