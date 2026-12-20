import { useCallback, useRef } from "react";
import * as Tone from "tone";
import { useAudio } from "@/providers/AudioProvider";

export type Strum = (midis: number[], dir: "d" | "u", delaySec?: number, velocity?: number) => void;

/** Plucked-string chord sound (Karplus-Strong) on the app's shared Tone audio context. */
export function useChordSynth() {
  const { startAudio } = useAudio();
  const state = useRef<{ ctx: AudioContext; out: AudioNode; bufs: Map<number, AudioBuffer> } | null>(null);

  /** Call from a user gesture. Resolves to a `strum` function. */
  const ready = useCallback(async (): Promise<Strum> => {
    await startAudio();
    const ctx = Tone.getContext().rawContext as AudioContext;
    if (ctx.state === "suspended") await ctx.resume();
    if (!state.current || state.current.ctx !== ctx) {
      const comp = ctx.createDynamicsCompressor();
      comp.connect(ctx.destination);
      state.current = { ctx, out: comp, bufs: new Map() };
    }
    const s = state.current;
    const pluck = (midi: number) => {
      const cached = s.bufs.get(midi);
      if (cached) return cached;
      const sr = ctx.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
      const N = Math.floor(sr * 2.4), p = Math.max(2, Math.round(sr / f));
      const buf = ctx.createBuffer(1, N, sr), d = buf.getChannelData(0), ring = new Float32Array(p);
      let seed = midi * 9301 + 49297, prev = 0;
      for (let i = 0; i < p; i++) {
        seed = (seed * 9301 + 49297) % 233280;
        prev = prev * 0.5 + (seed / 233280 * 2 - 1) * 0.5;
        ring[i] = prev * 1.6;
      }
      let ix = 0;
      for (let i = 0; i < N; i++) {
        const a = ring[ix], nx = ring[(ix + 1) % p];
        d[i] = a * 0.5;
        ring[ix] = 0.5 * (a + nx) * 0.9965;
        ix = (ix + 1) % p;
      }
      const fade = Math.floor(sr * 0.2);
      for (let i = 0; i < fade; i++) d[N - 1 - i] *= i / fade;
      s.bufs.set(midi, buf);
      return buf;
    };
    return (midis, dir, delaySec = 0.02, velocity = 1) => {
      const notes = dir === "u" ? [...midis].reverse() : midis;
      const when = ctx.currentTime + delaySec;
      notes.forEach((m, i) => {
        const src = ctx.createBufferSource();
        src.buffer = pluck(m);
        const g = ctx.createGain();
        g.gain.value = velocity * 0.32;
        src.connect(g);
        g.connect(s.out);
        src.start(when + i * 0.03);
      });
    };
  }, [startAudio]);

  return { ready };
}
