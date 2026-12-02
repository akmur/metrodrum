import { useCallback, useEffect, useRef, useState } from "react";
import BpmControl from "@/components/BpmControl";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useSpaceToggle } from "@/hooks/useSpaceToggle";
import { useWakeLock } from "@/hooks/useWakeLock";
import * as Tone from "tone";
import { useAudio } from "@/providers/AudioProvider";
import { beats } from "virtual:beats-manifest";
import { decodeAudio, nearestFile, stretchBuffer, trimBuffer } from "./audio-utils";

/** Deterministic pseudo-waveform so each beat card has its own look. */
function waveHeights(slug: string, n = 40): number[] {
  let h = 2166136261;
  for (const c of slug) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Array.from({ length: n }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const r = ((h >>> 0) % 100) / 100;
    const accent = i % 10 === 0 ? 1 : i % 10 === 5 ? 0.75 : 0.2 + r * 0.55;
    return Math.round(10 + accent * 90);
  });
}

export default function Beats() {
  const { isAudioStarted, startAudio } = useAudio();

  const [beatSlug, setBeatSlug] = usePersistentState<string>(
    "metrodrum-beats-slug", beats[0]?.slug ?? "",
    (v): v is string => typeof v === "string",
  );
  const [selectedBpm, setSelectedBpm] = usePersistentState<number>(
    "metrodrum-beats-bpm", beats[0]?.files[0]?.bpm ?? 0,
    (v): v is number => typeof v === "number" && v >= 40 && v <= 200,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loopVersion, setLoopVersion] = useState(0);

  const loopBufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playingRef = useRef(false);

  const beat = beats.find(b => b.slug === beatSlug) ?? beats[0];

  const stopSource = useCallback(() => {
    const src = sourceRef.current;
    if (src) {
      try { src.onended = null; src.stop(); src.disconnect(); } catch { /* ignore */ }
      sourceRef.current = null;
    }
  }, []);

  const startSource = useCallback(() => {
    stopSource();
    const buffer = loopBufferRef.current;
    if (!buffer) return;
    const ctx = Tone.getContext().rawContext;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(ctx.destination);
    source.start();
    sourceRef.current = source;
  }, [stopSource]);

  // Prepare (decode → trim → stretch) the loop for the current beat + tempo.
  useEffect(() => {
    if (!beat || !selectedBpm) return;
    const b = beat;
    const bpm = selectedBpm;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      (async () => {
        try {
          const file = nearestFile(b.files, bpm);
          const ratio = bpm / file.bpm;
          const decoded = await decodeAudio(file.url);
          const exactSec = (b.bars * 4 * 60) / file.bpm;
          const trimmed = trimBuffer(decoded, exactSec);
          const stretched = await stretchBuffer(trimmed, ratio);
          const targetSec = (b.bars * 4 * 60) / bpm;
          const loop = trimBuffer(stretched, targetSec);
          if (cancelled) return;
          loopBufferRef.current = loop;
          setLoading(false);
          setLoopVersion(v => v + 1);
        } catch (e) {
          if (cancelled) return;
          setLoading(false);
          setError(e instanceof Error ? e.message : String(e));
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [beat, selectedBpm]);

  // Restart playback whenever a newly prepared loop is ready while playing.
  useEffect(() => {
    if (playingRef.current && loopBufferRef.current) {
      startSource();
    }
  }, [loopVersion, startSource]);

  useEffect(() => () => stopSource(), [stopSource]);

  const togglePlay = useCallback(async () => {
    if (isPlaying) {
      stopSource();
      setIsPlaying(false);
      playingRef.current = false;
      return;
    }
    if (!isAudioStarted) await startAudio();
    if (!loopBufferRef.current) return;
    startSource();
    setIsPlaying(true);
    playingRef.current = true;
  }, [isPlaying, isAudioStarted, startAudio, startSource, stopSource]);

  useSpaceToggle(togglePlay);
  useWakeLock(isPlaying);

  // Tempo range: the recorded tempos, with some room either side (loops are time-stretched).
  const allBpms = beats.flatMap(b => b.files.map(f => f.bpm));
  const minBpm = Math.max(40, Math.min(...allBpms) - 20);
  const maxBpm = Math.min(200, Math.max(...allBpms) + 20);

  return (
    <div className="flex justify-center py-10 px-4">
      <div className="w-full max-w-5xl bg-white dark:bg-gray-900 dark:border dark:border-[#23262f] rounded-3xl shadow-xl p-8 flex flex-col gap-7">

        {beats.length === 0 ? (
          <p className="text-center text-sm text-gray-400 dark:text-gray-500 py-6">
            No beats found in /samples/beats.
          </p>
        ) : (
          <>
            {/* Beat selector */}
            <fieldset className="flex flex-col gap-3">
              <legend className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                Beat
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" role="radiogroup" aria-label="Select a beat">
                {beats.map(b => {
                  const bpms = b.files.map(f => f.bpm);
                  const active = b.slug === beat?.slug;
                  return (
                    <button
                      key={b.slug}
                      role="radio"
                      aria-checked={active}
                      onClick={() => setBeatSlug(b.slug)}
                      className={`flex flex-col items-stretch gap-4 rounded-2xl border-2 p-5 text-left transition-all active:scale-[0.98] ${
                        active
                          ? "border-indigo-500 bg-indigo-500/10"
                          : "border-gray-200 dark:border-[#23262f] bg-gray-50 dark:bg-gray-950/40 hover:border-gray-300 dark:hover:border-gray-700"
                      }`}
                    >
                      <span className="flex h-16 items-center gap-[3px]" aria-hidden>
                        {waveHeights(b.slug).map((h, i) => (
                          <i
                            key={i}
                            style={{ height: `${h}%` }}
                            className={`block min-w-[2px] flex-1 rounded-sm ${active ? "bg-indigo-500" : "bg-gray-300 dark:bg-gray-600"}`}
                          />
                        ))}
                      </span>
                      <span className="font-display text-xl font-semibold capitalize text-gray-900 dark:text-white">{b.name}</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {b.bars} {b.bars === 1 ? "bar" : "bars"} · {Math.min(...bpms)}–{Math.max(...bpms)} BPM
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Tempo */}
            <BpmControl bpm={selectedBpm} min={minBpm} max={maxBpm} onBpmChange={setSelectedBpm} />

            {error && (
              <p className="text-center text-xs text-red-500 dark:text-red-400">{error}</p>
            )}

            <div className="w-full border-t border-gray-100 dark:border-gray-700" />

            {/* Play / Stop */}
            <button
              onClick={togglePlay}
              disabled={loading || !loopBufferRef.current || beats.length === 0}
              aria-label={isPlaying ? "Stop beat" : "Play beat"}
              className={`w-full rounded-2xl py-4 text-xl font-bold shadow-lg transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100 ${
                isPlaying
                  ? "bg-red-500 text-white hover:bg-red-600 shadow-red-500/20"
                  : "bg-indigo-500 text-[#1a1204] hover:bg-indigo-600 shadow-indigo-500/20"
              }`}
            >
              {loading ? "Loading…" : isPlaying ? "Stop" : "Play"}
            </button>
            {loading && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700" aria-hidden>
                <div className="h-full w-1/3 animate-pulse rounded-full bg-indigo-500" />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
