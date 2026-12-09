// Carnet de séance : notes, cartes et images de la soirée, au même endroit (logique pure, testable).

export type TypeEntree = 'texte' | 'image' | 'carte';
export interface Entree { id: string; type: TypeEntree; heure: string; texte?: string; chemin?: string }
export interface Carnet { titre: string; entrees: Entree[] }

export function dateIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function heure(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function nouveauCarnet(d: Date): Carnet { return { titre: `Séance du ${dateIso(d)}`, entrees: [] }; }

function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export function ajouter(c: Carnet, type: TypeEntree, valeur: string, d: Date): Carnet {
  const v = valeur.trim();
  if (!v) return c;
  const e: Entree = { id: id(), type, heure: heure(d), ...(type === 'texte' ? { texte: v } : { chemin: v }) };
  return { ...c, entrees: [...c.entrees, e] };
}
export function retirer(c: Carnet, idEntree: string): Carnet {
  return { ...c, entrees: c.entrees.filter(e => e.id !== idEntree) };
}
export function monter(c: Carnet, idEntree: string): Carnet {
  const i = c.entrees.findIndex(e => e.id === idEntree);
  if (i <= 0) return c;
  const l = [...c.entrees]; [l[i - 1], l[i]] = [l[i], l[i - 1]];
  return { ...c, entrees: l };
}

/** Chemin relatif au coffre (les images du coffre peuvent arriver en chemin complet). */
export function cheminRelatif(chemin: string, coffre: string | null): string {
  const norm = (s: string) => s.replace(/\\/g, '/');
  const c = norm(chemin), v = coffre ? norm(coffre).replace(/\/$/, '') : '';
  return v && c.startsWith(v + '/') ? c.slice(v.length + 1) : c;
}

/** Nom de la carte tel que l'attend un lien [[map:…]] : le nom du fichier sans extension. */
export function nomCarte(chemin: string): string {
  return (chemin.replace(/\\/g, '/').split('/').pop() ?? chemin).replace(/\.[a-z0-9]+$/i, '');
}

export function nomFichier(c: Carnet): string {
  const t = c.titre.trim() || 'Séance';
  return `Séances/${t.replace(/[\\/:*?"<>|]/g, '-')}.md`;
}

/** Note Markdown du coffre : les images en ![[…]], les cartes en lien [[map:…]] cliquable. */
export function carnetEnMarkdown(c: Carnet): string {
  const lignes = [`# ${c.titre.trim() || 'Séance'}`, ''];
  for (const e of c.entrees) {
    if (e.type === 'texte') lignes.push(`**${e.heure}** — ${(e.texte ?? '').replace(/\n/g, '  \n')}`, '');
    else if (e.type === 'image') lignes.push(`**${e.heure}** — 🖼️`, '', `![[${e.chemin}]]`, '');
    else lignes.push(`**${e.heure}** — 🗺️ Carte : [[map:${nomCarte(e.chemin ?? '')}]]`, '');
  }
  return lignes.join('\n').replace(/\n+$/, '') + '\n';
}

export function lireCarnet(brut: string | null, d: Date): Carnet {
  try {
    const x = JSON.parse(brut ?? 'null');
    if (!x || typeof x.titre !== 'string' || !Array.isArray(x.entrees)) return nouveauCarnet(d);
    const types = new Set(['texte', 'image', 'carte']);
    return {
      titre: x.titre,
      entrees: x.entrees.filter((e: any) => e && typeof e.id === 'string' && types.has(e.type) && typeof e.heure === 'string'
        && (e.type === 'texte' ? typeof e.texte === 'string' : typeof e.chemin === 'string')),
    };
  } catch {
    return nouveauCarnet(d);
  }
}
