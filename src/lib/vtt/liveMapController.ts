/** Partage opt-in, un seul envoi à la fois, aucun accès au canvas du MJ. */
export type LiveMapMode = 'frame' | 'waiting' | 'heartbeat';
export interface LiveMapDependencies {
  vault: () => string | null;
  map: () => string | null;
  revision: () => string;
  capture: () => string;
  start: (vault: string) => Promise<string>;
  update: (lease: string, mode: LiveMapMode, mapKey?: string, image?: string) => Promise<void>;
  pause: (lease: string) => Promise<void>;
  state: (value: { active: boolean; busy: boolean; message: string }) => void;
  interval?: number;
}
export function createLiveMapController(deps: LiveMapDependencies) {
  let lease: string | null = null;
  let vault: string | null = null;
  let map: string | null = null;
  let key = '';
  let lastRevision: string | undefined;
  let lastImage: string | null = null;
  let lastSend = 0;
  let sentWaiting = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;
  let busy = false;
  let message = '';
  let inFlight = false;
  const interval = deps.interval ?? 750;
  const emit = () => deps.state({active: !!lease, busy, message});
  const stopTimer = () => { if (timer !== null) clearTimeout(timer); timer = null; };
  const makeKey = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  function schedule(gen: number) {
    stopTimer();
    if (lease && gen === generation) timer = setTimeout(() => { void tick(gen); }, interval);
  }
  async function tick(gen = generation) {
    const currentLease = lease;
    if (!currentLease || gen !== generation || inFlight) return;
    if (deps.vault() !== vault) {
      // Le chemin local du coffre ne sort jamais du PC. Arrêt avant de
      // permettre à une nouvelle campagne d'envoyer des pixels.
      await pause('Campagne changée : partage désactivé.');
      return;
    }
    inFlight = true;
    try {
      const currentMap = deps.map();
      if (currentMap !== map) {
        map = currentMap; key = makeKey(); lastRevision = undefined; lastImage = null;
        sentWaiting = false;
      }
      const rev = deps.revision();
      if (rev !== lastRevision || sentWaiting) {
        let image: string | null = null;
        try { image = deps.capture(); } catch { /* Carte pas chargée : effacer plutôt que montrer l'ancienne. */ }
        if (gen !== generation || !lease) return;
        if (deps.vault() !== vault) {
          await pause('Campagne changée : partage désactivé.');
          return;
        }
        if (!image) {
          if (!sentWaiting) {
            await deps.update(currentLease, 'waiting');
            if (gen !== generation) return;
            lastImage = null; lastSend = Date.now(); sentWaiting = true;
          }
          message = 'En attente de la carte…';
        } else {
          if (image !== lastImage || sentWaiting || lastRevision === undefined) {
            await deps.update(currentLease, 'frame', key, image);
            if (gen !== generation) return;
            lastImage = image; lastSend = Date.now();
          }
          sentWaiting = false; message = 'Carte en direct';
        }
        lastRevision = rev;
      }
      if (Date.now() - lastSend >= 4000) {
        await deps.update(currentLease, 'heartbeat');
        if (gen !== generation) return;
        lastSend = Date.now();
      }
      if (gen === generation) emit();
    } catch (error) {
      if (gen === generation) {
        lease = null; generation++; stopTimer();
        lastImage = null; message = error instanceof Error ? error.message : String(error);
        emit();
        // L'erreur peut être locale (IPC) : tenter de mettre à jour le statut
        // sans jamais renvoyer de pixels ni démarrer une nouvelle session.
        try { await deps.pause(currentLease); } catch { /* lease déjà expiré */ }
      }
    } finally { inFlight = false; if (gen === generation) schedule(gen); }
  }
  async function start() {
    if (lease || busy || inFlight) return;
    const path = deps.vault();
    if (!path) { message = 'Ouvrez une campagne avant le partage en direct.'; emit(); return; }
    busy = true; message = 'Activation…'; emit();
    const gen = ++generation;
    try {
      const id = await deps.start(path);
      if (gen !== generation || deps.vault() !== path) {
        await deps.pause(id).catch(() => {});
        return;
      }
      lease = id; vault = path;
      // Conserver l'identifiant de la carte pendant une pause/reprise du MJ.
      if (deps.map() !== map || !key) { map = deps.map(); key = makeKey(); }
      lastImage = null; lastRevision = undefined; lastSend = 0; sentWaiting = false;
      message = 'En attente de la carte…';
      await tick(gen);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    } finally { busy = false; emit(); }
  }
  async function pause(reason = 'Carte en pause') {
    const old = lease;
    ++generation; lease = null; stopTimer(); lastImage = null; lastRevision = undefined;
    busy = true; message = reason; emit();
    try { if (old) await deps.pause(old); }
    catch (error) { message = String(error); }
    finally { busy = false; emit(); }
  }
  return {
    start, pause,
    toggle: () => lease ? pause() : start(),
    // Utilisé par les tests ou pour un rafraîchissement immédiat sans créer
    // un deuxième timer ni chevaucher un envoi déjà en cours.
    tick: () => tick(),
    dispose: () => pause(),
  };
}
