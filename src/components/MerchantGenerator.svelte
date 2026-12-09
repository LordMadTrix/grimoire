<script lang="ts">
  import { broadcastToPlayers, writeFile, openVault } from '$lib/api';
  import { getVaultPath, setVaultTree } from '$lib/stores/vault.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { fenetreLibre } from '$lib/fenetres/fenetreLibre';
  import {
    genererBoutique, marchand, formaterPrix, boutiqueEnMarkdown, TYPES, TAILLES,
    type Boutique, type TypeBoutique, type Taille,
  } from '$lib/boutique/boutique';

  let visible = $state(false);
  export function toggle() { visible = !visible; }

  let type = $state<TypeBoutique>('general');
  let taille = $state<Taille>('bourg');
  let boutique = $state<Boutique | null>(null);

  function generer() { boutique = genererBoutique(type, taille); }
  function nouveauMarchand() { if (boutique) boutique = { ...boutique, marchand: marchand() }; }

  function partager() {
    if (!boutique) return;
    // Les téléphones des joueurs affichent la boutique comme un document (handout)
    broadcastToPlayers('handout', { type: 'note', title: boutique.nom, text: boutiqueEnMarkdown(boutique) });
    broadcastToPlayers('open_shop', {
      nom: boutique.nom,
      marchand: boutique.marchand.nom,
      items: boutique.articles.map(a => ({ name: a.nom, price: formaterPrix(a.prix), stock: a.stock, rarity: a.rarete })),
    });
    notifStore.add('🛍️', 'Boutique partagée', `${boutique.nom} est visible par les joueurs`, 'success', 2500);
  }

  async function copier() {
    if (!boutique) return;
    await navigator.clipboard.writeText(boutiqueEnMarkdown(boutique));
    notifStore.add('📋', 'Copié !', 'La boutique est dans le presse-papier', 'success', 2000);
  }

  async function enregistrer() {
    const vp = getVaultPath();
    if (!boutique || !vp) { notifStore.add('📁', 'Aucune campagne ouverte', 'Ouvrez une campagne pour enregistrer la boutique', 'warn', 3000); return; }
    const fichier = `Boutiques/${boutique.nom.replace(/[\\/:*?"<>|]/g, '')}.md`;
    try {
      await writeFile(vp, fichier, boutiqueEnMarkdown(boutique));
      try { setVaultTree(await openVault(vp)); } catch { /* l'arborescence se mettra à jour plus tard */ }
      notifStore.add('💾', 'Boutique enregistrée', fichier, 'success', 3000);
    } catch (e: any) {
      notifStore.add('❌', 'Enregistrement impossible', e?.message ?? String(e), 'danger', 4000);
    }
  }

  const COULEUR: Record<string, string> = { 'Commun': '#9ca3af', 'Peu commun': '#4ade80', 'Rare': '#60a5fa' };
</script>

{#if visible}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bq-fond" role="presentation">
    <div class="bq-fenetre" use:fenetreLibre={{ id: 'marchand', poignee: '.bq-titre' }} role="dialog" aria-modal="false" tabindex="-1">
      <div class="bq-titre">
        <span>🛍️ Générateur de boutique</span>
        <button class="bq-fermer" onclick={() => visible = false} title="Fermer">×</button>
      </div>

      <div class="bq-choix">
        <select bind:value={type} title="Type de boutique">
          {#each Object.entries(TYPES) as [k, t] (k)}<option value={k}>{t.icone} {t.libelle}</option>{/each}
        </select>
        <select bind:value={taille} title="Taille de la ville">
          {#each Object.entries(TAILLES) as [k, t] (k)}<option value={k}>{t.libelle}</option>{/each}
        </select>
        <button class="bq-principal" onclick={generer}>🎲 Générer</button>
      </div>

      {#if boutique}
        <div class="bq-entete">
          <div class="bq-nom">{TYPES[boutique.type].icone} {boutique.nom}</div>
          <div class="bq-marchand">
            <span><strong>{boutique.marchand.nom}</strong> · {boutique.marchand.peuple}, {boutique.marchand.trait}.</span>
            <button class="bq-mini" onclick={nouveauMarchand} title="Un autre marchand">🔄</button>
          </div>
        </div>

        <div class="bq-defile">
        <table class="bq-table">
          <thead><tr><th>Objet</th><th>Rareté</th><th>Prix</th><th>Stock</th></tr></thead>
          <tbody>
            {#each boutique.articles as a (a.nom)}
              <tr>
                <td>{a.nom}</td>
                <td style="color:{COULEUR[a.rarete]}">{a.rarete}</td>
                <td class="bq-prix">{formaterPrix(a.prix)}</td>
                <td class="bq-stock">{a.stock}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        </div>
        <div class="bq-monnaie">1 CO = 20 pa = 240 s</div>

        <div class="bq-actions">
          <button onclick={partager}>📡 Montrer aux joueurs</button>
          <button onclick={enregistrer}>💾 Enregistrer en note</button>
          <button onclick={copier}>📋 Copier</button>
        </div>
      {:else}
        <div class="bq-vide">Choisissez un type de boutique et la taille de la ville, puis « Générer ».</div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bq-fond { position: fixed; inset: 0; z-index: 1500; }
  .bq-fenetre {
    background: #1b1d24; color: #e5e7eb; border: 1px solid #3a3d48; border-radius: 10px;
    width: 460px; display: flex; flex-direction: column; font-size: 13px;
  }
  .bq-titre, .bq-choix, .bq-entete, .bq-monnaie, .bq-actions { flex-shrink: 0; }
  .bq-titre {
    display: flex; justify-content: space-between; align-items: center; padding: 10px 14px;
    border-bottom: 1px solid #3a3d48; font-weight: 700; color: #e5a853;
  }
  .bq-fermer { background: none; border: none; color: #9ca3af; font-size: 20px; cursor: pointer; }
  .bq-choix { display: flex; gap: 6px; padding: 10px 14px; flex-wrap: wrap; }
  .bq-choix select { flex: 1; min-width: 130px; }
  select, button {
    background: #262934; color: #e5e7eb; border: 1px solid #3a3d48; border-radius: 6px; padding: 6px 8px; font-size: 12px; cursor: pointer;
  }
  button:hover { border-color: #e5a853; }
  .bq-principal { background: rgba(229,168,83,.18); color: #e5a853; font-weight: 700; }
  .bq-entete { padding: 0 14px 8px; }
  .bq-nom { font-size: 17px; font-weight: 800; }
  .bq-marchand { display: flex; gap: 6px; align-items: flex-start; justify-content: space-between; color: #cbd5e1; margin-top: 4px; }
  .bq-mini { padding: 2px 6px; }
  .bq-defile { flex: 1 1 auto; min-height: 60px; overflow-y: auto; margin: 0 14px; }
  .bq-table { width: 100%; border-collapse: collapse; }
  .bq-table thead th { position: sticky; top: 0; background: #1b1d24; }
  .bq-table th { text-align: left; font-size: 11px; text-transform: uppercase; color: #9ca3af; padding: 4px; border-bottom: 1px solid #3a3d48; }
  .bq-table td { padding: 5px 4px; border-bottom: 1px solid #2a2d37; }
  .bq-prix { white-space: nowrap; color: #fcd34d; }
  .bq-stock { text-align: center; }
  .bq-monnaie { font-size: 11px; color: #6b7280; padding: 4px 14px; }
  .bq-actions { display: flex; gap: 6px; padding: 10px 14px 14px; flex-wrap: wrap; }
  .bq-vide { padding: 14px; color: #9ca3af; }
</style>
