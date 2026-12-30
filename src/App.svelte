<script lang="ts">
  import Sidebar from './components/Sidebar.svelte';
  import SearchPalette from './components/SearchPalette.svelte';
  import VTTToolbar from './components/VTTToolbar.svelte';
  import InitiativeTracker from './components/InitiativeTracker.svelte';
  import PilotAutoCard from './components/PilotAutoCard.svelte';
  import { ecouterEntreSeances } from '$lib/stores/entreSeances.svelte';
  import PilotAutoSuivi from './components/PilotAutoSuivi.svelte';
  import AudioPlayer from './components/AudioPlayer.svelte';
  import SessionIntroPlayer from './components/SessionIntroPlayer.svelte';
  import { sessionIntroStore } from '$lib/stores/sessionIntro.svelte';
  import RollTables from './components/RollTables.svelte';
  import SessionDashboard from './components/SessionDashboard.svelte';
  import PlayerHub from './components/PlayerHub.svelte';
  import PlayerManager from './components/PlayerManager.svelte';
  import PlayerMobileManager from './components/PlayerMobileManager.svelte';
  import PlayerQuickDock from './components/PlayerQuickDock.svelte';
  import MacroBar from './components/MacroBar.svelte';
  import UpdateModal from './components/UpdateModal.svelte';
  import WhatsNewModal from './components/WhatsNewModal.svelte';
  import { narrationStudioStore } from '$lib/stores/narrationStudio.svelte';
  import SceneRunnerBar from './components/SceneRunnerBar.svelte';
  import NotificationToast from './components/NotificationToast.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { checkForCatalogUpdates } from '$lib/stores/celestialCache';
  import { getAiModel, setAiModel } from '$lib/stores/settings.svelte';
  import { isTauri, openVault, reindex, openPlayerView, closePlayerView, listMonitors, readFile, writeFile, writeFileBase64, createDirectory, emitToPlayerView, openMapEditor, checkOllamaStatus, setServerVaultPath, getServerStatus, getPlayerConnections } from '$lib/api';
  import { mobileServerStore } from '$lib/stores/mobileServer.svelte';
  import { loadGameConfig } from '$lib/stores/gameConfig.svelte';
  import type { MonitorInfo } from '$lib/api';
  import {
    vttStore,
    addGmFowShape, updateGmToken, replaceGmToken, removeGmToken, addGmToken,
    addGmPin, removeGmPin, revealGmPin,
    addSpell, removeSpell, clearSpells,
    addDrawPath,
    saveGmSession, loadGmSession, resetVttScene,
    addMapScene, switchMapScene, removeMapScene, renameMapScene,
    syncCombatantsToPlayerView, addCombatLogEntry, syncPlayerCharacter,
  } from '$lib/stores/vtt.svelte';
  import { loadAndDisplayMap } from '$lib/services/mapResolver';
  import { listen } from '$lib/tauriEvent';
  import { cleProfilMj, profilMjActif, repertoiresProfilMj, retenirRepertoireMj } from '$lib/profils/profils';
  import { fermerSessionMj, modifierMotDePasse, profilProtege, verifierNouveauMotDePasse } from '$lib/profils/sessionMj';
  import { arreterDiffusion } from '$lib/stores/diffusion.svelte';

  function handleSpellPlace(x: number, y: number, radius?: number, angle?: number, length?: number) {
    addSpell({
      id: Math.random().toString(36).slice(2),
      x, y,
      type: vttStore.spellType,
      radius: radius ?? vttStore.spellRadius,
      shape: vttStore.spellShape,
      angle: angle ?? vttStore.spellAngle,
      length: length ?? vttStore.spellLength,
      coneAngle: vttStore.spellConeAngle,
    });
  }

  function handlePinPlace(x: number, y: number) {
    const label = window.prompt('Nom de l\'épingle :');
    if (!label?.trim()) return;
    const isSecret = window.confirm('Épingle secrète (GM seulement jusqu\'à révélation) ?');
    let secretText: string | undefined;
    if (isSecret) {
      secretText = window.prompt('Texte révélé aux joueurs (optionnel) :') ?? undefined;
    }
    addGmPin({
      id: Math.random().toString(36).slice(2),
      x, y,
      label: label.trim(),
      playerVisible: !isSecret,
      secret: isSecret || undefined,
      secretText: secretText || undefined,
    });
  }

  let tokenDropCount = 0;
  async function handleTokenDrop(imageUrl: string, x: number, y: number) {
    tokenDropCount++;
    if (imageUrl.toLowerCase().endsWith('.json') && imageUrl.startsWith('tokens/')) {
      const vp = getVaultPath();
      if (vp) {
        try {
          const raw = await readFile(vp, imageUrl);
          const descriptor = JSON.parse(raw);
          const design = descriptor.design;
          const tokenImg = (design?.imageUrl && design.imageUrl.startsWith('data:'))
            ? design.imageUrl 
            : (descriptor.imageFile || imageUrl.replace(/\.json$/i, '.png'));
          const tokenSize = (vttStore.gridSize || 50) * (design?.scaleGrid || 1);

          // Si un fichier PNG correspondant doit être garanti sur le disque
          const pngRelPath = descriptor.imageFile || imageUrl.replace(/\.json$/i, '.png');
          if (design?.imageUrl && design.imageUrl.startsWith('data:') && vp) {
            try {
              const b64Data = design.imageUrl.split(',')[1] || design.imageUrl;
              writeFileBase64(vp, pngRelPath, b64Data).catch(() => {});
            } catch {}
          }

          addGmToken({
            id: 'tok_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36),
            name: descriptor.name || imageUrl.split('/').pop()?.replace(/\.json$/i, '') || `Token ${tokenDropCount}`,
            x,
            y,
            size: tokenSize,
            imageUrl: tokenImg,
            hp: design?.showHpBar ? design.hpPercent : undefined,
            maxHp: design?.showHpBar ? 100 : undefined,
            isEnemy: design?.status === 'hostile' || design?.status === 'boss',
            visible: true,
            isShaped: true,
            notes: `Token importé depuis ${imageUrl}`,
          });
          notifStore.add('🪙', descriptor.name || 'Token', 'Pion déposé sur la carte !', 'success', 2500);
          return;
        } catch (err) {
          console.error('Erreur lecture token JSON:', err);
        }
      }
    }

    addGmToken({
      id: Math.random().toString(36).slice(2),
      name: imageUrl.split('/').pop()?.replace(/\.[^.]+$/, '') ?? `Token ${tokenDropCount}`,
      x,
      y,
      size: vttStore.gridSize,
      color: 0x3b82f6,
      hp: 10,
      maxHp: 10,
      visionRange: 0,
      isEnemy: false,
      imageUrl,
      visible: true,
    });
  }

  import { findLinkedPlayerToken, playerPortrait, playerVitals, safeMobilePortrait } from '$lib/vtt/playerTokenSync';

  function handlePlayerTokenDrop(playerData: any, x: number, y: number) {
    const existingToken = findLinkedPlayerToken(vttStore.tokens, playerData);

    if (existingToken) {
      updateGmToken(existingToken.id, x, y);
      notifStore.add('📍', playerData.name, 'Token repositionné sur la carte', 'info', 2500);
    } else {
      addGmToken({
        id: Math.random().toString(36).slice(2),
        name: playerData.name || 'Joueur',
        x,
        y,
        size: vttStore.gridSize,
        color: 0x22c55e,
        hp: playerData.hp ?? 10,
        maxHp: playerData.maxHp ?? 10,
        visionRange: 0,
        isEnemy: false,
        imageUrl: playerData.imageUrl || undefined,
        visible: true,
        playerId: playerData.id || playerData.name,
        playerAccountName: playerData.name,
      });
      notifStore.add('🧙‍♂️', playerData.name, 'Pion ajouté sur la carte !', 'success', 3000);
    }
  }
  import { 
    getVaultTree, setVaultTree, 
    getVaultPath, setVaultPath,
    getActiveFile, setActiveFile,
    getActiveContent, setActiveContent,
    getIsDirty, setIsDirty,
    getSearchOpen, setSearchOpen 
  } from '$lib/stores/vault.svelte';

  // On utilise open() du plugin dialog pour le folder picker
  import { open } from '@tauri-apps/plugin-dialog';
  import { onMount } from 'svelte';
  import { documentDir, join } from '@tauri-apps/api/path';

  let isLoading = $state(false);
  let statusMessage = $state('');
  let showSettings = $state(false);
  let showOllamaOnboarding = $state(false);
  let showAddonStore = $state(false);
  let showTokenEditor = $state(false);
  let showFeedback = $state(false);
  let monitors = $state<MonitorInfo[]>([]);
  let showMonitorPicker = $state(false);
  let viewMode = $state<'vtt' | 'editor' | 'graph' | 'timeline' | 'calendar'>('vtt');
  let isZenMode = $state(false);
  let rollTablesRef = $state<any>(null);
  let sessionSaveTimer: ReturnType<typeof setTimeout> | null = null;
  // Pas d'enregistrement automatique avant la fin du chargement : il écraserait la session du coffre.
  let sessionReady = $state(false);
  let playerSyncTimer: ReturnType<typeof setTimeout> | null = null;
  let mapRoll = $state<{ text: string; seq: number } | null>(null);
  let mapRollSeq = 0;
  let playerHubRef = $state<any>(null);
  let playerManagerRef = $state<any>(null);
  let playerMobileManagerRef = $state<any>(null);
  let updateModalRef = $state<any>(null);

  // ── État du hub mobile (serveur joueurs) — indicateur permanent sidebar ──
  let hubStatus = $state<{ port: number; players: number } | null>(null);
  let hubPollTimer: ReturnType<typeof setInterval> | null = null;
  let mapBridgeChannel: BroadcastChannel | null = null;

  async function refreshHubStatus() {
    if (!isTauri()) return;
    try {
      const status = await getServerStatus();
      if (!status) {
        hubStatus = null;
        return;
      }
      const conns = await getPlayerConnections();
      hubStatus = { port: status.port, players: conns.length };
    } catch {
      hubStatus = null;
    }
  }

  // Indicateur d'état du hub : rafraîchi toutes les 5 s (invoke local léger)
  onMount(() => {
    if (!isTauri()) return;
    mobileServerStore.init();
    ecouterEntreSeances();
    refreshHubStatus();
    hubPollTimer = setInterval(refreshHubStatus, 5000);
    return () => {
      if (hubPollTimer) clearInterval(hubPollTimer);
    };
  });

  function handleDiceRoll(result: number, label: string) {
    const text = `🎲 ${label} = ${result}`;
    mapRoll = { text, seq: ++mapRollSeq };
  }

  function handleMapRoll(formula: string) {
    // Appel externe pour le lancer de dés via le moteur
    window.dispatchEvent(new CustomEvent('request-roll', { detail: { formula } }));
  }

  // Auto-save de la session VTT (debounce 2s)
  $effect(() => {
    // Tracker toutes les propriétés à persister
    vttStore.currentMapRelPath;
    vttStore.fowShapes;
    vttStore.tokens;
    vttStore.pins;
    vttStore.showGrid;
    vttStore.gridSize;
    vttStore.isBlackout;
    vttStore.audioSrc;
    vttStore.audioVolume;
    vttStore.combatants;
    vttStore.combatActive;
    vttStore.currentTurn;
    vttStore.spells;
    vttStore.weather;
    vttStore.maps;
    vttStore.activeMapId;
    vttStore.drawPaths;

    schedulePlayerViewSync();

    const vp = getVaultPath();
    if (!vp || !sessionReady) return;
    if (sessionSaveTimer) clearTimeout(sessionSaveTimer);
    sessionSaveTimer = setTimeout(() => {
      saveGmSession(vp);
      sessionSaveTimer = null;
    }, 2000);
  });

  function schedulePlayerViewSync() {
    if (playerSyncTimer) clearTimeout(playerSyncTimer);
    playerSyncTimer = setTimeout(() => {
      syncStateToPlayerView();
      playerSyncTimer = null;
    }, 250);
  }

  const _unlistenApp: (() => void)[] = [];
  onMount(() => {
    (async () => {
      const lastVault = localStorage.getItem(cleDernierCoffre);
      if (lastVault) {
        try { await loadVault(lastVault); }
        catch { localStorage.removeItem(cleDernierCoffre); }
      }
      setTimeout(() => updateModalRef?.runCheck(), 8000);
      
      // Synchronisation automatique du modèle Ollama installé
      const syncOllamaModel = async () => {
        try {
          const status = await checkOllamaStatus();
          if (status.models && status.models.length > 0) {
            const cur = getAiModel();
            const match = status.models.find(m => m === cur || m.startsWith(cur) || cur.startsWith(m));
            if (match) {
              setAiModel(match);
            } else {
              // Le modèle configuré n'existe pas dans Ollama, synchroniser avec le premier modèle disponible
              setAiModel(status.models[0]);
            }
          }
        } catch (err) {
          console.warn("Échec de la synchronisation d'état Ollama :", err);
        }
      };

      try {
        const status = await checkOllamaStatus();
        if (status.models && status.models.length > 0) {
          const cur = getAiModel();
          const match = status.models.find(m => m === cur || m.startsWith(cur) || cur.startsWith(m));
          if (match) {
            setAiModel(match);
          } else {
            setAiModel(status.models[0]);
          }
        } else {
          const dismissed = localStorage.getItem('grimoire_ollama_onboard_dismissed');
          if (!status.binary_exists || status.models.length === 0) {
            if (!dismissed) {
              showOllamaOnboarding = true;
            }
          }
        }
      } catch (err) {
        console.error("Échec de la vérification initiale d'Ollama :", err);
      }

      window.addEventListener('focus', syncOllamaModel);

      // ── Pont Bidirectionnel Map Editor -> Grimoire VTT ──
      async function handleMapFromEditor(payload: any, switchScene = true) {
        if (!payload || !payload.dataUrl) return;
        const currentVault = getVaultPath();
        const safeTitle = (payload.title || 'Carte Fantasy').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Carte Fantasy';
        const relImgPath = `assets/maps/${safeTitle}.png`;
        const relJsonPath = `assets/maps/${safeTitle}.json`;

        if (currentVault) {
          try {
            await writeFileBase64(currentVault, relImgPath, payload.dataUrl);
            if (payload.projectJson) {
              await writeFile(currentVault, relJsonPath, JSON.stringify(payload.projectJson, null, 2));
            }
            // Rafraîchir l'arborescence du coffre
            const tree = await openVault(currentVault);
            setVaultTree(tree);
          } catch (err) {
            console.error('Erreur sauvegarde carte dans le vault:', err);
          }
        }

        if (switchScene) {
          addMapScene(safeTitle, relImgPath, payload.dataUrl, payload.walls, payload.lights);
          vttStore.currentMap = payload.dataUrl;
          vttStore.currentMapRelPath = relImgPath;
          if (payload.gridSize) vttStore.gridSize = payload.gridSize;
          if (payload.walls && Array.isArray(payload.walls)) {
            vttStore.walls = [...payload.walls];
            const curScene = vttStore.maps?.find(m => m.id === vttStore.activeMapId);
            if (curScene) curScene.walls = [...payload.walls];
            emitToPlayerView('update_walls', vttStore.walls);
          }
          if (payload.lights && Array.isArray(payload.lights)) {
            vttStore.lights = [...payload.lights];
            const curScene = vttStore.maps?.find(m => m.id === vttStore.activeMapId);
            if (curScene) curScene.lights = [...payload.lights];
            emitToPlayerView('update_lights', vttStore.lights);
          }
          viewMode = 'vtt';
          const wallCount = payload.walls?.length || 0;
          const lightCount = payload.lights?.length || 0;
          const detailMsg = (wallCount > 0 || lightCount > 0)
            ? ` (${wallCount} murs, ${lightCount} sources de lumière)`
            : '';
          notifStore.add('🐉', 'Map Editor', `Carte « ${safeTitle} » chargée sur la Table Virtuelle !${detailMsg}`, 'success', 6000);
        } else {
          notifStore.add('💾', 'Campagne', `Projet & Carte « ${safeTitle} » enregistrés dans le Coffre !`, 'success', 5000);
        }
      }

      if (isTauri()) {
        _unlistenApp.push(await listen<string>('ollama-model-active', (event) => {
          if (event.payload) {
            setAiModel(event.payload);
          }
        }));
        _unlistenApp.push(await listen('visual_dice_roll', (event: any) => {
          const { name, roll } = event.payload;
          handleDiceRoll(roll.total, `${name} rolls ${roll.formula || 'd' + roll.die}`);
          notifStore.add('🎲', name, `Jet : ${roll.total}${roll.formula ? ' ('+roll.formula+')' : ''}`, 'info', 4000);
        }));
        _unlistenApp.push(await listen('player_sketch_push', (e: any) => {
          const { data, name } = e.payload;
          window.dispatchEvent(new CustomEvent('vtt-sketch-push', {
            detail: { points: data.points, color: data.color, name }
          }));
          notifStore.add('✏️', name, 'A envoyé un sketch', 'info', 3000);
        }));
        _unlistenApp.push(await listen('player_spawn_token', (e: any) => {
          const { id, name, image, character } = e.payload;
          const identity={id,name,character:character??{portrait:image}};
          const existing=findLinkedPlayerToken(vttStore.tokens,identity);
          if(existing){syncPlayerCharacter(identity);notifStore.add('🗺️',name,'Pion déjà placé, fiche resynchronisée.','info',3000);return;}
          const vital=playerVitals(identity.character);
          addGmToken({
            id: Math.random().toString(36).slice(2),
            name: character?.nom || name || 'Joueur',
            x: Math.round(vttStore.cameraCenter.x), y: Math.round(vttStore.cameraCenter.y),
            size: vttStore.gridSize || 50,
            color: 0x22c55e,
            hp: vital.hp ?? 10, maxHp: vital.maxHp ?? 10,
            imageUrl: safeMobilePortrait(playerPortrait(identity.character) || image) || undefined,
            visible: true,
            playerId: id || name,
            playerAccountName: name
          });
          notifStore.add('🎭', name, 'Veut placer son pion sur la carte', 'info', 5000);
        }));
        _unlistenApp.push(await listen('player_joined', (e: any) => {
          if(e.payload?.id && e.payload?.name)syncPlayerCharacter({id:e.payload.id,name:e.payload.name});
          notifStore.add('👤', 'Joueur connecté', e.payload.name, 'success', 5000);
        }));
        _unlistenApp.push(await listen('player_left', (e: any) => {
          notifStore.add('👤', 'Joueur déconnecté', e.payload.name, 'warn', 4000);
        }));
        _unlistenApp.push(await listen('player_chat', (e: any) => {
          const { name, message, private: priv, group } = e.payload;
          if (priv) notifStore.add('🔒', `Chuchotement — ${name}`, message, 'warn', 8000);
          else if (!group) notifStore.add('💬', name, message, 'info', 5000);
        }));
        _unlistenApp.push(await listen('player_xp_request', (e: any) => {
          const { name, amount } = e.payload;
          notifStore.add('✨', 'Demande XP', `${name} demande ${amount} XP`, 'warn', 0);
        }));
        _unlistenApp.push(await listen('player_poll_vote', (e: any) => {
          notifStore.add('📊', 'Vote', `${e.payload.name} : ${e.payload.option}`, 'info', 3000);
        }));
        _unlistenApp.push(await listen('player_initiative', (e: any) => {
          const { name, data } = e.payload;
          notifStore.add('⚡', 'Initiative', `${name} : ${data?.result ?? '?'}`, 'info', 4000);
        }));
        _unlistenApp.push(await listen('player_roll', (e: any) => {
          const { name, data } = e.payload;
          let rollText = '';
          if (data && typeof data === 'object') {
            if (data.formula && data.total !== undefined) {
              rollText = `Résultat : ${data.total} (${data.formula})`;
            } else if (data.total !== undefined) {
              rollText = `Résultat : ${data.total}`;
            } else if (data.result !== undefined) {
              rollText = `Résultat : ${data.result}`;
            } else {
              rollText = JSON.stringify(data);
            }
          } else {
            rollText = String(data || '');
          }
          notifStore.add('🎲', name, rollText, 'info', 5000);
          addCombatLogEntry({
            type: 'info',
            actor: name,
            detail: `🎲 ${rollText}`,
          });
        }));

        // Actions de combat envoyées depuis le smartphone (Attaque, Esquive, Charge…)
        _unlistenApp.push(await listen('player_action', (e: any) => {
          const { name, data } = e.payload;
          const labels: Record<string, string> = {
            attack: '⚔️ Attaque normale',
            dodge: '🛡️ Esquive / Parade',
            charge: '🏃 Charge !',
            disengage: '💨 Désengagement',
          };
          const actionText = labels[data?.type] ?? `🎯 ${data?.type ?? 'Action'}`;
          notifStore.add('🎯', name, actionText, 'info', 5000);
          addCombatLogEntry({
            type: 'info',
            actor: name,
            detail: actionText,
          });
        }));

        _unlistenApp.push(await listen('player_character_update', (e: any) => {
          const { id, name, character } = e.payload;
          if (character && name) syncPlayerCharacter({id,name,character});
        }));

        _unlistenApp.push(await listen('map-send-to-grimoire', (e: any) => {
          handleMapFromEditor(e.payload, true);
        }));

        _unlistenApp.push(await listen('map-save-to-vault', (e: any) => {
          handleMapFromEditor(e.payload, false);
        }));
      }

      // Support fallback via BroadcastChannel (web / multi-onglets)
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window && !mapBridgeChannel) {
        mapBridgeChannel = new BroadcastChannel('grimoire-map-bridge');
        mapBridgeChannel.onmessage = (ev) => {
          if (ev.data?.type === 'map-send-to-grimoire') {
            handleMapFromEditor(ev.data.payload, true);
          } else if (ev.data?.type === 'map-save-to-vault') {
            handleMapFromEditor(ev.data.payload, false);
          }
        };
      }

      // Vérification automatique des nouveautés des Archives Célestes (Cartes, PDFs, Textures) au démarrage
      checkForCatalogUpdates().then(result => {
        if (result.updated && result.newFiles > 0) {
          notifStore.add('🌌', 'Archives Célestes', `✨ ${result.newFiles} nouvelles ressources détectées (${result.total} au total) !`, 'success', 6000);
        }
      }).catch(() => {});
      // Listeners pour l'éditeur enrichi : Mode Zen et Liens VTT
      const onToggleZenMode = (e: any) => {
        isZenMode = !!e.detail?.isZenMode;
      };
      const onOpenVttMap = async (e: any) => {
        const { mapName, pushToPlayers, playerOnly } = e.detail || {};
        if (!mapName) return;
        await loadAndDisplayMap(mapName, pushToPlayers !== false, !!playerOnly);
      };
      window.addEventListener('toggle-zen-mode', onToggleZenMode);
      window.addEventListener('open-vtt-map', onOpenVttMap);
      _unlistenApp.push(() => {
        window.removeEventListener('toggle-zen-mode', onToggleZenMode);
        window.removeEventListener('open-vtt-map', onOpenVttMap);
      });
    })();
    return () => {
      _unlistenApp.forEach(fn => fn());
      if (sessionSaveTimer) clearTimeout(sessionSaveTimer);
      if (playerSyncTimer) clearTimeout(playerSyncTimer);
      if (mapBridgeChannel) {
        mapBridgeChannel.close();
        mapBridgeChannel = null;
      }
    };
  });

  const profilCoffre = profilMjActif();
  const cleDernierCoffre = cleProfilMj(profilCoffre, 'last_vault_path');
  const coffresDuProfil = $derived.by(() => {
    getVaultPath();
    return repertoiresProfilMj(profilCoffre);
  });
  let erreurProfil = $state('');
  let changementProfil = $state(false);
  let protege = $state(profilProtege(profilCoffre));
  let ancienMotDePasse = $state('');
  let nouveauMotDePasse = $state('');
  let confirmationMotDePasse = $state('');
  let modificationProtection = $state(false);
  let messageProtection = $state('');

  async function enregistrerProtection(e: SubmitEvent) {
    e.preventDefault();
    if (modificationProtection) return;
    modificationProtection = true;
    messageProtection = '';
    erreurProfil = '';
    try {
      verifierNouveauMotDePasse(nouveauMotDePasse, confirmationMotDePasse);
      if (!nouveauMotDePasse && !protege) return;
      await modifierMotDePasse(profilCoffre, ancienMotDePasse, nouveauMotDePasse);
      protege = profilProtege(profilCoffre);
      messageProtection = protege ? 'Mot de passe enregistré.' : 'Mot de passe retiré.';
      ancienMotDePasse = '';
      nouveauMotDePasse = '';
      confirmationMotDePasse = '';
    } catch (e) {
      erreurProfil = e instanceof Error ? e.message : String(e);
    } finally { modificationProtection = false; }
  }

  async function changerProfilHumain() {
    if (changementProfil || isLoading || modificationProtection) return;
    if (getIsDirty()) {
      erreurProfil = 'Enregistre la note en cours avant de changer de MJ.';
      return;
    }
    changementProfil = true;
    erreurProfil = '';
    try {
      if (sessionSaveTimer) { clearTimeout(sessionSaveTimer); sessionSaveTimer = null; }
      const coffre = getVaultPath();
      if (coffre && sessionReady && !await saveGmSession(coffre)) {
        throw new Error('Impossible d’enregistrer la table en cours.');
      }
      await arreterDiffusion();
      await closePlayerView().catch(() => {});
      await mobileServerStore.stop();
      fermerSessionMj();
      window.location.reload();
    } catch (e) {
      erreurProfil = e instanceof Error ? e.message : String(e);
      changementProfil = false;
    }
  }

  async function reprendreCoffreProfil(dossier: string) {
    if (changementProfil || isLoading) return;
    isLoading = true;
    erreurProfil = '';
    try { await loadVault(dossier); }
    catch (e) { erreurProfil = `Impossible d’ouvrir ce coffre : ${e}`; }
    finally { isLoading = false; }
  }

  /**
   * Ouvre un coffre. Si un autre était ouvert, on l'enregistre puis on recharge la page :
   * aucun état en mémoire (carte, pions, PNJ, scènes, note ouverte) ne passe de l'un à l'autre.
   */
  async function loadVault(vaultPath: string) {
    const tree = await openVault(vaultPath); // échoue avant tout changement si le dossier est illisible
    const current = getVaultPath();
    if (current && current !== vaultPath) {
      if (getIsDirty() && !window.confirm('La note ouverte contient des modifications non enregistrées. Changer de coffre sans les enregistrer ?')) return;
      if (sessionSaveTimer) { clearTimeout(sessionSaveTimer); sessionSaveTimer = null; }
      if (sessionReady) await saveGmSession(current);
      await arreterDiffusion();
      sessionReady = false;
      resetVttScene(true); // vide aussi la vue joueurs
      retenirRepertoireMj(profilCoffre, vaultPath);
      window.location.reload();
      return;
    }
    sessionReady = false;
    retenirRepertoireMj(profilCoffre, vaultPath);
    setVaultPath(vaultPath);
    setVaultTree(tree);
    await reindex(vaultPath);
    await emitToPlayerView('sync_vault_path', { path: vaultPath });
    await loadGmSession(vaultPath);
    sessionReady = true;
    // Charger la config du système de jeu (addon)
    await loadGameConfig(vaultPath);
    // Pousser le chemin du vault vers le serveur mobile (carnet MJ)
    setServerVaultPath(vaultPath).catch(() => {});
  }

  async function handleOpenVault() {
    try {
      if (!isTauri()) {
        isLoading = true;
        statusMessage = 'Ouverture du Vault démo...';
        await loadVault('Campagne-Grimoire');
        notifStore.add('🌐', 'Mode Navigateur Web', 'Coffre démo chargé ! Pour parcourir vos dossiers locaux sur le disque, lancez l\'application Grimoire de bureau.', 'info', 6000);
        statusMessage = 'Vault démo chargé';
        setTimeout(() => { statusMessage = ''; }, 3000);
        return;
      }

      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Sélectionner un Vault Grimoire',
      });

      if (!selected) return;

      isLoading = true;
      statusMessage = 'Chargement du vault...';

      const vaultPath = typeof selected === 'string' ? selected : selected[0];
      await loadVault(vaultPath);

      statusMessage = 'Vault chargé avec succès';
      setTimeout(() => { statusMessage = ''; }, 3000);
    } catch (err) {
      console.error('Failed to open vault:', err);
      statusMessage = `Erreur: ${err}`;
    } finally {
      isLoading = false;
    }
  }

  async function handleCreateNewVault() {
    try {
      isLoading = true;
      statusMessage = 'Initialisation de la nouvelle aventure...';

      if (!isTauri()) {
        const name = window.prompt('Nom de votre campagne :', 'Ma Campagne Web');
        if (!name) return;
        const vaultPath = `Grimoire/${name}`;
        await writeFile(vaultPath, 'Bienvenue.md', `# Bienvenue dans ${name} !\n\nCeci est votre Grimoire en mode Web.\nPour sauvegarder vos fichiers sur votre disque local, utilisez l'application native Grimoire.`);
        await loadVault(vaultPath);
        statusMessage = 'Nouveau vault créé !';
        notifStore.add('✨', name, 'Nouvelle campagne initialisée dans le navigateur', 'success', 4000);
        setTimeout(() => { statusMessage = ''; }, 3000);
        return;
      }

      const docs = await documentDir();
      const baseDir = await join(docs, 'Grimoire');
      const name = window.prompt('Nom de votre campagne :', 'Ma Campagne');
      if (!name) return;

      const vaultPath = await join(baseDir, name);
      
      // Créer la structure de base
      await createDirectory(vaultPath, 'assets/maps');
      await createDirectory(vaultPath, 'assets/tokens');
      await createDirectory(vaultPath, 'assets/audio');
      await writeFile(vaultPath, 'Bienvenue.md', `# Bienvenue dans votre nouvelle aventure !\n\nCeci est votre Grimoire. Utilisez le panneau de gauche pour créer des notes.`);

      await loadVault(vaultPath);
      statusMessage = 'Nouveau vault créé !';
      setTimeout(() => { statusMessage = ''; }, 3000);
    } catch (err) {
      console.error('Failed to create vault:', err);
      statusMessage = `Erreur: ${err}`;
    } finally {
      isLoading = false;
    }
  }

  async function handleOpenMapEditor() {
    try {
      await openMapEditor();
    } catch (err) {
      console.error('Failed to open map editor:', err);
      statusMessage = `Erreur: ${err}`;
      setTimeout(() => { statusMessage = ''; }, 3000);
    }
  }

  function launchPlayerView() {
    showMonitorPicker = true;
  }

  function syncStateToPlayerView() {
    emitToPlayerView('sync_vault_path', { path: getVaultPath() });
    if (vttStore.currentMap) emitToPlayerView('set_player_map', { url: vttStore.currentMap });
    emitToPlayerView('update_tokens', vttStore.tokens);
    emitToPlayerView('update_fow', vttStore.fowShapes);
    emitToPlayerView('update_pins', vttStore.pins.filter((p: any) => !p.secret || p.revealed));
    emitToPlayerView('update_spells', vttStore.spells);
    emitToPlayerView('update_draw_paths', vttStore.drawPaths);
    emitToPlayerView('toggle_player_grid', { show: vttStore.showGrid });
    emitToPlayerView('toggle_player_blackout', { active: vttStore.isBlackout });
    emitToPlayerView('set_weather', { weather: vttStore.weather });
    emitToPlayerView('update_player_audio', {
      src: vttStore.audioSrc, volume: vttStore.audioVolume,
      src2: vttStore.audio2Src, volume2: vttStore.audio2Volume,
    });
    if (vttStore.campaignTitle) emitToPlayerView('set_campaign_title', { title: vttStore.campaignTitle });
    emitToPlayerView('toggle_fow', { enabled: vttStore.fowEnabled });
    emitToPlayerView('update_walls', vttStore.walls);
    emitToPlayerView('update_audio_zones', vttStore.audioZones);
    syncCombatantsToPlayerView();
    sessionIntroStore.syncPlayerIntroScreen();
  }

  async function openOnMonitor(index: number) {
    showMonitorPicker = false;
    try {
      await openPlayerView(index, true);
      statusMessage = `Vue joueur lancée sur l'écran ${index + 1}`;
      setTimeout(() => syncStateToPlayerView(), 1200);
      setTimeout(() => { statusMessage = ''; }, 3000);
    } catch (err) {
      console.error('Failed to open player view:', err);
      statusMessage = `Erreur VTT: ${err}`;
    }
  }

  async function handleReindex() {
    const vaultPath = getVaultPath();
    if (!vaultPath) return;
    statusMessage = 'Réindexation…';
    try {
      const tree = await openVault(vaultPath);
      setVaultTree(tree);
      const count = await reindex(vaultPath);
      statusMessage = `${count} fichiers réindexés`;
    } catch {
      statusMessage = 'Erreur de réindexation';
    }
    setTimeout(() => { statusMessage = ''; }, 3000);
  }

  async function handleNewFile() {
    const vaultPath = getVaultPath();
    if (!vaultPath) return;
    const name = window.prompt('Nom du fichier (sans extension) :');
    if (!name?.trim()) return;
    const relPath = name.trim() + '.md';
    const initialContent = `# ${name.trim()}\n\n`;
    try {
      await writeFile(vaultPath, relPath, initialContent);
      const tree = await openVault(vaultPath);
      setVaultTree(tree);
      setActiveFile(relPath);
      setActiveContent(initialContent);
      setIsDirty(false);
    } catch (err) {
      statusMessage = `Erreur: ${err}`;
    }
  }

  onMount(() => {
    // Insérer texte dans l'éditeur (depuis RollTables)
    function handleInsertText(e: Event) {
      const text = (e as CustomEvent).detail?.text;
      if (!text) return;
      document.dispatchEvent(new CustomEvent('editor-insert', { detail: { text } }));
    }
    document.addEventListener('insert-text', handleInsertText);
    return () => document.removeEventListener('insert-text', handleInsertText);
  });

  // Raccourci clavier global
  function handleGlobalKeydown(e: KeyboardEvent) {
    if (e.key === 'F2' || (e.altKey && (e.key === 'm' || e.key === 'M' || e.key === 'e' || e.key === 'E'))) {
      if (vttStore.currentMap) {
        e.preventDefault();
        viewMode = viewMode === 'vtt' ? 'editor' : 'vtt';
        notifStore.add('🔄', 'Bascule de vue', viewMode === 'vtt' ? 'Table Virtuelle (VTT)' : 'Éditeur de Notes Markdown', 'info', 1500);
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
      e.preventDefault();
      setSearchOpen(!getSearchOpen());
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
      e.preventDefault();
      if (getVaultPath()) handleNewFile();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 't') {
      e.preventDefault();
      rollTablesRef?.toggle();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j' && !e.defaultPrevented) {
      // Curseur hors du texte : sans ceci, WebView2 ouvre son panneau de téléchargements.
      // (Dans le texte, CodeMirror a déjà traité la touche.)
      e.preventDefault();
      if (document.querySelector('.cm-editor')) {
        document.dispatchEvent(new CustomEvent('trigger-ai'));
      } else {
        notifStore.add('🪄', 'IA', 'Ouvrez une note en mode édition pour utiliser Ctrl+J.', 'info', 3500);
      }
    }
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<SearchPalette />
<SessionIntroPlayer />
<AudioPlayer src={vttStore.audioSrc} volume={vttStore.audioVolume} />
<AudioPlayer src={vttStore.audio2Src} volume={vttStore.audio2Volume} />
<RollTables bind:this={rollTablesRef} />
<PlayerHub bind:this={playerHubRef} />
<PlayerManager bind:this={playerManagerRef} />
<PlayerMobileManager bind:this={playerMobileManagerRef} />

{#if showMonitorPicker}
  {#await import('./components/MonitorPickerModal.svelte') then { default: MonitorPickerModal }}
    <MonitorPickerModal 
      onclose={() => showMonitorPicker = false}
      onLaunched={(msg) => {
        statusMessage = msg;
        setTimeout(() => syncStateToPlayerView(), 1200);
        setTimeout(() => { statusMessage = ''; }, 3500);
      }}
    />
  {/await}
{/if}

{#if showSettings}
  {#await import('./components/SettingsModal.svelte') then { default: SettingsModal }}
    <SettingsModal 
      onClose={() => showSettings = false} 
      onTriggerOnboarding={() => { showSettings = false; showOllamaOnboarding = true; }}
    />
  {/await}
{/if}

{#if showOllamaOnboarding}
  {#await import('./components/OllamaOnboardingModal.svelte') then { default: OllamaOnboardingModal }}
    <OllamaOnboardingModal onClose={() => { showOllamaOnboarding = false; localStorage.setItem('grimoire_ollama_onboard_dismissed', 'true'); }} />
  {/await}
{/if}

{#if showAddonStore}
  {#await import('./components/AddonStore.svelte') then { default: AddonStore }}
    <AddonStore onclose={() => showAddonStore = false} />
  {/await}
{/if}

{#if showFeedback}
  {#await import('./components/FeedbackModal.svelte') then { default: FeedbackModal }}
    <FeedbackModal onClose={() => showFeedback = false} />
  {/await}
{/if}

<div class="app-layout" class:zen-mode={isZenMode}>
  <!-- Sidebar -->
  <aside class="sidebar">
    <div class="sidebar-header">
      <div class="logo">
        <span class="logo-icon">📜</span>
        <span class="logo-text">Grimoire</span>
      </div>
      <details class="profils-mj">
        <summary>Profil MJ · {profilCoffre.nom}</summary>
        <button onclick={changerProfilHumain} disabled={changementProfil || isLoading || modificationProtection}>Verrouiller ou changer de profil</button>
        <details>
          <summary>{protege ? 'Modifier le mot de passe' : 'Protéger ce profil'}</summary>
          <form onsubmit={enregistrerProtection}>
            {#if protege}
              <label>Mot de passe actuel <input type="password" bind:value={ancienMotDePasse} autocomplete="current-password" maxlength="128" required /></label>
            {/if}
            <label>Nouveau mot de passe <input type="password" bind:value={nouveauMotDePasse} autocomplete="new-password" maxlength="128" required={!protege} /></label>
            <label>Confirmer le mot de passe <input type="password" bind:value={confirmationMotDePasse} autocomplete="new-password" maxlength="128" required={!!nouveauMotDePasse} /></label>
            {#if protege}<small>Laisse le nouveau mot de passe vide pour retirer la protection.</small>{/if}
            <button disabled={changementProfil || modificationProtection}>Enregistrer</button>
          </form>
        </details>
        {#if messageProtection}<div role="status">{messageProtection}</div>{/if}
        {#if coffresDuProfil.length}
          <label>Reprendre un coffre
            <select value={getVaultPath()} disabled={changementProfil || isLoading}
              onchange={async e => {
                const select = e.currentTarget;
                await reprendreCoffreProfil(select.value);
                select.value = getVaultPath();
              }}>
              <option value="" disabled>Choisir une campagne</option>
              {#each coffresDuProfil as dossier (dossier)}
                <option value={dossier} title={dossier}>{dossier.split(/[/\\]/).filter(Boolean).at(-1) ?? dossier}</option>
              {/each}
            </select>
          </label>
        {/if}
        {#if erreurProfil}<p role="alert">{erreurProfil}</p>{/if}
      </details>
    </div>

    {#if getVaultPath()}
      <div class="vault-info">
        <span class="vault-name" title={getVaultPath()}>
          📁 {getVaultPath().split('/').pop()}
        </span>
        <button onclick={() => setSearchOpen(true)} class="search-trigger" title="Rechercher (Ctrl+P)">
          🔍
        </button>
      </div>

      <nav class="sidebar-nav">
        <Sidebar entries={getVaultTree()} />
      </nav>

      <div class="sidebar-footer">
        <button onclick={() => playerMobileManagerRef?.toggle()} class="footer-btn vtt-btn" style="background: rgba(229,168,83,0.15); border: 1px solid var(--accent); color: var(--accent); font-weight: 700;" title="Ouvrir le Hub Mobile & Carnet MJ Nomade (QR Code)">
          📱 Hub Mobile & Carnet MJ
        </button>
        <button onclick={handleOpenMapEditor} class="footer-btn vtt-btn" title="Ouvrir l'éditeur de cartes dédié">
          🗺️ Éditeur de Cartes
        </button>
        <button onclick={() => showTokenEditor = true} class="footer-btn vtt-btn" style="color: #e6b450; font-weight: 700; border-color: rgba(230, 180, 80, 0.4);" title="Ouvrir l'éditeur de tokens personnalisé">
          🪙 Éditeur de Tokens
        </button>
        <button onclick={() => narrationStudioStore.open()} class="footer-btn vtt-btn" style="color: #a5b4fc; font-weight: 700; border-color: rgba(99, 102, 241, 0.4); background: rgba(99, 102, 241, 0.08);" title="Ouvrir le Studio de Narration & Voix IA (Multi-acteurs)">
          🎙️ Narration & Voix IA
        </button>
        <button onclick={launchPlayerView} class="footer-btn vtt-btn" title="Ouvrir la vue Joueurs sur un 2ème écran (TV, vidéoprojecteur...)">
          🖥️ Multi-Écran (Vue Joueurs)
        </button>
        <div class="footer-row">
          <button onclick={handleNewFile} class="footer-btn half" title="Nouveau fichier (Ctrl+N)">
            📄 Nouveau
          </button>
          <button onclick={handleReindex} class="footer-btn half" title="Rafraîchir l'index de recherche">
            🔄 Réindexer
          </button>
        </div>
        <button onclick={() => showAddonStore = true} class="footer-btn" title="Bibliothèque Céleste & Gestionnaire de Packs">
          🌌 Bibliothèque Céleste
        </button>
        <button onclick={handleOpenVault} class="footer-btn" title="Changer de vault">
          📂 Changer de Vault
        </button>
        {#if isTauri()}
          {#if hubStatus}
            <div class="hub-status on" title="Serveur mobile des joueurs actif sur le port {hubStatus.port}">
              <span class="hub-dot"></span>
              Hub :{hubStatus.port} · {hubStatus.players} joueur{hubStatus.players > 1 ? 's' : ''}
            </div>
          {:else}
            <div class="hub-status off" title="Le serveur mobile est arrêté — cliquez sur « Hub Mobile & Carnet MJ » pour le démarrer">
              <span class="hub-dot"></span>
              Hub mobile arrêté
            </div>
          {/if}
        {/if}
        <div class="footer-row">
          <button onclick={() => showSettings = true} class="footer-btn half" title="Réglages">
            ⚙️ Réglages
          </button>
          <button onclick={() => updateModalRef?.runCheck()} class="footer-btn half" title="Vérifier les mises à jour">
            🔄 Mises à jour
          </button>
        </div>
        <button onclick={() => showFeedback = true} class="footer-btn" title="Laisser un message aux développeurs ou signaler un bug">
          💬 Message aux développeurs
        </button>
      </div>
    {:else}
      <div class="welcome">
        <div class="welcome-header">
          <div class="welcome-art">⚔️</div>
          <h2>Bienvenue dans Grimoire</h2>
          <p>Commencez par choisir ou créer une campagne.</p>
        </div>

        <div class="welcome-cards">
          <button class="welcome-card" onclick={handleCreateNewVault} disabled={isLoading}>
            <span class="card-icon">✨</span>
            <div class="card-text">
              <strong>Nouvelle Aventure</strong>
              <small>Crée un dossier organisé automatiquement dans vos Documents.</small>
            </div>
          </button>

          <button class="welcome-card" onclick={handleOpenVault} disabled={isLoading}>
            <span class="card-icon">📂</span>
            <div class="card-text">
              <strong>Ouvrir un Dossier</strong>
              <small>Sélectionnez un dossier existant sur votre ordinateur.</small>
            </div>
          </button>

          <button class="welcome-card" onclick={() => showFeedback = true} disabled={isLoading}>
            <span class="card-icon">💬</span>
            <div class="card-text">
              <strong>Message aux Développeurs</strong>
              <small>Signalez un bug ou proposez une suggestion d'amélioration.</small>
            </div>
          </button>
        </div>
      </div>
    {/if}
  </aside>

  <!-- Main Content -->
  <main class="main-content">
    {#if getVaultPath()}
      <VTTToolbar 
        onRoll={handleDiceRoll} 
        onTogglePlayerHub={() => playerHubRef?.toggle()} 
        onTogglePlayerManager={() => playerManagerRef?.toggle()}
        onTogglePlayerMobileManager={() => playerMobileManagerRef?.toggle()}
        onTogglePlayerQuickDock={() => vttStore.showPlayerQuickDock = !vttStore.showPlayerQuickDock}
        onOpenMonitorPicker={() => showMonitorPicker = true}
        activeView={viewMode}
        onToggleView={() => { viewMode = viewMode === 'vtt' ? 'editor' : 'vtt'; }}
        onSelectView={(v) => { viewMode = v; }}
      />
      <SceneRunnerBar />
    {/if}
    
    <!-- Table Virtuelle VTT (préservée en mémoire avec 0 latence) -->
    {#if vttStore.currentMap}
      <div 
        class="vtt-main-container"
        style="flex: 1; min-height: 0; display: {viewMode === 'vtt' ? 'flex' : 'none'}; flex-direction: column;"
      >
        {#if vttStore.maps.length > 1}
          <div class="scene-tabs">
            {#each vttStore.maps as scene}
              <div class="scene-tab-wrap" class:active={scene.id === vttStore.activeMapId}>
                <button
                  class="scene-tab"
                  onclick={() => switchMapScene(scene.id)}
                  ondblclick={() => { const n = window.prompt('Renommer la scène :', scene.name); if (n?.trim()) renameMapScene(scene.id, n.trim()); }}
                  title="Double-clic pour renommer"
                >{scene.name}</button>
                <button
                  class="scene-tab-close"
                  onclick={(e) => { e.stopPropagation(); removeMapScene(scene.id); }}
                  title="Supprimer cette scène"
                >×</button>
              </div>
            {/each}
          </div>
        {/if}
        <div class="vtt-viewport">
          <SessionDashboard />
          <PlayerQuickDock bind:visible={vttStore.showPlayerQuickDock} />
          <PilotAutoSuivi />
          {#if vttStore.showGmNotes}
            {#await import('./components/vtt/GmNotesDrawer.svelte') then { default: GmNotesDrawer }}
              <GmNotesDrawer />
            {/await}
          {/if}
          {#await import('./components/MapCanvas.svelte') then { default: MapCanvas }}
            <MapCanvas
              mapUrl={vttStore.currentMap}
              gridEnabled={vttStore.showGrid}
              gridSize={vttStore.gridSize}
              isGM={true}
              fowShapes={vttStore.fowShapes}
              tokens={vttStore.tokens}
              vaultPath={getVaultPath()}
              vttMode={vttStore.mode}
              fitRequest={vttStore.fitRequest}
              onFowUpdate={addGmFowShape}
              pins={vttStore.pins}
              activeTokenId={vttStore.combatActive && vttStore.combatants[vttStore.currentTurn]?.tokenId
                ? vttStore.combatants[vttStore.currentTurn].tokenId
                : null}
              spells={vttStore.spells}
              weather={vttStore.weather}
              externalRoll={mapRoll}
              drawPaths={vttStore.drawPaths}
              drawColor={vttStore.drawColor}
              drawWidth={vttStore.drawWidth}
              onDrawPath={addDrawPath}
              onTokenMove={updateGmToken}
              onTokenUpdate={replaceGmToken}
              onTokenDelete={removeGmToken}
              onTokenDrop={handleTokenDrop}
              onPlayerTokenDrop={handlePlayerTokenDrop}
              onPinPlace={handlePinPlace}
              onPinDelete={removeGmPin}
              onPinReveal={revealGmPin}
              fowEnabled={vttStore.fowEnabled}
              onSpellPlace={handleSpellPlace}
              onSpellDelete={removeSpell}
              walls={vttStore.walls}
              audioZones={vttStore.audioZones}
              terrainZones={vttStore.terrainZones}
            />
          {/await}
          {#if vttStore.showMacroBar}
            <div class="macro-bar-container">
              <MacroBar onRollRequest={handleMapRoll} />
            </div>
          {/if}
        </div>
        {#if vttStore.combatActive}
          <InitiativeTracker />
          <PilotAutoCard />
        {/if}
      </div>
    {:else if viewMode === 'vtt'}
      <div class="vtt-empty-state">
        <span class="vtt-empty-icon">🗺️</span>
        <h2>Aucune carte sur la table</h2>
        <p>Chargez une carte via le menu <strong>🗺️ Carte → Charger une carte</strong> de la barre d'outils, ou créez une nouvelle session.</p>
        <div class="vtt-empty-actions">
          <button class="vtt-empty-btn primary" onclick={handleOpenMapEditor}>🎨 Créer une session</button>
          <button class="vtt-empty-btn" onclick={() => { viewMode = 'editor'; }}>📝 Ouvrir les notes</button>
        </div>
      </div>
    {/if}

    <!-- Autres vues Markdown / Graphe / Timeline / Calendrier -->
    {#if viewMode === 'editor'}
      {#await import('./components/Editor.svelte') then { default: Editor }}
        <Editor />
      {/await}
    {:else if viewMode === 'graph'}
      {#await import('./components/GraphView.svelte') then { default: GraphView }}
        <GraphView />
      {/await}
    {:else if viewMode === 'timeline'}
      {#await import('./components/Timeline.svelte') then { default: Timeline }}
        <Timeline />
      {/await}
    {:else if viewMode === 'calendar'}
      {#await import('./components/Calendar.svelte') then { default: Calendar }}
        <Calendar />
      {/await}
    {/if}
  </main>
</div>

{#if statusMessage}
  <div class="status-bar">
    {statusMessage}
  </div>
{/if}

<UpdateModal bind:this={updateModalRef} />
<WhatsNewModal />
<NotificationToast />
{#if showTokenEditor || vttStore.showTokenEditorModal}
  {#await import('./components/TokenEditorModal.svelte') then { default: TokenEditorModal }}
    <TokenEditorModal isOpen={true} onclose={() => { showTokenEditor = false; vttStore.showTokenEditorModal = false; }} />
  {/await}
{/if}
{#if narrationStudioStore.isOpen}
  {#await import('./components/NarrationStudioModal.svelte') then { default: NarrationStudioModal }}
    <NarrationStudioModal />
  {/await}
{/if}

<style>
  .app-layout {
    display: flex;
    height: 100vh;
    overflow: hidden;
  }

  /* ── Sidebar ──────────────────────────────────────────────── */

  .sidebar {
    width: var(--sidebar-width);
    min-width: var(--sidebar-width);
    background: var(--bg-secondary);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .sidebar-header {
    padding: 16px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .logo-icon { font-size: 24px; }

  .profils-mj { margin-top: 10px; font-size: 12px; }
  .profils-mj summary { cursor: pointer; overflow-wrap: anywhere; }
  .profils-mj label { display: grid; gap: 4px; margin: 8px 0; }
  .profils-mj select, .profils-mj input { min-width: 0; width: 100%; }
  .profils-mj p { color: #ff9a91; }

  .logo-text {
    font-size: 20px;
    font-weight: 800;
    background: linear-gradient(135deg, var(--accent), var(--accent-secondary));
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
    letter-spacing: -0.5px;
  }

  .vault-info {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .vault-name {
    font-size: 12px;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .search-trigger {
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 3px 6px;
    cursor: pointer;
    font-size: 12px;
    transition: all var(--transition-fast);
  }
  .search-trigger:hover { background: var(--bg-hover); }

  .vtt-viewport {
    flex: 1;
    position: relative;
    background: #000;
  }

  .macro-bar-container {
    position: absolute;
    bottom: 20px;
    left: 20px;
    z-index: 100;
  }

  .sidebar-nav {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
  }

  .sidebar-footer {
    padding: 8px;
    border-top: 1px solid var(--border-subtle);
  }

  .footer-row {
    display: flex;
    gap: 6px;
    margin-bottom: 6px;
  }

  .footer-btn {
    width: 100%;
    padding: 6px;
    margin-bottom: 6px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text-secondary);
    font-size: 11px;
    cursor: pointer;
    transition: all var(--transition-fast);
  }
  .footer-btn.half { flex: 1; width: auto; margin-bottom: 0; }

  /* ── Hub mobile : indicateur d'état permanent ───────────────── */

  .hub-status {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    color: var(--text-muted);
    padding: 2px 4px 7px;
    user-select: none;
  }
  .hub-status.on { color: var(--text-secondary); }
  .hub-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #6b7280;
    flex-shrink: 0;
  }
  .hub-status.on .hub-dot {
    background: #22c55e;
    box-shadow: 0 0 6px rgba(34, 197, 94, 0.7);
  }
  .footer-btn:hover {
    background: var(--bg-hover);
    color: var(--text-primary);
  }
  .vtt-btn {
    border-color: var(--accent);
    color: var(--accent);
    font-weight: 600;
  }
  .vtt-btn:hover {
    background: rgba(229, 168, 83, 0.1);
  }

  /* ── Welcome ──────────────────────────────────────────────── */

  .welcome {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 32px;
    text-align: center;
    gap: 32px;
  }

  .welcome-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .welcome-art {
    font-size: 56px;
    margin-bottom: 8px;
    animation: floating 3s ease-in-out infinite;
  }

  @keyframes floating {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-10px); }
  }

  .welcome h2 {
    font-size: 20px;
    color: var(--accent);
    font-weight: 800;
  }

  .welcome p {
    font-size: 13px;
    color: var(--text-muted);
  }

  .welcome-cards {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    max-width: 320px;
  }

  .welcome-card {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 16px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border);
    border-radius: 12px;
    cursor: pointer;
    text-align: left;
    transition: all 0.2s;
    color: var(--text-primary);
  }

  .welcome-card:hover:not(:disabled) {
    background: var(--bg-hover);
    border-color: var(--accent);
    transform: translateY(-2px);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
  }

  .card-icon {
    font-size: 28px;
    flex-shrink: 0;
  }

  .card-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .card-text strong {
    font-size: 14px;
    font-weight: 700;
  }

  .card-text small {
    font-size: 11px;
    color: var(--text-muted);
    line-height: 1.3;
  }

  .welcome-card:disabled {
    opacity: 0.5;
    cursor: wait;
  }

  /* ── Main Content ─────────────────────────────────────────── */

  .main-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-width: 0;
  }

  /* ── VTT sans carte ───────────────────────────────────────── */

  .vtt-empty-state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    padding: 2rem;
    text-align: center;
    color: var(--text-muted);
  }

  .vtt-empty-icon {
    font-size: 3rem;
    opacity: 0.8;
  }

  .vtt-empty-state h2 {
    margin: 0;
    color: var(--accent);
    font-size: 1.3rem;
  }

  .vtt-empty-state p {
    margin: 0;
    max-width: 420px;
    line-height: 1.5;
  }

  .vtt-empty-actions {
    display: flex;
    gap: 0.75rem;
    margin-top: 0.5rem;
    flex-wrap: wrap;
    justify-content: center;
  }

  .vtt-empty-btn {
    padding: 0.55rem 1.1rem;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg-secondary);
    color: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .vtt-empty-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .vtt-empty-btn.primary {
    background: rgba(229, 168, 83, 0.15);
    border-color: var(--accent);
    color: var(--accent);
  }

  /* ── Scene Tabs (multimap) ────────────────────────────────── */

  .scene-tabs {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 8px;
    background: var(--bg-secondary);
    border-bottom: 1px solid var(--border);
    overflow-x: auto;
    flex-shrink: 0;
  }

  .scene-tab-wrap {
    display: flex;
    align-items: center;
    background: var(--bg-tertiary);
    border: 1px solid var(--border);
    border-radius: 4px 4px 0 0;
    transition: all 0.1s;
    flex-shrink: 0;
  }
  .scene-tab-wrap:hover { background: var(--bg-hover); }
  .scene-tab-wrap.active {
    background: var(--bg-primary);
    border-color: var(--accent);
  }

  .scene-tab {
    background: transparent;
    border: none;
    color: var(--text-muted);
    padding: 3px 4px 3px 10px;
    font-size: 11px;
    cursor: pointer;
    white-space: nowrap;
    max-width: 120px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .scene-tab-wrap:hover .scene-tab { color: var(--text-primary); }
  .scene-tab-wrap.active .scene-tab { color: var(--accent); font-weight: 600; }

  .scene-tab-close {
    flex-shrink: 0;
    background: transparent;
    border: none;
    color: #ef4444;
    padding: 2px 8px;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    line-height: 1;
    transition: opacity 0.15s;
  }
  .scene-tab-close:hover { opacity: 0.7; }

  /* ── Status Bar ───────────────────────────────────────────── */

  .status-bar {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 4px 16px;
    background: var(--bg-tertiary);
    border-top: 1px solid var(--border);
    font-size: 11px;
    color: var(--text-secondary);
    z-index: 100;
    animation: fadeIn 0.2s ease;
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }


  /* ── Mode Zen App-level ────────────────────────────────────── */
  :global(.app-layout.zen-mode) .sidebar {
    display: none !important;
  }
  :global(.app-layout.zen-mode) main.main-content {
    width: 100vw !important;
  }
</style>
