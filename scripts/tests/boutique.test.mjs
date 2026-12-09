// Tests du générateur de boutique : node --test scripts/tests/boutique.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { genererBoutique, formaterPrix, prixFinal, nomBoutique, boutiqueEnMarkdown, TYPES, TAILLES } from '../../src/lib/boutique/boutique.ts';

function graine(s = 42) { return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

test('prix en CO, pa et sous', () => {
  assert.equal(formaterPrix(240), '1 CO');
  assert.equal(formaterPrix(265), '1 CO 2 pa 1 s');
  assert.equal(formaterPrix(7), '7 s');
  assert.equal(formaterPrix(0), '0 s');
});

test('variation de prix bornée', () => {
  assert.equal(prixFinal(100, 1, () => 0), 80);
  assert.equal(prixFinal(100, 1, () => 0.9999), 120);
  assert.equal(prixFinal(1, 0.5, () => 0), 1);
});

test('chaque boutique respecte sa taille et ne contient pas de doublon', () => {
  for (const type of Object.keys(TYPES)) for (const taille of Object.keys(TAILLES)) {
    for (let i = 0; i < 20; i++) {
      const b = genererBoutique(type, taille, graine(i + 1));
      const [min, max] = TAILLES[taille].nbArticles;
      assert.ok(b.articles.length >= Math.min(min, 4) && b.articles.length <= max, `${type}/${taille}: ${b.articles.length}`);
      assert.equal(new Set(b.articles.map(a => a.nom)).size, b.articles.length);
      assert.ok(b.articles.every((a, j) => j === 0 || b.articles[j - 1].prix <= a.prix), 'triés par prix');
      assert.ok(b.articles.every(a => a.rarete !== 'Rare' || a.stock === 1));
    }
  }
});

test('accord du nom', () => {
  const noms = new Set(); const h = graine(7);
  for (let i = 0; i < 200; i++) noms.add(nomBoutique('forge', h));
  assert.ok(![...noms].some(n => /^Le .* (Dorée|Fumante|Rouillée|Joyeuse|Ébréchée)$/.test(n)), [...noms].join(', '));
});

test('export Markdown', () => {
  const md = boutiqueEnMarkdown(genererBoutique('taverne', 'bourg', graine(3)));
  assert.match(md, /^# 🍺 /);
  assert.match(md, /\| Objet \| Rareté \| Prix \| Stock \|/);
});
