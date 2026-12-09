<script lang="ts">
  // Lanceur rapide (Ctrl+Espace ou Alt+clic droit) : tous les outils MJ en un clic,
  // plus des "Focus" qui ouvrent un groupe d'outils d'un coup (Combat, Social…).
  import { onMount } from 'svelte';
  import { stockageProfilMj } from '$lib/profils/profils';
  import {
    lireFocus, enregistrerFocus, supprimerFocus, lireDernier, positionMenu, type Focus, type OutilLanceur,
  } from '$lib/lanceur/focus';


  let { x, y, outils, onappliquer, onclose }: {
    x: number;
    y: number;
    outils: OutilLanceur[];
    onappliquer: (ids: string[]) => void;
    onclose: () => void;
  } = $props();

  let menuEl: HTMLDivElement | undefined = $state();
  let pos = $state({ x: 0, y: 0 });
  let recherche = $state('');
  let categorieOuverte = $state<string | null>(null);
  let focus = $state<Focus[]>(lireFocus(stockageProfilMj));
  let nouveauNom = $state('');
  let saisieNom = $state(false);
  let champRecherche: HTMLInputElement | undefined = $state();
  let champNom: HTMLInputElement | undefined = $state();
  // Le champ du nom prend la main dès qu'il apparaît
  $effect(() => { if (saisieNom) champNom?.focus(); });

  const categories = $derived([...new Set(outils.map(o => o.categorie))]);
  const resultats = $derived(
    recherche.trim()
      ? outils.filter(o => o.nom.toLowerCase().includes(recherche.trim().toLowerCase()))
      : [],
  );
  const aDernier = $derived(lireDernier(stockageProfilMj).length > 0);

  onMount(() => {
    pos = { x, y };
    requestAnimationFrame(() => {
      if (menuEl) pos = positionMenu(x, y, menuEl.offsetWidth, menuEl.offsetHeight, innerWidth, innerHeight);
      champRecherche?.focus();
    });
  });

  function lancer(o: OutilLanceur) {
    o.ouvrir();
    onclose();
  }

  function appliquer(ids: string[]) {
    onappliquer(ids);
    onclose();
  }

  function sauverFocus() {
    const ids = outils.filter(o => o.focusable && o.ouvert).map(o => o.id);
    focus = enregistrerFocus(stockageProfilMj, nouveauNom, ids);
    nouveauNom = '';
    saisieNom = false;
  }

  function touche(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); onclose(); }
    if (e.key === 'Enter' && resultats.length > 0) { e.preventDefault(); lancer(resultats[0]); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="lr-fond" onclick={onclose} oncontextmenu={(e) => { e.preventDefault(); onclose(); }}></div>

<div class="lr-menu" bind:this={menuEl} style="left:{pos.x}px; top:{pos.y}px" role="menu" tabindex="-1" onkeydown={touche}>
  <input class="lr-recherche" bind:this={champRecherche} bind:value={recherche} placeholder="🔍 Chercher un outil…" />

  {#if recherche.trim()}
    {#each resultats as o (o.id)}
      <button class="lr-item" onclick={() => lancer(o)}>{o.icone} {o.nom}</button>
    {:else}
      <div class="lr-vide">Aucun outil trouvé</div>
    {/each}
  {:else}
    {#each categories as cat (cat)}
      <div class="lr-cat" role="group" onmouseenter={() => categorieOuverte = cat}>
        <button class="lr-item lr-cat-titre" onclick={() => categorieOuverte = categorieOuverte === cat ? null : cat}>
          {cat} <span class="lr-fleche">›</span>
        </button>
        {#if categorieOuverte === cat}
          <div class="lr-sous">
            {#each outils.filter(o => o.categorie === cat) as o (o.id)}
              <button class="lr-item" class:lr-ouvert={o.ouvert} onclick={() => lancer(o)}>{o.icone} {o.nom}</button>
            {/each}
          </div>
        {/if}
      </div>
    {/each}

    <div class="lr-sep"></div>
    <div class="lr-titre">Focus</div>
    {#if aDernier}
      <button class="lr-item" onclick={() => appliquer(lireDernier(stockageProfilMj))}>🕘 Reprendre la dernière config</button>
    {/if}
    {#each focus as f (f.nom)}
      <div class="lr-focus">
        <button class="lr-item" onclick={() => appliquer(f.outils)} title={f.outils.join(', ') || 'vide'}>● {f.nom}</button>
        <button class="lr-suppr" title="Supprimer ce focus" onclick={() => focus = supprimerFocus(stockageProfilMj, f.nom)}>✕</button>
      </div>
    {/each}
    {#if saisieNom}
      <form class="lr-form" onsubmit={(e) => { e.preventDefault(); sauverFocus(); }}>
        <input bind:this={champNom} bind:value={nouveauNom} placeholder="Nom du focus" />
        <button type="submit" disabled={!nouveauNom.trim()}>OK</button>
      </form>
    {:else}
      <button class="lr-item lr-discret" onclick={() => saisieNom = true}>✓ Enregistrer les outils ouverts comme focus…</button>
    {/if}
  {/if}
</div>

<style>
  .lr-fond { position: fixed; inset: 0; z-index: 9998; }
  .lr-menu {
    position: fixed; z-index: 9999; width: 260px; max-height: 80vh; overflow: visible;
    background: #1e1e24; border: 1px solid #3a3a46; border-radius: 10px; padding: 6px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, .55); color: #ddd; font-size: 13px;
  }
  .lr-recherche, .lr-form input {
    width: 100%; box-sizing: border-box; background: #14141a; border: 1px solid #3a3a46;
    color: #eee; border-radius: 6px; padding: 6px 8px; margin-bottom: 4px;
  }
  .lr-item {
    display: flex; align-items: center; gap: 6px; width: 100%; text-align: left;
    background: none; border: none; color: inherit; padding: 6px 8px; border-radius: 6px; cursor: pointer;
  }
  .lr-item:hover { background: #2c2c36; }
  .lr-ouvert { color: #e6b450; }
  .lr-cat { position: relative; }
  .lr-cat-titre { justify-content: space-between; }
  .lr-fleche { opacity: .6; margin-left: auto; }
  .lr-sous {
    position: absolute; left: 100%; top: 0; width: 240px; max-height: 60vh; overflow-y: auto;
    background: #1e1e24; border: 1px solid #3a3a46; border-radius: 10px; padding: 6px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, .55);
  }
  .lr-sep { height: 1px; background: #3a3a46; margin: 6px 0; }
  .lr-titre { font-size: 11px; text-transform: uppercase; opacity: .5; padding: 2px 8px; }
  .lr-focus { display: flex; }
  .lr-suppr { background: none; border: none; color: #888; cursor: pointer; padding: 0 8px; }
  .lr-suppr:hover { color: #e06c75; }
  .lr-discret { opacity: .7; font-size: 12px; }
  .lr-vide { padding: 8px; opacity: .6; }
  .lr-form { display: flex; gap: 4px; }
  .lr-form button { background: #e6b450; border: none; border-radius: 6px; padding: 0 10px; cursor: pointer; }
  .lr-form button:disabled { opacity: .4; cursor: default; }
</style>
