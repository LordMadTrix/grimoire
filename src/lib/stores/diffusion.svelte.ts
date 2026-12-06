import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '$lib/tauriEvent';

type Lien = { url: string; qr_svg: string };
type Spectateur = { id: string; action: 'arrivee' | 'depart' | 'reponse'; description?: RTCSessionDescriptionInit; nom?: string };
type Ecran = { id: string; nom: string; etat: string };
type OptionsCapture = DisplayMediaStreamOptions & {
  windowAudio: 'window';
  systemAudio: 'exclude';
  monitorTypeSurfaces: 'exclude';
};

export const diffusion = $state<{ lien: Lien | null; enCours: boolean; message: string; ecrans: Ecran[] }>({
  lien: null, enCours: false, message: '', ecrans: [],
});

let capture: MediaStream | null = null;
let desabonner: UnlistenFn | undefined;
let version = 0;
const pairs = new Map<string, RTCPeerConnection>();

function attendreIce(pair: RTCPeerConnection): Promise<void> {
  if (pair.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const finir = () => {
      clearTimeout(delai);
      pair.removeEventListener('icegatheringstatechange', verifier);
      resolve();
    };
    const verifier = () => { if (pair.iceGatheringState === 'complete') finir(); };
    const delai = setTimeout(finir, 5000);
    pair.addEventListener('icegatheringstatechange', verifier);
  });
}

async function signal({ id, action, description, nom }: Spectateur) {
  if (action === 'depart') {
    pairs.get(id)?.close();
    pairs.delete(id);
    diffusion.ecrans = diffusion.ecrans.filter(ecran => ecran.id !== id);
    return;
  }
  if (action === 'reponse') {
    const ecran = diffusion.ecrans.find(ecran => ecran.id === id);
    if (ecran && nom) ecran.nom = nom;
    if (description) await pairs.get(id)?.setRemoteDescription(description);
    return;
  }
  if (!capture || pairs.has(id)) return;
  const pair = new RTCPeerConnection({ iceServers: [] });
  pairs.set(id, pair);
  diffusion.ecrans.push({ id, nom: '', etat: 'Connexion…' });
  pair.onconnectionstatechange = () => {
    const ecran = diffusion.ecrans.find(ecran => ecran.id === id);
    if (!ecran || pairs.get(id) !== pair) return;
    if (pair.connectionState === 'connected') ecran.etat = 'Connecté';
    if (pair.connectionState === 'disconnected') ecran.etat = 'Connexion interrompue';
    if (pair.connectionState === 'failed') ecran.etat = 'Connexion impossible';
  };
  try {
    for (const piste of capture.getTracks()) pair.addTrack(piste, capture);
    await pair.setLocalDescription(await pair.createOffer());
    await attendreIce(pair);
    if (pairs.get(id) !== pair) return;
    await invoke('offre_diffusion', { id, description: pair.localDescription?.toJSON() });
  } catch (e) {
    pair.close();
    if (pairs.get(id) === pair) pairs.delete(id);
    const ecran = diffusion.ecrans.find(ecran => ecran.id === id);
    if (ecran) ecran.etat = 'Connexion impossible';
    console.warn('Connexion spectateur impossible', e);
  }
}

export async function arreterDiffusion(): Promise<void> {
  version++;
  const active = !!capture || !!diffusion.lien;
  desabonner?.();
  desabonner = undefined;
  for (const pair of pairs.values()) pair.close();
  pairs.clear();
  diffusion.ecrans = [];
  capture?.getTracks().forEach(piste => piste.stop());
  capture = null;
  diffusion.lien = null;
  if (active) await invoke('arreter_diffusion');
}

export async function demarrerDiffusion(): Promise<void> {
  if (diffusion.enCours || diffusion.lien) return;
  diffusion.message = '';
  diffusion.enCours = true;
  const tentative = ++version;
  try {
    if (!navigator.mediaDevices?.getDisplayMedia || !window.RTCPeerConnection) {
      throw new Error('La capture vidéo et audio est indisponible dans cette version de Grimoire.');
    }
    const options: OptionsCapture = {
      video: { displaySurface: 'window', width: { ideal: 1920 }, frameRate: { ideal: 24 } },
      audio: true,
      windowAudio: 'window',
      systemAudio: 'exclude',
      monitorTypeSurfaces: 'exclude',
    };
    const flux = await navigator.mediaDevices.getDisplayMedia(options);
    if (tentative !== version) {
      flux.getTracks().forEach(piste => piste.stop());
      return;
    }
    capture = flux;
    const image = flux.getVideoTracks()[0];
    if (image?.getSettings().displaySurface !== 'window' || image.label.includes('Maître du Jeu')) {
      throw new Error('Sélectionne la fenêtre Grimoire — Vue Joueurs dans le sélecteur.');
    }
    if (!flux.getAudioTracks().length) {
      throw new Error('Le partage a été annulé car aucune piste audio n’a été fournie. Active le partage du son de la fenêtre dans le sélecteur.');
    }
    const retirer = await listen<Spectateur>('diffusion-spectateur', e => {
      void signal(e.payload).catch(err => console.warn('Signal de diffusion ignoré', err));
    });
    if (tentative !== version) { retirer(); return; }
    desabonner = retirer;
    const lien = await invoke<Lien>('demarrer_diffusion');
    if (tentative !== version) {
      await invoke('arreter_diffusion');
      return;
    }
    diffusion.lien = lien;
    const finCapture = () => {
      if (tentative !== version) return;
      diffusion.message = 'La capture de la Vue Joueurs a pris fin.';
      void arreterDiffusion().catch(console.warn);
    };
    for (const piste of flux.getTracks()) {
      piste.addEventListener('ended', finCapture, { once: true });
      if (piste.readyState === 'ended') finCapture();
    }
  } catch (e) {
    if (tentative !== version) return;
    await arreterDiffusion().catch(console.warn);
    diffusion.message = e instanceof DOMException && e.name === 'NotAllowedError'
      ? 'Le partage de la fenêtre a été annulé ou refusé.'
      : e instanceof Error ? e.message : String(e);
  } finally { diffusion.enCours = false; }
}
