<script lang="ts">
  // Pilote auto hors combat, monté une fois dans l'app :
  // - le personnage d'un joueur absent suit le pion choisi dans Joueurs Express ;
  // - quand le joueur se reconnecte, le MJ peut lui rendre la main et lui envoyer un résumé.
  import { onMount, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { emitToPlayerView, getSavedPlayerAccounts, sendPrivateMessage } from '$lib/api';
  import { listen, type UnlistenFn } from '$lib/tauriEvent';
  import { vttStore, type Token } from '$lib/stores/vtt.svelte';
  import { getVaultPath } from '$lib/stores/vault.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { chargerPilotes, desactiverPilote, piloteDe, pilotAuto, pionDuJoueur, suivre, type Pilote } from '$lib/stores/pilotAuto.svelte';
  import { positionDeSuivi } from '$lib/pilotAuto/decision.ts';

  /** Position où le pilote a posé chaque personnage : un écart signifie que le MJ l'a déplacé à la main. */
  const posesParPilote = new Map<string, { x: number; y: number }>();
  /** Personnages déjà signalés comme bloqués, pour ne prévenir qu'une fois. */
  const bloques = new Set<string>();

  $effect(() => {
    getVaultPath();
    chargerPilotes();
  });

  $effect(() => {
    vttStore.tokens; vttStore.combatActive;
    for (const p of Object.values(pilotAuto.pilotes)) { p.actif; p.suitPionId; }
    untrack(suivreLeGroupe);
  });

  function deplacer(pion: Token, x: number, y: number) {
    // Sans passer par l'historique d'annulation : le MJ annule son propre déplacement, pas celui du suiveur.
    vttStore.tokens = vttStore.tokens.map(t => t.id === pion.id ? { ...t, x, y } : t);
    emitToPlayerView('update_tokens', vttStore.tokens);
  }

  function suivreLeGroupe() {
    for (const pilote of Object.values(pilotAuto.pilotes)) {
      if (!pilote.actif || !pilote.suitPionId) continue;
      const pion = pionDuJoueur(pilote.nom);
      const guide = vttStore.tokens.find(t => t.id === pilote.suitPionId);
      if (!pion || !guide) continue;

      // En combat, la carte de proposition déplace le personnage : le suivi reprend après.
      if (vttStore.combatActive) {
        posesParPilote.delete(pion.id);
        continue;
      }

      const pose = posesParPilote.get(pion.id);
      if (pose && (pose.x !== pion.x || pose.y !== pion.y)) {
        posesParPilote.delete(pion.id);
        suivre(pilote.nom, undefined);
        notifStore.add('🤖', pilote.nom, `Déplacé à la main : il ne suit plus ${guide.name}.`, 'info', 3500);
        continue;
      }

      const arrivee = positionDeSuivi({
        pion, pions: vttStore.tokens, murs: vttStore.walls, tailleCase: vttStore.gridSize || 50,
      }, guide);
      if (!arrivee) {
        const auContact = Math.max(Math.abs(pion.x - guide.x), Math.abs(pion.y - guide.y)) <= (vttStore.gridSize || 50) * 1.5;
        if (!auContact && !bloques.has(pion.id)) {
          bloques.add(pion.id);
          notifStore.add('🤖', pilote.nom, `Aucun passage libre : il ne peut plus suivre ${guide.name}.`, 'warn', 4000);
        }
        continue;
      }
      bloques.delete(pion.id);
      posesParPilote.set(pion.id, arrivee);
      deplacer(pion, arrivee.x, arrivee.y);
    }
  }

  // ── Retour du joueur ──────────────────────────────────────────────────────
  let retours = $state<string[]>([]);
  /** Dernier état connu de chaque compte : seul un passage hors-ligne → en ligne compte comme un retour. */
  const enLigne = new Map<string, boolean>();

  async function verifierRetours() {
    let comptes;
    try { comptes = await getSavedPlayerAccounts(); } catch { return; }
    for (const c of comptes) {
      const avant = enLigne.get(c.name);
      enLigne.set(c.name, c.is_online);
      if (avant === false && c.is_online && piloteDe(c.name) && !retours.includes(c.name)) {
        retours = [...retours, c.name];
      }
    }
  }

  function resume(pilote: Pilote): string {
    const actions = pilote.journal.filter(j => j.texte !== 'Pilote auto activé.');
    if (actions.length === 0) return `🤖 Bon retour ! Pendant ton absence, ${pilote.nom} a suivi le groupe sans combattre.`;
    const lignes = actions.slice(-10).map(j => `• ${j.texte}`);
    const plus = actions.length > 10 ? `\n(et ${actions.length - 10} actions plus tôt)` : '';
    return `🤖 Bon retour ! Pendant ton absence, ${pilote.nom} :\n${lignes.join('\n')}${plus}`;
  }

  async function rendreLaMain(nom: string) {
    const pilote = piloteDe(nom);
    retours = retours.filter(r => r !== nom);
    if (!pilote) return;
    const texte = resume(pilote);
    desactiverPilote(nom);
    try {
      await sendPrivateMessage(nom, texte);
      notifStore.add('🤖', nom, 'Pilote auto coupé : le résumé de son absence est sur son téléphone.', 'success', 4000);
    } catch {
      notifStore.add('⚠️', nom, 'Pilote coupé, mais le résumé n’a pas pu être envoyé.', 'warn', 4000);
    }
  }

  onMount(() => {
    const desabonnements: UnlistenFn[] = [];
    let actif = true;
    verifierRetours();
    (async () => {
      for (const evenement of ['player_joined', 'player_left', 'player_accounts_updated']) {
        try {
          const stop = await listen(evenement, () => verifierRetours());
          if (actif) desabonnements.push(stop); else stop();
        } catch { /* Hors Tauri : pas d'événements joueurs */ }
      }
    })();
    const minuterie = setInterval(verifierRetours, 6000);
    return () => {
      actif = false;
      clearInterval(minuterie);
      desabonnements.forEach(stop => stop());
    };
  });
</script>

{#each retours as nom (nom)}
  <div class="retour" transition:fade={{ duration: 150 }} role="alert">
    <span>🤖 <strong>{nom}</strong> est de retour à la table.</span>
    <button class="principal" onclick={() => rendreLaMain(nom)}>Rendre la main</button>
    <button onclick={() => retours = retours.filter(r => r !== nom)}>Plus tard</button>
  </div>
{/each}

<style>
  .retour {
    position: fixed;
    top: 70px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 120;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 10px;
    background: rgba(12, 18, 28, 0.96);
    border: 1px solid rgba(56, 189, 248, 0.6);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
    color: #e2e8f0;
    font-size: 13px;
  }
  .retour strong { color: #7dd3fc; }
  button {
    padding: 4px 10px; border-radius: 6px; cursor: pointer; font-size: 12px;
    background: rgba(255, 255, 255, 0.07); color: #e2e8f0; border: 1px solid rgba(255, 255, 255, 0.15);
  }
  button.principal { background: #0284c7; border-color: #38bdf8; color: #fff; font-weight: 700; }
</style>
