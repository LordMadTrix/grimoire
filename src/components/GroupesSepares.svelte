<script lang="ts">
  // Séparer le groupe : quand les joueurs se séparent, chaque groupe a ses PJ, son lieu et ses notes.
  import { vttStore } from '$lib/stores/vtt.svelte';
  import { stockageProfilMj } from '$lib/profils/profils';
  import { fenetreLibre } from '$lib/fenetres/fenetreLibre';
  import {
    separer, ajouterGroupe, deplacer, ajouterMembre, supprimerGroupe, modifier, groupeSuivant,
    tousLesMembres, lireEtat, MAX_GROUPES, VIDE, type EtatGroupes,
  } from '$lib/groupes/groupes';

  let { onclose }: { onclose: () => void } = $props();

  const CLE = 'groupes_separes';
  let etat = $state<EtatGroupes>(lireEtat(stockageProfilMj.getItem(CLE)));
  let nouveauMembre = $state('');

  // Sauvegarde automatique (par profil MJ)
  $effect(() => { try { stockageProfilMj.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage indisponible */ } });

  // Les PJ : pions des joueurs ou pions alliés présents sur la carte
  const pjSurCarte = $derived([...new Set(vttStore.tokens.filter(t => t.playerId || !t.isEnemy).map(t => t.name))]);
  const groupeActif = $derived(etat.groupes.find(g => g.id === etat.actif) ?? null);
  const pjSansGroupe = $derived(pjSurCarte.filter(n => !tousLesMembres(etat).includes(n)));

  function couper() { etat = separer(pjSurCarte); }
  function reunir() { etat = VIDE; }
  function ajouter() {
    if (!groupeActif) return;
    etat = ajouterMembre(etat, nouveauMembre, groupeActif.id);
    nouveauMembre = '';
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="gs-fond" role="presentation">
  <div class="gs-fenetre" use:fenetreLibre={{ id: 'groupes', poignee: '.gs-titre' }} role="dialog" aria-modal="false" tabindex="-1">
    <div class="gs-titre">
      <span>✂️ Séparer le groupe</span>
      <button class="gs-fermer" onclick={onclose} title="Fermer">×</button>
    </div>

    {#if etat.groupes.length === 0}
      <div class="gs-intro">
        <p>Les joueurs se séparent ? Coupez le groupe en deux et suivez chaque groupe : qui est avec qui, où ils sont, ce qui s'y passe.</p>
        {#if pjSurCarte.length > 0}
          <div class="gs-puces">{#each pjSurCarte as n (n)}<span class="gs-puce">{n}</span>{/each}</div>
        {:else}
          <p class="gs-discret">Aucun PJ sur la carte : vous pourrez ajouter les noms à la main.</p>
        {/if}
        <button class="gs-principal" onclick={couper}>✂️ Séparer le groupe</button>
      </div>
    {:else}
      <div class="gs-onglets">
        {#each etat.groupes as g (g.id)}
          <button class="gs-onglet" class:actif={g.id === etat.actif} style="--c:{g.couleur}" onclick={() => etat = { ...etat, actif: g.id }}>
            {g.nom} <span class="gs-nb">{g.membres.length}</span>
          </button>
        {/each}
        {#if etat.groupes.length < MAX_GROUPES}
          <button class="gs-onglet gs-plus" onclick={() => etat = ajouterGroupe(etat)} title="Ajouter un groupe">+</button>
        {/if}
      </div>

      {#if groupeActif}
        {@const g = groupeActif}
        <div class="gs-corps" style="--c:{g.couleur}">
          <div class="gs-ligne">
            <input class="gs-nom" value={g.nom} oninput={e => etat = modifier(etat, g.id, { nom: e.currentTarget.value })} title="Nom du groupe" />
            <button class="gs-mini" onclick={() => etat = groupeSuivant(etat)} title="Passer au groupe suivant">⏭️ Suivant</button>
          </div>
          <label class="gs-label">📍 Où sont-ils ?
            <input value={g.lieu} placeholder="Ex. : les égouts sous le marché" oninput={e => etat = modifier(etat, g.id, { lieu: e.currentTarget.value })} />
          </label>

          <div class="gs-label">👥 Membres</div>
          <div class="gs-membres">
            {#each g.membres as m (m)}
              <div class="gs-membre">
                <span>{m}</span>
                {#each etat.groupes.filter(x => x.id !== g.id) as autre (autre.id)}
                  <button class="gs-vers" style="--c:{autre.couleur}" onclick={() => etat = deplacer(etat, m, autre.id)} title="Envoyer dans {autre.nom}">→ {autre.nom.replace('Groupe ', '')}</button>
                {/each}
              </div>
            {:else}
              <div class="gs-discret">Personne pour l'instant. Envoyez des PJ ici depuis un autre groupe.</div>
            {/each}
          </div>
          {#if pjSansGroupe.length > 0}
            <div class="gs-puces">
              {#each pjSansGroupe as n (n)}
                <button class="gs-puce gs-ajout" onclick={() => etat = deplacer(etat, n, g.id)} title="Ajouter à {g.nom}">+ {n}</button>
              {/each}
            </div>
          {/if}
          <form class="gs-ligne" onsubmit={e => { e.preventDefault(); ajouter(); }}>
            <input bind:value={nouveauMembre} placeholder="Ajouter un nom…" />
            <button type="submit" class="gs-mini" disabled={!nouveauMembre.trim()}>Ajouter</button>
          </form>

          <label class="gs-label">📝 Notes du groupe
            <textarea rows="4" value={g.notes} placeholder="Ce qu'ils ont vu, ce qui les attend…" oninput={e => etat = modifier(etat, g.id, { notes: e.currentTarget.value })}></textarea>
          </label>

          {#if etat.groupes.length > 2}
            <button class="gs-mini gs-danger" onclick={() => etat = supprimerGroupe(etat, g.id)}>Supprimer ce groupe</button>
          {/if}
        </div>
      {/if}

      <div class="gs-pied">
        <button class="gs-principal" onclick={reunir}>🤝 Réunir le groupe</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .gs-fond { position: fixed; inset: 0; z-index: 1500; }
  .gs-fenetre {
    background: #1b1d24; color: #e5e7eb; border: 1px solid #3a3d48; border-radius: 10px;
    width: 420px; display: flex; flex-direction: column; font-size: 13px;
  }
  .gs-titre { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-bottom: 1px solid #3a3d48; font-weight: 700; color: #e5a853; }
  .gs-fermer { background: none; border: none; color: #9ca3af; font-size: 20px; cursor: pointer; }
  .gs-intro { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
  .gs-intro p { margin: 0; color: #cbd5e1; line-height: 1.4; }
  .gs-discret { color: #6b7280; font-size: 12px; }
  .gs-puces { display: flex; flex-wrap: wrap; gap: 5px; }
  .gs-puce { background: #262934; border: 1px solid #3a3d48; border-radius: 12px; padding: 3px 9px; font-size: 12px; }
  .gs-ajout { cursor: pointer; color: #cbd5e1; }
  button, input, textarea {
    background: #262934; color: #e5e7eb; border: 1px solid #3a3d48; border-radius: 6px; padding: 6px 8px; font-size: 12px; font-family: inherit;
  }
  button { cursor: pointer; }
  button:hover:not(:disabled) { border-color: #e5a853; }
  button:disabled { opacity: .4; cursor: default; }
  .gs-principal { background: rgba(229,168,83,.18); color: #e5a853; font-weight: 700; padding: 8px; }
  .gs-onglets { display: flex; gap: 4px; padding: 10px 14px 0; flex-wrap: wrap; }
  .gs-onglet { border-bottom: 3px solid transparent; border-radius: 6px 6px 0 0; }
  .gs-onglet.actif { border-color: var(--c); color: var(--c); font-weight: 700; background: #20232c; }
  .gs-nb { font-size: 10px; opacity: .7; margin-left: 3px; }
  .gs-plus { font-weight: 700; }
  .gs-corps { border-top: 2px solid var(--c); padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
  .gs-ligne { display: flex; gap: 6px; }
  .gs-ligne input { flex: 1; }
  .gs-nom { font-weight: 700; color: var(--c); }
  .gs-label { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: #9ca3af; text-transform: uppercase; letter-spacing: .3px; }
  .gs-label input, .gs-label textarea { text-transform: none; letter-spacing: 0; font-size: 12px; resize: vertical; }
  .gs-membres { display: flex; flex-direction: column; gap: 4px; }
  .gs-membre { display: flex; align-items: center; gap: 5px; background: #20232c; border-radius: 6px; padding: 4px 4px 4px 9px; }
  .gs-membre span { flex: 1; }
  .gs-vers { padding: 2px 7px; font-size: 11px; color: var(--c); }
  .gs-mini { padding: 4px 8px; }
  .gs-danger { color: #f87171; align-self: flex-start; }
  .gs-pied { padding: 0 14px 14px; display: flex; }
  .gs-pied .gs-principal { flex: 1; }
</style>
