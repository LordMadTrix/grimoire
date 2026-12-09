// Action Svelte `use:fenetreLibre` : transforme une fenêtre d'outil en fenêtre libre.
// - plus de fond sombre qui bloque la carte : on garde plusieurs outils ouverts ensemble
// - on la déplace par sa barre de titre, on l'agrandit par le coin en bas à droite
// - un clic la met au premier plan ; position et taille sont gardées par profil MJ
import { stockageProfilMj } from '$lib/profils/profils';
import { borner, positionCascade, lireDisposition, nettoyerRect, type Disposition } from './disposition';

const CLE = 'fenetres_libres';
// Les fenêtres restent sous la barre d'outils (z-index 1000) et ses menus, mais au-dessus de la carte.
const Z_BASE = 700;
const HAUT = 56; // hauteur de la barre d'outils : une fenêtre ne passe jamais dessous
const pile: HTMLElement[] = [];
function empiler(el: HTMLElement) {
  const i = pile.indexOf(el);
  if (i >= 0) pile.splice(i, 1);
  pile.push(el);
  pile.forEach((e, k) => { e.style.zIndex = String(Z_BASE + k); });
}
function depiler(el: HTMLElement) {
  const i = pile.indexOf(el);
  if (i >= 0) pile.splice(i, 1);
}
let ouvertes = 0;

function lire(): Disposition { return lireDisposition(stockageProfilMj.getItem(CLE)); }
function ecrire(id: string, r: { x: number; y: number; w: number; h: number }) {
  const d = lire();
  d[id] = nettoyerRect(r);
  try { stockageProfilMj.setItem(CLE, JSON.stringify(d)); } catch { /* stockage plein ou indisponible */ }
}

export interface OptionsFenetre {
  /** Identifiant unique de l'outil (sert à mémoriser sa place). */
  id: string;
  /** Sélecteur CSS de la barre de titre, dans la fenêtre. */
  poignee: string;
}

export function fenetreLibre(node: HTMLElement, opts: OptionsFenetre) {
  const fond = node.parentElement;
  // Le fond ne bloque plus rien : la carte et les autres fenêtres restent utilisables.
  if (fond) {
    fond.style.background = 'transparent';
    fond.style.backdropFilter = 'none';
    fond.style.pointerEvents = 'none';
    empiler(fond);
  }
  node.style.pointerEvents = 'auto';
  node.style.position = 'fixed';
  node.style.margin = '0';
  node.style.resize = 'both';
  node.style.overflow = 'auto';
  node.style.maxWidth = '96vw';
  node.style.boxShadow = node.style.boxShadow || '0 14px 40px rgba(0,0,0,.55)';

  const rang = ouvertes++;
  const sauve = lire()[opts.id] ?? {};
  if (sauve.w) node.style.width = `${sauve.w}px`;
  if (sauve.h) node.style.height = `${sauve.h}px`;
  const r0 = node.getBoundingClientRect();
  const def = positionCascade(r0.width, r0.height, innerWidth, innerHeight, rang);
  let r = borner({ x: sauve.x ?? def.x, y: sauve.y ?? def.y, w: r0.width, h: r0.height }, innerWidth, innerHeight, 60, HAUT);
  const placer = () => {
    node.style.left = `${r.x}px`;
    node.style.top = `${r.y}px`;
    // jamais plus haute que l'espace restant sous elle : le bas (et ses boutons) reste visible
    node.style.maxHeight = `${Math.max(160, innerHeight - r.y - 10)}px`;
  };
  placer();

  const auPremierPlan = () => { if (fond) empiler(fond); };
  const memoriser = () => {
    const b = node.getBoundingClientRect();
    ecrire(opts.id, { x: r.x, y: r.y, w: b.width, h: b.height });
  };

  let depart: { mx: number; my: number; x: number; y: number } | null = null;
  const bouger = (e: MouseEvent) => {
    if (!depart) return;
    const b = node.getBoundingClientRect();
    r = borner({ x: depart.x + e.clientX - depart.mx, y: depart.y + e.clientY - depart.my, w: b.width, h: b.height }, innerWidth, innerHeight, 60, HAUT);
    placer();
  };
  const lacher = () => {
    if (depart) { depart = null; document.body.style.userSelect = ''; memoriser(); }
    removeEventListener('mousemove', bouger);
    removeEventListener('mouseup', lacher);
  };
  const appuyer = (e: MouseEvent) => {
    auPremierPlan();
    const cible = e.target as HTMLElement;
    const poignee = node.querySelector(opts.poignee);
    if (e.button !== 0 || !poignee || !poignee.contains(cible)) return;
    if (cible.closest('button, input, select, textarea, a, label')) return;
    e.preventDefault();
    depart = { mx: e.clientX, my: e.clientY, x: r.x, y: r.y };
    document.body.style.userSelect = 'none';
    addEventListener('mousemove', bouger);
    addEventListener('mouseup', lacher);
  };
  node.addEventListener('mousedown', appuyer);

  // Taille changée à la main (coin bas-droit) : on la retient.
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const ro = new ResizeObserver(() => { clearTimeout(minuterie); minuterie = setTimeout(memoriser, 400); });
  ro.observe(node);

  const surRedimEcran = () => {
    const b = node.getBoundingClientRect();
    r = borner({ ...r, w: b.width, h: b.height }, innerWidth, innerHeight, 60, HAUT);
    placer();
  };
  addEventListener('resize', surRedimEcran);

  const poigneeEl = node.querySelector<HTMLElement>(opts.poignee);
  if (poigneeEl) { poigneeEl.style.cursor = 'grab'; poigneeEl.title ||= 'Glisser pour déplacer'; }

  return {
    destroy() {
      ouvertes = Math.max(0, ouvertes - 1);
      if (fond) depiler(fond);
      node.removeEventListener('mousedown', appuyer);
      removeEventListener('resize', surRedimEcran);
      lacher();
      ro.disconnect();
      clearTimeout(minuterie);
    },
  };
}
