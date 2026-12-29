// Lecture des sons de zones, sortie de MapCanvas.svelte (étape 5 du
// découpage) : un lecteur HTMLAudioElement par zone sonore, créé et mis
// à jour par manageZoneAudios, volumes recalculés selon la distance des
// jetons joueurs (updateVolumes, appelée par le ticker du composant),
// arrêt global (killAll, branché sur l'événement 'vtt-kill-all-audio')
// et nettoyage à la destruction du composant (destroy).
//
// Le RENDU des cercles de zones vit dans rendu/zonesAudio.ts (étape 3) ;
// ici, uniquement la lecture.
//
// L'état des lecteurs est par instance de composant (fabrique, comme
// useDungeonPaint à l'étape 4) : MapCanvas sert la vue MJ et la vue
// joueur, chacune garde ses propres lecteurs.

import type { AudioZoneDef, TerrainZone, Token } from '$lib/stores/vtt.svelte';
import { fetchBinaryAssetUrl, readFileBase64 } from '$lib/api';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { audioAcoustics } from '$lib/services/audioAcoustics';

export interface ZoneAudioPlayer {
  manageZoneAudios: (audioZones: AudioZoneDef[]) => Promise<void>;
  updateVolumes: (audioZones: AudioZoneDef[], tokens: Token[]) => void;
  killAll: () => void;
  destroy: () => void;
}

export function createZoneAudioPlayer(): ZoneAudioPlayer {
  const zoneAudioObjects: Map<string, HTMLAudioElement> = new Map();

  async function manageZoneAudios(audioZones: AudioZoneDef[]) {
    const vaultPath = getVaultPath();
    // Nettoyer les audios obsolètes
    for (const [id, audio] of zoneAudioObjects) {
      if (!audioZones.find(z => z.id === id)) {
        audio.pause(); audio.src = ''; zoneAudioObjects.delete(id);
      }
    }
    // Ajouter / Mettre à jour
    for (const zone of audioZones) {
      if (!zone.audioSrc || !vaultPath) continue;
      let audio = zoneAudioObjects.get(zone.id);
      if (!audio) {
        audio = new Audio();
        audio.loop = true;
        zoneAudioObjects.set(zone.id, audio);
      }
      const fullPath = `${vaultPath}/${zone.audioSrc}`;
      // On évite de recharger si c'est déjà la même source (en stockant le path sur l'objet audio)
      if ((audio as any)._grimoirePath !== fullPath) {
        (audio as any)._grimoirePath = fullPath;
        const ext = zone.audioSrc.split('.').pop()?.toLowerCase();
        let mime = 'audio/mpeg';
        if (ext === 'wav') mime = 'audio/wav';
        else if (ext === 'ogg') mime = 'audio/ogg';

        // Streaming binaire natif direct vers Blob URL (évite l'overhead mémoire Base64)
        fetchBinaryAssetUrl(fullPath, mime, vaultPath).then(blobUrl => {
          audio!.src = blobUrl;
          audio!.play().catch(() => {});
        }).catch(() => {
          readFileBase64(fullPath, vaultPath).then(b64 => {
            audio!.src = `data:${mime};base64,${b64}`;
            audio!.play().catch(() => {});
          }).catch(() => {});
        });
      }
    }
  }

  function updateVolumes(audioZones: AudioZoneDef[], tokens: Token[]) {
    if (zoneAudioObjects.size === 0) return;
    // On prend les tokens joueurs comme référence
    const playerTokens = tokens.filter(t => !t.isEnemy);
    if (playerTokens.length === 0) {
      zoneAudioObjects.forEach(a => a.volume = 0);
      return;
    }

    for (const zone of audioZones) {
      const audio = zoneAudioObjects.get(zone.id);
      if (!audio) continue;

      // Calculer la distance minimale d'un joueur à cette zone
      let minPlayerDist = Infinity;
      playerTokens.forEach(p => {
        const dx = p.x - zone.x; const dy = p.y - zone.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        minPlayerDist = Math.min(minPlayerDist, dist);
      });

      // Volume basé sur la distance (0 à radius)
      let vol = 0;
      if (minPlayerDist < zone.radius) {
        vol = (1 - (minPlayerDist / zone.radius)) * (zone.volume || 0.8);
      }
      audio.volume = Math.max(0, Math.min(1, vol));
    }
  }

  function killAll() {
    for (const audio of zoneAudioObjects.values()) {
      try {
        audio.pause();
        audio.src = '';
      } catch {}
    }
    zoneAudioObjects.clear();
  }

  function destroy() {
    for (const audio of zoneAudioObjects.values()) {
      audio.pause();
      audio.src = '';
    }
    zoneAudioObjects.clear();
  }

  return { manageZoneAudios, updateVolumes, killAll, destroy };
}

// Bruit de pas lors d'un déplacement de jeton (fonction autonome sortie
// de MapCanvas à la même étape) : la surface vient des zones de terrain
// sous le point d'arrivée.
export function playMoveFootstep(terrainZones: TerrainZone[], x: number, y: number) {
  let surface: 'stone' | 'water' | 'wood' | 'foliage' = 'stone';
  for (const z of terrainZones) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
      if (z.type === 'water') surface = 'water';
      else if (z.type === 'difficult') surface = 'foliage';
      break;
    }
  }
  audioAcoustics.playFootstep(surface, 0.24);
}
