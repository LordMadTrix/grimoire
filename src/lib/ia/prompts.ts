// ── Consignes envoyées au modèle ────────────────────────────────────────────

import { competencesPossibles, couper, FORCES } from './regles.ts';
import { TYPES_LIEU, type Plan } from './cartes.ts';
import { lieuConnu, pres } from './combat.ts';
import { etapes, notes, planVu, type Prepa } from './prepa.ts';
import { ouverture, parVedette, SEUIL_CALME, texteDe, type Action, type Caractere, type Ligne, type Partie, type TourIa } from './engine.ts';

export interface Demande { messages: { role: string; content: string }[]; schema: object }

const MAX_HISTORIQUE = 14000;
const SEUIL_RESUME = 11000;
const LIGNES_GARDEES = 10;

const texte = { type: 'string' };
const gravite = { type: 'string', enum: ['legere', 'grave', 'critique'] };
const objet = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
const liste = (properties: Record<string, object>, maxItems: number) => ({ type: 'array', maxItems, items: objet(properties) });

/** Personnalité du MJ : elle passe surtout par ses remarques à la table (segments « MJ »). */
export const CARACTERES: Record<Caractere, { nom: string; consigne: string }> = {
  sarcastique: {
    nom: 'Sarcastique',
    consigne: `Tu es un vieux MJ pince-sans-rire, sarcastique et complice. Tu as vu mille groupes foncer dans le mur et tu savoures. Ironie sèche, fausse compassion devant les échecs, admiration à contrecœur devant les bonnes idées, souvenirs des bêtises passées du groupe.`,
  },
  farceur: {
    nom: 'Farceur',
    consigne: `Tu es un MJ farceur et débordant d'énergie. Comparaisons absurdes, PNJ hauts en couleur, détails ridicules, enthousiasme communicatif, mauvaise foi assumée quand les dés t'échappent.`,
  },
  chaleureux: {
    nom: 'Chaleureux',
    consigne: `Tu es un MJ chaleureux et taquin. Tu encourages, tu célèbres les réussites, tu dédramatises les échecs avec une plaisanterie douce.`,
  },
  grave: {
    nom: 'Sérieux',
    consigne: `Tu es un MJ sobre et intense. Pas de plaisanterie : tension, silences, menace. Tes rares remarques sont brèves et inquiétantes.`,
  },
};

const ETIQUETTES: Record<Ligne['type'], (l: Ligne) => string> = {
  mj: () => 'MJ', systeme: () => '[Grimoire]', joueur: l => l.auteur,
  table: l => `${l.auteur} (aux autres joueurs)`, question: l => `${l.auteur} (question déjà traitée)`, reponse: () => 'MJ (réponse)',
};
const ligneTexte = (l: Ligne) => `${ETIQUETTES[l.type](l)} : ${l.texte}`;

/** Garde les éléments les plus récents dans la limite de taille. */
function derniers(lignes: string[], max: number): string[] {
  const garde: string[] = [];
  for (let i = lignes.length - 1, total = 0; i >= 0; i--) {
    total += lignes[i].length;
    if (total > max && garde.length) break;
    garde.unshift(lignes[i]);
  }
  return garde;
}

/**
 * Tous les appels d'un tour partagent le même début : le moteur le garde en cache,
 * seule la consigne finale change.
 */
function messages(p: Partie, consigne: string) {
  const fiches = Object.entries(p.fiches).map(([nom, f]) => {
    const etat = f.pv === 0 ? 'hors de combat' : `PV ${f.pv}/${f.pvMax}`;
    const comp = Object.entries(f.competences).map(([c, v]) => `${c} ${v}`).join(', ');
    return `- ${nom} : ${f.concept || 'aventurier'} ; ${etat} ; ${comp || 'aucune compétence'}${f.formations.length ? ` ; formé en ${f.formations.join(', ')}` : ''}${pres(p, nom)}`;
  });
  const systeme = `Tu es le maître du jeu d'une partie de jeu de rôle en français, autour d'une table d'amis. Réponds uniquement avec le JSON demandé.

TON CARACTÈRE
${CARACTERES[p.caractere].consigne}
Ton humour vise les situations, les dés, les PNJ et les plans des personnages. Jamais la personne du joueur : ni insulte (idiot, stupide...), ni son intelligence, ni son physique, ni son origine, ni sa vie. Tu parles aussi aux joueurs eux-mêmes, hors jeu, comme un ami : tu les appelles par leur prénom, tu les taquines, tu commentes leurs choix et leurs dés, tu rappelles leurs exploits passés. Varie tes piques et leurs débuts (pas toujours « Bravo » ou « Félicitations »), ne répète pas une blague déjà faite, et tais-toi quand la scène est tragique ou tendue.
${Object.keys(p.souvenirs ?? {}).length ? `\nTES JOUEURS (de vrais amis, que tu connais) :\n${Object.entries(p.souvenirs).map(([n, s]) => `- ${n} : ${s.join(' ; ')}`).join('\n')}\nFais-y allusion de temps en temps, avec complicité.\n` : ''}
RÈGLES
- Si les joueurs t'ont dit ce qui leur plaît ou non (en fin de séance, « aux autres joueurs »), tiens-en compte.
- Les personnages joueurs appartiennent aux joueurs : ne décide jamais de leurs actes, paroles, pensées ou émotions.
- Grimoire lance les dés, compte les PV et mène les combats. N'invente ni résultat, ni chiffre. Respecte strictement les résultats donnés par [Grimoire].
- Une partie est une conversation : réponses courtes et concrètes, puis tu te tais et tu laisses jouer. Réponds directement à ce que chacun vient de faire.
- Un échec complique la situation, il ne bloque jamais l'histoire. Les actes ont des conséquences durables : témoins, rancunes, dettes, autorités.
- Les discussions « aux autres joueurs » se passent entre eux : les PNJ ne les entendent pas. Tu peux t'en amuser.
- Le scénario est SECRET : un joueur ne l'apprend que par ce que son personnage découvre. Aucune blague ne doit le trahir.

UNIVERS ET TON
${[p.univers, p.prepa?.univers].filter(Boolean).join('\n') || (p.regles === 'warhammer' ? 'Le Vieux Monde de Warhammer : médiéval-fantastique sombre, boue, corruption, poudre noire rare et humour noir. Rien de moderne.' : 'Médiéval-fantastique, à ta manière. Rien de moderne.')}

SCÉNARIO SECRET
${[notes(p), p.scenario && `SCÉNARIO FOURNI\n${p.scenario}`].filter(Boolean).join('\n\n').slice(0, 18000) || 'Pas encore préparé.'}

PERSONNAGES JOUEURS
${fiches.join('\n') || '- aucun'}

RÉSUMÉ DES ÉPISODES PRÉCÉDENTS
${p.resume || 'Début de partie.'}

FAITS À RETENIR
${derniers(p.memoire, 4000).map(m => `- ${m}`).join('\n') || '- aucun'}`;

  const dernierMj = p.journal.findLastIndex(l => l.type === 'mj');
  const passe = derniers(p.journal.slice(p.resumeJusque, dernierMj + 1).map(ligneTexte), MAX_HISTORIQUE);
  const nouveau = p.journal.slice(dernierMj + 1).map(ligneTexte);
  // Dernier filet : aucun demi-caractère ne part vers le moteur.
  const net = (t: string) => couper(t, t.length);
  return [
    { role: 'system', content: net(systeme) },
    { role: 'user', content: net(`${passe.length ? `DERNIERS ÉCHANGES\n${passe.join('\n')}\n\n` : ''}${nouveau.length ? `À TRAITER MAINTENANT\n${nouveau.join('\n')}\n\n` : ''}CONSIGNE\n${consigne}`) },
  ];
}

/** Les demandes de préparation, à enchaîner dans l'ordre (voir prepa.ts). */
export const demanderPrepa = (p: Partie, b: Prepa, plans: Plan[] = []) => etapes(p, b, plans).map(e => ({
  nom: e.nom, lire: e.lire,
  // Construit au dernier moment : chaque étape s'appuie sur la précédente.
  demande: (): Demande => ({ messages: messages(p, e.consigne), schema: e.schema }),
}));

export function demanderArbitrage(p: Partie, actions: Action[]): Demande {
  const joueurs = [...new Set(actions.map(a => a.joueur))];
  return {
    messages: messages(p, `Tu es l'arbitre. Ne raconte rien. Voici les actions à juger :
${actions.map(a => `- ${a.joueur} : ${a.texte}`).join('\n')}
Remplis "jets" avec une ligne par joueur :
- "attaque" : true si l'action est de frapper, tirer ou charger quelqu'un pour le blesser. Le combat est géré à part, donc "necessaire" vaut false.
- "fou" : true si l'action est très probablement mortelle, absurde ou irréversible pour son personnage, et que le MJ ne lui a pas déjà demandé s'il était sûr. Dans ce cas, pas de dés.
- "part" : true si l'action est de quitter le lieu actuel pour aller ailleurs, ou de suivre quelqu'un qui s'en va.
- "echec" : en cinq mots, la conséquence fâcheuse d'un raté, ou "aucune".
- "necessaire" : true seulement si l'issue est incertaine et que l'échec compte : voler, se cacher, fouiller, mentir, forcer, grimper, fuir... false pour saluer, commander à manger, poser une question, regarder, se déplacer sans danger. La plupart des actions n'ont pas besoin de dés.
- "competence" : celle qui correspond le mieux à l'action. "modificateur" : -30 très difficile, 0 normal, 30 très facile.`),
    schema: objet({
      jets: liste({
        joueur: { type: 'string', enum: joueurs },
        attaque: { type: 'boolean' },
        part: { type: 'boolean' },
        fou: { type: 'boolean' },
        echec: { type: 'string', maxLength: 60 },
        necessaire: { type: 'boolean' },
        competence: { type: 'string', enum: competencesPossibles(p.regles, joueurs.map(j => p.fiches[j]).filter(Boolean)) },
        modificateur: { type: 'integer', enum: [-30, -20, -10, 0, 10, 20, 30] },
      }, Math.max(1, joueurs.length)),
    }),
  };
}

export function demanderRecit(p: Partie, reproche = ''): Demande {
  const ici = lieuConnu(p)?.nom;
  // Un départ annoncé aboutit : le lieu actuel n'est plus un choix possible.
  const part = p.depart && !p.attaque && !p.combat && !!p.prepa;
  const lieux = [...new Set([...(p.prepa?.lieux.map(l => l.nom) ?? []), ...(ici ? [ici] : [])])].filter(l => !part || l !== ici);
  const plan = part ? '' : planVu(p, ici ?? p.prepa?.lieux[0].nom ?? '');
  const situation = p.combat
    ? `Un combat est en cours. Raconte la manche qui vient de se jouer d'après les lignes [Grimoire], sans en changer le résultat ni donner de chiffres (« tire » : arme à distance, « attaque » : corps à corps). "fin_combat" vaut true seulement si les ennemis fuient, se rendent, ou si le groupe s'échappe. "ennemis" reste vide.`
    : p.attaque
      ? `Un joueur attaque : le combat commence maintenant. Décris en deux phrases la réaction des adversaires, sans résoudre aucun coup. Remplis "ennemis" avec ceux qui se battent (nom court, "force", "nombre", "distance" true s'ils tirent). "fin_combat" vaut false.`
    : part
      ? `Le groupe quitte « ${ici} ». Une phrase de trajet, puis raconte son ARRIVÉE dans un autre de tes lieux, logique vu ce qu'il cherche : ce qu'il y découvre et qui s'y trouve. Personne ne le retient. "fin_combat" vaut false. "ennemis" vide.`
    : !ouverture(p)
      ? `Raconte la suite. "fin_combat" vaut false. Si un combat éclate maintenant, décris son déclenchement sans le résoudre et remplis "ennemis" (nom court, "force", "nombre", "distance" true s'ils tirent). Sinon laisse "ennemis" vide.`
      : `Ouvre la partie sur une scène forte${p.prepa ? ` à « ${p.prepa.lieux[0].nom} »` : ''} : un événement est DÉJÀ en train de se produire autour des personnages et les oblige à réagir (bagarre, incendie, arrestation, fuite, accident...). Deux phrases de décor, puis l'événement. Si des joueurs se sont présentés, qu'un PNJ remarque un détail de leur allure. Aucun combat résolu, "fin_combat" vaut false.`;
  const rythme = !p.combat && !p.attaque && p.calme >= SEUIL_CALME
    ? `\n- Le rythme retombe : fais surgir MAINTENANT ${p.evenement ? `cet événement préparé : ${p.evenement}` : 'une menace qui avance'}`
    : '';
  const vedettes = parVedette(p);
  // Les dés ont parlé : on le redit en clair, un petit modèle l'oublie en racontant.
  const recents = p.journal.slice(p.journal.findLastIndex(l => l.type === 'mj') + 1);
  const verdicts = p.combat ? [] : recents.filter(l => l.type === 'systeme').flatMap(l => {
    const m = l.texte.match(/^(.+?), (.+?) : \d+ sur \d+, (réussite|échec)( critique)?/);
    if (!m) return [];
    return [m[3] === 'réussite'
      ? `${m[1]} a RÉUSSI${m[4] ? ' brillamment' : ''} : son action aboutit, donne-lui ce qu'il cherchait, concrètement.`
      : `${m[1]} a ÉCHOUÉ${m[4] ? ' lamentablement' : ''} : il n'obtient pas ce qu'il voulait, et cela crée un ennui.`];
  });
  const prudence = p.combat ? [] : (p.confirmer ?? []).map(n =>
    `${n} tente quelque chose de très dangereux : ne le résous pas. Demande-lui, en tant que MJ et hors jeu, s'il est vraiment sûr, en lui faisant sentir le risque (segment "MJ"), et mets "interpelle" sur ${n}.`);
  const timides = p.combat ? [] : Object.entries(p.silence ?? {}).filter(([n, k]) => k >= 3 && p.fiches[n]?.pv > 0).map(([n]) => n);
  const relance = timides.length
    ? [`${timides.join(' et ')} ne s'est pas exprimé depuis un moment : interpelle-le par son prénom, avec une situation qui touche son personnage.`] : [];
  const debuts = [...new Set(p.journal.flatMap(l => l.segments ?? []).filter(s => s.qui === 'MJ').slice(-4).map(s => s.texte.split(/[\s,.!?]+/)[0]))];
  const remarque = p.caractere === 'grave'
    ? `Évite les segments "MJ".`
    : `Ajoute en général un segment "MJ" : ta remarque de meneur à la table, une phrase courte et drôle, dans ton caractère${debuts.length ? ` (ne commence pas par : ${debuts.join(', ')})` : ''}, qui réagit à ce que les joueurs viennent de tenter ou à leurs dés. Aucun si le moment est grave.`;
  return {
    messages: messages(p, `${plan ? `${plan}\nLes joueurs ont ce plan sous les yeux : appuie-toi sur ces éléments, sans les réciter.\n` : ''}${situation}${[...verdicts, ...prudence, ...relance].length ? `\nÀ RESPECTER\n${[...verdicts, ...prudence, ...relance].map(v => `- ${v}`).join('\n')}` : ''}
- "segments" : ${p.combat ? 60 : ouverture(p) ? 130 : 90} mots maximum en tout, dans l'ordre de lecture. "qui" vaut "Narrateur" pour la description (à la deuxième personne), le nom du PNJ pour ses seules paroles (sans guillemets ni gestes, qui vont au Narrateur), ou "MJ". Jamais le nom d'un personnage joueur. "genre" est celui du PNJ, "neutre" sinon.
- ${remarque}
- Donne aux PNJ une vraie manière de parler. Termine sur une situation ouverte, sans proposer de liste de choix.
- "interpelle" : le joueur à qui tu demandes « et toi, que fais-tu ? », quand la situation le vise lui${vedettes.length > 1 ? ` (${vedettes[0]} a eu le moins la vedette)` : ''}, sinon "tous". Si tu l'interpelles, la dernière phrase s'adresse à lui par son nom.${rythme}
- "lieu" : ${lieux.length ? `où se trouve le groupe à la fin du récit, dans la liste${ici ? ` (${part ? `il vient de quitter « ${ici} »` : `actuellement « ${ici} » : garde-le s'il n'a pas bougé`})` : ''}. Utilise tes lieux préparés et attires-y les joueurs sans les forcer. S'ils s'en vont, ne les retiens pas : raconte leur arrivée dans le lieu suivant dès ce récit. "ailleurs" seulement s'ils vont vraiment autre part : donne alors "lieu_libre" (nom court), "type_lieu" et "decor".` : `nom court de l'endroit où se trouve le groupe à la fin du récit, avec "type_lieu" et "decor" (3 à 6 objets visibles).`} "presents" : noms courts des PNJ visibles, sans les personnages joueurs.
- "degats" et "soins" : seulement hors combat, et si le récit les justifie (chute, piège, remède).
- "prives" : ce qu'un seul personnage perçoit. "memoire" : faits nouveaux et importants, phrases courtes.
- Sois bref : n'écris pas du tout les champs facultatifs inutiles (degats, soins, prives, memoire, ennemis, decor si le lieu n'a pas changé).${reproche ? `\n- Ta version précédente a été refusée : ${reproche}` : ''}`),
    // Seul l'utile est obligatoire : chaque champ vide coûterait du temps à un modèle lent.
    schema: { ...objet({
      segments: { ...liste({ qui: texte, genre: { type: 'string', enum: ['neutre', 'homme', 'femme'] }, texte }, 10), minItems: 1 },
      degats: liste({ joueur: texte, gravite }, 4), soins: liste({ joueur: texte, gravite }, 4),
      prives: liste({ joueur: texte, message: texte }, 4),
      memoire: { type: 'array', items: texte, maxItems: 4 },
      ennemis: { ...liste({ nom: texte, force: { type: 'string', enum: FORCES }, nombre: { type: 'integer', enum: [1, 2, 3, 4, 5, 6] }, distance: { type: 'boolean' } }, 3), minItems: p.attaque && !p.combat ? 1 : 0 },
      lieu: lieux.length ? { type: 'string', enum: [...lieux, 'ailleurs'] } : { type: 'string', maxLength: 40 },
      lieu_libre: { type: 'string', maxLength: 40 },
      type_lieu: { type: 'string', enum: [...Object.keys(TYPES_LIEU), 'autre'] },
      decor: { type: 'array', items: { type: 'string', maxLength: 20 }, maxItems: 6 },
      presents: { type: 'array', items: { type: 'string', maxLength: 30 }, maxItems: 6 },
      interpelle: { type: 'string', enum: ['tous', ...vedettes] },
      fin_combat: { type: 'boolean' },
    }), required: ['segments', 'lieu', ...(lieux.length ? [] : ['type_lieu']), 'presents', 'interpelle', ...(p.combat ? ['fin_combat'] : []), ...(p.attaque && !p.combat ? ['ennemis'] : [])] },
  };
}

/** Question rapide d'un joueur (« ce sont des humains ? ») : une réponse, sans faire avancer l'histoire. */
export const demanderReponse = (p: Partie, joueur: string, question: string): Demande => ({
  messages: messages(p, `${joueur} te pose une question à la table, sans agir : « ${question} »
Réponds dans "reponse" en une ou deux phrases, comme un meneur : seulement ce que son personnage voit, entend ou sait déjà, ou le point de règle demandé. Ne fais pas avancer l'histoire, ne révèle aucun secret. S'il faut agir pour le savoir, dis-le.`),
  schema: objet({ reponse: { type: 'string', maxLength: 400 } }),
});

export const demanderFin = (p: Partie): Demande => ({
  messages: messages(p, `La séance se termine maintenant.
- "accroche" : 60 mots maximum, une dernière image qui donne envie de revenir (menace, révélation entamée, arrivée). Ne résous rien et ne révèle pas le scénario.
- "moments" : pour chaque joueur, son moment fort ou sa plus belle catastrophe de la séance, en une phrase, dans ton caractère, adressée à lui.
- "recap" : 90 mots maximum, « dans l'épisode précédent », à lire au début de la prochaine séance. Seulement ce que les joueurs savent.
- "souvenirs" : pour chaque joueur, ce que tu retiens de LA PERSONNE pour les prochaines parties (son style de jeu, ce qui la fait rire, sa manie, son exploit), une phrase. Rien de privé ni de blessant.`),
  schema: objet({
    accroche: texte,
    moments: liste({ joueur: { type: 'string', enum: Object.keys(p.fiches) }, moment: texte }, Math.max(1, Object.keys(p.fiches).length)),
    recap: texte,
    souvenirs: liste({ joueur: { type: 'string', enum: Object.keys(p.fiches) }, souvenir: { type: 'string', maxLength: 160 } }, Math.max(1, Object.keys(p.fiches).length)),
  }),
});

export const demanderControle = (p: Partie, t: TourIa): Demande => ({
  messages: messages(p, `Contrôle ce récit avant sa lecture aux joueurs :
"""
${texteDe(t.segments)}
${t.prives.map(x => `(à ${x.joueur}) ${x.message}`).join('\n')}
"""
"secret_revele" : true s'il donne aux joueurs la solution ou le coupable du scénario secret sans qu'ils l'aient découvert. Un indice, un événement prévu ou un PNJ qui apparaît, c'est normal : false.`),
  schema: objet({ secret_revele: { type: 'boolean' } }),
});

/** Reproche à transmettre pour une nouvelle version, ou '' si le récit convient. */
export function lireControle(brut: string): string {
  try {
    return JSON.parse(brut).secret_revele === true ? 'elle révélait un secret du scénario. Garde-le caché.' : '';
  } catch { return ''; }
}

/** Partie ancienne du journal à résumer, ou null s'il est encore court. */
export function demanderResume(p: Partie): (Demande & { jusque: number }) | null {
  const jusque = p.journal.length - LIGNES_GARDEES;
  const aResumer = p.journal.slice(p.resumeJusque, Math.max(p.resumeJusque, jusque));
  const total = p.journal.slice(p.resumeJusque).reduce((n, l) => n + l.texte.length, 0);
  if (total < SEUIL_RESUME || !aResumer.length) return null;
  return {
    jusque,
    messages: [
      { role: 'system', content: "Tu tiens le carnet d'une partie de jeu de rôle en français. Réponds uniquement avec le JSON demandé." },
      { role: 'user', content: `RÉSUMÉ ACTUEL\n${p.resume || 'Aucun.'}\n\nSUITE\n${derniers(aResumer.map(ligneTexte), 20000).join('\n')}\n\nÉcris dans "resume" un seul résumé à jour, 350 mots maximum : lieux, PNJ et leurs relations avec le groupe, décisions, promesses, objets, questions en suspens, moments drôles à rappeler. Seulement ce qui s'est passé.` },
    ],
    schema: objet({ resume: texte }),
  };
}

export function appliquerResume(p: Partie, brut: string, jusque: number): void {
  const r = JSON.parse(brut)?.resume;
  if (typeof r !== 'string' || !r.trim()) return;
  p.resume = couper(r.trim(), 3500);
  p.resumeJusque = jusque;
}
