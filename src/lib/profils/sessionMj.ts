import { activerProfilMj, cleProfilMj, type ProfilMj } from './profils';

type Protection = { sel: string; empreinte: string };
const SESSION = 'grimoire_session_mj';
const ITERATIONS = 600_000;

function protection(profil: ProfilMj): Protection | null {
  const contenu = localStorage.getItem(cleProfilMj(profil, 'protection'));
  return contenu ? JSON.parse(contenu) as Protection : null;
}

function hexadecimal(octets: Uint8Array): string {
  return Array.from(octets, octet => octet.toString(16).padStart(2, '0')).join('');
}

async function empreinte(motDePasse: string, sel: string): Promise<string> {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveBits']);
  const octetsSel = Uint8Array.from(sel.match(/.{2}/g) ?? [], octet => Number.parseInt(octet, 16));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: octetsSel, iterations: ITERATIONS }, cle, 256);
  return hexadecimal(new Uint8Array(bits));
}

export function profilProtege(profil: ProfilMj): boolean {
  return localStorage.getItem(cleProfilMj(profil, 'protection')) !== null;
}

async function verifierMotDePasse(profil: ProfilMj, motDePasse: string): Promise<void> {
  const existante = protection(profil);
  if (existante && await empreinte(motDePasse, existante.sel) !== existante.empreinte) {
    throw new Error('Mot de passe incorrect.');
  }
}

export function verifierNouveauMotDePasse(motDePasse: string, confirmation: string): void {
  if (motDePasse !== confirmation) throw new Error('Les mots de passe ne correspondent pas.');
  if (motDePasse && motDePasse.length < 8) throw new Error('Utilise au moins 8 caractères.');
}

export async function modifierMotDePasse(profil: ProfilMj, actuel: string, nouveau: string): Promise<void> {
  await verifierMotDePasse(profil, actuel);
  const cle = cleProfilMj(profil, 'protection');
  if (!nouveau) {
    localStorage.removeItem(cle);
    return;
  }
  verifierNouveauMotDePasse(nouveau, nouveau);
  const sel = hexadecimal(crypto.getRandomValues(new Uint8Array(16)));
  localStorage.setItem(cle, JSON.stringify({ sel, empreinte: await empreinte(nouveau, sel) }));
}

export async function ouvrirSessionMj(profil: ProfilMj, motDePasse: string): Promise<void> {
  await verifierMotDePasse(profil, motDePasse);
  activerProfilMj(profil.id);
  sessionStorage.setItem(SESSION, profil.id);
}

export function sessionMjOuverte(profil: ProfilMj): boolean {
  return sessionStorage.getItem(SESSION) === profil.id;
}

export function fermerSessionMj(): void {
  sessionStorage.removeItem(SESSION);
}
