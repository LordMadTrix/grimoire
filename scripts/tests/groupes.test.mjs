// Tests de « Séparer le groupe » : node --test scripts/tests/groupes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { separer, ajouterGroupe, deplacer, ajouterMembre, supprimerGroupe, modifier, groupeSuivant, tousLesMembres, lireEtat, MAX_GROUPES, VIDE } from '../../src/lib/groupes/groupes.ts';

test('séparer : tout le monde dans A, B vide', () => {
  const e = separer(['Varis', 'Elanor', 'Varis', 'Gareth']);
  assert.equal(e.groupes.length, 2);
  assert.deepEqual(e.groupes[0].membres, ['Varis', 'Elanor', 'Gareth']);
  assert.deepEqual(e.groupes[1].membres, []);
  assert.equal(e.actif, e.groupes[0].id);
});

test('déplacer : un membre est dans un seul groupe', () => {
  let e = separer(['Varis', 'Elanor']);
  const [a, b] = e.groupes;
  e = deplacer(e, 'Varis', b.id);
  assert.deepEqual(e.groupes[0].membres, ['Elanor']);
  assert.deepEqual(e.groupes[1].membres, ['Varis']);
  assert.deepEqual(deplacer(e, 'Varis', 'inconnu'), e);
  e = ajouterMembre(e, '  Bruno ', a.id);
  assert.ok(e.groupes[0].membres.includes('Bruno'));
  assert.deepEqual(ajouterMembre(e, '   ', a.id), e);
});

test('pas plus de 4 groupes, lettres libres réutilisées', () => {
  let e = separer(['X']);
  for (let i = 0; i < 6; i++) e = ajouterGroupe(e);
  assert.equal(e.groupes.length, MAX_GROUPES);
  assert.deepEqual(e.groupes.map(g => g.nom), ['Groupe A', 'Groupe B', 'Groupe C', 'Groupe D']);
  e = supprimerGroupe(e, e.groupes[1].id);
  e = ajouterGroupe(e);
  assert.ok(e.groupes.some(g => g.nom === 'Groupe B'));
});

test('supprimer un groupe rend ses membres au premier', () => {
  let e = separer(['Varis', 'Elanor']);
  e = deplacer(e, 'Elanor', e.groupes[1].id);
  e = { ...e, actif: e.groupes[1].id };
  e = supprimerGroupe(e, e.groupes[1].id);
  assert.equal(e.groupes.length, 1);
  assert.deepEqual(e.groupes[0].membres, ['Varis', 'Elanor']);
  assert.equal(e.actif, e.groupes[0].id);
  assert.deepEqual(supprimerGroupe(e, e.groupes[0].id), VIDE);
});

test('groupe suivant et modification', () => {
  let e = ajouterGroupe(separer(['A']));
  const ids = e.groupes.map(g => g.id);
  e = groupeSuivant(e); assert.equal(e.actif, ids[1]);
  e = groupeSuivant(e); e = groupeSuivant(e); assert.equal(e.actif, ids[0]);
  e = modifier(e, ids[0], { lieu: 'La crypte', notes: 'Piège au nord' });
  assert.equal(e.groupes[0].lieu, 'La crypte');
  assert.deepEqual(tousLesMembres(e), ['A']);
});

test('lecture sûre de l\'état enregistré', () => {
  assert.deepEqual(lireEtat('{oups'), VIDE);
  assert.deepEqual(lireEtat(null), VIDE);
  const e = separer(['Varis']);
  const relu = lireEtat(JSON.stringify({ ...e, actif: 'perdu' }));
  assert.equal(relu.actif, e.groupes[0].id);
  assert.deepEqual(relu.groupes[0].membres, ['Varis']);
});
