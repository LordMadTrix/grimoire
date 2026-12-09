// Séparer le groupe : quand les PJ partent chacun de leur côté (logique pure, testable).

export interface Groupe { id: string; nom: string; couleur: string; membres: string[]; lieu: string; notes: string }
export interface EtatGroupes { groupes: Groupe[]; actif: string | null }

export const MAX_GROUPES = 4;
const COULEURS = ['#e5a853', '#60a5fa', '#4ade80', '#f472b6'];
const LETTRES = ['A', 'B', 'C', 'D'];

export const VIDE: EtatGroupes = { groupes: [], actif: null };

function nouveauGroupe(i: number, membres: string[] = []): Groupe {
  return { id: `g${i}-${Math.random().toString(36).slice(2, 7)}`, nom: `Groupe ${LETTRES[i] ?? i + 1}`, couleur: COULEURS[i % COULEURS.length], membres, lieu: '', notes: '' };
}

/** Coupe le groupe en deux : tout le monde dans A, B vide. */
export function separer(membres: string[]): EtatGroupes {
  const a = nouveauGroupe(0, [...new Set(membres)]), b = nouveauGroupe(1);
  return { groupes: [a, b], actif: a.id };
}

export function ajouterGroupe(e: EtatGroupes): EtatGroupes {
  if (e.groupes.length >= MAX_GROUPES) return e;
  // première lettre libre
  const pris = new Set(e.groupes.map(g => g.nom));
  const i = LETTRES.findIndex(l => !pris.has(`Groupe ${l}`));
  return { ...e, groupes: [...e.groupes, nouveauGroupe(i >= 0 ? i : e.groupes.length)] };
}

/** Un membre ne peut être que dans un seul groupe. */
export function deplacer(e: EtatGroupes, membre: string, versId: string): EtatGroupes {
  if (!e.groupes.some(g => g.id === versId)) return e;
  return {
    ...e,
    groupes: e.groupes.map(g => g.id === versId
      ? { ...g, membres: g.membres.includes(membre) ? g.membres : [...g.membres, membre] }
      : { ...g, membres: g.membres.filter(m => m !== membre) }),
  };
}

export function ajouterMembre(e: EtatGroupes, membre: string, versId: string): EtatGroupes {
  const nom = membre.trim();
  return nom ? deplacer(e, nom, versId) : e;
}

/** Supprime un groupe : ses membres rejoignent le premier groupe restant. */
export function supprimerGroupe(e: EtatGroupes, id: string): EtatGroupes {
  const g = e.groupes.find(x => x.id === id);
  const reste = e.groupes.filter(x => x.id !== id);
  if (!g || reste.length === 0) return VIDE;
  reste[0] = { ...reste[0], membres: [...new Set([...reste[0].membres, ...g.membres])] };
  return { groupes: reste, actif: e.actif === id ? reste[0].id : e.actif };
}

export function modifier(e: EtatGroupes, id: string, champs: Partial<Pick<Groupe, 'nom' | 'lieu' | 'notes'>>): EtatGroupes {
  return { ...e, groupes: e.groupes.map(g => (g.id === id ? { ...g, ...champs } : g)) };
}

/** Passe la main au groupe suivant (comme un tour de table entre les groupes). */
export function groupeSuivant(e: EtatGroupes): EtatGroupes {
  if (e.groupes.length === 0) return e;
  const i = e.groupes.findIndex(g => g.id === e.actif);
  return { ...e, actif: e.groupes[(i + 1) % e.groupes.length].id };
}

/** Tous les membres, sans doublon, dans l'ordre des groupes. */
export function tousLesMembres(e: EtatGroupes): string[] {
  return [...new Set(e.groupes.flatMap(g => g.membres))];
}

export function lireEtat(brut: string | null): EtatGroupes {
  try {
    const d = JSON.parse(brut ?? 'null');
    if (!d || !Array.isArray(d.groupes)) return VIDE;
    const groupes: Groupe[] = d.groupes
      .filter((g: any) => g && typeof g.id === 'string' && typeof g.nom === 'string')
      .map((g: any, i: number) => ({
        id: g.id, nom: g.nom, couleur: typeof g.couleur === 'string' ? g.couleur : COULEURS[i % COULEURS.length],
        membres: Array.isArray(g.membres) ? g.membres.filter((m: unknown) => typeof m === 'string') : [],
        lieu: typeof g.lieu === 'string' ? g.lieu : '', notes: typeof g.notes === 'string' ? g.notes : '',
      }));
    const actif = groupes.some(g => g.id === d.actif) ? d.actif : groupes[0]?.id ?? null;
    return { groupes, actif };
  } catch {
    return VIDE;
  }
}
