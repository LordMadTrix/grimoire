export interface ProfilMj {
  id: string;
  nom: string;
}

const LISTE = 'grimoire_profils_mj';
const ACTIF = 'grimoire_profil_mj_actif';
const INITIAL: ProfilMj = { id: 'principal', nom: 'MJ principal' };

export function profilsMj(): ProfilMj[] {
  try {
    const profils = JSON.parse(localStorage.getItem(LISTE) ?? '[]') as ProfilMj[];
    return [INITIAL, ...profils];
  } catch {
    return [INITIAL];
  }
}

export function profilMjActif(): ProfilMj {
  const id = localStorage.getItem(ACTIF);
  return profilsMj().find(profil => profil.id === id) ?? INITIAL;
}

export function ajouterProfilMj(nom: string): ProfilMj {
  const propre = nom.trim();
  if (!propre || propre.length > 60) throw new Error('Choisis un nom de 1 à 60 caractères.');
  const profils = profilsMj();
  if (profils.some(profil => profil.nom.toLowerCase() === propre.toLowerCase())) {
    throw new Error('Ce nom de MJ existe déjà.');
  }
  const profil = { id: crypto.randomUUID(), nom: propre };
  localStorage.setItem(LISTE, JSON.stringify([...profils.slice(1), profil]));
  return profil;
}

export function activerProfilMj(id: string): void {
  if (!profilsMj().some(profil => profil.id === id)) throw new Error('Profil MJ inconnu.');
  localStorage.setItem(ACTIF, id);
}

export function cleProfilMj(profil: ProfilMj, cle: string): string {
  return profil.id === INITIAL.id ? cle : `grimoire_mj:${profil.id}:${cle}`;
}

export function repertoiresProfilMj(profil: ProfilMj): string[] {
  const dernier = localStorage.getItem(cleProfilMj(profil, 'last_vault_path'));
  try {
    const donnees: unknown = JSON.parse(localStorage.getItem(cleProfilMj(profil, 'campagnes')) ?? '[]');
    const dossiers = Array.isArray(donnees) ? donnees.filter(d => typeof d === 'string' && d.trim()) : [];
    return [...new Set(dernier ? [dernier, ...dossiers] : dossiers)];
  } catch {
    return dernier ? [dernier] : [];
  }
}

export function retenirRepertoireMj(profil: ProfilMj, dossier: string): void {
  const dossiers = repertoiresProfilMj(profil).filter(repertoire => repertoire !== dossier);
  localStorage.setItem(cleProfilMj(profil, 'campagnes'), JSON.stringify([dossier, ...dossiers]));
  localStorage.setItem(cleProfilMj(profil, 'last_vault_path'), dossier);
}

export const stockageProfilMj = {
  getItem(cle: string): string | null {
    return localStorage.getItem(cleProfilMj(profilMjActif(), cle));
  },
  setItem(cle: string, valeur: string): void {
    localStorage.setItem(cleProfilMj(profilMjActif(), cle), valeur);
  },
  removeItem(cle: string): void {
    localStorage.removeItem(cleProfilMj(profilMjActif(), cle));
  },
};
