// ── Micro de table ──────────────────────────────────────────────────────────
// Enregistre la voix en WAV 16 kHz mono, le format que lit whisper.cpp.

export interface Enregistrement { arreter: () => Promise<Blob> }

export async function enregistrer(): Promise<Enregistrement> {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  const ctx = new AudioContext({ sampleRate: 16000 });
  const source = ctx.createMediaStreamSource(flux);
  // ScriptProcessor : déprécié mais disponible partout, et suffisant pour quelques secondes de voix.
  const noeud = ctx.createScriptProcessor(4096, 1, 1);
  const morceaux: Float32Array[] = [];
  noeud.onaudioprocess = e => morceaux.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  source.connect(noeud);
  noeud.connect(ctx.destination);
  return {
    async arreter() {
      noeud.disconnect();
      source.disconnect();
      flux.getTracks().forEach(t => t.stop());
      await ctx.close();
      return wav(morceaux, 16000);
    },
  };
}

export function wav(morceaux: Float32Array[], frequence: number): Blob {
  const n = morceaux.reduce((t, m) => t + m.length, 0);
  const b = new DataView(new ArrayBuffer(44 + n * 2));
  const texte = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  texte(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); texte(8, 'WAVE'); texte(12, 'fmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, frequence, true); b.setUint32(28, frequence * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  texte(36, 'data'); b.setUint32(40, n * 2, true);
  let o = 44;
  for (const m of morceaux) for (const v of m) { b.setInt16(o, Math.max(-1, Math.min(1, v)) * 0x7fff, true); o += 2; }
  return new Blob([b.buffer], { type: 'audio/wav' });
}

/** Whisper écrit parfois « [Musique] », « (rires) » ou des sous-titres fantômes sur un silence. */
export function nettoyerTranscription(t: string): string {
  return t.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/sous-titr(es|age)[^.]*\.?/gi, ' ').replace(/\s+/g, ' ').trim();
}
