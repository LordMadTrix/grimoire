<script lang="ts">
  // Carte du mode MJ IA : indépendante de la table virtuelle des campagnes humaines.
  import type { vueCarte } from '$lib/ia/combat';

  let { vue, image = '' }: { vue: NonNullable<ReturnType<typeof vueCarte>>; image?: string } = $props();

  const pions = $derived([
    ...vue.decor.map(d => ({ ...d, classe: 'decor', titre: d.nom })),
    ...vue.pnj.map(n => ({ ...n, classe: 'pnj', titre: n.nom })),
    ...vue.joueurs.map(j => ({ ...j, classe: `joueur${j.aTerre ? ' terre' : ''}${j.nom === vue.actif ? ' actif' : ''}`, titre: j.aTerre ? `${j.nom}, hors de combat` : j.nom })),
    ...vue.ennemis.map(e => ({ ...e, classe: 'ennemi', titre: `${e.nom}, ${e.etat}` })),
  ]);
  /** « Bandit 2 » → « B2 », pour distinguer les pions d'un même groupe. */
  const sigle = (nom: string) => nom.slice(0, 1).toUpperCase() + (nom.match(/\d+$/)?.[0] ?? nom.slice(1, 2));
</script>

<figure>
  <div class="grille" class:photo={!!image} style="{image ? `background-image: linear-gradient(to right, #0004 1px, transparent 1px), linear-gradient(to bottom, #0004 1px, transparent 1px), url('${image}');` : ''} grid-template-columns: repeat({vue.largeur}, 1fr); grid-template-rows: repeat({vue.hauteur}, 1fr); aspect-ratio: {vue.largeur} / {vue.hauteur}; background-size: calc(100% / {vue.largeur}) calc(100% / {vue.hauteur}){image ? `, calc(100% / ${vue.largeur}) calc(100% / ${vue.hauteur}), 100% 100%` : ''};">
    {#each pions as p}
      <span class={p.classe} style="grid-column: {p.x + 1}; grid-row: {p.y + 1};" title={p.titre}>{p.classe === 'decor' ? p.nom : sigle(p.nom)}</span>
    {/each}
  </div>
  <figcaption>
    <strong>{vue.lieu}</strong>
    {#if vue.combat}Manche {vue.manche}{vue.actif ? `, à ${vue.actif} de jouer` : ''}.{/if}
    {#each vue.pnj as n}<span>{sigle(n.nom)} : {n.nom}</span>{/each}
    {#each vue.ennemis as e}<span>{sigle(e.nom)} : {e.nom}, {e.etat}</span>{/each}
  </figcaption>
</figure>

<style>
  figure { margin: 0; padding: 14px 20px; border-bottom: 1px solid var(--border); background: var(--bg-secondary); }
  .grille {
    display: grid; width: min(100%, 480px); margin: 0 auto; border: 1px solid #334155; border-radius: 6px; overflow: hidden;
    background-color: #14181d;
    background-image: linear-gradient(to right, #232a33 1px, transparent 1px), linear-gradient(to bottom, #232a33 1px, transparent 1px);
  }
  .grille.photo { width: min(100%, 720px); }
  .grille.photo span { box-shadow: 0 0 0 2px #0a0c10, 0 2px 6px #000; }
  .grille span { display: grid; place-items: center; margin: 3px; min-width: 0; overflow: hidden; border-radius: 50%; font-size: 13px; font-weight: 700; }
  .grille .decor { border-radius: 4px; background: #334155; color: #cbd5e1; font-size: 9px; font-weight: 400; }
  .grille .joueur { background: var(--accent); color: #0a0c10; }
  .grille .pnj { background: #4f6d8f; color: #fff; }
  .grille .ennemi { background: #b91c1c; color: #fff; }
  .grille .terre { opacity: 0.35; }
  .grille .actif { outline: 3px solid #fff; outline-offset: -3px; }
  figcaption { display: flex; flex-wrap: wrap; gap: 4px 14px; justify-content: center; margin-top: 8px; font-size: 13px; color: #cbd5e1; }
</style>
