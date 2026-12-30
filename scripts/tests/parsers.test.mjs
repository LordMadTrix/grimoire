// Tests des parseurs de fiches personnages et de segmentation narrative : node --test scripts/tests/parsers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCharacterMd } from '../../src/lib/services/characterParser.ts';
import { segmentPageIntoNarrativeCards } from '../../src/lib/services/narrativeSegmenter.ts';

test('parseCharacterMd : extrait le frontmatter complet (nom, PV, race, classe)', () => {
  const md = `---
nom: Aldric le Preux
hp: 24
maxhp: 30
race: Humain
class: Paladin
---

# Ignoré car nom présent
`;
  const parsed = parseCharacterMd(md);
  assert.equal(parsed.nom, 'Aldric le Preux');
  assert.equal(parsed.hp, 24);
  assert.equal(parsed.maxhp, 30);
  assert.equal(parsed.race, 'Humain');
  assert.equal(parsed.voc, 'Paladin');
});

test('parseCharacterMd : repli sur le titre H1 quand nom absent du frontmatter', () => {
  const md = `---
bless: 12
maxhp: 18
voc: Rôdeur
---

# Lyra Sylveclaire
`;
  const parsed = parseCharacterMd(md);
  assert.equal(parsed.nom, 'Lyra Sylveclaire');
  assert.equal(parsed.hp, 12);
  assert.equal(parsed.maxhp, 18);
  assert.equal(parsed.voc, 'Rôdeur');
});

test('parseCharacterMd : fiche vide retourne les valeurs par défaut sûres', () => {
  const parsed = parseCharacterMd('');
  assert.deepEqual(parsed, { hp: 10, maxhp: 10, stats: {}, race: '', voc: '' });
});

test('segmentPageIntoNarrativeCards : découpe un texte vide en tableau vide', () => {
  assert.deepEqual(segmentPageIntoNarrativeCards(''), []);
  assert.deepEqual(segmentPageIntoNarrativeCards('   \n\n  '), []);
});

test('segmentPageIntoNarrativeCards : classe dialogues, combats, notes MJ et descriptions', () => {
  const page = [
    'Vous voyez une grande salle éclairée par des braseros où flotte l’odeur du soufre.',
    '',
    '« Qui ose entrer ici par une nuit pareille ? » demande le tavernier.',
    '',
    'Deux orques bondissent derrière le comptoir et infligent 3d6 dégâts.',
    '',
    'Si les joueurs fouillent la cave, ils trouvent le coffre secret.',
  ].join('\n');

  const cards = segmentPageIntoNarrativeCards(page);
  assert.equal(cards.length, 4);
  assert.equal(cards[0].category, 'description');
  assert.equal(cards[1].category, 'dialogue');
  assert.equal(cards[2].category, 'combat');
  assert.equal(cards[3].category, 'gm_note');
  assert.ok(cards.every((c) => c.wordCount > 0 && c.readingTimeSec >= 2));
});
