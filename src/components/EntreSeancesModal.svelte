<script lang="ts">
  // Validation par le MJ des actions déclarées par les joueurs entre deux séances.
  import { onMount } from 'svelte';
  import { TYPES, chargerEntreSeances, decider, effacerTraitees, entreSeances } from '$lib/stores/entreSeances.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let reponses = $state<Record<string, string>>({});
  const enAttente = $derived(entreSeances.actions.filter(a => a.statut === 'en_attente'));
  const traitees = $derived(entreSeances.actions.filter(a => a.statut !== 'en_attente').slice().reverse());

  onMount(() => { chargerEntreSeances(); });

  const dateCourte = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="es-backdrop" onclick={onclose}>
  <div class="es-modal" role="dialog" aria-modal="true" aria-labelledby="es-titre" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <div class="es-header">
      <span id="es-titre">🌙 Entre deux séances</span>
      <button class="es-close" onclick={onclose} aria-label="Fermer">×</button>
    </div>
    <p class="es-aide">
      Les joueurs déclarent leurs actions dans l'onglet 📜 Journal de leur appli, même hors connexion.
      Elles arrivent ici dès qu'ils rejoignent la table. Votre décision et votre réponse repartent sur leur téléphone.
    </p>

    <h4>À valider ({enAttente.length})</h4>
    {#each enAttente as a (a.id)}
      <div class="es-carte">
        <div class="es-tete">
          <strong>{a.joueur}</strong>
          <span class="es-type">{TYPES[a.type].icone} {TYPES[a.type].libelle} · {dateCourte(a.date)}</span>
        </div>
        <p class="es-texte">{a.texte}</p>
        <input class="es-reponse" placeholder="Réponse au joueur (facultatif) : prix, résultat, conséquence…" bind:value={reponses[a.id]} />
        <div class="es-actions">
          <button class="es-oui" onclick={() => decider(a.id, 'validee', reponses[a.id] ?? '')}>✅ Valider</button>
          <button class="es-non" onclick={() => decider(a.id, 'refusee', reponses[a.id] ?? '')}>❌ Refuser</button>
        </div>
      </div>
    {:else}
      <p class="es-aide">Aucune action en attente.</p>
    {/each}

    {#if traitees.length}
      <details class="es-historique">
        <summary>Déjà traitées ({traitees.length})</summary>
        {#each traitees as a (a.id)}
          <div class="es-ligne">
            <span>{a.statut === 'validee' ? '✅' : '❌'} <strong>{a.joueur}</strong> · {TYPES[a.type].icone} {a.texte}</span>
            {#if a.reponse}<em>{a.reponse}</em>{/if}
          </div>
        {/each}
        <button class="es-effacer" onclick={effacerTraitees}>Effacer les actions traitées</button>
      </details>
    {/if}
  </div>
</div>

<style>
  .es-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.65); z-index: 1500; display: flex; align-items: center; justify-content: center; }
  .es-modal {
    background: var(--bg-secondary, #161b22); border: 1px solid var(--border, #2d3748); border-radius: 12px;
    padding: 18px; width: 560px; max-width: 95vw; max-height: 90vh; overflow: auto;
    display: flex; flex-direction: column; gap: 10px; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.7);
  }
  .es-header { display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 700; color: var(--accent, #e5a853); }
  .es-close { background: none; border: none; color: var(--text-muted, #94a3b8); cursor: pointer; font-size: 20px; }
  .es-aide { margin: 0; font-size: 12px; line-height: 1.45; color: var(--text-muted, #94a3b8); }
  h4 { margin: 4px 0 0; font-size: 13px; color: var(--text, #e2e8f0); }
  .es-carte { border: 1px solid var(--border, #2d3748); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 6px; background: var(--bg-tertiary, #0d1117); }
  .es-tete { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
  .es-type { font-size: 11px; color: var(--text-muted, #94a3b8); white-space: nowrap; }
  .es-texte { margin: 0; font-size: 13px; line-height: 1.45; color: var(--text, #e2e8f0); white-space: pre-wrap; }
  .es-reponse { font-size: 12px; padding: 6px 8px; border-radius: 6px; background: var(--bg-secondary, #161b22); color: var(--text, #e2e8f0); border: 1px solid var(--border, #2d3748); }
  .es-actions { display: flex; gap: 6px; }
  button { padding: 5px 12px; border-radius: 6px; cursor: pointer; font-size: 12px; background: var(--bg-tertiary, #21262d); color: var(--text, #e2e8f0); border: 1px solid var(--border, #2d3748); }
  .es-oui { border-color: #22c55e; color: #86efac; }
  .es-non { border-color: #ef4444; color: #fca5a5; }
  .es-historique summary { cursor: pointer; font-size: 12px; color: var(--text-muted, #94a3b8); }
  .es-ligne { display: flex; flex-direction: column; font-size: 12px; padding: 4px 0; border-bottom: 1px solid var(--border, #2d3748); }
  .es-ligne em { color: var(--text-muted, #94a3b8); }
  .es-effacer { margin-top: 8px; }
</style>
