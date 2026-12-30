<script lang="ts">
  import { liveMapStore } from '$lib/vtt/liveMap.svelte';
  import { notifStore } from '$lib/stores/notifications.svelte';
  let { compact = false }: { compact?: boolean } = $props();
  async function toggle() {
    await liveMapStore.toggle();
    if (!liveMapStore.active && liveMapStore.message && liveMapStore.message !== 'Carte en pause') {
      notifStore.add('🗺️', 'Carte en direct', liveMapStore.message, 'info', 5000);
    }
  }
</script>

<button type="button" class="live-map-button" class:live={liveMapStore.active} class:compact
  aria-pressed={liveMapStore.active} disabled={liveMapStore.busy}
  aria-label={liveMapStore.active ? 'Mettre la carte en pause' : 'Activer la carte en direct'}
  title={liveMapStore.active ? 'Carte en direct active — cliquer pour mettre en pause' : (liveMapStore.message || 'Partager automatiquement la carte sécurisée aux joueurs')}
  onclick={toggle}>
  <span aria-hidden="true">{liveMapStore.active ? '⏸' : '▶'}</span>
  {#if !compact}<span>{liveMapStore.busy ? '…' : liveMapStore.active ? 'En direct' : 'Carte en direct'}</span>{/if}
</button>

<style>
  .live-map-button { display:inline-flex; align-items:center; justify-content:center; gap:5px; background:#1b2731; border:1px solid #536474; border-radius:7px; color:#d5dfe6; font-size:11px; font-weight:700; padding:5px 8px; min-height:30px; white-space:nowrap; cursor:pointer; }
  .live-map-button.live { background:#173827; border-color:#4bc98b; color:#b5f7cf; }
  .live-map-button:hover { border-color:#e5a853; }
  .live-map-button:disabled { opacity:.6; cursor:wait; }
  .live-map-button.compact { min-width:30px; padding:4px; }
</style>
