// ── Préparation de l'aventure par le MJ ─────────────────────────────────────
// Faite une fois, avant la première scène, et jamais affichée. Trois étapes courtes :
// un petit modèle s'y perd moins que dans un seul grand plan.

import { TYPES_LIEU, ZONES, type Plan, type Vue } from './cartes.ts';
import { couper, deAleatoire, FORCES, type De } from './regles.ts';
import type { Genre, Partie } from './engine.ts';

export interface LieuPrepare { nom: string; type: string; description: string; decor: string[]; image?: string; vue?: Vue; visite?: boolean }
export interface PnjPrepare { nom: string; genre: Genre; role: string; desir: string; parler: string; lieu: string }
export interface Prepa {
  titre: string; univers: string; situation: string; verite: string; objectif: string; fins: string[];
  lieux: LieuPrepare[];
  pnj: PnjPrepare[];
  indices: { indice: string; lieu: string }[];
  evenements: { quoi: string; joue?: boolean }[];
  rencontres: { lieu: string; ennemis: string }[];
}
export interface Etape { nom: string; consigne: string; schema: object; lire: (brut: string) => void }

const texte = { type: 'string' };
const court = (n: number) => ({ type: 'string', maxLength: n });
const objet = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
const liste = (properties: Record<string, object>, minItems: number, maxItems: number) => ({ type: 'array', minItems, maxItems, items: objet(properties) });
const chaine = (v: unknown, max: number) => couper(typeof v === 'string' ? v.trim() : '', max);
const tableau = (v: unknown): any[] => Array.isArray(v) ? v.filter(x => x) : [];
const lire = (brut: string): any => {
  try { return JSON.parse(brut) ?? {}; } catch { throw new Error("L'IA n'a pas réussi à préparer l'aventure."); }
};

export const memeLieu = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' }) === 0;
export const lieuPrepare = (p: Partie, nom: string): LieuPrepare | undefined => p.prepa?.lieux.find(l => memeLieu(l.nom, nom));

/** Les trois étapes. Chacune complète `b` ; l'aventure n'est posée dans la partie qu'à la fin. */
export function etapes(p: Partie, b: Prepa, plans: Plan[] = []): Etape[] {
  const suite = p.journal.some(l => l.type === 'mj')
    ? ' La partie a déjà commencé : reste cohérent avec les échanges passés et garde les lieux et PNJ déjà apparus.' : '';
  const source = p.scenario ? ' Appuie-toi fidèlement sur le scénario secret fourni.' : '';
  const acquis = () => `Aventure en préparation : ${b.titre}. ${b.situation} VÉRITÉ : ${b.verite} OBJECTIF : ${b.objectif}`;
  const noms = () => b.lieux.map(l => l.nom);
  return [
    {
      nom: 'la trame',
      consigne: `Tu prépares seul l'aventure, en secret, avant que les joueurs s'installent.${source}${suite} Adapte-la aux personnages : au moins un élément doit toucher chacun d'eux.
- "titre" : court et accrocheur, sans rien révéler. "univers" : deux phrases sur l'époque, l'endroit et l'ambiance${p.univers ? ', fidèles à l\'univers demandé' : ', à ton choix : surprends les joueurs'}.
- "situation" : ce que tout le monde voit au départ. "verite" : ce qui se passe réellement, qui tire les ficelles et pourquoi. "objectif" : ce que les joueurs peuvent accomplir.
- "fins" : deux ou trois issues possibles, dont une mauvaise. Évite les clichés (amulette, prophétie, élu).`,
      schema: objet({ titre: court(60), univers: court(400), situation: court(500), verite: court(800), objectif: court(300), fins: { type: 'array', minItems: 2, maxItems: 3, items: court(200) } }),
      lire: brut => {
        const r = lire(brut);
        b.titre = chaine(r.titre, 60); b.univers = chaine(r.univers, 400); b.situation = chaine(r.situation, 500);
        b.verite = chaine(r.verite, 800); b.objectif = chaine(r.objectif, 300);
        b.fins = tableau(r.fins).map(f => chaine(f, 200)).filter(Boolean);
        if (!b.titre || !b.verite) throw new Error("L'IA n'a pas réussi à préparer la trame.");
      },
    },
    {
      nom: 'les lieux',
      get consigne() {
        return `${acquis()}
Prépare 5 à 7 lieux où l'aventure peut mener, tous utiles à l'histoire.${suite} Le premier est celui de la scène d'ouverture. Varie les "type". "description" : ce qu'on y voit, entend et sent, et son intérêt pour l'histoire. "decor" : objets visibles, un ou deux mots chacun.${plans.length ? `
Tu poseras de vrais plans sur la table. En voici ${plans.length} (noms souvent en anglais) : choisis-en un différent pour chaque lieu ("carte"), et invente le lieu pour qu'il colle au plan. Prends des plans variés, pas les pièces d'un même bâtiment. "aucune" seulement si rien ne convient.
${plans.map(x => `- ${x.nom}${x.vue ? ` : ${x.vue.description}` : ''}`).join('\n')}` : ''}`;
      },
      schema: objet({
        lieux: liste({
          ...(plans.length ? { carte: { type: 'string', enum: [...plans.map(x => x.nom), 'aucune'] } } : {}),
          nom: court(40), type: { type: 'string', enum: Object.keys(TYPES_LIEU) }, description: court(220),
          decor: { type: 'array', minItems: 2, maxItems: 5, items: court(20) },
        }, 5, 7),
      }),
      lire: brut => {
        const vus = new Set<string>();
        const prises = new Set<string>();
        b.lieux = tableau(lire(brut).lieux).map(l => ({
          nom: chaine(l.nom, 40), type: Object.hasOwn(TYPES_LIEU, l.type) ? l.type : 'autre', description: chaine(l.description, 220),
          decor: tableau(l.decor).map(d => chaine(d, 20)).filter(Boolean),
          image: plans.find(x => x.nom === l.carte)?.chemin, vue: plans.find(x => x.nom === l.carte)?.vue,
        })).map(l => {
          // Deux lieux sur le même plan : le second prendra une carte selon son type.
          if (l.image && prises.has(l.image)) return { ...l, image: undefined, vue: undefined };
          if (l.image) prises.add(l.image);
          return l;
        }).filter(l => l.nom && l.nom.toLowerCase() !== 'ailleurs' && !vus.has(l.nom.toLowerCase()) && vus.add(l.nom.toLowerCase()));
        if (b.lieux.length < 2) throw new Error("L'IA n'a pas réussi à préparer les lieux.");
      },
    },
    {
      nom: 'les PNJ et les événements',
      get consigne() {
        return `${acquis()}
LIEUX : ${b.lieux.map(l => `${l.nom} (${l.description})`).join(' ; ')}
Prépare la distribution et les surprises.${suite}
- "pnj" : 4 à 6 personnages marquants, chacun avec son désir, sa manière de parler (tic, accent, vocabulaire) et son lieu. Un allié au moins, un menteur au moins, un drôle au moins.
- "indices" : 4 à 6, répartis dans plusieurs lieux. Chacun doit faire avancer l'histoire même si un autre est raté.
- "evenements" : 5 ou 6 choses qui peuvent arriver sans les joueurs, dans n'importe quel ordre, dont deux dangereuses et une comique.
- "rencontres" : 2 ou 3 combats possibles, évitables.`;
      },
      get schema() {
        const ou = { type: 'string', enum: noms() };
        return objet({
          pnj: liste({ nom: court(30), genre: { type: 'string', enum: ['homme', 'femme', 'neutre'] }, role: court(100), desir: court(140), parler: court(100), lieu: ou }, 4, 6),
          indices: liste({ indice: court(160), lieu: ou }, 4, 6),
          evenements: { type: 'array', minItems: 4, maxItems: 6, items: court(180) },
          rencontres: liste({ lieu: ou, ennemi: court(30), force: { type: 'string', enum: FORCES }, nombre: { type: 'integer', enum: [1, 2, 3, 4] } }, 2, 3),
        });
      },
      lire: brut => {
        const r = lire(brut);
        const joueurs = new Set(Object.keys(p.fiches).map(n => n.toLowerCase()));
        const lieu = (v: unknown) => noms().find(n => memeLieu(n, chaine(v, 40))) ?? b.lieux[0].nom;
        b.pnj = tableau(r.pnj).map(x => ({
          nom: chaine(x.nom, 30), genre: (['homme', 'femme'].includes(x.genre) ? x.genre : 'neutre') as Genre,
          role: chaine(x.role, 100), desir: chaine(x.desir, 140), parler: chaine(x.parler, 100), lieu: lieu(x.lieu),
        })).filter(x => x.nom && !joueurs.has(x.nom.toLowerCase()));
        b.indices = tableau(r.indices).map(x => ({ indice: chaine(x.indice, 160), lieu: lieu(x.lieu) })).filter(x => x.indice);
        b.evenements = tableau(r.evenements).map(x => ({ quoi: chaine(x, 180) })).filter(x => x.quoi);
        b.rencontres = tableau(r.rencontres).map(x => ({ lieu: lieu(x.lieu), ennemis: `${chaine(x.ennemi, 30)} ×${x.nombre} (${x.force})` }));
      },
    },
  ];
}

export const prepaVide = (): Prepa => ({ titre: '', univers: '', situation: '', verite: '', objectif: '', fins: [], lieux: [], pnj: [], indices: [], evenements: [], rencontres: [] });

/** Notes du MJ, insérées dans chaque prompt. */
export function notes(p: Partie): string {
  const b = p.prepa;
  if (!b) return '';
  return [
    `SITUATION : ${b.situation}`, `VÉRITÉ : ${b.verite}`, `OBJECTIF : ${b.objectif}`, `FINS POSSIBLES : ${b.fins.join(' / ')}`,
    `LIEUX :\n${b.lieux.map(l => `- ${l.nom}${l.visite ? ' (déjà visité)' : ''} : ${l.description}${
      b.indices.filter(i => i.lieu === l.nom).map(i => ` Indice : ${i.indice}`).join('')}${
      b.rencontres.filter(r => r.lieu === l.nom).map(r => ` Combat possible : ${r.ennemis}.`).join('')}`).join('\n')}`,
    `PNJ :\n${b.pnj.map(n => `- ${n.nom}, ${n.role}, à ${n.lieu}. Veut : ${n.desir} Parle : ${n.parler}`).join('\n')}`,
    `CE QUI PEUT ARRIVER (Grimoire te dira quand) :\n${b.evenements.filter(e => !e.joue).map(e => `- ${e.quoi}`).join('\n') || '- tout est joué : va vers une des fins'}`,
  ].join('\n');
}

/** Le plan posé sur la table, tel que le MJ l'a vu. */
export function planVu(p: Partie, lieu: string): string {
  const vue = lieuPrepare(p, lieu)?.vue;
  return vue ? `PLAN POSÉ SUR LA TABLE pour « ${lieu} » : ${vue.description} ${ZONES.map((z, i) => vue.zones[i] && `Au ${z} : ${vue.zones[i]}`).filter(Boolean).join('. ')}.` : '';
}

/** Grimoire choisit l'événement qui relance l'histoire ; l'IA cochait au hasard. */
export function tirerEvenement(p: Partie, de: De = deAleatoire): string {
  const restants = (p.prepa?.evenements ?? []).filter(e => !e.joue);
  return restants.length ? restants[de(restants.length) - 1].quoi : '';
}
