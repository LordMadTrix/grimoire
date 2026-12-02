// node --test scripts/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ia from '../../src/lib/ia/engine.ts';

const partie = () => {
  const p = ia.nouvellePartie('La Crypte été', '', 'SECRET', 'm');
  p.fiches.Ana = ia.lireFiche({ pvMax: 10, competences: { Perception: 50 } });
  p.fiches.Bo = ia.lireFiche({ pvMax: 10 });
  return p;
};
const rep = (x) => JSON.stringify({ narration: 'Il pleut.', jets: [], degats: [], soins: [], prives: [], memoire: [], ...x });

test("l'identifiant est accepté par le serveur Rust", () => assert.match(partie().id, /^[a-z0-9-]{1,64}$/));

test('les joueurs inconnus et gravités invalides sont écartés', () => {
  const t = ia.lireTour(rep({
    jets: [{ joueur: 'ana', competence: 'Perception', modificateur: 900 }, { joueur: 'Zed', competence: 'x', modificateur: 0 }],
    degats: [{ joueur: 'Bo', gravite: 'mortelle' }, { joueur: 'Bo', gravite: 'toString' }, { joueur: 'Bo', gravite: 'grave' }],
  }), partie());
  assert.deepEqual(t.jets, [{ joueur: 'Ana', competence: 'Perception', modificateur: 30 }]);
  assert.deepEqual(t.degats, [{ joueur: 'Bo', gravite: 'grave' }]);
});

test('réponse illisible ou vide : erreur', () => {
  assert.throws(() => ia.lireTour('bla', partie()));
  assert.throws(() => ia.lireTour(rep({ narration: ' ' }), partie()));
});

test('les PV restent entre 0 et le maximum', () => {
  const p = partie();
  ia.appliquerTour(p, ia.lireTour(rep({ degats: [{ joueur: 'Bo', gravite: 'critique' }], soins: [{ joueur: 'Ana', gravite: 'legere' }] }), p), (f) => f);
  assert.equal(p.fiches.Bo.pv, 0);
  assert.equal(p.fiches.Ana.pv, 10);
});

test('renvoyer sa fiche ne soigne pas', () => {
  assert.equal(ia.lireFiche({ pvMax: 10, pv: 10 }, { concept: '', pv: 3, pvMax: 10, competences: {} }).pv, 3);
});

test('un jet ne se lance qu une fois et déclenche le tour', () => {
  const p = partie();
  ia.appliquerTour(p, ia.lireTour(rep({ jets: [{ joueur: 'Ana', competence: 'perception', modificateur: 0 }] }), p));
  assert.equal(ia.tourPret(p, ['Ana', 'Bo']), false);
  assert.match(ia.lancerJet(p, 'Ana', () => 50).resultat, /réussite/);
  assert.equal(ia.lancerJet(p, 'Ana', () => 1), null);
  assert.equal(ia.tourPret(p, ['Ana', 'Bo']), true);
  ia.ouvrirTour(p);
  assert.match(ia.construireMessages(p).at(-1).content, /50 sur 50/);
});

test('le tour attend chaque joueur présent', () => {
  const p = partie();
  p.actions.push({ joueur: 'Ana', texte: 'x' });
  assert.equal(ia.tourPret(p, ['Ana', 'Bo']), false);
  assert.equal(ia.tourPret(p, ['Ana']), true);
  assert.equal(ia.tourPret(partie(), []), false);
});
