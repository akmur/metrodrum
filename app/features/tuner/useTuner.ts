import { useEffect, useRef, useState } from "react";
import { PitchDetector } from "pitchy";
import type { Instrument } from "@/providers/InstrumentProvider";

export interface TunerReading {
  freq: number;
  /** Nearest equal-tempered note, as a MIDI number. */
  midi: number;
  /** Distance from that note in cents (-50 flat … +50 sharp). */
  cents: number;
}

const CLARITY_THRESHOLD = 0.9;
const MIN_VOLUME_DB = -45;
const MAX_FREQ = 1400;
const HOLD_MS = 500;
const MEDIAN_SIZE = 5;
const UPDATE_MS = 33;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * Continuous pitch reading for tuning. Unlike the note detector used for
 * training, this keeps the exact frequency and reports cents, with a short
 * median filter so the needle doesn't jitter. The stream is owned by
 * `InputProvider`.
 */
export function useTuner(
  enabled: boolean,
  stream: MediaStream | null,
  instrument: Instrument,
  a4: number,
) {
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const a4Ref = useRef(a4);
  a4Ref.current = a4;

  useEffect(() => {
    if (!enabled || !stream) {
      setReading(null);
      setError(null);
      return;
    }

    const minFreq = instrument === "bass" ? 25 : 60;
    let cancelled = false;
    let ctx: AudioContext | null = null;
    let raf = 0;
    const recent: number[] = [];
    let lastValidAt = 0;
    let lastUpdateAt = 0;

    const loop = (
      analyser: AnalyserNode,
      detector: PitchDetector<Float32Array>,
      buf: Float32Array<ArrayBuffer>,
      sampleRate: number,
    ) => {
      if (cancelled) return;
      const now = performance.now();
      analyser.getFloatTimeDomainData(buf);
      const [pitch, clarity] = detector.findPitch(buf, sampleRate);

      if (pitch > minFreq && pitch < MAX_FREQ && clarity >= CLARITY_THRESHOLD) {
        // Work in fractional note numbers so the median is musical, not Hz.
        recent.push(12 * Math.log2(pitch / a4Ref.current) + 69);
        if (recent.length > MEDIAN_SIZE) recent.shift();
        lastValidAt = now;
      }

      if (now - lastUpdateAt >= UPDATE_MS) {
        lastUpdateAt = now;
        if (recent.length > 0 && now - lastValidAt <= HOLD_MS) {
          const n = median(recent);
          const midi = Math.round(n);
          setReading({
            freq: a4Ref.current * Math.pow(2, (n - 69) / 12),
            midi,
            cents: (n - midi) * 100,
          });
        } else {
          recent.length = 0;
          setReading(prev => (prev === null ? prev : null));
        }
      }

      raf = requestAnimationFrame(() => loop(analyser, detector, buf, sampleRate));
    };

    try {
      ctx = new AudioContext({ latencyHint: 0 });
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      // Longer window for bass: low E (41 Hz) needs several periods to resolve.
      analyser.fftSize = instrument === "bass" ? 8192 : 4096;
      source.connect(analyser);

      const detector = PitchDetector.forFloat32Array(analyser.fftSize);
      detector.clarityThreshold = CLARITY_THRESHOLD;
      detector.minVolumeDecibels = MIN_VOLUME_DB;

      ctx.resume().catch(() => {});
      const buf = new Float32Array(analyser.fftSize);
      loop(analyser, detector, buf, ctx.sampleRate);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ctx?.close().catch(() => {});
      setReading(null);
      setError(null);
    };
  }, [enabled, stream, instrument]);

  return { reading, error };
}
