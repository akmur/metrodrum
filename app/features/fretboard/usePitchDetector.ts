import { useEffect, useRef, useState } from "react";
import { PitchDetector } from "pitchy";

export interface DetectedNote {
  midi: number;
  clarity: number;
}

const CLARITY_THRESHOLD = 0.95;
const MIN_VOLUME_DB = -35;
// Range guard: reject mains hum (~50/60 Hz) and high-frequency noise.
// Bass goes down to ~41 Hz (low E), so its floor is lower and its window longer.
const MIN_FREQ_GUITAR = 60;
const MIN_FREQ_BASS = 35;
const MAX_FREQ = 1500;
// Hysteresis: how many consecutive frames must agree before we show/clear a note.
const STABLE_FRAMES = 3;
const SILENT_FRAMES = 5;

/**
 * Detects the pitch of a live input stream. The stream is owned by
 * `InputProvider` so monitoring and detection share the same device.
 */
export function usePitchDetector(
  enabled: boolean,
  stream: MediaStream | null,
  instrument: "guitar" | "bass" = "guitar",
) {
  const MIN_FREQ = instrument === "bass" ? MIN_FREQ_BASS : MIN_FREQ_GUITAR;
  const [note, setNote] = useState<DetectedNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastMidiRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || !stream) {
      setNote(null);
      setError(null);
      lastMidiRef.current = null;
      return;
    }

    let cancelled = false;
    let ctx: AudioContext | null = null;
    let raf = 0;

    let candidateMidi: number | null = null;
    let candidateCount = 0;
    let silentCount = 0;

    const publish = (value: DetectedNote | null) => {
      const midi = value ? value.midi : null;
      if (midi !== lastMidiRef.current) {
        lastMidiRef.current = midi;
        setNote(value);
      }
    };

    const loop = (
      analyser: AnalyserNode,
      detector: PitchDetector<Float32Array>,
      buf: Float32Array<ArrayBuffer>,
      sampleRate: number,
    ) => {
      if (cancelled) return;
      analyser.getFloatTimeDomainData(buf);
      const [pitch, clarity] = detector.findPitch(buf, sampleRate);

      const midi =
        pitch > MIN_FREQ && pitch < MAX_FREQ && clarity >= CLARITY_THRESHOLD
          ? Math.round(12 * Math.log2(pitch / 440) + 69)
          : null;

      if (midi !== null) {
        silentCount = 0;
        if (midi === candidateMidi) {
          candidateCount++;
        } else {
          candidateMidi = midi;
          candidateCount = 1;
        }
        if (candidateCount >= STABLE_FRAMES) {
          publish({ midi, clarity });
        }
      } else {
        candidateCount = 0;
        silentCount++;
        if (silentCount >= SILENT_FRAMES) {
          candidateMidi = null;
          publish(null);
        }
      }

      raf = requestAnimationFrame(() => loop(analyser, detector, buf, sampleRate));
    };

    try {
      ctx = new AudioContext({ latencyHint: 0 });
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = instrument === "bass" ? 4096 : 2048;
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
      lastMidiRef.current = null;
      setNote(null);
      setError(null);
    };
  }, [enabled, stream, instrument, MIN_FREQ]);

  return { note, error };
}
