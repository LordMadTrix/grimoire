// Bestiaire partagé : monstres intégrés + aides pour le suivi de combat.

export interface Monster {
  name: string;
  type: string;
  cr: string;
  hp: number;
  ac: number;
  size: 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge' | 'Gargantuan';
  isEnemy: boolean;
  color: number;
  imageUrl?: string;
}

export const BUILTIN: Monster[] = [
  { name: 'Gobelin', type: 'Humanoïde', cr: '1/4', hp: 7,  ac: 15, size: 'Small',  isEnemy: true,  color: 0x4ade80 },
  { name: 'Orc',     type: 'Humanoïde', cr: '1/2', hp: 15, ac: 13, size: 'Medium', isEnemy: true,  color: 0x86efac },
  { name: 'Hobgoblin', type: 'Humanoïde', cr: '1/2', hp: 11, ac: 18, size: 'Medium', isEnemy: true, color: 0xfbbf24 },
  { name: 'Squelette', type: 'Mort-vivant', cr: '1/4', hp: 13, ac: 13, size: 'Medium', isEnemy: true, color: 0xe5e7eb },
  { name: 'Zombie',   type: 'Mort-vivant', cr: '1/4', hp: 22, ac: 8,  size: 'Medium', isEnemy: true,  color: 0x6b7280 },
  { name: 'Loup',     type: 'Bête',       cr: '1/4', hp: 11, ac: 13, size: 'Medium', isEnemy: true,  color: 0x9ca3af },
  { name: 'Araignée géante', type: 'Bête', cr: '1', hp: 26, ac: 14, size: 'Large', isEnemy: true, color: 0x1c1917 },
  { name: 'Ogre',     type: 'Géant',      cr: '2',  hp: 59, ac: 11, size: 'Large',  isEnemy: true,  color: 0x92400e },
  { name: 'Troll',    type: 'Géant',      cr: '5',  hp: 84, ac: 15, size: 'Large',  isEnemy: true,  color: 0x166534 },
  { name: 'Gnoll',    type: 'Humanoïde',  cr: '1/2', hp: 22, ac: 15, size: 'Medium', isEnemy: true, color: 0xa16207 },
  { name: 'Vampire',  type: 'Mort-vivant', cr: '13', hp: 144, ac: 16, size: 'Medium', isEnemy: true, color: 0x7f1d1d },
  { name: 'Bandit',   type: 'Humanoïde',  cr: '1/8', hp: 11, ac: 12, size: 'Medium', isEnemy: false, color: 0x6b7280 },
  { name: 'Garde',    type: 'Humanoïde',  cr: '1/8', hp: 11, ac: 16, size: 'Medium', isEnemy: false, color: 0x1e40af },
  { name: 'Chevalier', type: 'Humanoïde', cr: '3',  hp: 52, ac: 18, size: 'Medium', isEnemy: false, color: 0xf59e0b },
  { name: 'Wyrmling de dragon rouge', type: 'Dragon', cr: '4', hp: 75, ac: 17, size: 'Medium', isEnemy: true, color: 0xdc2626 },
  { name: 'Wyverne',  type: 'Dragon',     cr: '6',  hp: 110, ac: 13, size: 'Large', isEnemy: true,  color: 0x065f46 },
  { name: 'Minotaure', type: 'Monstruosité', cr: '3', hp: 114, ac: 14, size: 'Large', isEnemy: true, color: 0x7c3aed },
  { name: 'Méduse',   type: 'Monstruosité', cr: '6', hp: 127, ac: 15, size: 'Medium', isEnemy: true, color: 0x0891b2 },
  { name: 'Manticore', type: 'Monstruosité', cr: '3', hp: 68, ac: 14, size: 'Large', isEnemy: true, color: 0xb45309 },
  { name: 'Liche',    type: 'Mort-vivant', cr: '21', hp: 135, ac: 17, size: 'Medium', isEnemy: true, color: 0x4c1d95 },
  // Pack Mimic
  { name: 'Mimic Coffre', type: 'Monstruosité', cr: '2', hp: 58, ac: 12, size: 'Medium', isEnemy: true, color: 0x92400e, imageUrl: '/tokens/mimics/chest.png' },
  { name: 'Mimic Porte',  type: 'Monstruosité', cr: '3', hp: 75, ac: 14, size: 'Large',  isEnemy: true, color: 0x6b7280, imageUrl: '/tokens/mimics/door.png' },
  { name: 'Mimic Baril',  type: 'Monstruosité', cr: '2', hp: 45, ac: 12, size: 'Medium', isEnemy: true, color: 0x78350f, imageUrl: '/tokens/mimics/barrel.png' },
  { name: 'Mimic Table',  type: 'Monstruosité', cr: '2', hp: 52, ac: 12, size: 'Medium', isEnemy: true, color: 0xa16207, imageUrl: '/tokens/mimics/table.png' },
];

/** Cherche des monstres par nom ou type (sans tenir compte des accents ni des majuscules). */
export function chercherMonstres(liste: Monster[], recherche: string, max = 8): Monster[] {
  const q = sansAccents(recherche.trim());
  if (!q) return [];
  return liste
    .filter(m => sansAccents(m.name).includes(q) || sansAccents(m.type).includes(q))
    .sort((a, b) => Number(!sansAccents(a.name).startsWith(q)) - Number(!sansAccents(b.name).startsWith(q)))
    .slice(0, max);
}

/** "Gobelin" déjà présent → "Gobelin 2", puis "Gobelin 3"… */
export function nomUnique(base: string, existants: string[]): string {
  const pris = new Set(existants.map(n => n.toLowerCase()));
  if (!pris.has(base.toLowerCase())) return base;
  let i = 2;
  while (pris.has(`${base} ${i}`.toLowerCase())) i++;
  return `${base} ${i}`;
}

/** Taille d'un token en cases de grille, selon la taille du monstre. */
export const TAILLE_CASES: Record<Monster['size'], number> = {
  Tiny: 0.5, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4,
};

/** Place le n-ième nouveau token en rangées de 6, à partir du coin haut-gauche de la carte. */
export function positionNouveauToken(n: number, grille: number): { x: number; y: number } {
  const g = grille > 0 ? grille : 50;
  return { x: g * (2 + (n % 6) * 1.5), y: g * (2 + Math.floor(n / 6) * 1.5) };
}

export type ModeInitiative = 'd20' | 'wfrp';
export type CibleInitiative = 'tous' | 'pj' | 'pnj';

export function lancerInitiative(mode: ModeInitiative, hasard: () => number = Math.random): number {
  return mode === 'wfrp'
    ? Math.floor(hasard() * 10) + 1 + 3
    : Math.floor(hasard() * 20) + 1;
}

export function estCiblé(isEnemy: boolean, cible: CibleInitiative): boolean {
  return cible === 'tous' || (cible === 'pnj' ? isEnemy : !isEnemy);
}

function sansAccents(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
