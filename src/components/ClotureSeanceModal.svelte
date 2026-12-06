<script lang="ts">
  // « Clore la séance » : l'IA écrit la chronique de la séance à partir de ce que Grimoire a noté.
  // Le MJ la relit, la corrige, puis l'enregistre dans le coffre et l'envoie aux joueurs.
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { getVaultPath } from '$lib/stores/vault.svelte';
  import {
    rassemblerFaits, ecrireChronique, enregistrerChronique, envoyerAuxJoueurs, DOSSIER_CHRONIQUES,
  } from '$lib/seance/chronique';

  let { onclose }: { onclose: () => void } = $props();

  let notes = $state('');
  let faits = $state('');
  let chronique = $state('');
  let erreur = $state('');
  let ecriture = $state(false);
  let enregistrement = $state(false);
  let enregistreeDans = $state('');

  async function ecrire() {
    if (ecriture) return;
    ecriture = true;
    erreur = '';
    enregistreeDans = '';
    try {
      faits = await rassemblerFaits(notes);
      chronique = await ecrireChronique(faits);
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    } finally {
      ecriture = false;
    }
  }

  async function enregistrer(envoyer: boolean) {
    if (enregistrement || !chronique.trim()) return;
    enregistrement = true;
    erreur = '';
    try {
      enregistreeDans = await enregistrerChronique(chronique);
      if (envoyer) await envoyerAuxJoueurs(chronique);
      notifStore.add('📜', 'Chronique enregistrée', envoyer
        ? `Rangée dans ${enregistreeDans} et envoyée sur les téléphones des joueurs.`
        : `Rangée dans ${enregistreeDans}.`, 'success', 5000);
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    } finally {
      enregistrement = false;
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="cs-backdrop" onclick={onclose}>
  <div class="cs-modal" role="dialog" aria-modal="true" aria-labelledby="cs-titre" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <div class="cs-header">
      <span id="cs-titre">📜 Clore la séance</span>
      <button class="cs-close" onclick={onclose} aria-label="Fermer">×</button>
    </div>

    {#if !getVaultPath()}
      <p class="cs-aide cs-alerte">Ouvrez une campagne : la chronique est rangée dans son dossier {DOSSIER_CHRONIQUES}/.</p>
    {/if}

    {#if !chronique}
      <p class="cs-aide">
        Grimoire rassemble ce qu'il a noté pendant la séance : combats, quêtes, chronologie, actions des personnages
        en pilote auto et notes des joueurs. L'IA locale en tire une chronique, que vous relisez avant de l'envoyer.
        Les quêtes secrètes et les rumeurs ne sont jamais utilisées.
      </p>
      <label class="cs-label" for="cs-notes">Ce qu'il faut retenir (facultatif)</label>
      <textarea id="cs-notes" class="cs-zone" rows="7" bind:value={notes}
        placeholder="Les moments forts, les décisions des joueurs, un PNJ marquant… Vous pouvez aussi coller la transcription du micro de table."></textarea>
      <div class="cs-actions">
        <button class="cs-principal" onclick={ecrire} disabled={ecriture}>{ecriture ? '✍️ Écriture en cours…' : '✍️ Écrire la chronique'}</button>
        <button onclick={onclose}>Annuler</button>
      </div>
    {:else}
      <label class="cs-label" for="cs-chronique">Chronique (modifiable)</label>
      <textarea id="cs-chronique" class="cs-zone cs-chronique" rows="16" bind:value={chronique}></textarea>
      {#if faits}
        <details class="cs-faits">
          <summary>Ce que Grimoire a noté</summary>
          <pre>{faits}</pre>
        </details>
      {/if}
      {#if enregistreeDans}
        <p class="cs-aide cs-ok" role="status">✓ Enregistrée dans {enregistreeDans}.</p>
      {/if}
      <div class="cs-actions">
        <button class="cs-principal" onclick={() => enregistrer(true)} disabled={enregistrement || !!enregistreeDans}>📱 Enregistrer et envoyer aux joueurs</button>
        <button onclick={() => enregistrer(false)} disabled={enregistrement || !!enregistreeDans}>💾 Enregistrer seulement</button>
        <button onclick={ecrire} disabled={ecriture}>{ecriture ? '…' : '↺ Réécrire'}</button>
        <button onclick={onclose}>Fermer</button>
      </div>
    {/if}

    {#if erreur}<p class="cs-aide cs-alerte" role="alert">{erreur}</p>{/if}
  </div>
</div>

<style>
  .cs-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.65); z-index: 1500; display: flex; align-items: center; justify-content: center; }
  .cs-modal {
    background: var(--bg-secondary, #161b22); border: 1px solid var(--border, #2d3748); border-radius: 12px;
    padding: 18px; width: 640px; max-width: 95vw; max-height: 92vh; overflow: auto;
    display: flex; flex-direction: column; gap: 10px; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.7);
  }
  .cs-header { display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 700; color: var(--accent, #e5a853); }
  .cs-close { background: none; border: none; color: var(--text-muted, #94a3b8); cursor: pointer; font-size: 20px; }
  .cs-aide { margin: 0; font-size: 12px; line-height: 1.45; color: var(--text-muted, #94a3b8); }
  .cs-alerte { color: #fca5a5; }
  .cs-ok { color: #86efac; }
  .cs-label { font-size: 12px; font-weight: 700; color: var(--text, #e2e8f0); }
  .cs-zone {
    box-sizing: border-box;
    width: 100%; resize: vertical; font-family: inherit; font-size: 13px; line-height: 1.5; padding: 8px 10px; border-radius: 8px;
    background: var(--bg-tertiary, #0d1117); color: var(--text, #e2e8f0); border: 1px solid var(--border, #2d3748);
  }
  .cs-chronique { font-family: Georgia, serif; font-size: 14px; }
  .cs-faits summary { cursor: pointer; font-size: 12px; color: var(--text-muted, #94a3b8); }
  .cs-faits pre { white-space: pre-wrap; font-size: 11px; max-height: 180px; overflow: auto; color: var(--text-muted, #94a3b8); }
  .cs-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  button {
    padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px;
    background: var(--bg-tertiary, #21262d); color: var(--text, #e2e8f0); border: 1px solid var(--border, #2d3748);
  }
  button:disabled { opacity: 0.55; cursor: default; }
  .cs-principal { background: var(--accent, #e5a853); color: #1a1206; border-color: var(--accent, #e5a853); font-weight: 700; }
</style>
