// Tests des tables de constantes du canvas VTT (états, sorts, terrains) : node --test scripts/tests/vtt-constantes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONDITION_EMOJIS, SPELL_COLORS } from '../../src/lib/vtt/mapCanvasConst.ts';
import { TERRAIN_COLORS, TERRAIN_LABELS } from '../../src/lib/vtt/rendu/terrain.ts';

test('émojis des états : les 12 états connus sont présents', () => {
  assert.deepEqual(Object.keys(CONDITION_EMOJIS).sort(), [
    'bleeding', 'blinded', 'burning', 'charmed', 'dead', 'frightened',
    'frozen', 'invisible', 'poisoned', 'prone', 'silenced', 'stunned',
  ]);
});

test('émojis des états : valeurs distinctes et non vides', () => {
  assert.equal(CONDITION_EMOJIS.poisoned, '🤢');
  assert.equal(CONDITION_EMOJIS.bleeding, '🩸');
  assert.equal(CONDITION_EMOJIS.burning, '🔥');
  assert.equal(CONDITION_EMOJIS.dead, '💀');
  assert.equal(CONDITION_EMOJIS.invisible, '👻');
  assert.equal(CONDITION_EMOJIS.stunned, '⚡');
  const valeurs = Object.values(CONDITION_EMOJIS);
  assert.ok(valeurs.every((v) => typeof v === 'string' && v.length > 0));
  assert.equal(new Set(valeurs).size, valeurs.length);
});

test('couleurs des sorts : table exacte des 7 écoles', () => {
  assert.deepEqual(SPELL_COLORS, {
    fire: 0xff4400, ice: 0x44ccff, lightning: 0xffee00,
    poison: 0x44ff44, silence: 0xaa44ff, divine: 0xffffaa, darkness: 0x4400aa,
  });
});

test('terrains : couleurs et libellés exacts des 6 types', () => {
  assert.deepEqual(TERRAIN_COLORS, {
    difficult: 0x7f4f00, water: 0x0088cc, fire: 0xff4400,
    poison: 0x00aa00, safe: 0x00ff88, custom: 0x8844ff,
  });
  assert.deepEqual(TERRAIN_LABELS, {
    difficult: 'Terrain Difficile', water: 'Eau', fire: 'Feu',
    poison: 'Poison', safe: 'Zone Sûre', custom: 'Personnalisé',
  });
});

test('terrains : chaque type a une couleur ET un libellé', () => {
  // renderTerrain lit les deux tables avec le même type : un type présent
  // dans une seule retomberait sur une couleur ou un libellé de secours.
  assert.deepEqual(Object.keys(TERRAIN_LABELS).sort(), Object.keys(TERRAIN_COLORS).sort());
});
