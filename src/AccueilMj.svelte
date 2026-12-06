<script lang="ts">
  import { ajouterProfilMj, profilMjActif, profilsMj } from '$lib/profils/profils';
  import { modifierMotDePasse, ouvrirSessionMj, profilProtege, verifierNouveauMotDePasse } from '$lib/profils/sessionMj';

  const profils = profilsMj();
  let selection = $state(profilMjActif().id);
  let profil = $derived(profils.find(p => p.id === selection) ?? profils[0]);
  let creation = $state(false);
  let nom = $state('');
  let motDePasse = $state('');
  let confirmation = $state('');
  let erreur = $state('');
  let enCours = $state(false);

  function changerFormulaire() {
    creation = !creation;
    motDePasse = '';
    confirmation = '';
    erreur = '';
  }

  async function soumettre(e: SubmitEvent) {
    e.preventDefault();
    if (enCours) return;
    erreur = '';
    enCours = true;
    try {
      let cible = profil;
      if (creation) {
        verifierNouveauMotDePasse(motDePasse, confirmation);
        cible = ajouterProfilMj(nom);
        if (motDePasse) await modifierMotDePasse(cible, '', motDePasse);
      }
      await ouvrirSessionMj(cible, motDePasse);
      window.location.reload();
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
      enCours = false;
    }
  }
</script>

<main class="accueil-profil">
  <section>
    <h1>Grimoire</h1>
    <h2>{creation ? 'Créer un profil MJ' : 'Qui mène la partie ?'}</h2>
    <form onsubmit={soumettre}>
      {#if creation}
        <label>Nom du profil <input bind:value={nom} maxlength="60" required /></label>
        <label>Mot de passe (facultatif) <input type="password" bind:value={motDePasse} autocomplete="new-password" maxlength="128" /></label>
        {#if motDePasse}
          <label>Confirmer le mot de passe <input type="password" bind:value={confirmation} autocomplete="new-password" maxlength="128" required /></label>
        {/if}
      {:else}
        <label>Profil MJ
          <select bind:value={selection} onchange={() => { motDePasse = ''; erreur = ''; }}>
            {#each profils as p (p.id)}<option value={p.id}>{p.nom}</option>{/each}
          </select>
        </label>
        {#if profilProtege(profil)}
          <label>Mot de passe <input type="password" bind:value={motDePasse} autocomplete="current-password" maxlength="128" required /></label>
        {/if}
      {/if}
      {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
      <button disabled={enCours}>{creation ? 'Créer et ouvrir le profil' : 'Ouvrir le profil'}</button>
    </form>
    <button type="button" class="secondaire" onclick={changerFormulaire} disabled={enCours}>
      {creation ? 'Retour aux profils' : 'Créer un nouveau profil'}
    </button>
  </section>
</main>

<style>
  .accueil-profil { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
  section { width: min(100%, 400px); padding: 28px; border: 1px solid var(--accent); border-radius: 12px; }
  h1 { margin: 0 0 18px; color: var(--accent); }
  h2 { font-size: 19px; margin: 0 0 20px; }
  label { display: grid; gap: 5px; margin: 14px 0; }
  input, select, button { width: 100%; padding: 8px; }
  .secondaire { margin-top: 10px; }
  .erreur { color: #ff9a91; }
</style>
