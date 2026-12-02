<script lang="ts">
  // Application racine du mode MJ IA. Elle n'importe aucun store des campagnes
  // humaines (coffre, VTT, Hub Mobile, mémoire des PNJ) : ne pas en ajouter.
  import { onMount, tick } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '$lib/tauriEvent';
  import { isTauri, checkOllamaStatus } from '$lib/api';
  import { synthesizeNeuralSpeech } from '$lib/services/edgeTts';
  import { switchMode } from '$lib/mode';
  import OllamaOnboardingModal from './components/OllamaOnboardingModal.svelte';
  import {
    SCHEMA, MAX_SCENARIO, nouvellePartie, lireFiche, construireMessages, ouvrirTour,
    lireTour, appliquerTour, lancerJet, tourPret, type Partie, type TourIa,
  } from '$lib/ia/engine';

  const natif = isTauri();
  let parties = $state<{ id: string; titre: string; maj: string }[]>([]);
  let modeles = $state<string[]>([]);
  let partie = $state<Partie | null>(null);
  let serveur = $state<{ url: string; qr_svg: string } | null>(null);
  let presents = $state<string[]>([]);
  let erreur = $state('');
  let occupe = $state(false);
  let installation = $state(false);
  let pause = $state(false);
  let relire = $state(true);
  let voix = $state(false);
  let brouillon = $state<TourIa | null>(null);
  let precedent = $state<string | null>(null);
  let form = $state({ titre: '', univers: '', scenario: '', fichier: '', modele: '' });
  let zoneJournal = $state<HTMLElement | null>(null);
  let audio: HTMLAudioElement | null = null;
  let ecriture: Promise<unknown> = Promise.resolve();

  const statut = $derived(
    occupe ? 'Le MJ réfléchit…'
    : brouillon ? 'Une réponse attend ta relecture.'
    : pause ? 'Partie en pause.'
    : partie?.jets.some(j => !j.resultat) ? `Jets attendus : ${partie.jets.filter(j => !j.resultat).map(j => j.joueur).join(', ')}.`
    : 'À vous de jouer.');

  onMount(() => {
    if (!natif) return;
    let fini = false;
    let stop = () => {};
    listen<any>('ia-joueur', (e) => recevoir(e.payload)).then(f => { if (fini) f(); else stop = f; });
    rafraichir();
    return () => { fini = true; stop(); };
  });

  async function rafraichir() {
    try {
      parties = await invoke('ia_list_parties');
      modeles = (await checkOllamaStatus()).models;
    } catch (e) { erreur = String(e); }
  }

  /** Enregistre (dans l'ordre) puis met à jour l'écran et les téléphones. */
  function publier() {
    if (!partie) return;
    partie.maj = new Date().toISOString();
    const { id } = partie;
    const contenu = JSON.stringify(partie, null, 2);
    ecriture = ecriture.then(() => invoke('ia_save_partie', { id, contenu }))
      .catch(e => { erreur = `Enregistrement impossible : ${e}`; });
    for (const nom of presents) envoyerEtat(nom);
    tick().then(() => zoneJournal?.scrollTo({ top: zoneJournal.scrollHeight }));
  }

  function envoyerEtat(nom: string) {
    if (!partie) return;
    const p = partie;
    invoke('ia_send', { joueur: nom, event: 'etat', data: {
      id: p.id, titre: p.titre, fiche: p.fiches[nom] ?? null, journal: p.journal.slice(-40),
      jet: p.jets.find(j => j.joueur === nom && !j.resultat) ?? null,
      statut: p.actions.some(a => a.joueur === nom) && !occupe ? `Action reçue. ${statut}` : statut,
    } }).catch(() => {});
  }

  async function entrer(p: Partie) {
    erreur = '';
    try {
      presents = []; brouillon = null; precedent = null; pause = false;
      partie = p;
      serveur = await invoke('ia_server_start');
      publier();
    } catch (e) { partie = null; erreur = String(e); }
  }

  async function ouvrir(id: string) {
    try { await entrer(JSON.parse(await invoke<string>('ia_load_partie', { id }))); }
    catch (e) { erreur = String(e); }
  }

  async function quitter() {
    audio?.pause();
    await invoke('ia_server_stop').catch(() => {});
    await ecriture;
    partie = null; serveur = null; presents = [];
    await rafraichir();
  }

  async function versHumain() {
    if (partie) await quitter();
    switchMode('humain');
  }

  async function lireScenario(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    form.scenario = ''; form.fichier = ''; erreur = '';
    if (!f) return;
    const contenu = await f.text();
    if (contenu.length > MAX_SCENARIO) {
      erreur = `Scénario trop long : ${contenu.length} caractères, maximum ${MAX_SCENARIO}.`;
      return;
    }
    form.scenario = contenu; form.fichier = f.name;
  }

  function creer(e: SubmitEvent) {
    e.preventDefault();
    entrer(nouvellePartie(form.titre.trim(), form.univers.trim(), form.scenario, form.modele));
  }

  function recevoir({ joueur, event, data }: { joueur: string; event: string; data: any }) {
    if (!partie) return;
    // Même personnage quelle que soit la casse saisie sur le téléphone.
    const nom = Object.keys(partie.fiches).find(n => n.toLowerCase() === joueur.toLowerCase()) ?? joueur;
    if (event === 'join') {
      if (!presents.includes(nom)) presents.push(nom);
      envoyerEtat(nom);
      return;
    }
    if (event === 'leave') { presents = presents.filter(n => n !== nom); return; }
    if (event === 'fiche') {
      partie.fiches[nom] = lireFiche(data, partie.fiches[nom]);
    } else if (!partie.fiches[nom]) {
      return;
    } else if (event === 'action') {
      const texte = String(data?.texte ?? '').trim().slice(0, 1000);
      if (!texte) return;
      partie.actions.push({ joueur: nom, texte });
    } else if (event === 'jet') {
      if (!lancerJet(partie, nom)) return;
    }
    publier();
    if (event !== 'fiche' && !pause && !occupe && !brouillon && tourPret(partie, presents)) jouerTour();
  }

  async function jouerTour() {
    if (!partie || occupe || brouillon) return;
    erreur = '';
    const avant = JSON.stringify(partie);
    ouvrirTour(partie);
    precedent = avant;
    await demander();
  }

  async function demander() {
    if (!partie) return;
    occupe = true;
    brouillon = null;
    publier();
    try {
      const brut = await invoke<string>('ia_ask', { model: partie.modele, messages: construireMessages(partie), schema: SCHEMA });
      const tour = lireTour(brut, partie);
      occupe = false;
      if (relire) { brouillon = tour; publier(); } else valider(tour);
    } catch (e) {
      occupe = false;
      annuler();
      pause = true;
      erreur = `${e} Le tour a été annulé et la partie mise en pause.`;
    }
  }

  function valider(tour: TourIa) {
    if (!partie) return;
    brouillon = null;
    appliquerTour(partie, tour);
    publier();
    for (const { joueur, message } of tour.prives) invoke('ia_send', { joueur, event: 'prive', data: { message } }).catch(() => {});
    if (voix) parler(tour.narration);
  }

  /** Revient avant le dernier tour sans perdre ce que les joueurs ont envoyé depuis. */
  function annuler() {
    if (!partie || !precedent || occupe) return;
    const p: Partie = JSON.parse(precedent);
    p.actions.push(...partie.actions);
    p.fiches = { ...partie.fiches, ...p.fiches };
    partie = p; precedent = null; brouillon = null;
    audio?.pause();
    publier();
  }

  async function parler(texte: string) {
    try {
      const url = await synthesizeNeuralSpeech(texte);
      audio?.pause();
      audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (e) { erreur = `Voix indisponible : ${e}`; }
  }
</script>

<!-- Ctrl+J ouvrirait le panneau de téléchargements de WebView2 -->
<svelte:window onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') e.preventDefault(); }} />

{#if installation}<OllamaOnboardingModal onClose={() => { installation = false; rafraichir(); }} />{/if}

<div class="ia">
  <header>
    <div><strong>Grimoire · MJ IA</strong>{#if partie}<span>{partie.titre}</span>{/if}</div>
    <div>
      {#if partie}<button onclick={quitter} disabled={occupe}>Changer de partie</button>{/if}
      <button onclick={versHumain} disabled={occupe}>Passer au MJ humain</button>
    </div>
  </header>
  {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}

  {#if !partie}
    <main class="accueil">
      <section>
        <h1>Parties du MJ IA</h1>
        <p class="doux">Ces parties sont séparées de tes campagnes : ni notes, ni personnages, ni téléphones en commun.</p>
        {#if !natif}<p>Le MJ IA a besoin de l'application de bureau Grimoire.</p>{/if}
        {#each parties as p (p.id)}
          <button class="partie" onclick={() => ouvrir(p.id)}>{p.titre}<small>{new Date(p.maj).toLocaleString('fr-FR')}</small></button>
        {:else}
          <p class="doux">Aucune partie pour l'instant.</p>
        {/each}
      </section>
      <form onsubmit={creer}>
        <h2>Nouvelle partie</h2>
        <label>Titre <input bind:value={form.titre} required maxlength="80" /></label>
        <label>Univers et ton <textarea bind:value={form.univers} rows="3" maxlength="1500" placeholder="Enquête sombre dans une cité portuaire"></textarea></label>
        <label>Scénario secret (.md ou .txt, facultatif) <input type="file" accept=".md,.txt" onchange={lireScenario} /></label>
        <p class="doux">{form.fichier ? `${form.fichier} est chargé. Son contenu ne sera pas affiché.` : "Sans scénario, l'IA en invente un."}</p>
        <label>Modèle d'IA
          <select bind:value={form.modele} required>
            <option value="">{modeles.length ? 'Choisir un modèle' : 'Aucun modèle trouvé'}</option>
            {#each modeles as m}<option value={m}>{m}</option>{/each}
          </select>
          <small>Les petits modèles (moins de 8 milliards de paramètres) mènent mal une partie.</small>
        </label>
        <button class="or" disabled={!natif || !form.modele}>Créer la partie</button>
        {#if natif}<button type="button" onclick={() => installation = true}>Installer un modèle</button>{/if}
      </form>
    </main>
  {:else}
    <main class="table">
      <section class="recit">
        <div class="journal" bind:this={zoneJournal}>
          {#each partie.journal as l}
            <p class={l.type}>{l.type === 'joueur' ? `${l.auteur} : ${l.texte}` : l.texte}</p>
          {:else}
            <p class="doux">Quand tout le monde a rejoint la table, lance la première scène.</p>
          {/each}
          {#if brouillon}
            <div class="brouillon">
              <strong>À relire avant envoi</strong>
              <p>{brouillon.narration}</p>
              <small>{brouillon.jets.length} jet(s), {brouillon.degats.length} blessure(s), {brouillon.soins.length} soin(s), {brouillon.prives.length} message(s) privé(s)</small>
              <div class="ligne">
                <button class="or" onclick={() => brouillon && valider(brouillon)}>Publier</button>
                <button onclick={demander}>Refaire</button>
              </div>
            </div>
          {/if}
        </div>
        <div class="ligne commandes">
          <span aria-live="polite">{statut}</span>
          <button class="or" onclick={jouerTour} disabled={occupe || !!brouillon}>{partie.journal.length ? 'Au tour du MJ' : 'Lancer la première scène'}</button>
          <button onclick={annuler} disabled={occupe || !precedent}>Annuler le tour</button>
          <button onclick={() => { pause = !pause; publier(); }}>{pause ? 'Reprendre' : 'Pause'}</button>
        </div>
      </section>
      <aside>
        {#if serveur}
          <h2>Rejoindre la table</h2>
          <div class="qr">{@html serveur.qr_svg}</div>
          <code>{serveur.url}</code>
          <p class="doux">À ouvrir dans le navigateur du téléphone, pas dans le Compagnon.</p>
        {/if}
        <h2>Personnages</h2>
        {#each Object.entries(partie.fiches) as [nom, f] (nom)}
          <p><strong>{nom}</strong> · PV {f.pv}/{f.pvMax}<br /><small>{presents.includes(nom) ? 'connecté' : 'absent'}{partie.actions.some(a => a.joueur === nom) ? ', a agi' : ''}</small></p>
        {:else}<p class="doux">Personne pour l'instant.</p>{/each}
        <h2>Réglages</h2>
        <label class="case"><input type="checkbox" bind:checked={relire} /> Relire avant envoi</label>
        <label class="case"><input type="checkbox" bind:checked={voix} /> Lire à voix haute</label>
        <p class="doux">La voix envoie la narration au service en ligne de Microsoft. Le reste tourne sur ce PC.</p>
      </aside>
    </main>
  {/if}
</div>

<style>
  .ia { height: 100vh; display: flex; flex-direction: column; background: var(--bg-primary); }
  header { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 20px; background: var(--bg-secondary); border-bottom: 1px solid var(--border); }
  header strong { color: var(--accent); margin-right: 14px; }
  h1 { font-size: 24px; margin: 0 0 8px; } h2 { font-size: 16px; margin: 18px 0 8px; }
  button, input, textarea, select { padding: 8px 12px; border-radius: 6px; font-size: 14px; }
  input:not([type='checkbox']), textarea, select { width: 100%; box-sizing: border-box; }
  button:disabled { opacity: 0.5; cursor: default; }
  .or { background: var(--accent); color: var(--bg-primary); font-weight: 700; }
  .or:hover { background: var(--accent-hover); }
  .doux, small { color: #94a3b8; font-size: 13px; }
  .erreur { margin: 0; padding: 10px 20px; background: #451a1a; color: #fecaca; }
  .accueil { flex: 1; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 40px; padding: 32px; max-width: 1000px; width: 100%; box-sizing: border-box; margin: 0 auto; align-content: start; }
  form { display: grid; gap: 12px; } form h2, form p { margin: 0; }
  label { display: grid; gap: 4px; font-size: 14px; }
  .case { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
  .partie { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; margin-top: 8px; padding: 12px; text-align: left; }
  .table { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 280px; }
  .recit { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
  .journal { flex: 1; overflow-y: auto; padding: 28px max(28px, calc(50% - 360px)); font-size: 18px; line-height: 1.65; }
  .journal p { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 16px; }
  .journal .joueur { color: var(--accent-secondary); }
  .journal .systeme { color: #94a3b8; font-size: 15px; }
  .brouillon { border: 1px solid var(--accent); border-radius: 8px; padding: 16px; }
  .ligne { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 10px; }
  .commandes { margin: 0; padding: 12px 20px; border-top: 1px solid var(--border); background: var(--bg-secondary); }
  .commandes span { flex: 1; min-width: 180px; }
  aside { overflow-y: auto; padding: 4px 18px 18px; border-left: 1px solid var(--border); background: var(--bg-secondary); }
  .qr { background: #fff; padding: 10px; width: 160px; border-radius: 6px; margin-bottom: 8px; }
  .qr :global(svg) { width: 100%; height: auto; display: block; }
</style>
