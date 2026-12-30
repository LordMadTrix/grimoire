import { startLiveMap, updateLiveMap, pauseLiveMap } from '$lib/api';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { vttStore } from '$lib/stores/vtt.svelte';
import { captureMobileMapSnapshot, mobileMapSnapshotRevision } from './mobileSnapshot';
import { createLiveMapController } from './liveMapController';

const state = $state({ active: false, busy: false, message: '' });
let previousMap: string | null = null;
let previousScene: string | null = null;
let mapSequence = 0;
const controller = createLiveMapController({
  vault: () => getVaultPath() || null,
  map: () => {
    if (previousMap !== vttStore.currentMap || previousScene !== vttStore.activeMapId) {
      previousMap = vttStore.currentMap; previousScene = vttStore.activeMapId; mapSequence++;
    }
    return previousMap ? String(mapSequence) : null;
  },
  revision: mobileMapSnapshotRevision,
  capture: captureMobileMapSnapshot,
  start: startLiveMap,
  update: updateLiveMap,
  pause: pauseLiveMap,
  state: next => Object.assign(state, next),
});
export const liveMapStore = {
  get active() { return state.active; },
  get busy() { return state.busy; },
  get message() { return state.message; },
  toggle: controller.toggle,
  pause: controller.pause,
  dispose: controller.dispose,
};
