// Tests du moteur de décision du pilote auto : node --test scripts/tests/pilot-auto.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireFiche, proposerAction } from '../../src/lib/pilotAuto/decision.ts';

const CASE = 50;
const c = (col, lig) => ({ x: col * CASE + CASE / 2, y: lig * CASE + CASE / 2 });

const FICHE_GUERRIER = {
  nom: 'Thorgal',
  hp: 10, maxhp: 10,
  profil: { act: { m: 4, cc: 45, ct: 30, b: 10 } },
  ac: [{ nom: 'Dague', cc: '0', d: '2' }, { nom: 'Épée', cc: '+10', d: '4' }],
  ad: [],
  comps: ['Esquive'],
};

const FICHE_ARCHER = {
  ...FICHE_GUERRIER,
  nom: 'Lyra',
  ac: [{ nom: 'Dague', cc: '0', d: '2' }],
  ad: [{ nom: 'Arc long', pc: '24', pl: '48', fe: '3' }],
};

function situation({ fiche = FICHE_GUERRIER, pion = {}, autres = [], murs = [], posture = 'equilibre' } = {}) {
  const lu = lireFiche(fiche);
  return {
    pion: { id: 'pj', name: fiche.nom, ...c(2, 2), hp: lu.pv, maxHp: lu.pvMax, ...pion },
    fiche: lu,
    pions: [{ id: 'pj', name: fiche.nom, ...c(2, 2), hp: lu.pv, maxHp: lu.pvMax, ...pion }, ...autres],
    murs,
    tailleCase: CASE,
    posture,
  };
}

const gobelin = (id, col, lig, extra = {}) => ({ id, name: `Gobelin ${id}`, ...c(col, lig), isEnemy: true, hp: 6, maxHp: 6, ...extra });
const allie = (id, col, lig, extra = {}) => ({ id, name: `Allié ${id}`, ...c(col, lig), hp: 10, maxHp: 10, ...extra });

test('lireFiche : caractéristiques, armes et soins', () => {
  const f = lireFiche({ ...FICHE_ARCHER, comps: ['Premiers secours'] });
  assert.equal(f.cc, 45);
  assert.equal(f.ct, 30);
  assert.equal(f.mouvement, 4);
  assert.equal(f.armesContact[0].nom, 'Dague');
  assert.equal(f.armesDistance[0].porteeCases, 24);
  assert.equal(f.peutSoigner, true);
});

test('lireFiche : une fiche vide donne des valeurs neutres', () => {
  for (const vide of [undefined, null, {}, 'texte']) {
    const f = lireFiche(vide);
    assert.equal(f.mouvement, 4);
    assert.deepEqual(f.armesContact, []);
    assert.equal(f.peutSoigner, false);
  }
});

test('aucun ennemi : attendre', () => {
  const p = proposerAction(situation({ autres: [allie('a', 3, 2)] }));
  assert.equal(p.action, 'attendre');
});

test('ennemi au contact : attaque avec la meilleure arme et le bon seuil', () => {
  const p = proposerAction(situation({ autres: [gobelin('1', 3, 2), gobelin('2', 8, 8)] }));
  assert.equal(p.action, 'attaque_contact');
  assert.equal(p.cibleId, '1');
  assert.equal(p.arme, 'Épée');
  assert.equal(p.seuil, 55);
});

test('plusieurs ennemis au contact : vise le plus blessé', () => {
  const p = proposerAction(situation({ autres: [gobelin('1', 3, 2), gobelin('2', 2, 3, { hp: 1 })] }));
  assert.equal(p.cibleId, '2');
});

test('sans arme : attaque à mains nues', () => {
  const p = proposerAction(situation({ fiche: { ...FICHE_GUERRIER, ac: [] }, autres: [gobelin('1', 3, 2)] }));
  assert.equal(p.arme, 'mains nues');
});

test('archer : tire sur l’ennemi visible à portée', () => {
  const p = proposerAction(situation({ fiche: FICHE_ARCHER, autres: [gobelin('1', 9, 2)] }));
  assert.equal(p.action, 'tir');
  assert.equal(p.arme, 'Arc long');
  assert.equal(p.seuil, 30);
});

test('archer : un mur bloque le tir, il se rapproche sans traverser le mur', () => {
  const mur = { id: 'm', points: [{ x: 5 * CASE, y: 0 }, { x: 5 * CASE, y: 10 * CASE }] };
  const p = proposerAction(situation({ fiche: FICHE_ARCHER, autres: [gobelin('1', 9, 2)], murs: [mur] }));
  assert.equal(p.action, 'rapprochement');
  assert.ok(p.destination.x < 5 * CASE, `destination ${p.destination.x} derrière le mur`);
});

test('mur fermé de tous côtés : il attend', () => {
  const boite = [
    { id: 'n', points: [{ x: 100, y: 100 }, { x: 150, y: 100 }] },
    { id: 's', points: [{ x: 100, y: 150 }, { x: 150, y: 150 }] },
    { id: 'o', points: [{ x: 100, y: 100 }, { x: 100, y: 150 }] },
    { id: 'e', points: [{ x: 150, y: 100 }, { x: 150, y: 150 }] },
  ];
  const p = proposerAction(situation({ autres: [gobelin('1', 9, 2)], murs: boite }));
  assert.equal(p.action, 'attendre');
});

test('une porte ouverte laisse passer', () => {
  const porte = { id: 'p', type: 'door', isOpen: true, points: [{ x: 4 * CASE, y: 0 }, { x: 4 * CASE, y: 10 * CASE }] };
  const p = proposerAction(situation({ autres: [gobelin('1', 9, 2)], murs: [porte] }));
  assert.equal(p.action, 'rapprochement');
  assert.ok(p.destination.x > 4 * CASE);
});

test('rapprochement : limité au mouvement et arrêté sur une case libre', () => {
  const p = proposerAction(situation({ autres: [gobelin('1', 12, 2)] }));
  assert.equal(p.action, 'rapprochement');
  const cases = (p.destination.x - c(2, 2).x) / CASE;
  assert.ok(cases > 0 && cases <= 4, `${cases} cases parcourues`);
  assert.equal((p.destination.x - CASE / 2) % CASE, 0);
});

test('posture agressive : préfère le contact au tir', () => {
  const p = proposerAction(situation({ fiche: FICHE_ARCHER, autres: [gobelin('1', 6, 2)], posture: 'agressif' }));
  assert.equal(p.action, 'rapprochement');
});

test('gravement blessé : se replie vers un allié', () => {
  const p = proposerAction(situation({
    pion: { hp: 2 },
    autres: [gobelin('1', 3, 2), allie('a', 0, 2)],
  }));
  assert.equal(p.action, 'repli');
  assert.ok(p.destination.x < c(2, 2).x, 'il s’éloigne du gobelin');
});

test('posture prudente : se replie plus tôt', () => {
  const s = { pion: { hp: 4 }, autres: [gobelin('1', 3, 2), allie('a', 0, 2)] };
  assert.equal(proposerAction(situation({ ...s, posture: 'equilibre' })).action, 'attaque_contact');
  assert.equal(proposerAction(situation({ ...s, posture: 'prudent' })).action, 'repli');
});

test('posture soutien : soigne l’allié le plus blessé', () => {
  const p = proposerAction(situation({
    fiche: { ...FICHE_GUERRIER, comps: ['Soins'] },
    autres: [gobelin('1', 9, 9), allie('a', 4, 2, { hp: 2 }), allie('b', 2, 4, { hp: 4 })],
    posture: 'soutien',
  }));
  assert.equal(p.action, 'soin');
  assert.equal(p.cibleId, 'a');
});

test('posture prudente : reste derrière l’allié en tête', () => {
  const p = proposerAction(situation({
    autres: [gobelin('1', 10, 2), allie('a', 6, 2)],
    posture: 'prudent',
  }));
  assert.equal(p.action, 'rapprochement');
  assert.ok(p.destination.x < c(6, 2).x, 'il ne dépasse pas l’allié');
});

test('ignore les ennemis cachés et ceux à 0 PV', () => {
  const p = proposerAction(situation({ autres: [gobelin('1', 3, 2, { visible: false }), gobelin('2', 2, 3, { hp: 0 })] }));
  assert.equal(p.action, 'attendre');
});

test('size est en pixels : un pion de 70 px sur une grille de 70 fait une case', () => {
  const s = situation({ pion: { size: 50 }, autres: [gobelin('1', 2, 6, { size: 50 }), gobelin('2', 3, 3, { size: 50 })] });
  s.tailleCase = 50;
  const p = proposerAction(s);
  assert.equal(p.action, 'attaque_contact');
  assert.equal(p.cibleId, '2');
  const loin = situation({ pion: { size: 50 }, autres: [gobelin('1', 2, 6, { size: 50 })] });
  assert.equal(proposerAction(loin).action, 'rapprochement');
});

test('suivi : se place juste derrière le guide', async () => {
  const { positionDeSuivi } = await import('../../src/lib/pilotAuto/decision.ts');
  const pion = { id: 'pj', name: 'Thorgal', ...c(2, 2) };
  const guide = { id: 'g', name: 'Guide', ...c(9, 2) };
  const p = positionDeSuivi({ pion, pions: [pion, guide], murs: [], tailleCase: CASE }, guide);
  assert.deepEqual(p, c(8, 2));
});

test('suivi : déjà au contact, ne bouge pas ; bloqué par un mur, renvoie null', async () => {
  const { positionDeSuivi } = await import('../../src/lib/pilotAuto/decision.ts');
  const pion = { id: 'pj', name: 'Thorgal', ...c(2, 2) };
  const voisin = { id: 'g', name: 'Guide', ...c(3, 3) };
  assert.equal(positionDeSuivi({ pion, pions: [pion, voisin], murs: [], tailleCase: CASE }, voisin), null);
  const loin = { id: 'g', name: 'Guide', ...c(9, 2) };
  const mur = { id: 'm', points: [{ x: 3 * CASE, y: 0 }, { x: 3 * CASE, y: 10 * CASE }] };
  assert.equal(positionDeSuivi({ pion, pions: [pion, loin], murs: [mur], tailleCase: CASE }, loin), null);
});

test('suivi : contourne un allié qui occupe la case visée', async () => {
  const { positionDeSuivi } = await import('../../src/lib/pilotAuto/decision.ts');
  const pion = { id: 'pj', name: 'Thorgal', ...c(2, 5) };
  const guide = { id: 'g', name: 'Guide', ...c(6, 2) };
  const gene = { id: 'v', name: 'Varis', ...c(5, 3) };
  const p = positionDeSuivi({ pion, pions: [pion, guide, gene], murs: [], tailleCase: CASE }, guide);
  assert.ok(p, 'il trouve une place');
  assert.notDeepEqual(p, c(5, 3));
  assert.ok(Math.max(Math.abs(p.x - guide.x), Math.abs(p.y - guide.y)) <= CASE * 1.01, 'il finit à côté du guide');
});

test('consigne : reconnaît l’allié à protéger', async () => {
  const { allieAProteger } = await import('../../src/lib/pilotAuto/decision.ts');
  const allies = [{ id: 'e', name: 'Dame Elanor (Mage)', x: 0, y: 0 }, { id: 'g', name: 'Sir Gareth', x: 0, y: 0 }];
  assert.equal(allieAProteger('Protège Elanor à tout prix', allies)?.id, 'e');
  assert.equal(allieAProteger('reste près de gareth', allies)?.id, 'g');
  assert.equal(allieAProteger('Ne gaspille pas les flèches', allies), undefined);
  assert.equal(allieAProteger('Protège la prêtresse', allies), undefined);
  assert.equal(allieAProteger(undefined, allies), undefined);
});

test('consigne : rejoint l’allié protégé, puis frappe d’abord l’ennemi qui le menace', () => {
  const loin = situation({ autres: [gobelin('1', 9, 9), allie('e', 7, 2)] });
  loin.protegeId = 'e';
  const p1 = proposerAction(loin);
  assert.equal(p1.action, 'rapprochement');
  assert.equal(p1.cibleId, 'e');
  const menace = situation({ autres: [gobelin('1', 1, 2), gobelin('2', 3, 3), allie('e', 4, 3)] });
  menace.protegeId = 'e';
  const p2 = proposerAction(menace);
  assert.equal(p2.action, 'attaque_contact');
  assert.equal(p2.cibleId, '2');
});
