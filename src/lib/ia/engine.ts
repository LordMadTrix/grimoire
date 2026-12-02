// ── Moteur du MJ IA (logique pure, sans interface ni réseau) ────────────────
// L'IA raconte et demande ; Grimoire lance les dés et compte les PV.

export interface Fiche { concept: string; pv: number; pvMax: number; competences: Record<string, number> }
export interface Ligne { auteur: string; texte: string; type: 'mj' | 'joueur' | 'systeme' }
export interface Action { joueur: string; texte: string }
export interface Jet { joueur: string; competence: string; modificateur: number; resultat?: string }
export interface Partie {
  version: 1; id: string; titre: string; maj: string;
  univers: string; scenario: string; modele: string;
  fiches: Record<string, Fiche>;
  journal: Ligne[]; actions: Action[]; jets: Jet[]; memoire: string[];
}

type Gravite = 'legere' | 'grave' | 'critique';
export interface TourIa {
  narration: string;
  jets: { joueur: string; competence: string; modificateur: number }[];
  degats: { joueur: string; gravite: Gravite }[];
  soins: { joueur: string; gravite: Gravite }[];
  prives: { joueur: string; message: string }[];
  memoire: string[];
}
export type De = (faces: number) => number;

export const MAX_SCENARIO = 20000;
const MAX_MEMOIRE = 60;
const DES: Record<Gravite, number> = { legere: 4, grave: 8, critique: 12 };

const texte = { type: 'string' };
const liste = (properties: Record<string, object>) =>
  ({ type: 'array', items: { type: 'object', properties, required: Object.keys(properties) } });
const gravite = { type: 'string', enum: Object.keys(DES) };

export const SCHEMA = {
  type: 'object',
  properties: {
    // Les jets d'abord : le modèle décide s'il en faut avant de raconter l'issue.
    jets: liste({ joueur: texte, competence: texte, modificateur: { type: 'integer' } }),
    narration: texte,
    degats: liste({ joueur: texte, gravite }),
    soins: liste({ joueur: texte, gravite }),
    prives: liste({ joueur: texte, message: texte }),
    memoire: { type: 'array', items: texte },
  },
  required: ['jets', 'narration', 'degats', 'soins', 'prives', 'memoire'],
};

/** Dé équitable (rejet du biais de modulo). */
export const deAleatoire: De = (faces) => {
  const max = Math.floor(0x100000000 / faces) * faces;
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return (b[0] % faces) + 1;
};

const borne = (n: unknown, min: number, max: number, defaut: number) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut;
};

export function nouvellePartie(titre: string, univers: string, scenario: string, modele: string): Partie {
  const base = titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'partie';
  return {
    version: 1, id: `${base}-${Date.now().toString(36)}`, titre, maj: new Date().toISOString(),
    univers, scenario, modele, fiches: {}, journal: [], actions: [], jets: [], memoire: [],
  };
}

/** Nettoie la fiche envoyée par un téléphone. Les PV courants restent ceux de Grimoire. */
export function lireFiche(brut: any, actuelle?: Fiche): Fiche {
  const pvMax = borne(brut?.pvMax, 1, 200, 12);
  const competences: Record<string, number> = {};
  for (const [nom, val] of Object.entries(brut?.competences ?? {}).slice(0, 20)) {
    const n = nom.trim().slice(0, 30);
    if (n) competences[n] = borne(val, 1, 99, 30);
  }
  return {
    concept: String(brut?.concept ?? '').slice(0, 300), pvMax, competences,
    pv: actuelle ? Math.min(actuelle.pv, pvMax) : pvMax,
  };
}

export function construireMessages(p: Partie): { role: string; content: string }[] {
  const fiches = Object.entries(p.fiches).map(([nom, f]) =>
    `- ${nom} : ${f.concept || 'aventurier'} ; PV ${f.pv}/${f.pvMax} ; ${Object.entries(f.competences).map(([c, v]) => `${c} ${v}`).join(', ') || 'aucune compétence'}`);
  const systeme = `Tu es le maître du jeu d'une partie de jeu de rôle en français. Réponds uniquement avec le JSON demandé.

RÈGLES
- "narration" : 150 mots maximum, à la deuxième personne, concrète. Termine en laissant la main aux joueurs.
- Ne décide jamais des actes, paroles, pensées ou émotions des personnages joueurs. Décris le monde et fais parler les PNJ.
- Ne lance jamais de dé et n'écris jamais un total de PV : Grimoire s'en charge.
- Se cacher, fouiller, mentir, convaincre, combattre, fuir : remplis "jets" pour ce joueur et arrête la narration AVANT l'issue. Exemple : {"joueur":"Nom","competence":"Discrétion","modificateur":0}. Utilise une compétence de la fiche. Pas de jet pour une action banale, ni pour une action dont le résultat vient d'être donné. "modificateur" va de -30 (difficile) à 30 (facile), 0 par défaut.
- Quand des résultats de jets te sont donnés, respecte-les strictement.
- "degats" et "soins" : seulement si la narration les justifie.
- "prives" : ce qu'un seul personnage perçoit. "memoire" : faits nouveaux importants (PNJ, lieux, secrets), phrases courtes.
- Laisse les listes vides quand elles sont inutiles. Emploie exactement les noms des joueurs.
- Le scénario est SECRET : jamais dans "narration" ni "prives" avant qu'un joueur ne le découvre par ses actes.

UNIVERS ET TON
${p.univers || 'Médiéval fantastique'}

SCÉNARIO SECRET
${p.scenario || 'Aucun : invente une intrigue cohérente et note ses secrets dans "memoire".'}

PERSONNAGES
${fiches.join('\n') || '- aucun'}

MÉMOIRE DE LA PARTIE
${p.memoire.map(m => `- ${m}`).join('\n') || '- début de partie'}`;

  // Historique en simple transcription : rejouer d'anciens JSON incite le modèle à les copier.
  const ligne = (l: Ligne) => `${l.type === 'mj' ? 'MJ' : l.type === 'joueur' ? l.auteur : '[Grimoire]'} : ${l.texte}`;
  const dernierMj = p.journal.findLastIndex(l => l.type === 'mj');
  const nouveau = p.journal.slice(dernierMj + 1);
  const passe = p.journal.slice(0, dernierMj + 1).slice(-24);
  const consigne = !p.journal.length ? 'Ouvre la partie : présente la première scène.'
    : nouveau.length ? nouveau.map(ligne).join('\n') : 'Continue la scène.';
  return [
    { role: 'system', content: systeme },
    { role: 'user', content: `${passe.length ? `DERNIERS ÉCHANGES\n${passe.map(ligne).join('\n')}\n\n` : ''}À TRAITER MAINTENANT\n${consigne}` },
  ];
}

/** Verse actions et résultats de jets en attente dans le journal, avant d'interroger l'IA. */
export function ouvrirTour(p: Partie): void {
  for (const j of p.jets) {
    p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: j.resultat ?? `${j.joueur} renonce au jet de ${j.competence}.` });
  }
  for (const a of p.actions) p.journal.push({ auteur: a.joueur, type: 'joueur', texte: a.texte });
  p.jets = [];
  p.actions = [];
}

/** Valide la réponse du modèle : tout ce qui vise un joueur inconnu est écarté. */
export function lireTour(brut: string, p: Partie): TourIa {
  let r: any;
  try { r = JSON.parse(brut); } catch { throw new Error("L'IA a renvoyé une réponse illisible."); }
  const narration = typeof r?.narration === 'string' ? r.narration.trim() : '';
  if (!narration) throw new Error("L'IA n'a rien raconté.");
  const noms = new Map(Object.keys(p.fiches).map(n => [n.toLowerCase(), n]));
  const pour = (l: unknown): any[] => (Array.isArray(l) ? l : [])
    .map(x => ({ ...x, joueur: noms.get(String(x?.joueur ?? '').trim().toLowerCase()) })).filter(x => x.joueur);
  const blessures = (l: unknown) => pour(l).filter(x => Object.hasOwn(DES, x.gravite))
    .map(x => ({ joueur: x.joueur, gravite: x.gravite as Gravite }));
  const vus = new Set<string>();
  return {
    narration,
    jets: pour(r.jets).filter(x => typeof x.competence === 'string' && x.competence.trim() && !vus.has(x.joueur) && vus.add(x.joueur))
      .map(x => ({ joueur: x.joueur, competence: x.competence.trim().slice(0, 30), modificateur: borne(x.modificateur, -30, 30, 0) })),
    degats: blessures(r.degats), soins: blessures(r.soins),
    prives: pour(r.prives).filter(x => typeof x.message === 'string' && x.message.trim()).map(x => ({ joueur: x.joueur, message: x.message.trim() })),
    memoire: (Array.isArray(r.memoire) ? r.memoire : []).filter((m: unknown) => typeof m === 'string' && m.trim()).map((m: string) => m.trim().slice(0, 300)),
  };
}

export function appliquerTour(p: Partie, t: TourIa, de: De = deAleatoire): void {
  p.journal.push({ auteur: 'MJ', type: 'mj', texte: t.narration });
  for (const [l, signe] of [[t.degats, -1], [t.soins, 1]] as const) {
    for (const { joueur, gravite } of l) {
      const f = p.fiches[joueur];
      const n = de(DES[gravite]);
      f.pv = Math.min(f.pvMax, Math.max(0, f.pv + signe * n));
      p.journal.push({ auteur: 'Grimoire', type: 'systeme', texte: `${joueur} ${signe < 0 ? 'perd' : 'récupère'} ${n} PV (1d${DES[gravite]}) : ${f.pv}/${f.pvMax}${f.pv === 0 ? ', hors de combat' : ''}.` });
    }
  }
  p.jets = t.jets.map(j => ({ ...j }));
  p.memoire = [...new Set([...p.memoire, ...t.memoire])].slice(-MAX_MEMOIRE);
}

/** Jet d100 sous la compétence (30 si elle n'est pas sur la fiche). */
export function lancerJet(p: Partie, joueur: string, de: De = deAleatoire): Jet | null {
  const j = p.jets.find(x => x.joueur === joueur && !x.resultat);
  if (!j) return null;
  const c = Object.entries(p.fiches[joueur]?.competences ?? {}).find(([n]) => n.toLowerCase() === j.competence.toLowerCase());
  const seuil = Math.min(95, Math.max(5, (c?.[1] ?? 30) + j.modificateur));
  const d = de(100);
  j.resultat = `${joueur}, ${j.competence} : ${d} sur ${seuil}, ${d <= seuil ? 'réussite' : 'échec'}.`;
  return j;
}

/** Le tour part seul quand tous les jets sont faits, ou quand chaque présent a agi. */
export function tourPret(p: Partie, presents: string[]): boolean {
  if (p.jets.length) return p.jets.every(j => j.resultat);
  const joueurs = presents.filter(n => p.fiches[n]);
  return joueurs.length > 0 && joueurs.every(n => p.actions.some(a => a.joueur === n));
}
