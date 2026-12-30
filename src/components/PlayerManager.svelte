<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly, scale } from 'svelte/transition';
  import { listen } from '$lib/tauriEvent';
  import {
    getPlayerConnections, broadcastToPlayers,
    applyDamageToPlayer, type PlayerInfo,
    readFile, writeFile, createDirectory, type VaultEntry,
    assignCharacter, applyConditionToPlayer, removeConditionFromPlayer,
    requestRoll, pushMapSnapshot, askOllama,
    getSavedPlayerAccounts, savePlayerAccount, deletePlayerAccount,
    type PlayerAccountSummary
  } from '$lib/api';
  import { getVaultPath, getVaultTree } from '$lib/stores/vault.svelte';
  import { vttStore, replaceGmToken, addGmToken } from '$lib/stores/vtt.svelte';
  import { parseCharacterMd } from '$lib/services/characterParser';
  import { captureMobileMapSnapshot } from '$lib/vtt/mobileSnapshot';
  import { liveMapStore } from '$lib/vtt/liveMap.svelte';
  import LiveMapButton from './LiveMapButton.svelte';

  let visible = $state(false);
  let activeTab = $state<'party' | 'library' | 'inventory' | 'notes' | 'ai'>('party');
  let players = $state<PlayerInfo[]>([]);
  let savedAccounts = $state<PlayerAccountSummary[]>([]);
  let characters = $state<{ path: string; name: string; data: any }[]>([]);
  let selectedChar = $state<{ path: string; name: string; data: any } | null>(null);
  let searchQuery = $state('');
  let isLoading = $state(false);

  // New Player state
  let isAddingPlayer = $state(false);
  let newPlayerForm = $state({
    nom: '',
    voc: '',
    race: 'Humain',
    hp: 12,
    maxhp: 12,
    ac: 10,
    password: '',
    imageUrl: '',
    spawnOnMap: true
  });

  // Group Inventory
  let inventory = $state<{ name: string; qty: number; notes: string }[]>([]);
  let showAddItem = $state(false);
  let newItem = $state({ name: '', qty: 1, notes: '' });

  // Session Notes
  let sessionNotes = $state('');
  let lastPushedNote = $state('');

  // AI Assistant (GM side)
  let aiMessages = $state<{ role: 'user' | 'assistant'; content: string }[]>([]);
  let aiInput = $state('');
  let aiMjMode = $state(false);
  let aiTtsMode = $state(false);
  let isAiLoading = $state(false);

  // Edit Player
  let editingPlayerId = $state<string | null>(null);
  let editForm = $state<any>({});

  // Forced Roll
  const STATS = [
    { key: 'm', lbl: 'M' }, { key: 'cc', lbl: 'CC' }, { key: 'ct', lbl: 'CT' },
    { key: 'f', lbl: 'F' }, { key: 'e', lbl: 'E' }, { key: 'b', lbl: 'B' },
    { key: 'i', lbl: 'I' }, { key: 'a', lbl: 'A' }, { key: 'dex', lbl: 'Dex' },
    { key: 'cd', lbl: 'Cd' }, { key: 'int', lbl: 'Int' }, { key: 'cl', lbl: 'Cl' },
    { key: 'fm', lbl: 'FM' }, { key: 'soc', lbl: 'Soc' }
  ];
  let rollStat = $state('cc');
  let rollMod = $state(0);


  export function toggle() { 
    visible = !visible; 
    if (visible) {
      refreshData();
      loadInventory();
    }
  }

  onMount(() => {
    const unlistenUpdate = listen('player_character_update', (event: any) => {
      const { id, character, path } = event.payload;
      if (path) {
        autoSaveCharacter(path, character);
      }
      refreshData();
    });

    const unlistenJournal = listen('player_journal_push', async (event: any) => {
      const { name, entry } = event.payload;
      const vp = getVaultPath();
      if (!vp) return;
      
      const date = new Date().toLocaleDateString('fr-FR').replace(/\//g, '-');
      const filename = `Journal/Journal_${date}.md`;
      const content = `\n\n### Note de ${name} (${new Date().toLocaleTimeString()})\n${entry.text}\n`;
      
      try {
        let existing = '';
        try { existing = await readFile(vp, filename); } catch(e) {
          // Si le dossier n'existe pas, on le crée
          await createDirectory(vp, 'Journal').catch(() => {});
        }
        await writeFile(vp, filename, existing + content);
      } catch(err) {
        console.error("Failed to update journal from player push", err);
      }
    });

    const unlistenAccounts = listen('player_accounts_updated', () => {
      refreshData();
    });

    return () => {
      unlistenUpdate.then(u => u());
      unlistenJournal.then(u => u());
      unlistenAccounts.then(u => u());
    };
  });

  async function refreshData() {
    isLoading = true;
    try {
      players = await getPlayerConnections();
      try {
        savedAccounts = await getSavedPlayerAccounts();
      } catch (err) {
        console.warn('Failed to load player accounts:', err);
      }
      await scanVaultForCharacters();
    } finally {
      isLoading = false;
    }
  }

  async function loadInventory() {
    const vp = getVaultPath();
    if (!vp) return;
    try {
      const raw = await readFile(vp, '.grimoire/party_inventory.json');
      inventory = JSON.parse(raw);
    } catch {
      inventory = [];
    }
  }

  async function saveInventory() {
    const vp = getVaultPath();
    if (!vp) return;
    await writeFile(vp, '.grimoire/party_inventory.json', JSON.stringify(inventory, null, 2));
  }

  async function scanVaultForCharacters() {
    const vaultPath = getVaultPath();
    const tree = getVaultTree();
    if (!vaultPath || !tree) return;

    const found: { path: string; name: string; data: any }[] = [];
    
    async function walk(entries: VaultEntry[], parent = '') {
      for (const e of entries) {
        if (e.is_dir && e.children) {
          await walk(e.children, parent + e.name + '/');
        } else if (e.extension === 'md') {
          const relPath = parent + e.name;
          if (relPath.toLowerCase().includes('personnages') || relPath.toLowerCase().includes('characters')) {
             try {
               const content = await readFile(vaultPath, relPath);
               const data = parseCharacterMd(content);
               found.push({ path: relPath, name: e.name.replace('.md', ''), data });
             } catch(err) {
               console.warn(`Failed to parse ${relPath}`, err);
             }
          }
        }
      }
    }

    await walk(tree);
    characters = found;
  }

  async function autoSaveCharacter(path: string, character: any) {
    const vp = getVaultPath();
    if (!vp) return;
    try {
      const content = await readFile(vp, path);
      const updated = serializeCharacterMd(content, character);
      await writeFile(vp, path, updated);
    } catch(err) {
      console.error(`Failed to auto-save to ${path}`, err);
    }
  }

  function serializeCharacterMd(oldContent: string, data: any): string {
    // Simple serialization: update frontmatter values
    let fm = '';
    const fmMatch = oldContent.match(/^---\n([\s\S]*?)\n---/);
    if (fmMatch) {
      fm = fmMatch[1];
      const lines = fm.split('\n');
      const newLines = lines.map(line => {
        const colonIndex = line.indexOf(':');
        if (colonIndex === -1) return line;
        const k = line.slice(0, colonIndex).trim();
        if (k === 'hp' || k === 'bless') return `${k}: ${data.hp ?? data.bless ?? 10}`;
        if (k === 'maxhp') return `${k}: ${data.maxhp ?? data.profil?.act?.b ?? 10}`;
        if (k === 'xp') return `${k}: ${data.xp || 0}`;
        if (k === 'race') return `${k}: ${data.race || ''}`;
        if (k === 'class' || k === 'voc') return `${k}: ${data.voc || ''}`;
        if (k === 'nom' || k === 'name') return `${k}: ${data.nom || ''}`;
        if (k === 'avantage' || k === 'advantage') return `${k}: ${data.avantage || 0}`;
        if (k === 'destin') return `${k}: ${data.destin || 0}`;
        if (k === 'fortune') return `${k}: ${data.fortune || 0}`;
        if (k === 'resilience') return `${k}: ${data.resilience || 0}`;
        if (k === 'resolution') return `${k}: ${data.resolution || 0}`;
        if (k === 'corruption') return `${k}: ${JSON.stringify(data.corruption || '')}`;
        if (k === 'blessures_critiques') return `${k}: ${JSON.stringify(data.blessures_critiques || '')}`;
        if (k === 'etat_veille') return `${k}: ${data.etat_veille || 'eveil'}`;
        if (k === 'inventaire') return `${k}: ${JSON.stringify(data.inventaire || '')}`;
        return line;
      });

      const existingKeys = newLines.map(l => l.includes(':') ? l.split(':')[0].trim() : '');
      const appendIfMissing = (key: string, val: any) => { if (!existingKeys.includes(key) && val !== undefined) newLines.push(`${key}: ${val}`); };
      
      appendIfMissing('race', data.race);
      appendIfMissing('voc', data.voc);
      appendIfMissing('nom', data.nom);
      appendIfMissing('avantage', data.avantage);
      appendIfMissing('destin', data.destin);
      appendIfMissing('fortune', data.fortune);
      appendIfMissing('resilience', data.resilience);
      appendIfMissing('resolution', data.resolution);
      appendIfMissing('corruption', JSON.stringify(data.corruption || ''));
      appendIfMissing('blessures_critiques', JSON.stringify(data.blessures_critiques || ''));
      appendIfMissing('etat_veille', data.etat_veille || 'eveil');
      appendIfMissing('inventaire', JSON.stringify(data.inventaire || ''));

      return `---\n${newLines.join('\n')}\n---${oldContent.slice(fmMatch[0].length)}`;
    }
    // If no frontmatter, prepend basic one
    const basicFm = `---\nnom: ${data.nom || ''}\nhp: ${data.hp || 10}\nmaxhp: ${data.maxhp || 10}\nrace: ${data.race || ''}\nvoc: ${data.voc || ''}\n---`;
    return `${basicFm}\n\n${oldContent}`;
  }

  function startEdit(p: PlayerInfo | PlayerAccountSummary) {
    editingPlayerId = p.name;
    const c = p.character || {};
    editForm = {
      nom: c.nom || p.name,
      password: (p as any).password || '',
      race: c.race || '',
      voc: c.voc || c.car || '',
      hp: c.hp ?? c.bless ?? 10,
      maxhp: c.maxhp ?? c.profil?.act?.b ?? 10,
      xp: c.xp ?? 0,
      avantage: c.avantage ?? c.advantage ?? 0,
      destin: c.destin ?? 0,
      fortune: c.fortune ?? 0,
      resilience: c.resilience ?? 0,
      resolution: c.resolution ?? 0,
      corruption: c.corruption ?? '',
      blessures_critiques: c.blessures_critiques ?? '',
      etat_veille: c.etat_veille ?? 'eveil',
      inventaire: c.inventaire ?? (typeof c.eq === 'string' ? c.eq : '')
    };
  }

  async function savePlayerEdit(p: PlayerInfo | PlayerAccountSummary) {
    const baseChar = p.character && typeof p.character === 'object' ? { ...p.character } : {};
    const updatedChar = {
      ...baseChar,
      nom: editForm.nom || p.name,
      race: editForm.race || '',
      voc: editForm.voc || '',
      bless: editForm.hp,
      hp: editForm.hp,
      maxhp: editForm.maxhp,
      xp: editForm.xp,
      avantage: editForm.avantage,
      destin: editForm.destin,
      fortune: editForm.fortune,
      resilience: editForm.resilience,
      resolution: editForm.resolution,
      corruption: editForm.corruption,
      blessures_critiques: editForm.blessures_critiques,
      etat_veille: editForm.etat_veille,
      inventaire: editForm.inventaire
    };
    
    if (!updatedChar.profil) updatedChar.profil = { act: {} };
    if (!updatedChar.profil.act) updatedChar.profil.act = {};
    updatedChar.profil.act.b = editForm.maxhp;

    try {
      await savePlayerAccount(
        p.name,
        editForm.nom || p.name,
        editForm.password || null,
        updatedChar,
        p.character_path || null
      );
      if (p.character_path) {
        await autoSaveCharacter(p.character_path, updatedChar);
      }

      // Synchroniser le pion VTT s'il existe
      const token = vttStore.tokens.find(t => 
        t.name.toLowerCase().trim() === p.name.toLowerCase().trim() || 
        t.playerId === (p as any).id || 
        t.playerId === (p as any).player_id
      );
      if (token) {
        replaceGmToken({
          ...token,
          name: editForm.nom || p.name,
          hp: editForm.hp,
          maxHp: editForm.maxhp
        });
      }

      // Synchroniser dans la liste de combat
      const combatant = vttStore.combatants.find(c => c.name.toLowerCase().trim() === p.name.toLowerCase().trim());
      if (combatant) {
        combatant.name = editForm.nom || p.name;
        combatant.hp = editForm.hp;
        combatant.maxHp = editForm.maxhp;
      }

      statusMessage = `Compte ${editForm.nom || p.name} enregistré et synchronisé !`;
      setTimeout(() => statusMessage = '', 3000);
    } catch (err) {
      console.error('Error saving player account:', err);
    }
    
    editingPlayerId = null;
    refreshData();
  }

  async function handleDeleteAccount(accountName: string) {
    if (!confirm(`Supprimer définitivement le compte de « ${accountName} » ?`)) return;
    try {
      await deletePlayerAccount(accountName);
      // Supprimer le token sur la carte VTT
      vttStore.tokens = vttStore.tokens.filter(t => 
        t.name.toLowerCase().trim() !== accountName.toLowerCase().trim() && 
        t.playerId !== accountName
      );
      // Supprimer du tracker de combat
      vttStore.combatants = vttStore.combatants.filter(c => 
        c.name.toLowerCase().trim() !== accountName.toLowerCase().trim()
      );
      statusMessage = `Compte ${accountName} et pion supprimés.`;
      setTimeout(() => statusMessage = '', 3000);
    } catch (err) {
      console.error('Delete account error:', err);
    }
    editingPlayerId = null;
    refreshData();
  }

  async function handleCreatePlayer() {
    const nom = newPlayerForm.nom.trim();
    if (!nom) return;
    const maxHp = Math.max(1, Number(newPlayerForm.maxhp) || 12);
    const curHp = Math.max(0, Number(newPlayerForm.hp) || maxHp);
    const charData: any = {
      nom,
      race: newPlayerForm.race.trim() || 'Humain',
      voc: newPlayerForm.voc.trim() || 'Aventurier',
      hp: curHp,
      bless: curHp,
      maxhp: maxHp,
      ac: Number(newPlayerForm.ac) || 10,
      xp: 0,
      imageUrl: newPlayerForm.imageUrl.trim() || null,
      profil: {
        init: {},
        plan: {},
        act: { b: maxHp }
      }
    };

    try {
      await savePlayerAccount(
        nom,
        nom,
        newPlayerForm.password.trim() || null,
        charData,
        null
      );

      if (newPlayerForm.spawnOnMap) {
        addGmToken({
          id: Math.random().toString(36).slice(2),
          name: nom,
          x: 300 + (vttStore.tokens.length * 35) % 300,
          y: 300 + (vttStore.tokens.length * 25) % 200,
          size: vttStore.gridSize,
          color: 0x22c55e,
          hp: curHp,
          maxHp: maxHp,
          imageUrl: newPlayerForm.imageUrl.trim() || undefined,
          visionRange: 0,
          isEnemy: false,
          visible: true,
          playerId: nom
        });
      }

      statusMessage = `Joueur « ${nom} » créé avec succès !`;
      setTimeout(() => statusMessage = '', 3000);
      isAddingPlayer = false;
      newPlayerForm = { nom: '', voc: '', race: 'Humain', hp: 12, maxhp: 12, ac: 10, password: '', imageUrl: '', spawnOnMap: true };
      refreshData();
    } catch (err) {
      console.error('Create player error:', err);
    }
  }

  /** Retire le mot de passe d'un compte (le backend traite une chaîne vide comme une suppression). */
  async function removeAccountPassword(p: PlayerInfo | PlayerAccountSummary) {
    if (!confirm(`Retirer le mot de passe du compte « ${p.name} » ? Tout joueur pourra alors rejoindre la session sans mot de passe.`)) return;
    try {
      await savePlayerAccount(p.name, null, '', p.character ?? null, p.character_path || null);
      statusMessage = `Mot de passe de ${p.name} retiré.`;
      setTimeout(() => statusMessage = '', 3000);
    } catch (err) {
      console.error('Remove password error:', err);
    }
    refreshData();
  }

  async function updateSingleField(p: PlayerInfo | PlayerAccountSummary, field: string, value: any) {
    const baseChar = p.character && typeof p.character === 'object' ? { ...p.character } : {};
    const updatedChar = { ...baseChar, [field]: value };
    try {
      await savePlayerAccount(p.name, null, null, updatedChar, p.character_path || null);
      if (p.character_path) {
        await autoSaveCharacter(p.character_path, updatedChar);
      }
    } catch (err) {
      console.error('Update field error:', err);
    }
    refreshData();
  }

  async function handleForcedRoll(playerId: string) {
    await requestRoll(playerId, rollStat, rollMod);
  }

  function cancelEdit() {
    editingPlayerId = null;
  }

  async function handleAssign(playerId: string, char: any) {
    try {
      const charObj = {
        ...char.data,
        nom: char.data.nom || char.name,
        profil: char.data.profil || { act: { b: char.data.maxhp || 10 } },
        bless: char.data.hp || char.data.bless || 10
      };
      await assignCharacter(playerId, char.path, charObj);
      refreshData();
      activeTab = 'party';
    } catch(err) {
      console.error(err);
    }
  }

  async function handlePushNote() {
    if (!sessionNotes.trim()) return;
    await broadcastToPlayers('handout', { 
      title: 'Note du MJ',
      text: sessionNotes,
      type: 'text'
    });
    lastPushedNote = sessionNotes;
    sessionNotes = '';
  }

  function addItem() {
    if (!newItem.name) return;
    inventory = [...inventory, { ...newItem }];
    newItem = { name: '', qty: 1, notes: '' };
    showAddItem = false;
    saveInventory();
  }

  function removeItem(index: number) {
    inventory = inventory.filter((_, i) => i !== index);
    saveInventory();
  }

  const displayAccounts = $derived(
    savedAccounts.length > 0 ? savedAccounts : players.map(p => ({
      name: p.name,
      has_password: false,
      password: null,
      character: p.character,
      character_path: p.character_path,
      is_online: true,
      player_id: p.id,
      conditions: p.conditions || []
    } as PlayerAccountSummary))
  );

  const filteredLibrary = $derived(
    characters.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  function getHpPct(p: PlayerInfo | PlayerAccountSummary) {
    if (!p.character) return 0;
    const hp = p.character.hp ?? p.character.bless ?? 0;
    const max = p.character.maxhp ?? (parseInt(p.character.profil?.act?.b) || 10);
    return Math.min(100, (hp / max) * 100);
  }

  const WFRP_CONDITIONS = [
    { id: 'sanglant', name: 'Sanglant', icon: '🩸', desc: 'Prend des dégâts au début de chaque tour.' },
    { id: 'etourdi', name: 'Étourdi', icon: '💫', desc: 'Ne peut pas agir ce tour.' },
    { id: 'fatigue', name: 'Fatigué', icon: '😴', desc: 'Malus de -10 à tous les tests.' },
    { id: 'prone', name: 'À terre', icon: '⬇️', desc: 'Cible facile au corps-à-corps.' },
    { id: 'effraye', name: 'Effrayé', icon: '😱', desc: 'Doit s\'éloigner de la source.' }
  ];

  async function toggleCondition(playerId: string, current: string[], condition: string) {
    if (current.includes(condition)) {
      await removeConditionFromPlayer(playerId, condition);
    } else {
      await applyConditionToPlayer(playerId, condition);
    }
    refreshData();
  }

  async function pushMapToPlayers() {
    try {
      const dataUrl = captureMobileMapSnapshot();
      await pushMapSnapshot(dataUrl);
      statusMessage = 'Aperçu joueur envoyé !';
    } catch (err) {
      statusMessage = err instanceof Error ? err.message : String(err);
      console.error('Envoi de la carte joueur impossible :', err);
    } finally { setTimeout(() => statusMessage = '', 5000); }
  }

  async function handleAskAi() {
    if (!aiInput.trim() || isAiLoading) return;
    
    const prompt = aiInput;
    aiMessages = [...aiMessages, { role: 'user', content: prompt }];
    aiInput = '';
    isAiLoading = true;

    const sys = aiMjMode 
      ? "Tu es le Maître du Jeu (MJ) de Warhammer Fantasy. Tu es sombre, descriptif et impitoyable. Réponds toujours en français."
      : "Tu es un assistant expert en règles WFRP. Réponds de manière concise.";
    
    try {
      const response = await askOllama(prompt, 'llama3', sys);
      aiMessages = [...aiMessages, { role: 'assistant', content: response }];
      
      if (aiTtsMode) {
        speakText(response);
      }
      
      // Scroll to bottom
      setTimeout(() => {
        const chat = document.getElementById('gm-ai-chat');
        if (chat) chat.scrollTop = chat.scrollHeight;
      }, 50);
    } catch (err) {
      aiMessages = [...aiMessages, { role: 'assistant', content: `Erreur: ${err}` }];
    } finally {
      isAiLoading = false;
    }
  }

  function speakText(text: string) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const ut = new SpeechSynthesisUtterance(text);
    ut.lang = 'fr-FR';
    window.speechSynthesis.speak(ut);
  }

  let statusMessage = $state("");
</script>

{#if visible}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="pm-backdrop" onclick={() => visible = false} transition:fade={{ duration: 200 }}>
    <div class="pm-window" onclick={e => e.stopPropagation()} transition:scale={{ duration: 300, start: 0.95, opacity: 0 }}>
      
      <header class="pm-header">
        <div class="pm-title">
          <span class="pm-icon">👥</span>
          <h1>Gestionnaire de Groupe</h1>
        </div>
        
        <nav class="pm-tabs">
          <button class:active={activeTab === 'party'} onclick={() => activeTab = 'party'}>🛡️ Groupe</button>
          <button class:active={activeTab === 'library'} onclick={() => activeTab = 'library'}>📚 Fiches</button>
          <button class:active={activeTab === 'inventory'} onclick={() => activeTab = 'inventory'}>🎒 Inventaire</button>
          <button class:active={activeTab === 'notes'} onclick={() => activeTab = 'notes'}>📝 Notes</button>
          <button class:active={activeTab === 'ai'} onclick={() => activeTab = 'ai'}>🤖 IA MJ</button>
        </nav>

        <div class="pm-header-actions">
          <LiveMapButton compact />
          <button class="btn-push-map" disabled={liveMapStore.active || liveMapStore.busy} onclick={pushMapToPlayers} title="Pousser la carte aux mobiles">🗺️ Pousser Carte</button>
          <button class="btn-refresh" onclick={refreshData} disabled={isLoading} title="Actualiser"><span class:spinning={isLoading}>🔄</span></button>
          <button class="btn-close" onclick={() => visible = false}>✕</button>
        </div>
      </header>

      {#if statusMessage}
        <div class="pm-status-bar" transition:fly={{ y: -20 }}>{statusMessage}</div>
      {/if}

      <main class="pm-content">
        {#if activeTab === 'party'}
          <section class="party-view" in:fade>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding:0 4px">
              <span style="font-size:12px;color:var(--text-muted);font-weight:700">👥 {displayAccounts.length} Joueur{displayAccounts.length > 1 ? 's' : ''}</span>
              <button
                type="button"
                style="background:linear-gradient(135deg, #d97706, #b45309);border:none;border-radius:6px;color:#fff;font-size:12px;font-weight:700;padding:6px 12px;cursor:pointer;box-shadow:0 2px 8px rgba(217,119,6,0.3)"
                onclick={() => isAddingPlayer = true}
              >
                ➕ Nouveau Joueur
              </button>
            </div>

            {#if isAddingPlayer}
              <div class="edit-form" style="margin-bottom:16px;background:rgba(20,25,36,0.95);border:1px solid #d97706;padding:14px;border-radius:8px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                  <h4 style="margin:0;color:#fbbf24;font-size:14px">➕ Créer un Nouveau Joueur</h4>
                  <button type="button" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px" onclick={() => isAddingPlayer = false}>✕</button>
                </div>
                <div class="edit-account-header">
                  <div class="edit-field-group">
                    <span class="edit-label">Nom du joueur / personnage * :</span>
                    <input type="text" bind:value={newPlayerForm.nom} placeholder="ex: Valeros" class="edit-input" />
                  </div>
                  <div class="edit-field-group">
                    <span class="edit-label">Mot de passe (optionnel) :</span>
                    <input type="text" bind:value={newPlayerForm.password} placeholder="Vide = connexion libre" class="edit-input" />
                  </div>
                </div>
                <div class="edit-row">
                  <input type="text" bind:value={newPlayerForm.race} placeholder="Race (ex: Humain)" class="edit-input" style="flex:1" />
                  <input type="text" bind:value={newPlayerForm.voc} placeholder="Métier / Classe" class="edit-input" style="flex:1" />
                </div>
                <div class="edit-row">
                  <span class="edit-label">PV Max:</span>
                  <input type="number" bind:value={newPlayerForm.maxhp} class="edit-num" min="1" />
                  <span class="edit-label" style="margin-left:8px">PV Actuels:</span>
                  <input type="number" bind:value={newPlayerForm.hp} class="edit-num" min="0" />
                  <span class="edit-label" style="margin-left:8px">CA:</span>
                  <input type="number" bind:value={newPlayerForm.ac} class="edit-num" min="0" />
                </div>
                <div class="edit-row">
                  <input type="text" bind:value={newPlayerForm.imageUrl} placeholder="URL ou chemin du portrait/avatar" class="edit-input" style="flex:1" />
                </div>
                <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#cbd5e1;cursor:pointer;margin:6px 0">
                  <input type="checkbox" bind:checked={newPlayerForm.spawnOnMap} />
                  <span>Placer directement le pion sur la carte VTT</span>
                </label>
                <div class="edit-actions" style="margin-top:10px">
                  <button class="btn-save" onclick={handleCreatePlayer}>✨ Créer le Joueur</button>
                  <button class="btn-cancel" onclick={() => isAddingPlayer = false}>Annuler</button>
                </div>
              </div>
            {/if}

            <div class="party-grid">
              {#if displayAccounts.length === 0 && !isAddingPlayer}
                <div class="empty-party">
                  <p>Aucun compte joueur enregistré ni connecté.</p>
                  <p class="empty-hint">Cliquez sur « ➕ Nouveau Joueur » ci-dessus pour ajouter votre premier joueur.</p>
                </div>
              {/if}
              {#each displayAccounts as p (p.name)}
                <div class="player-card">
                  <div class="player-header">
                    <div class="avatar" style="background-color: hsl({(p.name.length * 65) % 360}, 60%, 45%)">{p.name.charAt(0)}</div>
                    <div class="info">
                      <div class="name-row">
                        <span class="name">{p.name}</span>
                        {#if p.has_password}
                          <span class="pwd-badge locked" title="Compte protégé par mot de passe">🔐 Défini</span>
                          <button class="pwd-action" onclick={() => removeAccountPassword(p)} title="Retirer le mot de passe de ce compte">Réinit.</button>
                        {:else}
                          <span class="pwd-badge open" title="Compte sans mot de passe">🔐 Non défini</span>
                          <button class="pwd-action" onclick={() => startEdit(p)} title="Définir un mot de passe (champ « Mot de passe du compte » dans le formulaire)">Définir</button>
                        {/if}
                      </div>
                      <span class="status {p.is_online ? 'online' : 'offline'}">
                        <span class="dot"></span> {p.is_online ? (p.character_path ? 'Synchronisé' : 'Connecté') : 'Hors-ligne'}
                      </span>
                    </div>
                  </div>

                  {#if p.character}
                    <div class="char-box">
                      {#if editingPlayerId === p.name}
                        <div class="edit-form">
                          <div class="edit-account-header">
                            <div class="edit-field-group">
                              <span class="edit-label">Nom du compte / personnage :</span>
                              <input type="text" bind:value={editForm.nom} placeholder="Nom" class="edit-input" />
                            </div>
                            <div class="edit-field-group">
                              <span class="edit-label">Mot de passe du compte :</span>
                              <input type="text" bind:value={editForm.password} placeholder="Laisser vide pour aucun" class="edit-input" />
                            </div>
                          </div>
                          <div class="edit-row">
                            <input type="text" bind:value={editForm.race} placeholder="Race" class="edit-input" style="flex:1" />
                            <input type="text" bind:value={editForm.voc} placeholder="Métier/Classe" class="edit-input" style="flex:1" />
                          </div>
                          <div class="edit-row">
                            <span class="edit-label">PV:</span>
                            <input type="number" bind:value={editForm.hp} class="edit-num" />
                            <span>/</span>
                            <input type="number" bind:value={editForm.maxhp} class="edit-num" />
                            <span class="edit-label" style="margin-left:8px">XP:</span>
                            <input type="number" bind:value={editForm.xp} class="edit-num" />
                          </div>
                          <div class="edit-row">
                            <span class="edit-label" title="Destin/Fortune">Des/For:</span>
                            <input type="number" bind:value={editForm.destin} class="edit-num" /> /
                            <input type="number" bind:value={editForm.fortune} class="edit-num" />
                            <span class="edit-label" title="Résilience/Résolution" style="margin-left:8px">Rés/Rés:</span>
                            <input type="number" bind:value={editForm.resilience} class="edit-num" /> /
                            <input type="number" bind:value={editForm.resolution} class="edit-num" />
                          </div>
                          <div class="edit-row">
                            <span class="edit-label">Corr:</span>
                            <input type="text" bind:value={editForm.corruption} class="edit-input" style="flex:1" placeholder="Niveau de corruption" />
                          </div>
                          <div class="edit-row">
                            <span class="edit-label">Bless.Crit:</span>
                            <input type="text" bind:value={editForm.blessures_critiques} class="edit-input" style="flex:1" placeholder="Hémorragie, Bras cassé..." />
                          </div>
                          <div class="edit-row">
                            <span class="edit-label">Inventaire:</span>
                          </div>
                          <textarea bind:value={editForm.inventaire} class="edit-textarea" placeholder="Objets, Couronnes..."></textarea>
                          
                          <div class="edit-actions">
                            <button class="btn-save" onclick={() => savePlayerEdit(p)}>💾 Enregistrer</button>
                            <button type="button" class="btn-delete-acc" onclick={() => handleDeleteAccount(p.name)}>🗑️ Supprimer</button>
                            <button class="btn-cancel" onclick={cancelEdit}>Annuler</button>
                          </div>
                        </div>
                      {:else}
                        <div class="char-header">
                          <div class="char-title-row">
                            <span class="char-name">{p.character.nom || 'Sans nom'}</span>
                            <div class="char-actions-right">
                              <!-- Sleep/Guard quick toggles -->
                              <button class="btn-state" class:active-state={p.character.etat_veille === 'eveil'} onclick={() => updateSingleField(p, 'etat_veille', 'eveil')} title="Éveillé">☀️</button>
                              <button class="btn-state" class:active-state={p.character.etat_veille === 'endormi'} onclick={() => updateSingleField(p, 'etat_veille', 'endormi')} title="Endormi">🌙</button>
                              <button class="btn-state" class:active-state={p.character.etat_veille === 'garde'} onclick={() => updateSingleField(p, 'etat_veille', 'garde')} title="Garde">🛡️</button>
                              <button class="btn-edit" onclick={() => startEdit(p)} title="Modifier le personnage et le compte">✏️</button>
                              <button class="btn-del" onclick={() => handleDeleteAccount(p.name)} title="Supprimer le compte">🗑️</button>
                            </div>
                          </div>
                          <span class="char-desc">
                            {#if p.character.race || p.character.voc}
                              {p.character.race || ''} {p.character.voc || ''}
                            {:else}
                              <span class="char-path">{p.character_path || ''}</span>
                            {/if}
                          </span>
                        </div>
                        <div class="hp-row">
                          <div class="hp-bar-bg"><div class="hp-fill" style="width: {getHpPct(p)}%"></div></div>
                          <span class="hp-txt">{p.character.hp ?? p.character.bless ?? 0}/{p.character.maxhp ?? p.character.profil?.act?.b ?? 10}</span>
                        </div>
                        <div class="quick-stats-row">
                          <!-- Avantage -->
                          <div class="avantage-badge">
                            <button onclick={() => updateSingleField(p, 'avantage', Math.max(0, (p.character.avantage || 0) - 1))}>-</button>
                            <span title="Avantage">⚔️ {p.character.avantage || 0}</span>
                            <button onclick={() => updateSingleField(p, 'avantage', (p.character.avantage || 0) + 1)}>+</button>
                          </div>
                          <!-- Destin/Resilience tags if any -->
                          {#if p.character.destin || p.character.resilience}
                            <div class="destiny-badge" title="Destin/Résilience">✨ {p.character.destin || 0} / 🛡️ {p.character.resilience || 0}</div>
                          {/if}
                          {#if p.character.xp}
                            <span class="xp-txt">XP: {p.character.xp}</span>
                          {/if}
                        </div>
                        
                        {#if p.character.corruption || p.character.blessures_critiques}
                          <div class="warn-row">
                            {#if p.character.corruption}<span class="warn-tag corr-tag" title="Corruption">🐙 {p.character.corruption}</span>{/if}
                            {#if p.character.blessures_critiques}<span class="warn-tag crit-tag" title="Blessures Critiques">☠️ {p.character.blessures_critiques}</span>{/if}
                          </div>
                        {/if}

                        {#if p.conditions && p.conditions.length > 0}
                          <div class="cond-row">
                            {#each p.conditions as c}
                              <span class="cond-tag">{c} {#if p.player_id}<button onclick={() => removeConditionFromPlayer(p.player_id!, c)}>✕</button>{/if}</span>
                            {/each}
                          </div>
                        {/if}

                        {#if p.player_id}
                          <div class="cond-selector">
                            {#each WFRP_CONDITIONS as cond}
                              <button 
                                class="btn-cond-add" 
                                class:active={(p.conditions || []).includes(cond.name)}
                                onclick={() => toggleCondition(p.player_id!, p.conditions || [], cond.name)}
                                title={cond.desc}
                              >
                                {cond.icon}
                              </button>
                            {/each}
                          </div>

                          <!-- Forced Roll UI -->
                          <div class="forced-roll-row">
                            <select bind:value={rollStat} class="fr-select">
                              {#each STATS as s}<option value={s.key}>{s.lbl}</option>{/each}
                            </select>
                            <input type="number" bind:value={rollMod} class="fr-mod" placeholder="+/-" />
                            <button class="btn-fr" onclick={() => handleForcedRoll(p.player_id!)} title="Lancer un test">🎲</button>
                          </div>
                        {/if}
                      {/if}
                    </div>
                  {:else}
                    <div class="empty-char">
                      <span>En attente de fiche...</span>
                      <div style="display:flex; gap:6px; margin-top:8px;">
                        <button class="btn-edit" onclick={() => startEdit(p)} title="Créer la fiche">✏️ Fiche</button>
                        <button class="btn-del" onclick={() => handleDeleteAccount(p.name)} title="Supprimer le compte">🗑️</button>
                      </div>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </section>

        {:else if activeTab === 'library'}
          <section class="library-view" in:fade>
            <div class="lib-sidebar">
              <input type="text" placeholder="Chercher..." bind:value={searchQuery} class="lib-search" />
              <div class="lib-list">
                {#each filteredLibrary as char}
                  <button class="lib-item" class:selected={selectedChar?.path === char.path} onclick={() => selectedChar = char}>
                    <span class="icon">📜</span>
                    <span class="name">{char.name}</span>
                  </button>
                {/each}
              </div>
            </div>
            <div class="lib-details">
              {#if selectedChar}
                <div class="details-card">
                  <h2>{selectedChar.data.nom || selectedChar.name}</h2>
                  <div class="details-stats">
                    <div class="detail-stat"><span class="detail-label">PV</span><span>{selectedChar.data.hp} / {selectedChar.data.maxhp}</span></div>
                    <div class="detail-stat"><span class="detail-label">Race</span><span>{selectedChar.data.race}</span></div>
                    <div class="detail-stat"><span class="detail-label">Classe</span><span>{selectedChar.data.voc}</span></div>
                  </div>
                  <h3>Assigner à :</h3>
                  <div class="assign-list">
                    {#each players as p}
                      <button class="btn-assign" onclick={() => handleAssign(p.id, selectedChar)}>Assigner à {p.name}</button>
                    {/each}
                  </div>
                </div>
              {:else}
                <div class="details-empty">Sélectionnez une fiche pour l'assigner</div>
              {/if}
            </div>
          </section>

        {:else if activeTab === 'inventory'}
          <section class="inventory-view" in:fade>
            <div class="inv-header">
              <h2>🎒 Inventaire de Groupe</h2>
              <button class="btn-add" onclick={() => showAddItem = true}>+ Ajouter Objet</button>
            </div>
            
            <table class="inv-table">
              <thead><tr><th>Quantité</th><th>Nom</th><th>Notes</th><th>Actions</th></tr></thead>
              <tbody>
                {#each inventory as item, i}
                  <tr>
                    <td><input type="number" bind:value={item.qty} onchange={saveInventory} /></td>
                    <td><input type="text" bind:value={item.name} onchange={saveInventory} /></td>
                    <td><input type="text" bind:value={item.notes} onchange={saveInventory} placeholder="—" /></td>
                    <td><button class="btn-del" onclick={() => removeItem(i)}>✕</button></td>
                  </tr>
                {/each}
              </tbody>
            </table>

            {#if showAddItem}
              <div class="add-modal" transition:fade>
                <div class="modal-box">
                  <h3>Nouveau butin</h3>
                  <input type="text" placeholder="Nom de l'objet" bind:value={newItem.name} />
                  <input type="number" placeholder="Quantité" bind:value={newItem.qty} />
                  <textarea placeholder="Notes (facultatif)" bind:value={newItem.notes}></textarea>
                  <div class="modal-btns">
                    <button class="btn-cancel" onclick={() => showAddItem = false}>Annuler</button>
                    <button class="btn-ok" onclick={addItem}>Ajouter</button>
                  </div>
                </div>
              </div>
            {/if}
          </section>

        {:else if activeTab === 'notes'}
          <section class="notes-view" in:fade>
            <div class="notes-editor">
              <h2>📝 Note de Session</h2>
              <p class="hint">Ces notes sont envoyées instantanément sur les mobiles des joueurs.</p>
              <textarea placeholder="Écrivez quelque chose d'important..." bind:value={sessionNotes}></textarea>
              <button class="btn-push" onclick={handlePushNote} disabled={!sessionNotes.trim()}>Pousser aux Joueurs 🚀</button>
            </div>
            
            {#if lastPushedNote}
              <div class="last-note" transition:fly={{ y: 20 }}>
                <span class="last-note-label">Dernière note envoyée :</span>
                <div class="note-content">{lastPushedNote}</div>
              </div>
            {/if}
          </section>

        {:else if activeTab === 'ai'}
          <section class="ai-view" in:fade>
            <div class="ai-controls">
              <div class="ai-toggles">
                <label class="toggle-btn" class:active={aiMjMode}>
                  <input type="checkbox" bind:checked={aiMjMode} /> 🎭 Mode MJ Expert
                </label>
                <label class="toggle-btn" class:active={aiTtsMode}>
                  <input type="checkbox" bind:checked={aiTtsMode} /> 🔊 Parole (Audio)
                </label>
                <button class="btn-stop-audio" onclick={() => window.speechSynthesis.cancel()}>Arrêter Audio</button>
              </div>
              <p class="hint">Posez une question sur les règles ou demandez une description immersive.</p>
            </div>

            <div class="ai-chat-window" id="gm-ai-chat">
              {#each aiMessages as msg}
                <div class="ai-bubble {msg.role}">
                  <span class="bubble-role">{msg.role === 'user' ? 'Vous' : 'Grimoire'}</span>
                  <div class="bubble-content">{msg.content}</div>
                </div>
              {/each}
              {#if isAiLoading}
                <div class="ai-bubble assistant loading">
                  <div class="typing-dots"><span>.</span><span>.</span><span>.</span></div>
                </div>
              {/if}
            </div>

            <div class="ai-input-row">
              <input 
                type="text" 
                placeholder="Décris-moi un combat épique dans la boue..." 
                bind:value={aiInput}
                onkeydown={e => e.key === 'Enter' && handleAskAi()}
              />
              <button class="btn-ask" onclick={handleAskAi} disabled={isAiLoading || !aiInput.trim()}>➤</button>
            </div>
          </section>
        {/if}
      </main>
    </div>
  </div>
{/if}

<style>
  .pm-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.4); backdrop-filter: blur(8px); z-index: 9500; display: flex; align-items: center; justify-content: center; padding: 40px; }
  .pm-window { background: #0d1117; border: 1px solid #30363d; border-radius: 20px; width: 1000px; height: 700px; max-width: 95vw; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 32px 128px rgba(0,0,0,0.6); }
  .pm-header { padding: 20px 32px; display: flex; align-items: center; gap: 32px; border-bottom: 1px solid #30363d; background: #161b22; }
  .pm-title { display: flex; align-items: center; gap: 12px; }
  .pm-title h1 { font-size: 18px; color: white; margin: 0; font-weight: 800; }
  .pm-tabs { display: flex; background: #010409; padding: 4px; border-radius: 12px; gap: 4px; }
  .pm-tabs button { padding: 6px 16px; border-radius: 8px; border: none; background: transparent; color: #8b949e; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
  .pm-tabs button.active { background: #21262d; color: #e5a853; }
  .pm-header-actions { margin-left: auto; display: flex; gap: 8px; }
  .btn-refresh, .btn-close { background: transparent; border: none; color: #8b949e; cursor: pointer; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
  .btn-refresh:hover, .btn-close:hover { background: #30363d; color: white; }
  .spinning { animation: spin 1s linear infinite; }
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

  .pm-status-bar { background: #e5a853; color: black; padding: 4px 12px; font-size: 11px; font-weight: 700; text-align: center; }

  .btn-push-map { background: rgba(229, 168, 83, 0.15); border: 1px solid #e5a853; color: #e5a853; padding: 4px 12px; border-radius: 8px; font-size: 11px; font-weight: 700; cursor: pointer; transition: all 0.2s; }
  .btn-push-map:hover { background: #e5a853; color: black; }

  .pm-content { flex: 1; overflow: hidden; background: #0d1117; }

  /* Party View */
  .party-view { padding: 32px; height: 100%; overflow-y: auto; }
  .party-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px; }
  .player-card { background: #161b22; border: 1px solid #30363d; border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 16px; }
  .player-header { display: flex; align-items: center; gap: 12px; }
  .avatar { width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: white; font-weight: 800; font-size: 18px; }
  .name { font-weight: 700; color: white; }
  .name-row { display: flex; align-items: center; gap: 6px; }
  .pwd-badge { font-size: 9px; padding: 1px 6px; border-radius: 4px; font-weight: 600; }
  .pwd-badge.locked { background: rgba(229,168,83,0.15); color: #e5a853; border: 1px solid rgba(229,168,83,0.3); }
  .pwd-badge.open { background: rgba(88,166,255,0.15); color: #58a6ff; border: 1px solid rgba(88,166,255,0.3); }
  .pwd-action { font-size: 9px; padding: 1px 5px; border-radius: 4px; font-weight: 600; background: transparent; border: 1px dashed rgba(255,255,255,0.25); color: #8b949e; cursor: pointer; transition: all 0.15s; }
  .pwd-action:hover { color: #e5a853; border-color: rgba(229,168,83,0.5); }
  .status { font-size: 10px; color: #3fb950; display: flex; align-items: center; gap: 5px; }
  .status.offline { color: #8b949e; }
  .status.offline .dot { background: #8b949e; }
  .dot { width: 6px; height: 6px; background: #3fb950; border-radius: 50%; }

  .char-box { background: rgba(0,0,0,0.2); border-radius: 12px; padding: 12px; border: 1px solid rgba(255,255,255,0.05); }
  .char-header { display: flex; flex-direction: column; margin-bottom: 8px; }
  .char-title-row { display: flex; justify-content: space-between; align-items: center; }
  .char-name { font-weight: 800; color: #e5a853; font-size: 14px; }
  .char-actions-right { display: flex; gap: 4px; align-items: center; }
  .btn-state { background: transparent; border: 1px solid transparent; border-radius: 4px; font-size: 10px; cursor: pointer; opacity: 0.4; transition: all 0.2s; padding: 2px; }
  .btn-state:hover { opacity: 0.8; }
  .btn-state.active-state { opacity: 1; background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.2); }
  .btn-edit { background: transparent; border: none; font-size: 12px; cursor: pointer; opacity: 0.5; transition: opacity 0.2s; margin-left: 4px; }
  .btn-edit:hover { opacity: 1; }
  .char-desc { font-size: 11px; color: #8b949e; margin-top: 2px; }
  .char-path { font-size: 9px; color: #484f58; font-family: monospace; }
  .hp-row { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .hp-bar-bg { flex: 1; height: 6px; background: #21262d; border-radius: 3px; overflow: hidden; }
  .hp-fill { height: 100%; background: #f85149; transition: width 0.3s; }
  .hp-txt { font-size: 11px; font-family: monospace; color: #8b949e; }
  .quick-stats-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; gap: 6px; }
  .avantage-badge { display: flex; align-items: center; gap: 4px; background: rgba(229,168,83,0.15); border: 1px solid rgba(229,168,83,0.3); border-radius: 4px; padding: 2px 4px; font-size: 10px; color: #e5a853; font-weight: bold; }
  .avantage-badge button { background: transparent; border: none; color: #e5a853; cursor: pointer; padding: 0 4px; font-weight: bold; }
  .avantage-badge button:hover { background: rgba(229,168,83,0.3); border-radius: 2px; }
  .destiny-badge { font-size: 9px; color: #d2a8ff; background: rgba(210,168,255,0.1); padding: 2px 6px; border-radius: 4px; border: 1px solid rgba(210,168,255,0.2); }
  .xp-txt { font-size: 10px; color: #58a6ff; font-weight: bold; background: rgba(88, 166, 255, 0.1); padding: 2px 6px; border-radius: 4px; }
  .warn-row { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }
  .warn-tag { font-size: 9px; padding: 2px 6px; border-radius: 4px; font-weight: 600; }
  .corr-tag { background: rgba(163,113,247,0.15); color: #a371f7; border: 1px solid rgba(163,113,247,0.3); }
  .crit-tag { background: rgba(248,81,73,0.15); color: #f85149; border: 1px solid rgba(248,81,73,0.3); }
  .cond-row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .cond-tag { font-size: 9px; padding: 2px 6px; background: #2b2118; color: #e5a853; border-radius: 4px; text-transform: uppercase; display: flex; align-items: center; gap: 4px; }
  .cond-tag button { background: transparent; border: none; color: #f85149; cursor: pointer; font-size: 10px; padding: 0 2px; }
  .cond-selector { display: flex; gap: 4px; margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.05); }
  .btn-cond-add { background: #0d1117; border: 1px solid #30363d; border-radius: 6px; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; font-size: 14px; }
  .btn-cond-add:hover { border-color: #e5a853; transform: scale(1.1); }
  .btn-cond-add.active { background: rgba(229,168,83,0.15); border-color: #e5a853; }
  
  .forced-roll-row { display: flex; gap: 4px; margin-top: 8px; align-items: center; }
  .fr-select { background: #010409; border: 1px solid #30363d; color: white; border-radius: 4px; font-size: 10px; padding: 2px 4px; }
  .fr-mod { background: #010409; border: 1px solid #30363d; color: white; border-radius: 4px; font-size: 10px; padding: 2px 4px; width: 40px; text-align: center; }
  .btn-fr { background: rgba(59,130,246,0.2); border: 1px solid rgba(59,130,246,0.4); color: #60a5fa; border-radius: 4px; cursor: pointer; font-size: 12px; padding: 2px 6px; transition: background 0.2s; }
  .btn-fr:hover { background: rgba(59,130,246,0.4); }
  
  .edit-form { display: flex; flex-direction: column; gap: 8px; }
  .edit-input { background: #010409; border: 1px solid #30363d; border-radius: 6px; padding: 6px; color: white; font-size: 12px; }
  .edit-account-header { display: flex; flex-direction: column; gap: 6px; background: rgba(255,255,255,0.03); padding: 8px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.07); margin-bottom: 4px; }
  .edit-field-group { display: flex; flex-direction: column; gap: 2px; }
  .edit-textarea { background: #010409; border: 1px solid #30363d; border-radius: 6px; padding: 6px; color: white; font-size: 12px; resize: vertical; min-height: 40px; font-family: monospace; }
  .edit-row { display: flex; align-items: center; gap: 6px; font-size: 10px; color: #8b949e; }
  .edit-num { background: #010409; border: 1px solid #30363d; border-radius: 6px; padding: 4px; color: white; font-size: 11px; width: 40px; text-align: center; }
  .edit-actions { display: flex; gap: 6px; margin-top: 4px; }
  .btn-save { flex: 1; background: #238636; color: white; border: none; padding: 6px; border-radius: 6px; font-weight: bold; cursor: pointer; }
  .btn-delete-acc { background: rgba(248,81,73,0.15); color: #f85149; border: 1px solid rgba(248,81,73,0.3); padding: 6px 12px; border-radius: 6px; font-weight: bold; cursor: pointer; transition: background 0.2s; }
  .btn-delete-acc:hover { background: rgba(248,81,73,0.35); }
  .btn-cancel { flex: 1; background: #30363d; color: white; border: none; padding: 6px; border-radius: 6px; font-weight: bold; cursor: pointer; }
  .empty-party { grid-column: 1 / -1; padding: 40px; text-align: center; color: #8b949e; }
  .empty-party .empty-hint { font-size: 12px; margin-top: 6px; color: #484f58; }

  /* Library View */
  .library-view { display: grid; grid-template-columns: 280px 1fr; height: 100%; }
  .lib-sidebar { border-right: 1px solid #30363d; display: flex; flex-direction: column; background: #010409; }
  .lib-search { margin: 16px; background: #0d1117; border: 1px solid #30363d; border-radius: 8px; padding: 8px 12px; color: white; outline: none; }
  .lib-list { flex: 1; overflow-y: auto; padding: 8px; }
  .lib-item { width: 100%; text-align: left; background: transparent; border: none; padding: 10px; border-radius: 8px; color: #8b949e; cursor: pointer; display: flex; gap: 10px; }
  .lib-item:hover { background: #161b22; color: white; }
  .lib-item.selected { background: rgba(229,168,83,0.1); color: #e5a853; }
  .lib-details { padding: 40px; }
  .details-card h2 { font-size: 24px; margin-bottom: 24px; color: white; }
  .details-stats { display: flex; gap: 24px; margin-bottom: 32px; }
  .detail-stat { display: flex; flex-direction: column; }
  .detail-stat .detail-label { font-size: 10px; color: #8b949e; text-transform: uppercase; }
  .detail-stat span { font-size: 16px; font-weight: 700; color: white; }
  .btn-assign { width: 100%; text-align: left; padding: 12px; background: #161b22; border: 1px solid #30363d; border-radius: 10px; color: white; cursor: pointer; margin-bottom: 8px; }
  .btn-assign:hover { border-color: #e5a853; }

  /* Inventory View */
  .inventory-view { padding: 32px; height: 100%; overflow-y: auto; }
  .inv-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
  .inv-header h2 { font-size: 20px; color: white; }
  .btn-add { background: #238636; color: white; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; }
  .inv-table { width: 100%; border-collapse: collapse; }
  .inv-table th { text-align: left; font-size: 11px; text-transform: uppercase; color: #8b949e; padding: 12px; border-bottom: 1px solid #30363d; }
  .inv-table td { padding: 8px; border-bottom: 1px solid #0d1117; }
  .inv-table input { background: transparent; border: 1px solid transparent; color: white; padding: 4px 8px; width: 100%; border-radius: 4px; }
  .inv-table input:focus { border-color: #30363d; background: #161b22; }
  .btn-del { background: transparent; border: none; color: #f85149; cursor: pointer; font-size: 16px; }

  /* Notes View */
  .notes-view { padding: 32px; display: flex; flex-direction: column; gap: 32px; height: 100%; }
  .notes-editor { display: flex; flex-direction: column; gap: 12px; }
  .notes-editor h2 { font-size: 20px; color: white; }
  .notes-editor textarea { height: 200px; background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 16px; color: white; font-family: inherit; resize: none; font-size: 15px; }
  .btn-push { background: #e5a853; color: black; border: none; padding: 12px; border-radius: 12px; font-weight: 800; cursor: pointer; font-size: 15px; }
  .btn-push:disabled { opacity: 0.5; cursor: not-allowed; }
  .last-note { background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 20px; }
  .last-note .last-note-label { font-size: 11px; color: #8b949e; text-transform: uppercase; display: block; margin-bottom: 8px; }
  .note-content { color: white; white-space: pre-wrap; line-height: 1.5; font-size: 14px; }

  /* Modals */
  .add-modal { position: absolute; inset: 0; background: rgba(0,0,0,0.8); display: flex; align-items: center; justify-content: center; z-index: 100; }
  .modal-box { background: #161b22; border: 1px solid #30363d; border-radius: 20px; padding: 24px; width: 360px; display: flex; flex-direction: column; gap: 16px; }
  .modal-box h3 { color: white; margin: 0; }
  .modal-box input, .modal-box textarea { background: #0d1117; border: 1px solid #30363d; border-radius: 8px; padding: 10px; color: white; }
  .modal-btns { display: flex; gap: 10px; }
  .modal-btns button { flex: 1; padding: 10px; border-radius: 8px; border: none; cursor: pointer; font-weight: 700; }
  .btn-cancel { background: #30363d; color: white; }
  .btn-ok { background: #e5a853; color: black; }

  /* AI View */
  .ai-view { padding: 32px; display: flex; flex-direction: column; height: 100%; gap: 16px; }
  .ai-controls { display: flex; flex-direction: column; gap: 8px; }
  .ai-toggles { display: flex; gap: 12px; align-items: center; }
  .toggle-btn { background: #161b22; border: 1px solid #30363d; padding: 6px 12px; border-radius: 8px; font-size: 11px; color: #8b949e; cursor: pointer; display: flex; align-items: center; gap: 6px; }
  .toggle-btn.active { border-color: #e5a853; color: #e5a853; background: rgba(229,168,83,0.1); }
  .toggle-btn input { display: none; }
  .btn-stop-audio { margin-left: auto; background: transparent; border: 1px solid #f85149; color: #f85149; font-size: 10px; padding: 4px 10px; border-radius: 6px; cursor: pointer; }
  
  .ai-chat-window { flex: 1; background: #010409; border: 1px solid #30363d; border-radius: 12px; padding: 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }
  .ai-bubble { max-width: 80%; padding: 12px 16px; border-radius: 14px; position: relative; }
  .ai-bubble.user { align-self: flex-end; background: #238636; color: white; border-bottom-right-radius: 2px; }
  .ai-bubble.assistant { align-self: flex-start; background: #161b22; color: #e5a853; border: 1px solid #e5a853; border-bottom-left-radius: 2px; }
  .bubble-role { font-size: 9px; text-transform: uppercase; opacity: 0.7; margin-bottom: 4px; display: block; }
  .bubble-content { font-size: 14px; line-height: 1.5; white-space: pre-wrap; }
  
  .ai-input-row { display: flex; gap: 12px; padding-top: 8px; }
  .ai-input-row input { flex: 1; background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 12px 16px; color: white; font-size: 14px; outline: none; }
  .ai-input-row input:focus { border-color: #e5a853; }
  .btn-ask { background: #e5a853; color: black; border: none; width: 44px; height: 44px; border-radius: 12px; font-size: 20px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
  .btn-ask:disabled { opacity: 0.5; }
  
  .typing-dots span { animation: typing 1s infinite; margin: 0 2px; }
  .typing-dots span:nth-child(2) { animation-delay: 0.2s; }
  .typing-dots span:nth-child(3) { animation-delay: 0.4s; }
  @keyframes typing { 0% { opacity: 0.2; } 50% { opacity: 1; } 100% { opacity: 0.2; } }
</style>
