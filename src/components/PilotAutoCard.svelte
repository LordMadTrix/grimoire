<script lang="ts">
  // Carte du pilote auto : au tour du personnage d'un joueur absent, Grimoire propose
  // une action simple. Le MJ l'applique, en choisit une autre ou passe le tour.
  import { onMount, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import {
    vttStore, nextTurn, updateGmToken, triggerTokenAnimation, triggerVttProjectile, addCombatLogEntry,
  } from '$lib/stores/vtt.svelte';
  import { getVaultPath } from '$lib/stores/vault.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { getSavedPlayerAccounts } from '$lib/api';
  import { POSTURES, chargerPilotes, consignesDuJoueur, noter, piloteDe, piloteDuPion } from '$lib/stores/pilotAuto.svelte';
  import { allieAProteger, lireFiche, proposerAction, type Posture, type Proposition } from '$lib/pilotAuto/decision.ts';
  import { faireParler, promptPersonnage } from '$lib/pilotAuto/replique';
  import DamageCalculator from './DamageCalculator.svelte';

  const ICONES: Record<Proposition['action'], string> = {
    attaque_contact: '⚔️', tir: '🏹', repli: '🛡️', soin: '✚', rapprochement: '👣', attendre: '⏳',
  };
  const LIBELLES: Record<Proposition['action'], string> = {
    attaque_contact: 'Attaque au contact', tir: 'Tir', repli: 'Repli', soin: 'Premiers soins',
    rapprochement: 'Se rapprocher', attendre: 'Attendre',
  };

  let proposition = $state<Proposition | null>(null);
  let autres = $state<Proposition[]>([]);
  let resultat = $state<string | null>(null);
  let choixOuvert = $state(false);
  let calculateurOuvert = $state(false);
  let parle = $state(false);

  async function parler() {
    if (!pion || !pilote || parle) return;
    parle = true;
    const situation = resultat ?? proposition?.raison ?? 'le groupe est en plein combat';
    try {
      const replique = await faireParler({
        nom: pion.name,
        tokenId: pion.id,
        prompt: promptPersonnage(pilote.personnage, pilote.nom, pilote.posture, situation),
      });
      if (replique) noter(pilote.nom, `Round ${vttStore.combatRound} : « ${replique} »`);
    } catch (e) {
      // La bulle est déjà affichée ; seule la voix neuronale a échoué (edge-tts absent, hors ligne…).
      console.warn('Réplique du pilote auto :', e);
      notifStore.add('⚠️', pion.name, 'Voix indisponible : la réplique reste affichée dans la bulle.', 'warn', 3500);
    } finally {
      parle = false;
    }
  }

  $effect(() => {
    getVaultPath();
    chargerPilotes();
  });

  const combattant = $derived(vttStore.combatants[vttStore.currentTurn]);
  const pion = $derived(combattant?.tokenId ? vttStore.tokens.find(t => t.id === combattant.tokenId) : undefined);
  const pilote = $derived(pion && !pion.isEnemy ? piloteDuPion(pion) : undefined);

  const consigne = $derived(pilote ? consignesDuJoueur(pilote.personnage).consigne : undefined);

  function situation(posture: Posture) {
    if (!pion || !pilote) return null;
    const allies = vttStore.tokens.filter(t => t.id !== pion.id && !t.isEnemy && (t.hp ?? 1) > 0);
    return {
      protegeId: allieAProteger(consigne, allies)?.id,
      pion,
      fiche: lireFiche(pilote.personnage),
      pions: vttStore.tokens,
      murs: vttStore.walls,
      tailleCase: vttStore.gridSize || 50,
      posture,
    };
  }

  function calculer() {
    resultat = null;
    choixOuvert = false;
    const s = pilote ? situation(pilote.posture) : null;
    if (!s || !pilote) { proposition = null; autres = []; return; }
    proposition = proposerAction(s);
    const vues = new Set([cleProposition(proposition)]);
    autres = [];
    for (const posture of POSTURES) {
      const p = proposerAction({ ...s, posture: posture.id });
      if (!vues.has(cleProposition(p))) { vues.add(cleProposition(p)); autres.push(p); }
    }
    const attendre: Proposition = { action: 'attendre', raison: 'Le MJ choisit d’attendre ce tour.' };
    if (!vues.has(cleProposition(attendre))) autres.push(attendre);
  }

  function cleProposition(p: Proposition) {
    return `${p.action}|${p.cibleId ?? ''}|${p.destination ? `${Math.round(p.destination.x)},${Math.round(p.destination.y)}` : ''}`;
  }

  // Nouvelle proposition à chaque changement de tour.
  $effect(() => {
    vttStore.currentTurn; vttStore.combatRound; combattant?.id; pilote?.posture;
    untrack(calculer);
  });

  onMount(async () => {
    // Au lancement du combat : signaler les joueurs absents dont le pion est sur la carte.
    try {
      const comptes = await getSavedPlayerAccounts();
      const absents = comptes.filter(c => !c.is_online && !piloteDe(c.name) && vttStore.tokens.some(t =>
        (t.playerId ?? t.name).trim().toLowerCase() === c.name.trim().toLowerCase()));
      for (const a of absents) {
        notifStore.add('🤖', `${a.name} est absent`, 'Activez son pilote auto avec 🤖 dans Joueurs Express.', 'info', 7000);
      }
    } catch { /* Hors Tauri : pas de comptes joueurs */ }
  });

  const nomCible = (id?: string) => (id ? vttStore.tokens.find(t => t.id === id)?.name : undefined);

  function jet(seuil: number) {
    const d = Math.floor(Math.random() * 100) + 1;
    const dr = Math.floor(seuil / 10) - Math.floor(d / 10);
    const reussi = d <= seuil;
    return { d, reussi, texte: `Jet ${d} / ${seuil} : ${reussi ? 'réussite' : 'échec'} (${dr >= 0 ? '+' : ''}${dr} DR)` };
  }

  function appliquer(p: Proposition) {
    if (!pion || !pilote) return;
    const acteur = pion;
    const cible = p.cibleId ? vttStore.tokens.find(t => t.id === p.cibleId) : undefined;
    const depart = { x: acteur.x, y: acteur.y };
    if (p.destination) updateGmToken(acteur.id, p.destination.x, p.destination.y);
    const pos = p.destination ?? depart;

    let issue = '';
    if (p.action === 'attaque_contact' || p.action === 'tir') {
      if (p.action === 'tir' && cible) triggerVttProjectile(pos.x, pos.y, cible.x, cible.y, 'arrow');
      else triggerTokenAnimation(acteur.id, 'attack');
      if (p.seuil) {
        const r = jet(p.seuil);
        issue = r.texte + (r.reussi ? ' — appliquez les dégâts.' : '.');
        if (r.reussi && cible) setTimeout(() => triggerTokenAnimation(cible.id, 'hit'), 350);
      } else {
        issue = 'Pas de caractéristique sur la fiche : résolvez le jet à la main.';
      }
    } else if (p.action === 'soin') {
      triggerTokenAnimation(acteur.id, 'cast');
      issue = `Soigne ${cible?.name ?? 'un allié'} : appliquez les PV rendus.`;
    }

    const detail = `${LIBELLES[p.action]}${cible ? ` → ${cible.name}` : ''}${p.arme ? ` (${p.arme})` : ''}`;
    addCombatLogEntry({ type: 'info', actor: `${acteur.name} (pilote auto)`, target: cible?.name, detail: issue ? `${detail} · ${issue}` : detail });
    noter(pilote.nom, `Round ${vttStore.combatRound} : ${detail}${issue ? `. ${issue}` : ''}`);
    resultat = issue || `${LIBELLES[p.action]} appliqué.`;
    choixOuvert = false;
  }

  function passer() {
    if (pilote && pion) noter(pilote.nom, `Round ${vttStore.combatRound} : tour passé.`);
    nextTurn();
  }
</script>

{#if pilote && proposition}
  <div class="pilot-card" transition:fade={{ duration: 120 }} role="region" aria-label="Pilote auto">
    <header>
      <span class="titre">🤖 {pilote.nom}</span>
      <span class="posture">{POSTURES.find(p => p.id === pilote.posture)?.libelle}</span>
    </header>
    {#if consigne}
      <p class="consigne" title="Consigne laissée par le joueur dans son appli">📝 « {consigne} »</p>
    {/if}

    {#if resultat}
      <p class="resultat" role="status">{resultat}</p>
      <div class="actions">
        <button class="principal" onclick={() => nextTurn()}>Tour suivant</button>
        {#if resultat.includes('dégâts')}
          <button onclick={() => calculateurOuvert = true}>💥 Dégâts</button>
        {/if}
        <button onclick={calculer}>Nouvelle proposition</button>
        <button onclick={parler} disabled={parle}>{parle ? '…' : '🗣️ Faire parler'}</button>
      </div>
    {:else}
      <div class="proposition">
        <span class="icone">{ICONES[proposition.action]}</span>
        <div>
          <strong>{LIBELLES[proposition.action]}{nomCible(proposition.cibleId) ? ` → ${nomCible(proposition.cibleId)}` : ''}</strong>
          <p>{proposition.raison}</p>
        </div>
      </div>
      <div class="actions">
        <button class="principal" onclick={() => appliquer(proposition!)}>Appliquer</button>
        <button onclick={() => choixOuvert = !choixOuvert} aria-expanded={choixOuvert}>Autre action</button>
        <button onclick={passer}>Passer le tour</button>
        <button onclick={parler} disabled={parle} title="Une courte réplique dans le ton du personnage, dite par l'IA">{parle ? '…' : '🗣️'}</button>
      </div>
      {#if choixOuvert}
        <ul class="autres">
          {#each autres as a (cleProposition(a))}
            <li>
              <button onclick={() => appliquer(a)}>
                {ICONES[a.action]} {LIBELLES[a.action]}{nomCible(a.cibleId) ? ` → ${nomCible(a.cibleId)}` : ''}
                <small>{a.raison}</small>
              </button>
            </li>
          {:else}
            <li class="vide">Aucune autre action possible.</li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
{/if}

{#if calculateurOuvert}
  <DamageCalculator onclose={() => calculateurOuvert = false} />
{/if}

<style>
  .pilot-card {
    position: fixed;
    right: 20px;
    bottom: 150px; /* au-dessus de la mini-carte (120 px, z-index 100) */
    z-index: 110;
    width: 320px;
    padding: 12px 14px;
    border-radius: 12px;
    background: rgba(12, 18, 28, 0.96);
    border: 1px solid rgba(56, 189, 248, 0.5);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    color: #e2e8f0;
    font-size: 13px;
  }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .titre { font-weight: 800; color: #7dd3fc; }
  .consigne { margin: -2px 0 8px; font-size: 12px; font-style: italic; color: #bae6fd; }
  .posture { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(56, 189, 248, 0.15); color: #bae6fd; }
  .proposition { display: flex; gap: 10px; align-items: flex-start; }
  .icone { font-size: 24px; line-height: 1; }
  .proposition p, .resultat { margin: 3px 0 0; color: #cbd5e1; line-height: 1.35; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  button {
    padding: 5px 10px; border-radius: 6px; cursor: pointer; font-size: 12px;
    background: rgba(255, 255, 255, 0.07); color: #e2e8f0; border: 1px solid rgba(255, 255, 255, 0.15);
  }
  button:hover { background: rgba(255, 255, 255, 0.14); }
  button:disabled { opacity: 0.5; cursor: wait; }
  button.principal { background: #0284c7; border-color: #38bdf8; color: #fff; font-weight: 700; }
  button.principal:hover { background: #0369a1; }
  .autres { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .autres button { width: 100%; text-align: left; }
  .autres small { display: block; color: #94a3b8; margin-top: 2px; }
  .vide { color: #94a3b8; font-style: italic; }
</style>
