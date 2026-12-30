<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { ttsReader } from '$lib/stores/ttsReader.svelte';
  import { NEURAL_VOICES, type NeuralVoice } from '$lib/services/edgeTts';
  import {
    parseMultiVoiceSegments,
    VOICE_PROFILES,
    inferSpeakerVoice,
    type NarrationSegment
  } from '$lib/services/dialogueParser';
  import { narrationStudioStore } from '$lib/stores/narrationStudio.svelte';
  import { voiceProfilesStore, type CustomVoiceProfile } from '$lib/stores/voiceProfiles.svelte';
  import { askOllama, broadcastToPlayers, checkEdgeTtsStatus, installEdgeTtsAuto, type EdgeTtsStatus } from '$lib/api';
  import { getAiModel } from '$lib/stores/settings.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  import { vttStore } from '$lib/stores/vtt.svelte';

  // ── Statut des Voix Neuronales IA ──
  let ttsStatus = $state<EdgeTtsStatus | null>(null);
  let isInstallingTts = $state<boolean>(false);

  async function refreshTtsStatus() {
    try {
      ttsStatus = await checkEdgeTtsStatus();
    } catch (e) {
      console.warn('Check tts status error:', e);
    }
  }

  async function handleInstallTts() {
    isInstallingTts = true;
    try {
      const msg = await installEdgeTtsAuto();
      notifStore.add('🎉', 'Voix IA Prêtes', msg, 'success', 4500);
      await refreshTtsStatus();
      ttsReader.buildVoiceList();
    } catch (err: any) {
      notifStore.add('❌', 'Installation Voix', err?.message || String(err), 'danger', 6000);
    } finally {
      isInstallingTts = false;
    }
  }

  // ── Onglets & États ──
  type StudioTab = 'staged' | 'raw_text' | 'voice_manager';
  let activeTab = $state<StudioTab>('staged');

  let rawSourceText = $state<string>('');
  let segments = $state<NarrationSegment[]>([]);
  let isGeneratingAi = $state<boolean>(false);
  let aiPromptInput = $state<string>('');
  let playbackRate = $state<number>(1.0);

  // ── Gestionnaire de Voix & Casting ──
  let editingProfile = $state<CustomVoiceProfile | null>(null);
  let isCreatingVoice = $state<boolean>(false);
  let formName = $state<string>('');
  let formEmoji = $state<string>('🧙‍♂️');
  let formBaseVoiceId = $state<string>('fr-FR-HenriNeural');
  let formPitch = $state<number>(1.0);
  let formRate = $state<number>(1.0);
  let formDescription = $state<string>('');
  let formKeywords = $state<string>('');
  let formTestSample = $state<string>('Par les neuf enfers, qui ose franchir les portes de mon domaine ?');

  const EMOJI_SUGGESTIONS = ['🧙‍♂️', '🧝‍♀️', '👑', '⚔️', '🛡️', '🍺', '💀', '✨', '🌿', '📜', '🏹', '🎭', '🧟', '👹', '🐲', '🦇', '🦹', '🧙‍♀️', '🧛', '🤖'];

  // Exemples de scènes immersives prêtes à jouer
  const PRESET_SCENES = [
    {
      title: '🏰 La Crypte Ancestrale',
      text: `Narrateur : Le froid de la pierre vous mord les os tandis que le vent s'engouffre dans la nef funéraire.
Gardien : « Qui ose troubler le repos des Ducs de Carstein ? Reculez, ou votre sang abreuvera ces dalles ! »
Narrateur : Des runes spectrales s'allument alors sur son armure rouillée d'un éclat bleuté menaçant.
Magicienne : « Attendez ! Nous ne cherchons que l'anneau scellé du grand mage Aldred ! »
Gardien : « Nul vivant ne franchira ce seuil sans payer le tribut des âmes ! »`
    },
    {
      title: '🍺 La Taverne du Sanglier',
      text: `Narrateur : Une odeur de suif et de bière houblonnée emplit la salle comble de l'auberge.
Tavernier : « Approchez donc voyageurs ! Prenez une pinte et mettez-vous au chaud près de la cheminée. »
Aventurier : « Nous cherchons un guide pour traverser les marais interdits avant la nuit tombée. »
Tavernier : « Les marais ? Vous êtes fous ! La bête à cornes en a déjà dévoré trois cette semaine ! »
Barde : « Ah, mais les légendes racontent aussi qu'un trésor d'or pur gît sous les nénuphars géants... »`
    },
    {
      title: '🔮 L\'Oracle de la Tour',
      text: `Narrateur : Au sommet de la tour de verre, les constellations semblent tourner à portée de main.
Oracle : « Je vous attendais, enfants du destin. Les étoiles ont murmuré votre venue dans mes songes. »
Guerrier : « Assez d'énigmes, oracle. Dis-nous où se cache l'armée des orcs des collines ! »
Oracle : « Ce n'est pas le fer des orcs que vous devez craindre... mais le traître qui marche à vos côtés. »`
    }
  ];

  onMount(() => {
    refreshTtsStatus();
    // Si un texte initial a été passé via le store
    if (narrationStudioStore.initialText) {
      rawSourceText = narrationStudioStore.initialText;
    } else {
      rawSourceText = PRESET_SCENES[0].text;
    }
    parseAndLoadSegments();
  });

  onDestroy(() => {
    // Ne pas couper la voix automatiquement si l'utilisateur ferme la fenêtre pour écouter en jouant sur la carte
  });

  function parseAndLoadSegments() {
    if (!rawSourceText.trim()) {
      segments = [];
      return;
    }
    segments = parseMultiVoiceSegments(rawSourceText);
  }

  function loadPreset(presetText: string) {
    ttsReader.stop();
    rawSourceText = presetText;
    parseAndLoadSegments();
    notifStore.add('📜', 'Scène Chargée', 'Scénario prêt pour la narration vocale !', 'info', 2000);
  }

  // ── Génération de Scène Narrative par l'IA Locale (Ollama) ──
  async function generateSceneWithAi() {
    const promptTheme = aiPromptInput.trim() || 'Une dispute animée dans une auberge entre un garde et un voleur';
    isGeneratingAi = true;

    try {
      const fullPrompt = `Tu es un scénariste expert de jeu de rôle dark fantasy.
Rédige une scène narrative courte, immersive et percutante (10 à 15 lignes maximum) sur le thème suivant :
« ${promptTheme} »

RÈGLES IMPORTANTES POUR LE MULTI-VOIX :
1. Alterne entre les interventions du Narrateur et les dialogues des PNJ.
2. Chaque réplique doit OBLIGATOIREMENT commencer par le nom du personnage suivi de deux points, par exemple :
Narrateur : Description de la pièce...
Garde : « Vos papiers ou vous finissez aux fers ! »
Voleur : « Doucement l'ami, je ne faisais que chercher mon briquet. »
3. Sois expressif, théâtral et soigné dans le style en français.
Écris UNIQUEMENT la scène (pas d'intro ni de conclusion).`;

      const model = getAiModel() || '';
      const reply = await askOllama(fullPrompt, model, 'Tu es un scénariste de jeu de rôle d\'élite.');

      if (reply && reply.trim().length > 0) {
        ttsReader.stop();
        rawSourceText = reply.trim();
        parseAndLoadSegments();
        activeTab = 'staged';
        notifStore.add('✨', 'Scène IA Générée', 'Les voix des personnages ont été détectées avec succès !', 'success', 3500);
      }
    } catch (err: any) {
      alert('Erreur lors de la génération IA : ' + (err?.message || err));
    } finally {
      isGeneratingAi = false;
    }
  }

  // ── Contrôles de Lecture Audio ──
  function handlePlayAll() {
    if (ttsReader.isPlaying) {
      if (ttsReader.isPaused) {
        ttsReader.resume();
      } else {
        ttsReader.pause();
      }
    } else {
      if (segments.length === 0) parseAndLoadSegments();
      ttsReader.speakSegments(segments);
    }
  }

  function handleStop() {
    ttsReader.stop();
  }

  function handlePlaySingle(seg: NarrationSegment) {
    ttsReader.speakSingleSegment(seg);
  }

  function handleRateChange(newRate: number) {
    playbackRate = newRate;
    ttsReader.setRate(newRate);
  }

  function updateSegmentVoice(segIndex: number, newVoiceId: string) {
    const profile = voiceProfilesStore.getVoice(newVoiceId);
    if (profile && segments[segIndex]) {
      segments[segIndex].voiceId = profile.id;
      segments[segIndex].voiceEmoji = profile.emoji;
      segments[segIndex].rate = profile.rate;
      segments[segIndex].pitch = profile.pitch;
    } else {
      const voiceObj = NEURAL_VOICES.find(v => v.id === newVoiceId);
      if (voiceObj && segments[segIndex]) {
        segments[segIndex].voiceId = newVoiceId;
        const emojiMatch = voiceObj.name.match(/^(\p{Emoji})/u);
        if (emojiMatch) segments[segIndex].voiceEmoji = emojiMatch[1];
      }
    }
  }

  function openCreateVoice() {
    editingProfile = null;
    isCreatingVoice = true;
    formName = '';
    formEmoji = '👹';
    formBaseVoiceId = 'fr-CA-ThierryNeural';
    formPitch = 0.8;
    formRate = 0.95;
    formDescription = 'Voix personnalisée pour PNJ / Créature';
    formKeywords = '';
    formTestSample = 'Par les dieux du Grimoire, tremblez pauvres mortels !';
  }

  function openEditVoice(profile: CustomVoiceProfile) {
    isCreatingVoice = false;
    editingProfile = profile;
    formName = profile.name;
    formEmoji = profile.emoji;
    formBaseVoiceId = profile.baseVoiceId;
    formPitch = profile.pitch;
    formRate = profile.rate;
    formDescription = profile.description;
    formKeywords = profile.keywords.join(', ');
    formTestSample = `Bonjour, je suis ${profile.name}. Que puis-je faire pour vous ?`;
  }

  function cancelVoiceEdit() {
    editingProfile = null;
    isCreatingVoice = false;
    voiceProfilesStore.stopTest();
  }

  function saveVoiceProfile() {
    const trimmedName = formName.trim();
    if (!trimmedName) {
      alert('Veuillez entrer un nom pour ce personnage vocal.');
      return;
    }

    const keywordsArray = formKeywords
      .split(',')
      .map(k => k.trim())
      .filter(k => k.length > 0);

    if (isCreatingVoice) {
      voiceProfilesStore.addVoice({
        name: trimmedName,
        emoji: formEmoji || '🎭',
        baseVoiceId: formBaseVoiceId,
        rate: formRate,
        pitch: formPitch,
        description: formDescription.trim() || 'Personnage vocal personnalisé',
        keywords: keywordsArray
      });
      notifStore.add('✨', 'Voix Créée', `Le personnage vocal "${trimmedName}" est prêt !`, 'success', 2500);
    } else if (editingProfile) {
      voiceProfilesStore.updateVoice(editingProfile.id, {
        name: trimmedName,
        emoji: formEmoji || '🎭',
        baseVoiceId: formBaseVoiceId,
        rate: formRate,
        pitch: formPitch,
        description: formDescription.trim(),
        keywords: keywordsArray
      });
      notifStore.add('✏️', 'Voix Modifiée', `Profil "${trimmedName}" mis à jour avec succès.`, 'info', 2500);
    }

    editingProfile = null;
    isCreatingVoice = false;
    voiceProfilesStore.stopTest();
    ttsReader.buildVoiceList();
  }

  function deleteVoiceProfile(id: string) {
    const profile = voiceProfilesStore.getVoice(id);
    if (!profile) return;
    if (confirm(`Supprimer définitivement la voix "${profile.name}" ?`)) {
      voiceProfilesStore.deleteVoice(id);
      notifStore.add('🗑️', 'Voix Supprimée', `La voix "${profile.name}" a été retirée.`, 'info', 2000);
      ttsReader.buildVoiceList();
    }
  }

  function resetAllVoices() {
    if (confirm('Rétablir les 13 profils et voix par défaut ? Vos voix personnalisées seront réinitialisées.')) {
      voiceProfilesStore.resetToDefaults();
      notifStore.add('🔄', 'Voix Réinitialisées', 'Casting d\'origine rétabli.', 'info', 2000);
      ttsReader.buildVoiceList();
    }
  }

  function testFormVoice() {
    const tempProfile: CustomVoiceProfile = {
      id: 'temp_test',
      name: formName || 'Test',
      emoji: formEmoji || '🔊',
      baseVoiceId: formBaseVoiceId,
      rate: formRate,
      pitch: formPitch,
      description: '',
      keywords: []
    };
    voiceProfilesStore.testVoice(tempProfile, formTestSample);
  }

  function addEmptySegment() {
    const newSeg: NarrationSegment = {
      id: `seg_${Date.now()}`,
      text: 'Nouvelle réplique...',
      isDialogue: true,
      speakerName: 'Nouveau PNJ',
      voiceId: 'fr-FR-RemyMultilingualNeural',
      voiceEmoji: '⚔️'
    };
    segments = [...segments, newSeg];
  }

  function removeSegment(index: number) {
    segments = segments.filter((_, i) => i !== index);
  }

  async function broadcastNarrationToPlayers() {
    const textToSend = segments.map(s => `${s.speakerName} : ${s.text}`).join('\n\n');
    try {
      await broadcastToPlayers('chat', {
        from: '🎙️ Narration MJ',
        message: textToSend
      });
      notifStore.add('📱', 'Diffusé aux Joueurs', 'Le texte de la scène a été envoyé sur les smartphones !', 'success', 3000);
    } catch (e) {
      console.warn('Erreur diffusion mobile:', e);
    }
  }

  function copyFormattedText() {
    const formatted = segments.map(s => `${s.speakerName} : ${s.text}`).join('\n\n');
    navigator.clipboard.writeText(formatted);
    notifStore.add('📋', 'Copié dans le presse-papier', 'Vous pouvez le coller dans vos notes de scénario !', 'info', 2000);
  }
</script>

<div class="ns-overlay" onclick={(e) => { if (e.target === e.currentTarget) narrationStudioStore.close(); }} onkeydown={(e) => { if (e.key === 'Escape') narrationStudioStore.close(); }} role="dialog" aria-modal="true" tabindex="-1">
  <div class="ns-card">
    <!-- En-tête -->
    <div class="ns-header">
      <div class="ns-header-left">
        <span class="ns-icon">🎙️</span>
        <div>
          <div class="ns-title-row">
            <h2 class="ns-title">Studio de Narration & Voix IA</h2>
            <span class="ns-badge neural">Azure Neural HD</span>
            <span class="ns-badge auto-ducking">Auto-Ducking Ambiance</span>
          </div>
          <p class="ns-subtitle">Lecture théâtrale multi-acteurs en temps réel · Découpage automatique Narrateur & PNJ</p>
        </div>
      </div>
      <div class="ns-header-actions">
        <button class="ns-btn-close" onclick={() => narrationStudioStore.close()} title="Fermer (Échap)">✕</button>
      </div>
    </div>

    <!-- Bannière Statut / Installation Automatique des Voix Neuronales -->
    {#if ttsStatus && !ttsStatus.ready}
      <div class="ns-tts-banner warning">
        <div class="ns-tts-banner-info">
          <span class="ns-tts-banner-icon">⚡</span>
          <div>
            <div class="ns-tts-banner-title">Voix Neuronales IA non installées sur ce PC</div>
            <div class="ns-tts-banner-desc">
              Débloquez instantanément les 13 voix françaises HD (Vivienne, Remy, Henri, etc.) et le multi-casting automatique pour vos narrations.
            </div>
          </div>
        </div>
        <button
          type="button"
          class="ns-btn-install-tts"
          onclick={handleInstallTts}
          disabled={isInstallingTts}
        >
          {#if isInstallingTts}
            ⏳ Installation en cours...
          {:else}
            ⚡ Installer Automatiquement les Voix (Gratuit)
          {/if}
        </button>
      </div>
    {:else if ttsStatus && ttsStatus.ready}
      <div class="ns-tts-banner success">
        <div class="ns-tts-banner-info">
          <span class="ns-tts-banner-icon">🟢</span>
          <div>
            <span class="ns-tts-ready-label">Voix Neuronales IA Opérationnelles</span>
            <span class="ns-tts-ready-detail">({ttsStatus.edge_tts_version || 'edge-tts'} · 13 voix HD disponibles)</span>
          </div>
        </div>
      </div>
    {/if}

    <!-- Barre d'outils Presets & IA -->
    <div class="ns-ai-bar">
      <div class="ns-presets-row">
        <span class="ns-label-dim">Scènes Rapides :</span>
        {#each PRESET_SCENES as preset}
          <button type="button" class="ns-preset-btn" onclick={() => loadPreset(preset.text)}>
            {preset.title}
          </button>
        {/each}
      </div>

      <div class="ns-generator-row">
        <div class="ns-ai-input-wrap">
          <span class="ns-ai-spark">🪄</span>
          <input
            type="text"
            class="ns-ai-input"
            placeholder="Ex : Un prêtre maudit met en garde les PJ dans les égouts..."
            bind:value={aiPromptInput}
            onkeydown={(e) => { if (e.key === 'Enter') generateSceneWithAi(); }}
            disabled={isGeneratingAi}
          />
        </div>
        <button
          type="button"
          class="ns-btn-ai-gen"
          onclick={generateSceneWithAi}
          disabled={isGeneratingAi}
        >
          {#if isGeneratingAi}
            ⏳ Écriture IA en cours…
          {:else}
            ✨ Générer la Scène (IA)
          {/if}
        </button>
      </div>
    </div>

    <!-- Navigation Onglets -->
    <div class="ns-tabs">
      <button
        type="button"
        class="ns-tab-btn"
        class:active={activeTab === 'staged'}
        onclick={() => { parseAndLoadSegments(); activeTab = 'staged'; }}
      >
        🎭 Régie des Voix & Acteurs ({segments.length})
      </button>
      <button
        type="button"
        class="ns-tab-btn"
        class:active={activeTab === 'raw_text'}
        onclick={() => activeTab = 'raw_text'}
      >
        📝 Texte Brut & Scénario
      </button>
      <button
        type="button"
        class="ns-tab-btn"
        class:active={activeTab === 'voice_manager'}
        onclick={() => activeTab = 'voice_manager'}
      >
        👥 Casting & Voix Personnalisées ({voiceProfilesStore.profiles.length})
      </button>
    </div>

    <!-- Corps Principal -->
    <div class="ns-body">
      {#if activeTab === 'staged'}
        <!-- Vue Régie Multi-Voix -->
        <div class="ns-segments-list">
          {#if segments.length === 0}
            <div class="ns-empty-state">
              <span style="font-size: 36px">📜</span>
              <p>Aucun dialogue ni narration détecté.</p>
              <button class="ns-btn-secondary" onclick={() => loadPreset(PRESET_SCENES[0].text)}>
                Charger un exemple de scène
              </button>
            </div>
          {:else}
            {#each segments as seg, idx (idx)}
              {@const isSpeakingNow = ttsReader.isPlaying && ttsReader.currentSentenceIndex === idx}
              <div
                class="ns-segment-card"
                class:speaking={isSpeakingNow}
                class:is-dialogue={seg.isDialogue}
              >
                <!-- Barre supérieure du segment -->
                <div class="ns-seg-top">
                  <div class="ns-seg-speaker-block">
                    <span class="ns-speaker-emoji">{seg.voiceEmoji || '🧙‍♂️'}</span>
                    <input
                      type="text"
                      class="ns-speaker-name-input"
                      bind:value={seg.speakerName}
                      placeholder="Nom de l'orateur"
                    />
                    <span class="ns-seg-type-pill" class:dlg={seg.isDialogue}>
                      {seg.isDialogue ? 'Dialogue PNJ' : 'Narration'}
                    </span>
                  </div>

                  <div class="ns-seg-voice-select-wrap">
                    <span class="ns-voice-label">Voix IA :</span>
                    <select
                      class="ns-voice-select"
                      value={seg.voiceId}
                      onchange={(e) => updateSegmentVoice(idx, (e.target as HTMLSelectElement).value)}
                    >
                      {#each voiceProfilesStore.profiles as vp}
                        <option value={vp.id}>{vp.emoji} {vp.name}</option>
                      {/each}
                    </select>

                    <button
                      type="button"
                      class="ns-btn-preview-voice"
                      onclick={() => handlePlaySingle(seg)}
                      title="Écouter cette réplique seule"
                    >
                      🔊 Test
                    </button>
                    <button
                      type="button"
                      class="ns-btn-del-seg"
                      onclick={() => removeSegment(idx)}
                      title="Supprimer cette réplique"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <!-- Texte de la réplique -->
                <textarea
                  class="ns-seg-textarea"
                  bind:value={seg.text}
                  rows={Math.max(2, Math.ceil(seg.text.length / 80))}
                  placeholder="Texte de la réplique ou narration..."
                ></textarea>
              </div>
            {/each}

            <div style="display:flex; justify-content:center; padding: 12px 0;">
              <button type="button" class="ns-btn-add-line" onclick={addEmptySegment}>
                ➕ Ajouter une réplique / narration
              </button>
            </div>
          {/if}
        </div>
      {:else if activeTab === 'raw_text'}
        <!-- Vue Texte Brut / Éditeur -->
        <div class="ns-raw-editor-wrap">
          <p class="ns-hint-box">
            💡 <strong>Astuce :</strong> Écrivez votre texte librement. Pour assigner des voix automatiquement, écrivez <code>Nom : « Réplique »</code> ou utilisez des guillemets français <code>« »</code> ou anglais <code>" "</code>.
          </p>
          <textarea
            class="ns-raw-textarea"
            bind:value={rawSourceText}
            placeholder="Tapez ou collez votre scénario ici..."
          ></textarea>
          <div class="ns-raw-actions">
            <button
              type="button"
              class="ns-btn-primary"
              onclick={() => { parseAndLoadSegments(); activeTab = 'staged'; }}
            >
              ✨ Analyser & Répartir les Voix Multi-Acteurs
            </button>
          </div>
        </div>
      {:else if activeTab === 'voice_manager'}
        <!-- Vue Gestionnaire de Casting & Voix Personnalisées -->
        <div class="ns-voice-manager-wrap">
          <div class="ns-vm-header">
            <div>
              <h3 class="ns-vm-title">👥 Casting de la Campagne &amp; Voix Personnalisées</h3>
              <p class="ns-vm-desc">
                Créez, modifiez et modulez la hauteur (grave/aigu) et le tempo pour donner vie à vos PNJ et monstres.
              </p>
            </div>
            <div class="ns-vm-header-actions">
              <button type="button" class="ns-btn-add-line" onclick={openCreateVoice}>
                ➕ Nouveau Personnage Vocal
              </button>
              <button type="button" class="ns-btn-secondary" onclick={resetAllVoices} title="Restaurer les voix par défaut">
                🔄 Rétablir Par Défaut
              </button>
            </div>
          </div>

          {#if isCreatingVoice || editingProfile}
            <!-- Formulaire d'édition / création -->
            <div class="ns-vm-form-card">
              <div class="ns-vm-form-title">
                {isCreatingVoice ? '✨ Nouveau Personnage Vocal' : `✏️ Modifier "${editingProfile?.name}"`}
              </div>

              <div class="ns-vm-form-grid">
                <!-- Nom & Avatar -->
                <div class="ns-vm-field">
                  <label class="ns-vm-label" for="vm-input-name">Nom du Personnage / Rôle :</label>
                  <input
                    id="vm-input-name"
                    type="text"
                    class="ns-vm-input"
                    bind:value={formName}
                    placeholder="Ex: Grommash l'Orc Noir, Reine Lyanna..."
                  />
                </div>

                <div class="ns-vm-field">
                  <label class="ns-vm-label" for="vm-emoji-input">Emoji / Icône :</label>
                  <div class="ns-emoji-picker-row">
                    <input id="vm-emoji-input" type="text" class="ns-vm-emoji-input" bind:value={formEmoji} maxlength="4" />
                    <div class="ns-emoji-suggestions">
                      {#each EMOJI_SUGGESTIONS as em}
                        <button type="button" class="ns-emoji-pick-btn" class:selected={formEmoji === em} onclick={() => formEmoji = em}>
                          {em}
                        </button>
                      {/each}
                    </div>
                  </div>
                </div>

                <!-- Voix Neuronale de Base -->
                <div class="ns-vm-field">
                  <label class="ns-vm-label" for="vm-select-voice">Voix Source (Edge-TTS HD) :</label>
                  <select id="vm-select-voice" class="ns-vm-select" bind:value={formBaseVoiceId}>
                    {#each NEURAL_VOICES as nv}
                      <option value={nv.id}>{nv.name} ({nv.gender === 'male' ? 'Homme' : 'Femme'})</option>
                    {/each}
                  </select>
                </div>

                <!-- Modulation Pitch (Hauteur) -->
                <div class="ns-vm-field">
                  <div class="ns-slider-header">
                    <label class="ns-vm-label" for="vm-slider-pitch">Hauteur / Pitch (Grave ↔ Aigu) :</label>
                    <span class="ns-slider-val">
                      {formPitch < 0.95 ? `💀 Grave (${Math.round((formPitch - 1.0) * 100)} Hz)` : formPitch > 1.05 ? `✨ Aigu (+${Math.round((formPitch - 1.0) * 100)} Hz)` : '⚖️ Naturel (0 Hz)'}
                    </span>
                  </div>
                  <input
                    id="vm-slider-pitch"
                    type="range"
                    min="0.5"
                    max="1.5"
                    step="0.05"
                    class="ns-vm-slider"
                    bind:value={formPitch}
                  />
                  <div class="ns-slider-marks">
                    <span>-50Hz (Monstre/Géant)</span>
                    <span>0Hz (Normal)</span>
                    <span>+50Hz (Fée/Lutin)</span>
                  </div>
                </div>

                <!-- Modulation Vitesse / Débit -->
                <div class="ns-vm-field">
                  <div class="ns-slider-header">
                    <label class="ns-vm-label" for="vm-slider-rate">Vitesse de diction :</label>
                    <span class="ns-slider-val">{formRate.toFixed(2)}x</span>
                  </div>
                  <input
                    id="vm-slider-rate"
                    type="range"
                    min="0.6"
                    max="1.4"
                    step="0.05"
                    class="ns-vm-slider"
                    bind:value={formRate}
                  />
                  <div class="ns-slider-marks">
                    <span>0.6x (Lent/Solennel)</span>
                    <span>1.0x (Standard)</span>
                    <span>1.4x (Rapide/Paniqué)</span>
                  </div>
                </div>

                <!-- Description / Rôle -->
                <div class="ns-vm-field">
                  <label class="ns-vm-label" for="vm-input-desc">Rôle / Description :</label>
                  <input
                    id="vm-input-desc"
                    type="text"
                    class="ns-vm-input"
                    bind:value={formDescription}
                    placeholder="Ex: Voix rauque et menaçante pour les nains et guerriers barbares"
                  />
                </div>

                <!-- Mots-clés de détection automatique -->
                <div class="ns-vm-field span-2">
                  <label class="ns-vm-label" for="vm-input-keywords">Mots-clés de détection automatique dans vos notes :</label>
                  <input
                    id="vm-input-keywords"
                    type="text"
                    class="ns-vm-input"
                    bind:value={formKeywords}
                    placeholder="Ex: orc, brute, barbare, grogna, colosse (séparés par des virgules)"
                  />
                  <span class="ns-field-help">Si ces mots apparaissent dans vos récits ou répliques, cette voix sera automatiquement sélectionnée.</span>
                </div>

                <!-- Phrase de test -->
                <div class="ns-vm-field span-2">
                  <label class="ns-vm-label" for="vm-input-sample">Phrase de test pour l'écoute :</label>
                  <div class="ns-test-row">
                    <input
                      id="vm-input-sample"
                      type="text"
                      class="ns-vm-input"
                      bind:value={formTestSample}
                    />
                    <button
                      type="button"
                      class="ns-btn-preview-voice"
                      onclick={testFormVoice}
                      disabled={voiceProfilesStore.isTesting}
                    >
                      {voiceProfilesStore.isTesting ? '⏳ Lecture...' : '🔊 Tester cette voix'}
                    </button>
                  </div>
                </div>
              </div>

              <div class="ns-vm-form-actions">
                <button type="button" class="ns-btn-secondary" onclick={cancelVoiceEdit}>Annuler</button>
                <button type="button" class="ns-btn-primary" onclick={saveVoiceProfile}>
                  💾 Enregistrer le Personnage Vocal
                </button>
              </div>
            </div>
          {/if}

          <!-- Grille des Voix Existantes -->
          <div class="ns-vm-grid">
            {#each voiceProfilesStore.profiles as vp (vp.id)}
              {@const isTestingThis = voiceProfilesStore.isTesting && voiceProfilesStore.testingProfileId === vp.id}
              <div class="ns-voice-card" class:testing={isTestingThis}>
                <div class="ns-vc-top">
                  <div class="ns-vc-avatar">{vp.emoji}</div>
                  <div class="ns-vc-info">
                    <div class="ns-vc-name-row">
                      <span class="ns-vc-name">{vp.name}</span>
                      {#if vp.isBuiltin}
                        <span class="ns-badge-builtin">Archétype</span>
                      {:else}
                        <span class="ns-badge-custom">Personnalisé</span>
                      {/if}
                    </div>
                    <span class="ns-vc-desc">{vp.description}</span>
                  </div>
                </div>

                <div class="ns-vc-chips">
                  <span class="ns-vc-chip">
                    🎙️ {NEURAL_VOICES.find(n => n.id === vp.baseVoiceId)?.name.split(' ')[1] || vp.baseVoiceId}
                  </span>
                  <span class="ns-vc-chip" class:accent={vp.pitch !== 1.0}>
                    Pitch: {vp.pitch < 1.0 ? `${Math.round((vp.pitch - 1.0) * 100)}Hz` : vp.pitch > 1.0 ? `+${Math.round((vp.pitch - 1.0) * 100)}Hz` : '0Hz'}
                  </span>
                  <span class="ns-vc-chip" class:accent={vp.rate !== 1.0}>
                    Vitesse: {vp.rate}x
                  </span>
                </div>

                {#if vp.keywords && vp.keywords.length > 0}
                  <div class="ns-vc-keywords">
                    {#each vp.keywords.slice(0, 4) as kw}
                      <span class="ns-kw-tag">#{kw}</span>
                    {/each}
                    {#if vp.keywords.length > 4}
                      <span class="ns-kw-tag">+{vp.keywords.length - 4}</span>
                    {/if}
                  </div>
                {/if}

                <div class="ns-vc-actions">
                  <button
                    type="button"
                    class="ns-vc-btn-test"
                    onclick={() => voiceProfilesStore.testVoice(vp)}
                  >
                    {isTestingThis ? '⏹️ Stop' : '🔊 Tester'}
                  </button>
                  <button
                    type="button"
                    class="ns-vc-btn-edit"
                    onclick={() => openEditVoice(vp)}
                    title="Modifier les caractéristiques de cette voix"
                  >
                    ✏️ Modifier
                  </button>
                  {#if !vp.isBuiltin}
                    <button
                      type="button"
                      class="ns-vc-btn-del"
                      onclick={() => deleteVoiceProfile(vp.id)}
                      title="Supprimer ce personnage vocal"
                    >
                      🗑️
                    </button>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    <!-- Barre de Contrôle Audio Flottante (Sticky Footer) -->
    <div class="ns-footer">
      <div class="ns-footer-status">
        {#if ttsReader.isPlaying}
          <div class="ns-playing-pulse">
            <span class="ns-pulse-dot"></span>
            <span class="ns-now-speaker">
              {ttsReader.currentSpeakerEmoji} {ttsReader.currentSpeakerName}
            </span>
            <span class="ns-progress-count">
              (Réplique {ttsReader.currentSentenceIndex + 1} / {segments.length})
            </span>
          </div>
        {:else}
          <span class="ns-idle-status">⚪ Studio prêt · {segments.length} répliques</span>
        {/if}
      </div>

      <div class="ns-footer-controls">
        <!-- Acoustique DSP & Lieux -->
        <div class="ns-acoustics-picker">
          <span class="ns-label-dim">Lieu :</span>
          <select 
            class="ns-acoustics-select" 
            bind:value={vttStore.acousticsPreset}
            title="Effet acoustique de pièce (DSP en temps réel)"
          >
            <option value="normal">🎙️ Studio Normal</option>
            <option value="cave">🦇 Caverne / Donjon</option>
            <option value="cathedral">⛪ Cathédrale / Grand Temple</option>
            <option value="telepathy">🧠 Télépathie Mentale</option>
            <option value="spectral">👻 Écho Spectral</option>
            <option value="divine">👑 Voix Divine / Chœur Céleste</option>
            <option value="demonic">👹 Voix Démoniaque Abyssale</option>
          </select>
        </div>

        <!-- Vitesse -->
        <div class="ns-rate-picker">
          <span class="ns-label-dim">Vitesse :</span>
          <button
            type="button"
            class="ns-rate-btn"
            class:active={playbackRate === 0.85}
            onclick={() => handleRateChange(0.85)}
          >0.85x</button>
          <button
            type="button"
            class="ns-rate-btn"
            class:active={playbackRate === 1.0}
            onclick={() => handleRateChange(1.0)}
          >1.0x</button>
          <button
            type="button"
            class="ns-rate-btn"
            class:active={playbackRate === 1.15}
            onclick={() => handleRateChange(1.15)}
          >1.15x</button>
        </div>

        <!-- Bouton Principal Lecture -->
        <button
          type="button"
          class="ns-btn-play-master"
          class:playing={ttsReader.isPlaying}
          onclick={handlePlayAll}
        >
          {#if ttsReader.isPlaying}
            {#if ttsReader.isPaused}
              ▶️ Reprendre
            {:else}
              ⏸️ Pause
            {/if}
          {:else}
            ▶️ Lancer la Narration Multi-Voix
          {/if}
        </button>

        {#if ttsReader.isPlaying}
          <button type="button" class="ns-btn-stop" onclick={handleStop} title="Arrêter la lecture">
            ⏹️ Stop
          </button>
        {/if}

        <div class="ns-sep-vertical"></div>

        <!-- Outils secondaires -->
        <button
          type="button"
          class="ns-btn-tool"
          onclick={broadcastNarrationToPlayers}
          title="Envoyer le texte aux smartphones des joueurs (Hub Mobile)"
        >
          📱 Diffuser aux Joueurs
        </button>
        <button
          type="button"
          class="ns-btn-tool"
          onclick={copyFormattedText}
          title="Copier le texte formaté"
        >
          📋 Copier
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  .ns-overlay {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: rgba(0, 0, 0, 0.78);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    animation: nsFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes nsFadeIn {
    from { opacity: 0; transform: scale(0.98); }
    to { opacity: 1; transform: scale(1); }
  }

  .ns-card {
    background: #11141c;
    border: 1px solid rgba(229, 168, 83, 0.35);
    border-radius: 16px;
    width: 100%;
    max-width: 960px;
    height: 88vh;
    max-height: 820px;
    display: flex;
    flex-direction: column;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.7), 0 0 40px rgba(229, 168, 83, 0.08);
    overflow: hidden;
  }

  /* ── Header ── */
  .ns-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    background: linear-gradient(180deg, rgba(229, 168, 83, 0.08) 0%, rgba(17, 20, 28, 0.95) 100%);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  /* ── Bannière Détection / Installation Voix IA ── */
  .ns-tts-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 10px 18px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 13px;
  }
  .ns-tts-banner.warning {
    background: linear-gradient(90deg, rgba(234, 179, 8, 0.15) 0%, rgba(229, 168, 83, 0.08) 100%);
    border-color: rgba(234, 179, 8, 0.35);
  }
  .ns-tts-banner.success {
    background: linear-gradient(90deg, rgba(34, 197, 94, 0.1) 0%, rgba(16, 185, 129, 0.05) 100%);
    border-color: rgba(34, 197, 94, 0.25);
    padding: 6px 18px;
  }
  .ns-tts-banner-info {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .ns-tts-banner-icon {
    font-size: 20px;
    flex-shrink: 0;
  }
  .ns-tts-banner-title {
    font-weight: 700;
    color: #fef08a;
    font-size: 13px;
  }
  .ns-tts-banner-desc {
    color: #cbd5e1;
    font-size: 12px;
    margin-top: 1px;
    line-height: 1.35;
  }
  .ns-tts-ready-label {
    font-weight: 700;
    color: #4ade80;
    margin-right: 6px;
  }
  .ns-tts-ready-detail {
    color: #94a3b8;
    font-size: 12px;
  }
  .ns-btn-install-tts {
    background: linear-gradient(135deg, #e5a853 0%, #d97706 100%);
    color: #000;
    font-weight: 700;
    border: none;
    border-radius: 8px;
    padding: 7px 14px;
    font-size: 12px;
    cursor: pointer;
    flex-shrink: 0;
    box-shadow: 0 2px 10px rgba(229, 168, 83, 0.3);
    transition: all 0.18s ease;
  }
  .ns-btn-install-tts:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 4px 14px rgba(229, 168, 83, 0.45);
    filter: brightness(1.08);
  }
  .ns-btn-install-tts:disabled {
    opacity: 0.65;
    cursor: wait;
  }

  .ns-header-left {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .ns-icon {
    font-size: 32px;
    line-height: 1;
    filter: drop-shadow(0 0 8px rgba(229, 168, 83, 0.5));
  }

  .ns-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .ns-title {
    margin: 0;
    font-size: 19px;
    font-weight: 800;
    color: #e5a853;
    letter-spacing: -0.01em;
  }

  .ns-badge {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 6px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .ns-badge.neural {
    background: rgba(99, 102, 241, 0.2);
    border: 1px solid rgba(99, 102, 241, 0.5);
    color: #a5b4fc;
  }

  .ns-badge.auto-ducking {
    background: rgba(34, 197, 94, 0.15);
    border: 1px solid rgba(34, 197, 94, 0.4);
    color: #86efac;
  }

  .ns-subtitle {
    margin: 3px 0 0 0;
    font-size: 12px;
    color: #94a3b8;
  }

  .ns-btn-close {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    color: #94a3b8;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .ns-btn-close:hover {
    background: rgba(239, 68, 68, 0.2);
    border-color: rgba(239, 68, 68, 0.5);
    color: #ef4444;
  }

  /* ── Barre IA & Presets ── */
  .ns-ai-bar {
    padding: 12px 20px;
    background: rgba(0, 0, 0, 0.25);
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ns-presets-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .ns-label-dim {
    font-size: 11px;
    color: #64748b;
    font-weight: 600;
  }

  .ns-preset-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #cbd5e1;
    font-size: 11px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-preset-btn:hover {
    background: rgba(229, 168, 83, 0.15);
    border-color: rgba(229, 168, 83, 0.4);
    color: #e5a853;
  }

  .ns-generator-row {
    display: flex;
    gap: 8px;
  }

  .ns-ai-input-wrap {
    flex: 1;
    position: relative;
    display: flex;
    align-items: center;
  }

  .ns-ai-spark {
    position: absolute;
    left: 10px;
    font-size: 14px;
    pointer-events: none;
  }

  .ns-ai-input {
    width: 100%;
    padding: 8px 12px 8px 32px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(99, 102, 241, 0.35);
    border-radius: 8px;
    color: #e2e8f0;
    font-size: 12px;
    outline: none;
    transition: border-color 0.2s;
  }

  .ns-ai-input:focus {
    border-color: #818cf8;
    box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
  }

  .ns-btn-ai-gen {
    background: linear-gradient(135deg, rgba(99, 102, 241, 0.35) 0%, rgba(139, 92, 246, 0.35) 100%);
    border: 1px solid rgba(139, 92, 246, 0.5);
    color: #c4b5fd;
    font-size: 12px;
    font-weight: 700;
    padding: 0 16px;
    border-radius: 8px;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.2s;
  }

  .ns-btn-ai-gen:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(99, 102, 241, 0.55) 0%, rgba(139, 92, 246, 0.55) 100%);
    color: #fff;
    transform: translateY(-1px);
  }

  .ns-btn-ai-gen:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  /* ── Onglets ── */
  .ns-tabs {
    display: flex;
    background: rgba(0, 0, 0, 0.3);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding: 0 20px;
    gap: 6px;
  }

  .ns-tab-btn {
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    color: #94a3b8;
    font-size: 13px;
    font-weight: 600;
    padding: 10px 16px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-tab-btn:hover {
    color: #e2e8f0;
  }

  .ns-tab-btn.active {
    color: #e5a853;
    border-bottom-color: #e5a853;
  }

  /* ── Corps défilant ── */
  .ns-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  /* ── Régie Multi-Voix ── */
  .ns-segments-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ns-segment-card {
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.07);
    border-radius: 10px;
    padding: 10px 14px;
    transition: all 0.2s ease;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ns-segment-card.is-dialogue {
    background: rgba(229, 168, 83, 0.03);
    border-left: 3px solid #e5a853;
  }

  .ns-segment-card.speaking {
    background: rgba(229, 168, 83, 0.12);
    border: 1px solid #e5a853;
    box-shadow: 0 0 16px rgba(229, 168, 83, 0.25);
    transform: scale(1.005);
  }

  .ns-seg-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .ns-seg-speaker-block {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 220px;
  }

  .ns-speaker-emoji {
    font-size: 18px;
  }

  .ns-speaker-name-input {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    color: #f1f5f9;
    font-size: 13px;
    font-weight: 700;
    padding: 2px 6px;
    outline: none;
    transition: all 0.15s;
    width: 140px;
  }

  .ns-speaker-name-input:hover, .ns-speaker-name-input:focus {
    background: rgba(0, 0, 0, 0.3);
    border-color: rgba(255, 255, 255, 0.15);
  }

  .ns-seg-type-pill {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(148, 163, 184, 0.12);
    color: #94a3b8;
  }

  .ns-seg-type-pill.dlg {
    background: rgba(229, 168, 83, 0.15);
    color: #e5a853;
  }

  .ns-seg-voice-select-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ns-voice-label {
    font-size: 11px;
    color: #64748b;
  }

  .ns-voice-select {
    background: #0d1017;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 6px;
    color: #e2e8f0;
    font-size: 11px;
    padding: 4px 8px;
    outline: none;
    cursor: pointer;
  }

  .ns-btn-preview-voice {
    background: rgba(99, 102, 241, 0.15);
    border: 1px solid rgba(99, 102, 241, 0.35);
    color: #a5b4fc;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-btn-preview-voice:hover {
    background: rgba(99, 102, 241, 0.3);
    color: #fff;
  }

  .ns-btn-del-seg {
    background: none;
    border: none;
    color: #64748b;
    font-size: 13px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 4px;
    transition: all 0.15s;
  }

  .ns-btn-del-seg:hover {
    color: #ef4444;
    background: rgba(239, 68, 68, 0.12);
  }

  .ns-seg-textarea {
    width: 100%;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.05);
    border-radius: 6px;
    color: #e2e8f0;
    font-size: 13px;
    line-height: 1.5;
    padding: 8px 10px;
    resize: vertical;
    outline: none;
    box-sizing: border-box;
    font-family: inherit;
    transition: border-color 0.15s;
  }

  .ns-seg-textarea:focus {
    border-color: rgba(229, 168, 83, 0.4);
    background: rgba(0, 0, 0, 0.4);
  }

  .ns-btn-add-line {
    background: rgba(255, 255, 255, 0.04);
    border: 1px dashed rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    color: #94a3b8;
    font-size: 12px;
    font-weight: 600;
    padding: 8px 18px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-btn-add-line:hover {
    background: rgba(229, 168, 83, 0.08);
    border-color: #e5a853;
    color: #e5a853;
  }

  /* ── Éditeur Texte Brut ── */
  .ns-raw-editor-wrap {
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
  }

  .ns-hint-box {
    margin: 0;
    padding: 8px 12px;
    background: rgba(229, 168, 83, 0.08);
    border: 1px solid rgba(229, 168, 83, 0.25);
    border-radius: 8px;
    color: #cbd5e1;
    font-size: 12px;
  }

  .ns-hint-box code {
    background: rgba(0, 0, 0, 0.4);
    padding: 2px 5px;
    border-radius: 4px;
    color: #e5a853;
    font-size: 11px;
  }

  .ns-raw-textarea {
    flex: 1;
    min-height: 380px;
    background: #0d1017;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    color: #f1f5f9;
    font-size: 13px;
    line-height: 1.6;
    padding: 12px;
    resize: none;
    outline: none;
    font-family: inherit;
    box-sizing: border-box;
  }

  .ns-raw-actions {
    display: flex;
    justify-content: flex-end;
  }

  .ns-btn-primary {
    background: linear-gradient(135deg, #e5a853 0%, #d48b28 100%);
    border: none;
    border-radius: 8px;
    color: #000;
    font-size: 13px;
    font-weight: 800;
    padding: 10px 20px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-btn-primary:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(229, 168, 83, 0.35);
  }

  /* ── Pied de Page Fixe / Contrôles ── */
  .ns-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 20px;
    background: #0d1017;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    gap: 16px;
    flex-wrap: wrap;
  }

  .ns-footer-status {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 240px;
  }

  .ns-idle-status {
    font-size: 12px;
    color: #64748b;
  }

  .ns-playing-pulse {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(229, 168, 83, 0.12);
    border: 1px solid rgba(229, 168, 83, 0.3);
    padding: 4px 10px;
    border-radius: 20px;
  }

  .ns-pulse-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #e5a853;
    animation: nsBlink 1s infinite alternate ease-in-out;
  }

  @keyframes nsBlink {
    from { opacity: 0.3; transform: scale(0.8); }
    to { opacity: 1; transform: scale(1.2); }
  }

  .ns-now-speaker {
    font-size: 12px;
    font-weight: 700;
    color: #e5a853;
  }

  .ns-progress-count {
    font-size: 11px;
    color: #94a3b8;
  }

  .ns-footer-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ns-rate-picker {
    display: flex;
    align-items: center;
    gap: 4px;
    background: rgba(255, 255, 255, 0.03);
    padding: 3px 6px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.06);
  }

  .ns-rate-btn {
    background: none;
    border: none;
    color: #94a3b8;
    font-size: 11px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 4px;
    cursor: pointer;
  }

  .ns-rate-btn.active {
    background: rgba(229, 168, 83, 0.2);
    color: #e5a853;
  }

  .ns-btn-play-master {
    background: linear-gradient(135deg, #e5a853 0%, #d48b28 100%);
    border: none;
    border-radius: 8px;
    color: #000;
    font-size: 13px;
    font-weight: 800;
    padding: 9px 18px;
    cursor: pointer;
    transition: all 0.15s;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ns-btn-play-master:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 14px rgba(229, 168, 83, 0.4);
  }

  .ns-btn-play-master.playing {
    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
  }

  .ns-btn-stop {
    background: rgba(239, 68, 68, 0.15);
    border: 1px solid rgba(239, 68, 68, 0.4);
    color: #fca5a5;
    font-size: 12px;
    font-weight: 700;
    padding: 9px 12px;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-btn-stop:hover {
    background: rgba(239, 68, 68, 0.3);
    color: #fff;
  }

  .ns-sep-vertical {
    width: 1px;
    height: 24px;
    background: rgba(255, 255, 255, 0.12);
    margin: 0 4px;
  }

  .ns-btn-tool {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #cbd5e1;
    font-size: 12px;
    font-weight: 600;
    padding: 8px 12px;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-btn-tool:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }

  .ns-empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 40px;
    color: #64748b;
    gap: 12px;
  }

  .ns-btn-secondary {
    background: rgba(229, 168, 83, 0.12);
    border: 1px solid rgba(229, 168, 83, 0.35);
    color: #e5a853;
    font-size: 12px;
    font-weight: 700;
    padding: 8px 16px;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-btn-secondary:hover {
    background: rgba(229, 168, 83, 0.22);
    border-color: #e5a853;
  }

  /* ── Styles du Casting & Gestionnaire de Voix ── */
  .ns-voice-manager-wrap {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 4px;
  }

  .ns-vm-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.07);
    border-radius: 12px;
    gap: 16px;
  }

  .ns-vm-title {
    font-size: 16px;
    font-weight: 800;
    color: #f1f5f9;
    margin: 0 0 4px 0;
  }

  .ns-vm-desc {
    font-size: 12px;
    color: #94a3b8;
    margin: 0;
  }

  .ns-vm-header-actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  /* Formulaire */
  .ns-vm-form-card {
    background: #171c28;
    border: 1px solid rgba(229, 168, 83, 0.45);
    border-radius: 12px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    animation: nsFadeIn 0.2s ease;
  }

  .ns-vm-form-title {
    font-size: 15px;
    font-weight: 800;
    color: #e5a853;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding-bottom: 10px;
  }

  .ns-vm-form-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }

  .ns-vm-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ns-vm-field.span-2 {
    grid-column: span 2;
  }

  .ns-vm-label {
    font-size: 12px;
    font-weight: 700;
    color: #cbd5e1;
  }

  .ns-vm-input, .ns-vm-select {
    background: #0f131a;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 8px 12px;
    color: #f8fafc;
    font-size: 13px;
    outline: none;
    transition: border-color 0.15s;
  }

  .ns-vm-input:focus, .ns-vm-select:focus {
    border-color: #e5a853;
  }

  .ns-emoji-picker-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ns-vm-emoji-input {
    width: 44px;
    text-align: center;
    font-size: 20px;
    background: #0f131a;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 4px;
    color: #fff;
    outline: none;
  }

  .ns-emoji-suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ns-emoji-pick-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid transparent;
    border-radius: 6px;
    font-size: 16px;
    padding: 2px 6px;
    cursor: pointer;
    transition: all 0.1s;
  }

  .ns-emoji-pick-btn:hover, .ns-emoji-pick-btn.selected {
    background: rgba(229, 168, 83, 0.2);
    border-color: #e5a853;
    transform: scale(1.1);
  }

  .ns-slider-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .ns-slider-val {
    font-size: 11px;
    font-weight: 800;
    color: #e5a853;
  }

  .ns-vm-slider {
    accent-color: #e5a853;
    cursor: pointer;
    width: 100%;
  }

  .ns-slider-marks {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: #64748b;
  }

  .ns-field-help {
    font-size: 11px;
    color: #64748b;
  }

  .ns-test-row {
    display: flex;
    gap: 10px;
  }

  .ns-test-row .ns-vm-input {
    flex: 1;
  }

  .ns-vm-form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding-top: 10px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  /* Grille des Voix */
  .ns-vm-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 14px;
  }

  .ns-voice-card {
    background: #141822;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .ns-voice-card:hover {
    border-color: rgba(229, 168, 83, 0.4);
    transform: translateY(-2px);
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3);
  }

  .ns-voice-card.testing {
    border-color: #e5a853;
    box-shadow: 0 0 16px rgba(229, 168, 83, 0.25);
    background: rgba(229, 168, 83, 0.04);
  }

  .ns-vc-top {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .ns-vc-avatar {
    font-size: 26px;
    width: 42px;
    height: 42px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.04);
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    flex-shrink: 0;
  }

  .ns-vc-info {
    flex: 1;
    min-width: 0;
  }

  .ns-vc-name-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .ns-vc-name {
    font-size: 13px;
    font-weight: 800;
    color: #f1f5f9;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ns-badge-builtin {
    font-size: 9px;
    font-weight: 700;
    background: rgba(148, 163, 184, 0.15);
    color: #94a3b8;
    padding: 1px 6px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .ns-badge-custom {
    font-size: 9px;
    font-weight: 700;
    background: rgba(229, 168, 83, 0.2);
    color: #e5a853;
    padding: 1px 6px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .ns-vc-desc {
    font-size: 11px;
    color: #64748b;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-top: 2px;
    line-height: 1.3;
  }

  .ns-vc-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ns-vc-chip {
    font-size: 10px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: #cbd5e1;
    padding: 2px 7px;
    border-radius: 6px;
  }

  .ns-vc-chip.accent {
    border-color: rgba(229, 168, 83, 0.35);
    color: #e5a853;
    background: rgba(229, 168, 83, 0.08);
  }

  .ns-vc-keywords {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ns-kw-tag {
    font-size: 9px;
    color: #64748b;
    background: rgba(255, 255, 255, 0.02);
    padding: 1px 5px;
    border-radius: 4px;
  }

  .ns-vc-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: auto;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.05);
  }

  .ns-vc-btn-test {
    background: rgba(229, 168, 83, 0.15);
    border: 1px solid rgba(229, 168, 83, 0.35);
    color: #e5a853;
    font-size: 11px;
    font-weight: 700;
    padding: 5px 12px;
    border-radius: 6px;
    cursor: pointer;
    flex: 1;
    transition: all 0.15s;
  }

  .ns-vc-btn-test:hover {
    background: #e5a853;
    color: #0b0d13;
  }

  .ns-vc-btn-edit {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #cbd5e1;
    font-size: 11px;
    font-weight: 700;
    padding: 5px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-vc-btn-edit:hover {
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
  }

  .ns-vc-btn-del {
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.25);
    color: #f87171;
    font-size: 12px;
    padding: 5px 8px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
  }

  .ns-vc-btn-del:hover {
    background: #ef4444;
    color: #fff;
  }

  .ns-acoustics-picker {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ns-acoustics-select {
    background: rgba(15, 23, 42, 0.8);
    border: 1px solid rgba(245, 158, 11, 0.35);
    color: #f8fafc;
    font-size: 11px;
    font-weight: 600;
    padding: 5px 10px;
    border-radius: 6px;
    outline: none;
    cursor: pointer;
  }

  .ns-acoustics-select:focus {
    border-color: #f59e0b;
    box-shadow: 0 0 8px rgba(245, 158, 11, 0.3);
  }
</style>

