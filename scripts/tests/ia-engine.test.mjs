// node --test scripts/tests/ia-engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ia from '../../src/lib/ia/engine.ts';
import * as prompts from '../../src/lib/ia/prompts.ts';
import * as regles from '../../src/lib/ia/regles.ts';
import * as cartes from '../../src/lib/ia/cartes.ts';
import * as prepa from '../../src/lib/ia/prepa.ts';
import * as humain from '../../src/lib/ia/humain.ts';
import * as combat from '../../src/lib/ia/combat.ts';

const partie = (r = 'simple') => {
  const p = ia.nouvellePartie('La Crypte été', '', 'SECRET', 'm', r);
  p.fiches.Ana = regles.lireFiche({ pvMax: 10, competences: { Perception: 50, CC: 40, Ag: 40, Int: 40 }, formations: ['Discrétion'], destin: 2 });
  p.fiches.Bo = regles.lireFiche({ pvMax: 10 });
  return p;
};
const seg = (qui, texte, genre = 'neutre') => ({ qui, texte, genre });
const rep = (x) => JSON.stringify({ segments: [seg('Narrateur', 'Il pleut.')], degats: [], soins: [], prives: [], memoire: [], ennemis: [], decor: [], fin_combat: false, ...x });
const jets = (l) => JSON.stringify({ jets: l });
const tout = (d) => d.messages.map(m => m.content).join('\n');
/** Dés prévus, puis le maximum. */
const des = (...v) => (f) => v.shift() ?? f;

test("l'identifiant est accepté par le serveur Rust", () => assert.match(partie().id, /^[a-z0-9-]{1,64}$/));

test('une partie de la version précédente reste jouable', () => {
  const p = ia.migrer({
    version: 1, id: 'test-1', titre: 'test', univers: '', scenario: '', modele: 'm', maj: '', actions: [], jets: [], memoire: [],
    fiches: { Ana: { concept: '', pv: 3, pvMax: 10, competences: { Combat: 40 } } }, journal: [{ auteur: 'MJ', type: 'mj', texte: 'x' }],
  });
  assert.equal(p.regles, 'simple');
  assert.equal(p.caractere, 'sarcastique');
  assert.equal(p.id, 'test-1');
  assert.deepEqual(p.fiches.Ana.formations, []);
  assert.ok(tout(prompts.demanderRecit(p)).includes('DERNIERS ÉCHANGES'));
});

test("l'IA ne parle jamais à la place d'un joueur", () => {
  const t = ia.lireTour(rep({ segments: [seg('ana', 'Je fuis !'), seg('Orso', '« Entrez. »', 'homme'), seg('mj', 'Quel plan.')] }), partie());
  assert.deepEqual(t.segments.map(s => [s.qui, s.texte]), [['Orso', 'Entrez.'], ['MJ', 'Quel plan.']]);
  assert.throws(() => ia.lireTour(rep({ segments: [seg('Ana', 'x')] }), partie()));
  assert.throws(() => ia.lireTour(rep({ segments: [seg('MJ', 'Une blague seule.')] }), partie()));
  assert.throws(() => ia.lireTour('bla', partie()));
});

test('les champs techniques pris pour des personnages sont écartés', () => {
  const t = ia.lireTour(rep({ segments: [seg('Narrateur', 'Il pleut.'), seg('memoire', 'Orso est le tueur.'), seg('Ennemis', 'x')] }), partie());
  assert.deepEqual(t.segments.map(s => s.qui), ['Narrateur']);
});

test('les rencontres sont ramenées à la portée du groupe', () => {
  assert.deepEqual(combat.equilibrer(['redoutable'], 3), ['redoutable']);
  assert.deepEqual(combat.equilibrer(['moyen', 'moyen'], 2), ['faible', 'moyen']);
  for (const j of [1, 2, 4]) {
    const f = combat.equilibrer(Array(8).fill('redoutable'), j);
    assert.ok(f.length && f.length <= Math.ceil(1.5 * j));
  }
});

test('carte hors combat : même lieu conservé, nouveau lieu, déplacements', () => {
  const p = partie();
  combat.majLieu(p, 'Auberge', ['Comptoir', 'Table'], ['Orso', 'Mira']);
  const { x, y } = p.lieu.pnj.find(n => n.nom === 'Orso');
  assert.equal(combat.deplacer(p, 'Ana', x, y), false);
  assert.equal(combat.deplacer(p, 'Ana', 12, 0), false);
  assert.equal(combat.deplacer(p, 'Ana', 0.5, 0), false);
  const vue = combat.vueCarte(p, 'Ana');
  assert.ok(!vue.combat && combat.deplacer(p, 'Ana', vue.cases[0].x, vue.cases[0].y));
  combat.majLieu(p, 'auberge', ['Autre'], ['orso']);
  assert.deepEqual(p.lieu.pnj, [{ nom: 'Orso', x, y }]);
  assert.equal(p.lieu.decor.length, 2);
  combat.majLieu(p, 'Cave', ['Tonneau'], []);
  assert.deepEqual([p.lieu.nom, p.lieu.decor.length, p.lieu.pnj.length, Object.keys(p.lieu.joueurs).length], ['Cave', 1, 0, 2]);
});

test('le combat part des positions de la carte et les y laisse', () => {
  const p = partie();
  combat.majLieu(p, 'Auberge', ['Comptoir'], ['Orso', 'Mira']);
  const orso = p.lieu.pnj.find(n => n.nom === 'Orso'), ana = { ...p.lieu.joueurs.Ana };
  assert.ok(combat.lancerCombat(p, { ennemis: [{ nom: 'Orso', force: 'redoutable', nombre: 1, distance: false }], decor: [] }, (f) => f, true));
  assert.deepEqual(p.combat.joueurs.Ana, ana);
  assert.equal(p.combat.ennemis[0].profil.pv, regles.profil('simple', 'redoutable').pv);
  assert.deepEqual(p.lieu.pnj.map(n => n.nom), ['Mira']);
  assert.ok(orso);
  p.combat.phase = 'recit';
  p.combat.joueurs.Ana = { x: 11, y: 7 };
  p.lieu.pnj = [];
  combat.apresRecit(p, true);
  assert.equal(p.combat, null);
  assert.deepEqual(p.lieu.joueurs.Ana, { x: 11, y: 7 });
});

const commencer = (p) => { p.journal.push({ auteur: 'MJ', type: 'mj', texte: 'x' }); return p; };

test('tour de table une seule fois, puis scène forte', () => {
  const p = partie();
  p.fiches.Ana.apparence = 'Capuche rapiécée';
  ia.tourDeTable(p); ia.tourDeTable(p);
  assert.equal(p.journal.length, 1);
  assert.ok(ia.ouverture(p));
  assert.equal(ia.tourPret(p, ['Ana']), false);
  assert.match(tout(prompts.demanderRecit(p)), /scène forte/);
  assert.doesNotMatch(tout(prompts.demanderRecit(commencer(p))), /scène forte/);
});

test("le MJ s'adresse à un joueur : sa réponse suffit", () => {
  const p = commencer(partie());
  ia.appliquerTour(p, ia.lireTour(rep({ interpelle: 'bo' }), p));
  assert.equal(p.interpelle, 'Bo');
  p.actions = [{ joueur: 'Ana', texte: 'x' }];
  assert.equal(ia.tourPret(p, ['Ana', 'Bo']), false);
  p.actions.push({ joueur: 'Bo', texte: 'y' });
  assert.equal(ia.tourPret(p, ['Ana', 'Bo']), true);
  assert.equal(ia.parVedette(p)[0], 'Ana');
  p.actions = [];
  // Interpellé mais parti : la table n'est pas bloquée
  p.actions = [{ joueur: 'Ana', texte: 'x' }];
  assert.equal(ia.tourPret(p, ['Ana']), true);
  assert.equal(ia.lireTour(rep({ interpelle: 'tous' }), p).interpelle, '');
});

test('parler ne demande pas de dés, la discussion de table ne joue pas de tour', () => {
  const p = commencer(partie());
  p.actions = [{ joueur: 'Ana', texte: 'Bonjour', parole: true }];
  assert.deepEqual(ia.ouvrirTour(p), []);
  assert.equal(p.journal.at(-1).texte, '« Bonjour »');
  p.journal.push({ auteur: 'Bo', type: 'table', texte: 'On fuit ?' });
  assert.equal(ia.tourPret(p, ['Ana', 'Bo']), false);
  assert.match(tout(prompts.demanderRecit(p)), /Bo \(aux autres joueurs\) : On fuit/);
});

test('le monde bouge quand le rythme retombe', () => {
  const p = commencer(partie());
  for (let i = 0; i < ia.SEUIL_CALME; i++) ia.appliquerTour(p, ia.lireTour(rep(), p));
  assert.match(tout(prompts.demanderRecit(p)), /Le rythme retombe/);
  ia.appliquerTour(p, ia.lireTour(rep(), p));
  assert.doesNotMatch(tout(prompts.demanderRecit(p)), /Le rythme retombe/);
});

test('enjeu annoncé avant le jet', () => {
  const j = (echec) => ia.lireJets(jets([{ joueur: 'Ana', competence: 'Perception', modificateur: 0, echec }]), partie())[0].enjeu;
  assert.equal(j('On te repère.'), 'On te repère.');
  assert.equal(j('aucune'), undefined);
});

test('fin de séance, puis reprise avec le résumé', () => {
  const p = commencer(partie());
  assert.throws(() => ia.finirSeance(p, '{}'));
  ia.finirSeance(p, JSON.stringify({ accroche: 'Une porte grince.', moments: [{ joueur: 'ana', moment: 'Les billes.' }], recap: 'Vous avez volé.' }));
  assert.ok(p.seanceFinie);
  p.actions = [{ joueur: 'Ana', texte: 'x' }];
  assert.equal(ia.tourPret(p, ['Ana']), false);
  assert.match(ia.reprendreSeance(p)[1].texte, /épisode précédent.*Vous avez volé/);
  assert.deepEqual([p.seance, p.seanceFinie], [2, false]);
});

test('carte choisie selon le lieu : sans grille, ni toit, ni faux ami', () => {
  const l = ['Taverns/Inn (grid).jpg', 'Taverns/Inn (nogrid).jpg', 'Taverns/Inn roof.png', 'Snow/Dinner.jpg', 'Snow/Snowy Village.jpg', 'x/fishingVillage_1.png'];
  assert.equal(cartes.choisirCarte(l, 'taverne'), 'Taverns/Inn (nogrid).jpg');
  assert.equal(cartes.choisirCarte(l, 'port'), 'x/fishingVillage_1.png');
  assert.equal(cartes.choisirCarte(l, 'temple'), '');
  assert.equal(cartes.choisirCarte(l, 'autre'), '');
  const p = partie();
  combat.majLieu(p, 'Auberge', ['Table'], [], undefined, 'Taverns/Inn (nogrid).jpg');
  assert.deepEqual([p.lieu.image, p.lieu.decor], ['Taverns/Inn (nogrid).jpg', []]);
  combat.majLieu(p, 'auberge', ['Table'], [], undefined, 'autre.jpg');
  assert.equal(p.lieu.image, 'Taverns/Inn (nogrid).jpg');
});

test('le narrateur annonce qui parle, une fois par prise de parole', () => {
  const t = ia.lireTour(rep({ segments: [seg('Narrateur', 'Il entre.'), seg('Capitaine Vex dit :', 'Un salut ?', 'homme'), seg('Capitaine Vex', 'Alors ?', 'homme'), seg('MJ', 'Aïe.')] }), partie());
  assert.deepEqual(ia.annoncer(t.segments).map(s => s.texte), ['Il entre.', 'Capitaine Vex dit :', 'Un salut ?', 'Alors ?', 'Aïe.']);
  assert.match(ia.texteDe(t.segments), /Capitaine Vex dit : « Un salut \? »/);
});

test('le lieu provisoire laisse la place, et une image tardive ne déplace personne', () => {
  const p = partie();
  combat.assurerLieu(p);
  assert.equal(combat.lieuConnu(p), null);
  assert.doesNotMatch(tout(prompts.demanderRecit(p)), /Point de départ/);
  // Même si le modèle recopie le nom provisoire, la carte arrive.
  combat.majLieu(p, 'Point de départ', [], [], undefined, 'a.jpg');
  assert.equal(p.lieu.image, 'a.jpg');
  combat.majLieu(p, 'Auberge', ['Table'], ['Orso']);
  const avant = JSON.stringify([p.lieu.joueurs, p.lieu.pnj]);
  combat.majLieu(p, 'Auberge', [], ['Orso'], undefined, 'b.jpg');
  assert.deepEqual([p.lieu.image, p.lieu.decor, JSON.stringify([p.lieu.joueurs, p.lieu.pnj])], ['b.jpg', [], avant]);
  // Grille simple choisie à la main : respectée.
  combat.poserImage(p, '');
  combat.majLieu(p, 'Auberge', [], ['Orso'], undefined, 'c.jpg');
  assert.equal(p.lieu.image, '');
});

const PLAN = [
  { titre: 'Les Cloches', univers: 'U', situation: 'S', verite: 'V', objectif: 'O', fins: ['a', 'b'] },
  { lieux: [{ nom: 'Le Pont', type: 'route', description: 'D', decor: ['Péage'] }, { nom: 'le pont', type: 'route' }, { nom: 'Crypte', type: 'inconnu', description: 'D', decor: [] }] },
  { pnj: [{ nom: 'Vex', genre: 'homme', role: 'r', desir: 'd', parler: 'p', lieu: 'crypte' }, { nom: 'ana', lieu: 'x' }], indices: [{ indice: 'Une clé', lieu: 'Nulle part' }], evenements: ['Incendie', 'Cochon'], rencontres: [{ lieu: 'Crypte', ennemi: 'Goule', force: 'moyen', nombre: 2 }] },
];
const preparee = () => {
  const p = partie(), b = prepa.prepaVide();
  for (const [i, e] of prompts.demanderPrepa(p, b).entries()) { assert.ok(e.demande().messages.length); e.lire(JSON.stringify(PLAN[i])); }
  p.prepa = b;
  return p;
};

test('le MJ prépare trame, lieux et PNJ, chaque étape suivant la précédente', () => {
  const p = partie(), b = prepa.prepaVide(), e = prompts.demanderPrepa(p, b);
  e[0].lire(JSON.stringify(PLAN[0]));
  assert.match(tout(e[1].demande()), /Les Cloches/);
  e[1].lire(JSON.stringify(PLAN[1]));
  assert.deepEqual(b.lieux.map(l => [l.nom, l.type]), [['Le Pont', 'route'], ['Crypte', 'autre']]);
  assert.deepEqual(e[2].demande().schema.properties.indices.items.properties.lieu.enum, ['Le Pont', 'Crypte']);
  e[2].lire(JSON.stringify(PLAN[2]));
  assert.deepEqual(b.pnj.map(n => [n.nom, n.lieu]), [['Vex', 'Crypte']]);
  assert.equal(b.indices[0].lieu, 'Le Pont');
  assert.throws(() => e[0].lire('{}'));
  assert.throws(() => e[1].lire('{"lieux":[]}'));
});

test('le récit utilise les lieux, PNJ et événements préparés', () => {
  const p = preparee();
  const d = prompts.demanderRecit(p);
  assert.deepEqual(d.schema.properties.lieu.enum, ['Le Pont', 'Crypte', 'ailleurs']);
  assert.match(tout(d), /scène forte à « Le Pont »[^]*|Goule/);
  assert.ok(!d.schema.required.includes('type_lieu'));
  const t = ia.lireTour(rep({ lieu: 'ailleurs', lieu_libre: 'Grange', segments: [seg('Vex', 'Halte', 'femme')] }), p);
  assert.deepEqual([t.lieu, t.segments[0].genre], ['Grange', 'homme']);
  p.evenement = prepa.tirerEvenement(p, () => 1);
  assert.equal(p.evenement, 'Incendie');
  ia.appliquerTour(p, t);
  assert.equal(prepa.tirerEvenement(p), 'Cochon');
  assert.equal(p.evenement, '');
  assert.doesNotMatch(tout(prompts.demanderRecit(p)), /Incendie/);
  assert.equal(prepa.lieuPrepare(p, 'CRYPTE').nom, 'Crypte');
});

test('sans titre : le MJ en trouvera un ; ancienne partie sans préparation acceptée', () => {
  assert.equal(ia.nouvellePartie('', '', '', 'm').titre, ia.SANS_TITRE);
  assert.equal(ia.migrer({ titre: 'x', fiches: {}, journal: [], actions: [], jets: [], memoire: [] }).prepa, null);
});

test('le MJ choisit ses plans : variantes regroupées, jamais deux fois le même', () => {
  const l = ['Taverns Battle Map Pack/Local Inn (digital, grid, night).jpg', 'Taverns Battle Map Pack/Local Inn (digital, day).jpg', 'Cemetery Pack/Ground - Day.jpg', 'X/zzz.jpg', 'Graveyard/Graveyard roof.png'];
  const plans = cartes.plansPourMj(l);
  assert.equal(plans.length, 2);
  assert.equal(plans.find(x => /inn/i.test(x.nom)).chemin, l[1]);
  assert.equal(cartes.plansPourMj(l, 1).length, 1);
  const p = partie(), b = prepa.prepaVide(), e = prompts.demanderPrepa(p, b, plans);
  e[0].lire(JSON.stringify(PLAN[0]));
  assert.ok(e[1].demande().schema.properties.lieux.items.properties.carte.enum.includes(plans[0].nom));
  e[1].lire(JSON.stringify({ lieux: ['A', 'B', 'C'].map((nom, i) => ({ nom, type: 'ville', decor: [], carte: i < 2 ? plans[0].nom : 'aucune' })) }));
  assert.deepEqual(b.lieux.map(x => x.image), [plans[0].chemin, undefined, undefined]);
});

test('le MJ se sert de ce qu il a vu sur le plan', () => {
  const vue = cartes.lireVue(JSON.stringify({ description: 'Un pont.', 'nord-ouest': 'Arbre', sud: 'Muret' }));
  assert.deepEqual([vue.zones[0], vue.zones[4], vue.zones[5]], ['Arbre', 'Muret', '']);
  assert.equal(cartes.lireVue('{}'), undefined);
  assert.equal(cartes.lireVue('x'), undefined);
  assert.deepEqual([[0, 0], [11, 3], [5, 4], [11, 7]].map(([x, y]) => cartes.zoneDe({ x, y })), ['nord-ouest', 'nord-est', 'sud', 'sud-est']);
  const p = partie(), b = prepa.prepaVide(), e = prompts.demanderPrepa(p, b, [{ nom: 'Crossroads', chemin: 'c.jpg', vue }]);
  e[0].lire(JSON.stringify(PLAN[0]));
  assert.match(tout(e[1].demande()), /Crossroads : Un pont/);
  e[1].lire(JSON.stringify({ lieux: [{ nom: 'Le Pont', type: 'route', decor: [], carte: 'Crossroads' }, { nom: 'B', type: 'ville', decor: [], carte: 'aucune' }] }));
  e[2].lire(JSON.stringify(PLAN[2]));
  p.prepa = b;
  combat.majLieu(p, 'Le Pont', [], [], undefined, 'c.jpg');
  p.lieu.joueurs.Ana = { x: 0, y: 0 };
  assert.match(tout(prompts.demanderRecit(p)), /placé au nord-ouest du plan[^]*PLAN POSÉ[^]*Au nord-ouest : Arbre/);
  combat.majLieu(p, 'B', [], []);
  assert.doesNotMatch(tout(prompts.demanderRecit(p)), /PLAN POSÉ/);
});

test('petit tirage de plans varié', () => {
  const l = [...Array(30)].map((_, i) => `Inns/Inn ${'abcdefghijklmnopqrstuvwxyzABCD'[i]}${'uvwxy'[i % 5]}oo.jpg`).concat('Graveyard/Graveyard.jpg', 'Desert/Desert.jpg');
  const noms = cartes.plansPourMj(l, 5, true).map(x => x.chemin);
  assert.equal(noms.length, 5);
  assert.ok(noms.includes('Graveyard/Graveyard.jpg') && noms.includes('Desert/Desert.jpg'));
});

test('le verdict des dés est redit en clair, et les débuts de remarque varient', () => {
  const p = commencer(partie());
  p.journal[0].segments = [seg('MJ', 'Bravo, quel plan.')];
  p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: 'Ana, Discrétion : 28 sur 40, réussite de 1 degré.' });
  p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: 'Bo, Soc : 99 sur 30, échec critique de 6 degrés.' });
  assert.match(tout(prompts.demanderRecit(p)), /Ana a RÉUSSI :[^]*Bo a ÉCHOUÉ lamentablement[^]*ne commence pas par : Bravo/);
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: 'y' });
  assert.doesNotMatch(tout(prompts.demanderRecit(p)), /RÉSULTATS À RESPECTER/);
});

test('un texte coupé au milieu d un emoji reste valide', () => {
  assert.equal(regles.couper('ab🎲', 3), 'ab');
  assert.equal(regles.couper('ab🎲', 4), 'ab🎲');
  assert.equal(regles.couper(null, 4), '');
  const p = commencer(partie());
  p.journal[0].texte = 'x\ud83d y 🎲';
  const m = prompts.demanderRecit(p).messages;
  assert.ok(m.every(x => x.content.isWellFormed()) && m[1].content.includes('🎲'));
  const t = ia.lireTour(rep({ lieu: 'a'.repeat(39) + '🎲' }), p);
  assert.ok(t.lieu.isWellFormed());
});

test('sans univers demandé, rien de moderne', () => {
  assert.match(tout(prompts.demanderRecit(partie('warhammer'))), /Vieux Monde de Warhammer/);
});

test('quand le groupe part, il arrive ailleurs', () => {
  const p = commencer(preparee());
  combat.majLieu(p, 'Le Pont', [], []);
  const avis = (...v) => jets(v.map((part, i) => ({ joueur: ['Ana', 'Bo'][i], part, necessaire: false, competence: 'x' })));
  assert.equal(ia.lireDepart(avis(true, false), p), false);
  assert.equal(p.depart = ia.lireDepart(avis(true, true), p), true);
  const d = prompts.demanderRecit(p);
  assert.deepEqual(d.schema.properties.lieu.enum, ['Crypte', 'ailleurs']);
  assert.match(tout(d), /Le groupe quitte « Le Pont »/);
  ia.appliquerTour(p, ia.lireTour(rep({ lieu: 'Crypte' }), p));
  assert.equal(p.depart, false);
});

test('le tic « Bravo » est coupé, la pique reste', () => {
  const dire = (x) => ia.lireTour(rep({ segments: [seg('Narrateur', 'a'), seg('MJ', x)] }), partie()).segments[1].texte;
  assert.equal(dire('Bravo, Ana, tu as réussi à voler un chat.'), 'Tu as réussi à voler un chat.');
  assert.equal(dire('Félicitations. Le plafond tient encore debout.'), 'Le plafond tient encore debout.');
  assert.equal(dire('Bravo !'), 'Bravo !');
  assert.equal(dire('Quel plan.'), 'Quel plan.');
});

test("le MJ réagit tout de suite, sans se répéter", () => {
  for (const c of ['sarcastique', 'farceur', 'chaleureux', 'grave']) {
    const r = humain.reaction(c, 'debut');
    assert.ok(r);
    for (let i = 0; i < 20; i++) assert.notEqual(humain.reaction(c, 'debut', r), r);
  }
});

test('action suicidaire : pas de dés, le MJ demande confirmation', () => {
  const p = commencer(partie());
  const avis = jets([{ joueur: 'Ana', fou: true, necessaire: true, competence: 'Perception' }, { joueur: 'Bo', fou: false, necessaire: true, competence: 'Perception' }]);
  assert.deepEqual(ia.lireJets(avis, p).map(j => j.joueur), ['Bo']);
  p.confirmer = ia.lireDanger(avis, p);
  assert.match(tout(prompts.demanderRecit(p)), /Ana tente quelque chose de très dangereux[^]*interpelle" sur Ana/);
  ia.appliquerTour(p, ia.lireTour(rep(), p));
  assert.deepEqual(p.confirmer, []);
});

test('le joueur silencieux est relancé', () => {
  const p = commencer(partie());
  for (let i = 0; i < 3; i++) {
    p.journal.push({ auteur: 'Ana', type: 'joueur', texte: 'x' });
    ia.compterSilences(p, ['Ana', 'Bo']);
    p.journal.push({ auteur: 'MJ', type: 'mj', texte: 'y' });
  }
  assert.deepEqual(p.silence, { Ana: 0, Bo: 3 });
  assert.match(tout(prompts.demanderRecit(p)), /Bo ne s'est pas exprimé/);
  p.actions = [{ joueur: 'Bo', texte: 'On y va.' }];
  ia.compterSilences(p, ['Ana', 'Bo']);
  assert.equal(p.silence.Bo, 0);
});

test('le MJ se souvient des joueurs, demande leur avis et les accueille', () => {
  const p = commencer(partie());
  const nouveaux = ia.finirSeance(p, JSON.stringify({ accroche: 'a', moments: [], recap: 'r', souvenirs: [{ joueur: 'ana', souvenir: 'Vole tout ce qui brille.' }] }));
  assert.match(p.journal.at(-2).texte, /qu’est-ce qui vous a plu/);
  let carnet = humain.retenir({}, nouveaux);
  carnet = humain.retenir(carnet, nouveaux);
  assert.deepEqual(carnet, { ana: ['Vole tout ce qui brille.'] });
  p.souvenirs = humain.souvenirsDe(carnet, ['Ana', 'Bo']);
  assert.match(tout(prompts.demanderRecit(p)), /TES JOUEURS[^]*- Ana : Vole tout ce qui brille/);
  assert.equal(ia.reprendreSeance(p)[0].texte, humain.ACCUEIL);
  assert.ok(prompts.demanderFin(p).schema.properties.souvenirs);
});

test('le caractère change les consignes', () => {
  const p = partie();
  assert.match(tout(prompts.demanderRecit(p)), /sarcastique.*Jamais la personne du joueur/s);
  p.caractere = 'grave';
  assert.match(tout(prompts.demanderRecit(p)), /Évite les segments "MJ"/);
});

test('joueurs inconnus, gravités invalides et jets en double sont écartés', () => {
  const p = partie();
  assert.deepEqual(
    ia.lireTour(rep({ degats: [{ joueur: 'Bo', gravite: 'toString' }, { joueur: 'Zed', gravite: 'grave' }, { joueur: 'bo', gravite: 'grave' }] }), p).degats,
    [{ joueur: 'Bo', gravite: 'grave' }]);
  assert.deepEqual(
    ia.lireJets(jets([{ joueur: 'ana', competence: 'Perception', modificateur: 900 }, { joueur: 'Ana', competence: 'x', modificateur: 0 }, { joueur: 'Z', competence: 'x' }]), p),
    [{ joueur: 'Ana', competence: 'Perception', modificateur: 30 }]);
});

test("l'arbitre distingue action banale, jet et attaque", () => {
  const p = partie();
  const avis = jets([
    { joueur: 'Ana', attaque: true, necessaire: true, competence: 'Perception', modificateur: 0 },
    { joueur: 'Bo', attaque: false, necessaire: false, competence: 'Perception', modificateur: 0 },
  ]);
  assert.deepEqual(ia.lireJets(avis, p), []);
  assert.equal(p.attaque = ia.lireAttaque(avis, p), true);
  p.journal.push({ auteur: 'Ana', type: 'joueur', texte: 'x' });
  assert.equal(prompts.demanderRecit(p).schema.properties.ennemis.minItems, 1);
  ia.appliquerTour(p, ia.lireTour(rep(), p));
  assert.equal(p.attaque, false);
});

test('renvoyer sa fiche ne soigne pas et ne rend pas la Chance', () => {
  const p = partie('warhammer');
  Object.assign(p.fiches.Ana, { pv: 3, chance: 0, destin: 1 });
  const f = regles.lireFiche({ pvMax: 10, pv: 10, destin: 5, chance: 5 }, p.fiches.Ana);
  assert.deepEqual([f.pv, f.chance, f.destin], [3, 0, 1]);
});

test('seuils Warhammer : caractéristique, compétence apprise ou non', () => {
  const f = partie('warhammer').fiches.Ana;
  assert.equal(regles.seuil('warhammer', f, 'Ag', 10), 50);
  assert.equal(regles.seuil('warhammer', f, 'Discrétion', 0), 40);
  assert.equal(regles.seuil('warhammer', f, 'Crochetage', 0), 20);
  assert.match(regles.tester('warhammer', 45, () => 20).texte, /réussite de 2 degrés/);
});

test('dégâts Warhammer : bonus, endurance, armure et Fureur', () => {
  const a = { ...regles.profil('warhammer', 'moyen'), attaque: 50, bonus: 3 };
  const d = { ...regles.profil('warhammer', 'moyen'), endurance: 3, armure: 1 };
  const coup = (modif, ...v) => regles.attaquer('warhammer', a, d, modif, des(...v)).degats;
  assert.equal(coup(0, 50, 6), 5);
  assert.equal(coup(0, 51), 0);
  assert.equal(coup(-20, 31), 0);
  assert.equal(coup(0, 1, 10, 1, 4), 13);
  assert.equal(coup(0, 1, 1), 0);
});

test('un jet raté attend le choix du joueur, la Chance ne sert qu une fois', () => {
  const p = partie('warhammer');
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: 'x' });
  p.jets = ia.lireJets(jets([{ joueur: 'Ana', competence: 'Discrétion', modificateur: 0 }]), p);
  assert.ok(ia.lancerJet(p, 'Ana', des(90)).choix);
  assert.equal(ia.lancerJet(p, 'Ana', des(1)), null);
  assert.equal(ia.tourPret(p, ['Ana']), false);
  assert.ok(ia.trancherJet(p, 'Ana', true, des(10)));
  assert.equal(ia.trancherJet(p, 'Ana', true, des(10)), false);
  assert.equal(p.fiches.Ana.chance, 1);
  assert.match(p.jets[0].resultat, /réussite.*Chance/);
  assert.equal(ia.tourPret(p, ['Ana']), true);
});

test('après un jet, son auteur n est pas arbitré de nouveau', () => {
  const p = partie();
  p.jets = [{ joueur: 'Ana', competence: 'Perception', modificateur: 0, resultat: 'ok' }];
  p.actions = [{ joueur: 'Ana', texte: 'a' }, { joueur: 'Bo', texte: 'b' }];
  assert.deepEqual(ia.ouvrirTour(p).map(a => a.joueur), ['Bo']);
  assert.equal(p.journal.length, 3);
});

test('Destin et repos', () => {
  const p = partie('warhammer');
  assert.equal(ia.utiliserDestin(p, 'Ana'), false);
  p.fiches.Ana.pv = 0;
  assert.ok(ia.utiliserDestin(p, 'Ana'));
  assert.deepEqual([p.fiches.Ana.pv, p.fiches.Ana.destin, p.fiches.Ana.chance], [1, 1, 1]);
  p.fiches.Ana.chance = 0;
  ia.reposer(p);
  assert.deepEqual([p.fiches.Ana.pv, p.fiches.Ana.chance], [2, 1]);
});

test('longue partie : résumé demandé et prompt borné', () => {
  const p = partie();
  assert.equal(prompts.demanderResume(p), null);
  for (let i = 0; i < 200; i++) p.journal.push({ auteur: 'MJ', type: 'mj', texte: `n${i} ${'x'.repeat(600)}` });
  p.memoire = Array(60).fill('y'.repeat(300));
  assert.ok(tout(prompts.demanderRecit(p)).length < 24000);
  const d = prompts.demanderResume(p);
  prompts.appliquerResume(p, JSON.stringify({ resume: 'Bref.' }), d.jusque);
  const texte = tout(prompts.demanderRecit(p));
  assert.ok(texte.includes('Bref.') && texte.includes('n199') && !texte.includes('n150 '));
  assert.equal(prompts.demanderResume(p), null);
});

test('chaque PNJ garde sa voix', () => {
  const p = partie();
  const a = ia.voixDe(p, seg('Orso', '', 'homme'));
  assert.notEqual(a, ia.voixDe(p, seg('Hans', '', 'homme')));
  assert.equal(ia.voixDe(p, seg('Orso', '', 'femme')), a);
});

test('combat : ordres refusés hors de son tour, hors grille ou sur une case prise', () => {
  const p = partie();
  const rats = (nombre) => ({ ennemis: [{ nom: 'Rat', force: 'faible', nombre, distance: false }], decor: ['Caisse'] });
  assert.ok(combat.lancerCombat(p, rats(2)));
  assert.equal(combat.lancerCombat(p, rats(1)), false);
  const moi = combat.joueurActif(p);
  assert.ok(moi);
  assert.equal(combat.agir(p, moi === 'Ana' ? 'Bo' : 'Ana', { type: 'defendre' }), false);
  const e = p.combat.ennemis[0];
  assert.equal(combat.agir(p, moi, { type: 'bouger', x: e.x, y: e.y }), false);
  assert.equal(combat.agir(p, moi, { type: 'bouger', x: -1, y: 0 }), false);
  assert.equal(combat.agir(p, moi, { type: 'attaquer', cible: 'zz' }), false);
  const vue = combat.vueCarte(p, moi);
  assert.ok(vue.monTour && vue.cases.length && !JSON.stringify(vue).includes('"pv"'));
  assert.ok(combat.agir(p, moi, { type: 'bouger', ...vue.cases[0] }));
  assert.equal(combat.agir(p, moi, { type: 'bouger', ...vue.cases[1] }), false);
});

for (const r of ['simple', 'warhammer']) test(`300 combats ${r} se terminent, sans pions superposés`, () => {
  let victoires = 0, manches = 0;
  for (let n = 0; n < 300; n++) {
    const p = partie(r);
    combat.lancerCombat(p, { ennemis: [{ nom: 'Bandit', force: n % 2 ? 'moyen' : 'faible', nombre: 2, distance: n % 3 === 0 }], decor: ['Mur', 'Table', 'Puits'] });
    for (let i = 0; p.combat; i++) {
      assert.ok(i < 3000, 'combat sans fin');
      const pions = [...p.combat.decor, ...p.combat.ennemis.filter(e => e.pv > 0),
        ...Object.entries(p.combat.joueurs).filter(([j]) => p.fiches[j].pv > 0).map(([, c]) => c)];
      assert.equal(new Set(pions.map(c => `${c.x},${c.y}`)).size, pions.length);
      assert.ok(pions.every(c => c.x >= 0 && c.x < combat.LARGEUR && c.y >= 0 && c.y < combat.HAUTEUR));
      manches = Math.max(manches, p.combat.manche);
      if (p.combat.phase === 'recit') { ia.ouvrirTour(p); combat.apresRecit(p, false); continue; }
      const j = combat.joueurActif(p);
      const cibles = combat.ciblesPossibles(p, j);
      assert.ok(combat.agir(p, j, cibles.length ? { type: 'attaquer', cible: cibles[0] } : { type: 'passer' }));
    }
    if (p.journal.at(-1).texte.includes('victoire')) victoires++;
  }
  console.log(`${r} : ${victoires}/300 victoires, ${manches} manches au plus`);
});

test('action libre en combat : arbitrée, puis nouvelle manche ; fuite possible', () => {
  const p = partie();
  // PV élevés : personne ne doit tomber pendant ce test
  for (const f of Object.values(p.fiches)) f.pv = f.pvMax = 200;
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: 'x' });
  combat.lancerCombat(p, { ennemis: [{ nom: 'Rat', force: 'faible', nombre: 1, distance: false }], decor: [] });
  while (combat.joueurActif(p)) combat.agir(p, combat.joueurActif(p), { type: 'libre', texte: 'Je renverse la table.' });
  assert.equal(ia.tourPret(p, []), true);
  assert.equal(ia.ouvrirTour(p).length, 2);
  p.jets = [{ joueur: 'Ana', competence: 'Perception', modificateur: 0 }];
  combat.apresRecit(p, false);
  assert.equal(p.combat.phase, 'recit');
  p.jets = [];
  assert.equal(ia.lireTour(rep({ fin_combat: true, degats: [{ joueur: 'Ana', gravite: 'grave' }] }), p).degats.length, 0);
  combat.apresRecit(p, true);
  assert.equal(p.combat, null);
});
