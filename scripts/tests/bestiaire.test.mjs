// Tests du bestiaire du suivi de combat : node --test scripts/tests/bestiaire.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN, chercherMonstres, nomUnique, lancerInitiative, estCiblé } from '../../src/lib/bestiaire/bestiaire.ts';

test('recherche sans accents ni majuscules, début du nom en premier', () => {
  const r = chercherMonstres(BUILTIN, 'meduse');
  assert.equal(r[0].name, 'Méduse');
  assert.deepEqual(chercherMonstres(BUILTIN, '   '), []);
  assert.ok(chercherMonstres(BUILTIN, 'mort-vivant').length >= 3);
  assert.equal(chercherMonstres(BUILTIN, 'mimic', 2).length, 2);
});

test('noms uniques', () => {
  assert.equal(nomUnique('Gobelin', []), 'Gobelin');
  assert.equal(nomUnique('Gobelin', ['gobelin']), 'Gobelin 2');
  assert.equal(nomUnique('Gobelin', ['Gobelin', 'Gobelin 2']), 'Gobelin 3');
});

test('jets d\'initiative dans les bonnes bornes', () => {
  assert.equal(lancerInitiative('d20', () => 0), 1);
  assert.equal(lancerInitiative('d20', () => 0.999), 20);
  assert.equal(lancerInitiative('wfrp', () => 0), 4);
  assert.equal(lancerInitiative('wfrp', () => 0.999), 13);
});

test('cible du jet', () => {
  assert.ok(estCiblé(true, 'tous') && estCiblé(false, 'tous'));
  assert.ok(estCiblé(true, 'pnj') && !estCiblé(false, 'pnj'));
  assert.ok(estCiblé(false, 'pj') && !estCiblé(true, 'pj'));
});

test('position des nouveaux tokens en rangées de 6', async () => {
  const { positionNouveauToken } = await import('../../src/lib/bestiaire/bestiaire.ts');
  assert.deepEqual(positionNouveauToken(0, 50), { x: 100, y: 100 });
  assert.deepEqual(positionNouveauToken(6, 50), { x: 100, y: 175 });
  assert.deepEqual(positionNouveauToken(1, 0), { x: 175, y: 100 });
});
