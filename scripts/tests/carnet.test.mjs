// Tests du carnet de séance : node --test scripts/tests/carnet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { nouveauCarnet, ajouter, retirer, monter, cheminRelatif, nomCarte, nomFichier, carnetEnMarkdown, lireCarnet } from '../../src/lib/carnet/carnet.ts';

const D = new Date(2026, 11, 9, 20, 5);

test('nouveau carnet daté', () => {
  assert.equal(nouveauCarnet(D).titre, 'Séance du 2026-12-09');
});

test('ajouter, monter, retirer', () => {
  let c = nouveauCarnet(D);
  c = ajouter(c, 'texte', '  Les PJ entrent dans la crypte ', D);
  c = ajouter(c, 'image', 'assets/art/liche.png', D);
  c = ajouter(c, 'texte', '   ', D);
  assert.equal(c.entrees.length, 2);
  assert.equal(c.entrees[0].texte, 'Les PJ entrent dans la crypte');
  assert.equal(c.entrees[0].heure, '20:05');
  c = monter(c, c.entrees[1].id);
  assert.equal(c.entrees[0].type, 'image');
  assert.deepEqual(monter(c, c.entrees[0].id), c);
  c = retirer(c, c.entrees[0].id);
  assert.equal(c.entrees.length, 1);
});

test('chemins et noms', () => {
  assert.equal(cheminRelatif('C:\\Jeux\\Crypte\\assets\\maps\\sanctuaire.webp', 'C:\\Jeux\\Crypte'), 'assets/maps/sanctuaire.webp');
  assert.equal(cheminRelatif('assets/a.png', null), 'assets/a.png');
  assert.equal(nomCarte('assets/maps/Le Sanctuaire.webp'), 'Le Sanctuaire');
  assert.equal(nomFichier({ titre: 'Séance 3: la crypte?', entrees: [] }), 'Séances/Séance 3- la crypte-.md');
});

test('Markdown du coffre', () => {
  let c = nouveauCarnet(D);
  c = ajouter(c, 'texte', 'Ligne 1\nLigne 2', D);
  c = ajouter(c, 'image', 'assets/art/liche.png', D);
  c = ajouter(c, 'carte', 'assets/maps/sanctuaire.webp', D);
  const md = carnetEnMarkdown(c);
  assert.match(md, /^# Séance du 2026-12-09\n/);
  assert.match(md, /\*\*20:05\*\* — Ligne 1  \nLigne 2/);
  assert.match(md, /!\[\[assets\/art\/liche\.png\]\]/);
  assert.match(md, /\[\[map:sanctuaire\]\]/);
  assert.ok(md.endsWith('\n') && !md.endsWith('\n\n'));
});

test('lecture sûre', () => {
  assert.equal(lireCarnet('{oups', D).titre, 'Séance du 2026-12-09');
  const c = lireCarnet(JSON.stringify({ titre: 'X', entrees: [{ id: 'a', type: 'texte', heure: '1', texte: 'ok' }, { id: 'b', type: 'virus', heure: '1' }, { id: 'c', type: 'image', heure: '1' }] }), D);
  assert.deepEqual(c.entrees.map(e => e.id), ['a']);
});
