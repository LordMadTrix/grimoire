<script lang="ts">
  // Carnet de séance : notes rapides, cartes et images de la soirée, enregistrés en une note du coffre.
  import { vttStore } from '$lib/stores/vtt.svelte';
  import { getVaultPath, setVaultTree } from '$lib/stores/vault.svelte';
  import { readFileBase64, writeFile, openVault } from '$lib/api';
  import { getAllVaultImages } from '$lib/services/mapResolver';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { stockageProfilMj } from '$lib/profils/profils';
  import { fenetreLibre } from '$lib/fenetres/fenetreLibre';
  import {
    ajouter, retirer, monter, cheminRelatif, nomCarte, nomFichier, carnetEnMarkdown, lireCarnet, nouveauCarnet,
    type Carnet,
  } from '$lib/carnet/carnet';

  let { onclose }: { onclose: () => void } = $props();

  const CLE = 'carnet_seance';
  let carnet = $state<Carnet>(lireCarnet(stockageProfilMj.getItem(CLE), new Date()));
  $effect(() => { try { stockageProfilMj.setItem(CLE, JSON.stringify(carnet)); } catch { /* stockage indisponible */ } });

  let texte = $state('');
  let choixImage = $state(false);
  let filtreImage = $state('');
  let confirmerNouveau = $state(false);
  let apercus = $state<Record<string, string>>({});

  const coffre = $derived(getVaultPath());
  const images = $derived(choixImage ? getAllVaultImages().map(i => ({ ...i, rel: cheminRelatif(i.path, coffre) })) : []);
  const imagesFiltrees = $derived(images.filter(i => i.rel.toLowerCase().includes(filtreImage.trim().toLowerCase())).slice(0, 40));
  const carteActuelle = $derived(vttStore.currentMapRelPath);

  // Aperçus des images du carnet (chargés une seule fois)
  $effect(() => {
    const vp = coffre;
    if (!vp) return;
    for (const e of carnet.entrees) {
      if (e.type !== 'image' || !e.chemin || apercus[e.chemin] !== undefined) continue;
      const rel = e.chemin;
      apercus[rel] = '';
      readFileBase64(`${vp}/${rel}`, vp).then(b64 => {
        const ext = rel.split('.').pop()?.toLowerCase() ?? 'png';
        apercus[rel] = `data:${ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`};base64,${b64}`;
      }).catch(() => {});
    }
  });

  function ajouterTexte() { carnet = ajouter(carnet, 'texte', texte, new Date()); texte = ''; }
  function ajouterCarte() { if (carteActuelle) carnet = ajouter(carnet, 'carte', carteActuelle, new Date()); }
  function ajouterImage(rel: string) { carnet = ajouter(carnet, 'image', rel, new Date()); choixImage = false; filtreImage = ''; }

  async function enregistrer() {
    const vp = getVaultPath();
    if (!vp) { notifStore.add('📁', 'Aucune campagne ouverte', 'Ouvrez une campagne pour enregistrer le carnet', 'warn', 3000); return; }
    const fichier = nomFichier(carnet);
    try {
      await writeFile(vp, fichier, carnetEnMarkdown(carnet));
      try { setVaultTree(await openVault(vp)); } catch { /* l'arborescence se mettra à jour plus tard */ }
      notifStore.add('💾', 'Carnet enregistré', fichier, 'success', 3000);
    } catch (e: any) {
      notifStore.add('❌', 'Enregistrement impossible', e?.message ?? String(e), 'danger', 4000);
    }
  }

  function nouvelleSeance() {
    if (!confirmerNouveau) { confirmerNouveau = true; setTimeout(() => confirmerNouveau = false, 3000); return; }
    carnet = nouveauCarnet(new Date());
    confirmerNouveau = false;
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="cs-fond" role="presentation">
  <div class="cs-fenetre" use:fenetreLibre={{ id: 'carnet', poignee: '.cs-titre' }} role="dialog" aria-modal="false" tabindex="-1">
    <div class="cs-titre">
      <span>📔 Carnet de séance</span>
      <button class="cs-fermer" onclick={onclose} title="Fermer">×</button>
    </div>

    <div class="cs-corps">
      <input class="cs-nom" bind:value={carnet.titre} title="Titre de la séance" />

      <div class="cs-entrees">
        {#each carnet.entrees as e, i (e.id)}
          <div class="cs-entree">
            <span class="cs-heure">{e.heure}</span>
            <div class="cs-contenu">
              {#if e.type === 'texte'}
                <div class="cs-texte">{e.texte}</div>
              {:else if e.type === 'image'}
                {#if apercus[e.chemin ?? '']}<img src={apercus[e.chemin ?? '']} alt={e.chemin} />{:else}<div class="cs-lien">🖼️ {e.chemin}</div>{/if}
              {:else}
                <div class="cs-lien">🗺️ Carte : {nomCarte(e.chemin ?? '')}</div>
              {/if}
            </div>
            <div class="cs-outils">
              {#if i > 0}<button class="cs-mini" onclick={() => carnet = monter(carnet, e.id)} title="Monter">↑</button>{/if}
              <button class="cs-mini" onclick={() => carnet = retirer(carnet, e.id)} title="Retirer">✕</button>
            </div>
          </div>
        {:else}
          <div class="cs-vide">Notez ce qui se passe pendant la partie : décisions des joueurs, PNJ rencontrés, cartes utilisées, images montrées…</div>
        {/each}
      </div>

      <textarea rows="3" bind:value={texte} placeholder="Une note… (Ctrl+Entrée pour ajouter)"
        onkeydown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ajouterTexte(); } }}></textarea>
      <div class="cs-boutons">
        <button class="cs-principal" onclick={ajouterTexte} disabled={!texte.trim()}>✍️ Ajouter la note</button>
        <button onclick={ajouterCarte} disabled={!carteActuelle} title={carteActuelle ? 'Ajouter la carte affichée sur la table' : 'Aucune carte enregistrée dans le coffre sur la table'}>🗺️ Carte actuelle</button>
        <button onclick={() => choixImage = !choixImage} class:actif={choixImage}>🖼️ Image</button>
      </div>

      {#if choixImage}
        <div class="cs-choix">
          <input bind:value={filtreImage} placeholder="🔍 Chercher une image du coffre…" />
          <div class="cs-liste">
            {#each imagesFiltrees as im (im.rel)}
              <button class="cs-item" onclick={() => ajouterImage(im.rel)}>{im.rel}</button>
            {:else}
              <div class="cs-vide">Aucune image trouvée dans le coffre.</div>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    <div class="cs-pied">
      <button class="cs-principal" onclick={enregistrer} disabled={carnet.entrees.length === 0}>💾 Enregistrer dans le coffre</button>
      <button onclick={nouvelleSeance} class:cs-danger={confirmerNouveau}>{confirmerNouveau ? 'Sûr ? Cliquez encore' : '🧹 Nouvelle séance'}</button>
    </div>
  </div>
</div>

<style>
  .cs-fond { position: fixed; inset: 0; z-index: 1500; }
  .cs-fenetre {
    background: #1b1d24; color: #e5e7eb; border: 1px solid #3a3d48; border-radius: 10px;
    width: 440px; height: 560px; display: flex; flex-direction: column; font-size: 13px;
  }
  .cs-titre { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-bottom: 1px solid #3a3d48; font-weight: 700; color: #e5a853; flex-shrink: 0; }
  .cs-fermer { background: none; border: none; color: #9ca3af; font-size: 20px; cursor: pointer; }
  .cs-corps { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; padding: 10px 14px; }
  .cs-nom { font-weight: 700; font-size: 14px; }
  .cs-entrees { flex: 1; min-height: 80px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 2px; }
  .cs-entree { display: flex; gap: 8px; background: #20232c; border-radius: 8px; padding: 7px 8px; align-items: flex-start; }
  .cs-heure { font-family: monospace; font-size: 11px; color: #e5a853; padding-top: 2px; }
  .cs-contenu { flex: 1; min-width: 0; }
  .cs-texte { white-space: pre-wrap; line-height: 1.4; }
  .cs-contenu img { max-width: 100%; max-height: 160px; border-radius: 6px; display: block; }
  .cs-lien { color: #93c5fd; word-break: break-all; }
  .cs-outils { display: flex; gap: 3px; }
  .cs-vide { color: #6b7280; font-size: 12px; padding: 6px 2px; line-height: 1.4; }
  button, input, textarea {
    background: #262934; color: #e5e7eb; border: 1px solid #3a3d48; border-radius: 6px; padding: 6px 8px; font-size: 12px; font-family: inherit;
  }
  textarea { resize: vertical; }
  button { cursor: pointer; }
  button:hover:not(:disabled) { border-color: #e5a853; }
  button:disabled { opacity: .4; cursor: default; }
  .cs-mini { padding: 1px 6px; font-size: 11px; }
  .cs-principal { background: rgba(229,168,83,.18); color: #e5a853; font-weight: 700; }
  .cs-boutons { display: flex; gap: 6px; flex-wrap: wrap; }
  .cs-boutons .cs-principal { flex: 1; }
  .actif { border-color: #e5a853; color: #e5a853; }
  .cs-choix { display: flex; flex-direction: column; gap: 4px; }
  .cs-liste { max-height: 140px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
  .cs-item { text-align: left; padding: 4px 8px; }
  .cs-pied { display: flex; gap: 6px; padding: 10px 14px 14px; border-top: 1px solid #3a3d48; flex-shrink: 0; }
  .cs-pied .cs-principal { flex: 1; }
  .cs-danger { color: #f87171; border-color: #f87171; }
</style>
