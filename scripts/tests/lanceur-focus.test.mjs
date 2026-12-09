// Tests du lanceur rapide (focus) : node --test scripts/tests/lanceur-focus.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lireFocus, enregistrerFocus, supprimerFocus, retenirDernier, lireDernier,
  positionMenu, FOCUS_PAR_DEFAUT, CLE_FOCUS,
} from '../../src/lib/lanceur/focus.ts';

function memoire() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
}

test('premier lancement : focus par défaut', () => {
  assert.deepEqual(lireFocus(memoire()).map(f => f.nom), FOCUS_PAR_DEFAUT.map(f => f.nom));
});

test('enregistrer remplace un focus du même nom', () => {
  const s = memoire();
  enregistrerFocus(s, 'combat', ['degats', 'degats', 'durees']);
  const liste = lireFocus(s);
  const combat = liste.filter(f => f.nom.toLowerCase() === 'combat');
  assert.equal(combat.length, 1);
  assert.deepEqual(combat[0].outils, ['degats', 'durees']);
});

test('nom vide ignoré, suppression OK', () => {
  const s = memoire();
  enregistrerFocus(s, '   ', ['meteo']);
  assert.equal(s.getItem(CLE_FOCUS), null);
  supprimerFocus(s, 'Social');
  assert.ok(!lireFocus(s).some(f => f.nom === 'Social'));
});

test('données abîmées : pas de plantage', () => {
  const s = memoire();
  s.setItem(CLE_FOCUS, '{pas du json');
  assert.deepEqual(lireFocus(s), []);
  s.setItem(CLE_FOCUS, JSON.stringify([{ nom: 'Ok', outils: ['a', 3] }, { foo: 1 }]));
  assert.deepEqual(lireFocus(s), [{ nom: 'Ok', outils: ['a'] }]);
});

test('dernière configuration retenue', () => {
  const s = memoire();
  assert.deepEqual(lireDernier(s), []);
  retenirDernier(s, ['meteo', 'pnj', 'meteo']);
  assert.deepEqual(lireDernier(s), ['meteo', 'pnj']);
});

test('menu gardé dans la fenêtre', () => {
  assert.deepEqual(positionMenu(1900, 1000, 300, 400, 1920, 1080), { x: 1612, y: 672 });
  assert.deepEqual(positionMenu(-5, 2, 300, 400, 1920, 1080), { x: 8, y: 8 });
});
