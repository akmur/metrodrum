import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInput } from "@/providers/InputProvider";
import { useInstrument } from "@/providers/InstrumentProvider";
import { usePersistentState } from "@/hooks/usePersistentState";
import { usePitchDetector } from "./usePitchDetector";
import { cancelSpeech, englishVoices, noteToSpeech, speak, speechSupported, stringToSpeech } from "./speak";
import FretStats from "./FretStats";
import { loadStats, recordResult, saveStats, type Outcome, type StatsStore } from "./fret-stats";

const STRINGS_BY_INSTRUMENT = {
  guitar: ["E", "A", "D", "G", "B", "e"],
  bass: ["E", "A", "D", "G"],
} as const;
type StringName = string;

const NOTES = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
] as const;

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const WRONG_HOLD_MS = 350;

export default function FindTheFret() {
  const { instrument } = useInstrument();
  const STRINGS: readonly string[] = STRINGS_BY_INSTRUMENT[instrument];

  const [selected, setSelected] = useState<Record<StringName, boolean>>(
    () => Object.fromEntries(STRINGS.map(s => [s, true])) as Record<StringName, boolean>
  );

  // Switching Guitar/Bass changes the available strings: start over.
  useEffect(() => {
    setSelected(Object.fromEntries(STRINGS.map(s => [s, true])) as Record<StringName, boolean>);
    setCurrent(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instrument]);
  const [current, setCurrent] = useState<{ note: (typeof NOTES)[number]; string: StringName } | null>(null);
  const [count, setCount] = useState(0);
  // Optional spoken prompt, so you don't have to look at the screen.
  const [voice, setVoice] = usePersistentState<boolean>(
    "metrodrum-fret-voice", false,
    (v): v is boolean => typeof v === "boolean",
  );
  const [voiceURI, setVoiceURI] = usePersistentState<string>(
    "metrodrum-fret-voice-uri", "",
    (v): v is string => typeof v === "string",
  );
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const voiceURIRef = useRef(voiceURI);
  voiceURIRef.current = voiceURI;
  // Voices load asynchronously in most browsers.
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!speechSupported()) return;
    const load = () => setVoices(englishVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  const canSpeak = speechSupported();
  const [stats, setStats] = useState<StatsStore>(loadStats);

  // Per-prompt bookkeeping for the stats: when it appeared, whether a wrong
  // note came first, and whether the result was already recorded.
  const promptAtRef = useRef(0);
  const missedRef = useRef(false);
  const recordedRef = useRef(true);
  // Pitch classes of the current and previous prompt (the old note may still ring).
  const lastPcRef = useRef<number | null>(null);
  const prevPcRef = useRef<number | null>(null);

  const record = useCallback((outcome: Outcome, ms: number | null) => {
    if (recordedRef.current || !currentRef.current) return;
    recordedRef.current = true;
    const { string, note } = currentRef.current;
    setStats(prev => {
      const next = recordResult(prev, instrument, string, note, outcome, ms);
      saveStats(next);
      return next;
    });
  }, [instrument]);
  const currentRef = useRef<{ note: (typeof NOTES)[number]; string: StringName } | null>(null);

  const {
    stream,
    acquireStream,
    releaseStream,
    monitor,
    error: inputError,
  } = useInput();

  const activeStrings = useMemo(() => STRINGS.filter(s => selected[s]), [STRINGS, selected]);

  // Notes are detected only while the monitor (input) is on.
  const shouldListen = monitor;
  const started = current !== null;
  const { note: detectedNote, error: detectionError } = usePitchDetector(
    shouldListen && started,
    stream,
    instrument,
  );
  const micError = inputError ?? detectionError;

  // Keep the shared input stream open while this page is listening.
  useEffect(() => {
    if (!shouldListen) return;
    acquireStream();
    return () => releaseStream();
  }, [shouldListen, acquireStream, releaseStream]);

  const shouldListenRef = useRef(false);
  shouldListenRef.current = shouldListen;
  currentRef.current = current;

  const targetPc = current ? NOTES.indexOf(current.note) : null;
  const isMatch = detectedNote !== null && targetPc !== null && detectedNote.midi % 12 === targetPc;

  const nextPrompt = useCallback(() => {
    if (shouldListenRef.current) record("skipped", null);
    setCurrent({
      note: pickRandom(NOTES),
      string: pickRandom(activeStrings),
    });
  }, [activeStrings, record]);

  // Grace period: after each prompt change, wait 0.5s before listening again.
  const [ready, setReady] = useState(true);

  useEffect(() => {
    if (!current) return;
    promptAtRef.current = performance.now();
    prevPcRef.current = lastPcRef.current;
    lastPcRef.current = NOTES.indexOf(current.note);
    missedRef.current = false;
    recordedRef.current = false;
    setReady(false);

    // With the voice on, don't listen while it speaks (the mic would hear it),
    // and time the answer from the end of the announcement.
    if (voiceRef.current && speechSupported()) {
      let timer: ReturnType<typeof setTimeout>;
      const open = () => {
        timer = setTimeout(() => {
          promptAtRef.current = performance.now();
          setReady(true);
        }, 400);
      };
      const stop = speak(
        `${noteToSpeech(current.note)}. On the ${stringToSpeech(current.string, instrument)}.`,
        open,
        voiceURIRef.current || null,
      );
      const fallback = setTimeout(open, 6000);
      return () => {
        stop();
        clearTimeout(timer);
        clearTimeout(fallback);
      };
    }

    const t = setTimeout(() => setReady(true), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // Turning the voice off (or leaving the page) silences it right away.
  useEffect(() => {
    if (!voice) cancelSpeech();
  }, [voice]);
  useEffect(() => () => cancelSpeech(), []);

  // Auto-advance once the correct note has been detected for 150ms.
  useEffect(() => {
    if (!isMatch || !ready) return;
    record(missedRef.current ? "assisted" : "first", performance.now() - promptAtRef.current);
    setCount(c => c + 1);
    const t = setTimeout(() => nextPrompt(), 150);
    return () => clearTimeout(t);
  }, [isMatch, ready, nextPrompt, record]);

  // A wrong note heard after the grace period means it wasn't right first time.
  // Only a wrong note that is *held* counts: brief flickers from the pick
  // attack, octave glitches and the previous note still ringing are ignored.
  useEffect(() => {
    if (!ready || !detectedNote || isMatch) return;
    const pc = detectedNote.midi % 12;
    if (pc === prevPcRef.current) return;
    const t = setTimeout(() => { missedRef.current = true; }, WRONG_HOLD_MS);
    return () => clearTimeout(t);
  }, [ready, detectedNote, isMatch]);

  const toggleString = (s: StringName) => {
    setSelected(prev => ({ ...prev, [s]: !prev[s] }));
  };

  const resetStats = () => {
    const empty: StatsStore = { cells: { guitar: {}, bass: {} }, bestStreak: { guitar: 0, bass: 0 } };
    saveStats(empty);
    setStats(empty);
  };

  const reset = () => {
    recordedRef.current = true;
    setSelected(Object.fromEntries(STRINGS.map(s => [s, true])) as Record<StringName, boolean>);
    setCurrent(null);
    setCount(0);
  };

  const matched = started && shouldListen && ready && isMatch;
  const btnPrimary =
    "rounded-xl px-8 py-3.5 text-base font-bold text-[#1a1204] bg-indigo-500 hover:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors active:scale-95";
  const btnSecondary =
    "rounded-xl px-8 py-3.5 text-base font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-transparent dark:border dark:border-[#333847] hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors active:scale-95";

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
    <div className="w-full bg-gray-50 dark:bg-gray-900 dark:border dark:border-[#23262f] rounded-3xl shadow-md p-6 sm:p-8 flex flex-col gap-6">
      {/* Header: title + counter */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-gray-900 dark:text-white">Find the fret</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Play the note on the string shown. Right note, next prompt.
          </p>
        </div>
        {started && (
          <div className="flex flex-col items-center rounded-xl bg-white dark:bg-gray-950/60 border border-gray-200 dark:border-[#23262f] px-4 py-2 min-w-[5rem]">
            <span className="font-display text-2xl font-bold leading-tight text-indigo-500">{count}</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">Found</span>
          </div>
        )}
      </div>

      {/* Strings + listening */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-2" role="group" aria-label="Strings to practise">
          <span className="mr-1 text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Strings</span>
          {STRINGS.map(s => (
            <button
              key={s}
              onClick={() => toggleString(s)}
              aria-pressed={selected[s]}
              className={`h-9 w-9 rounded-lg text-sm font-bold transition-colors ${
                selected[s]
                  ? "bg-indigo-500 text-[#1a1204]"
                  : "bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-300 dark:hover:bg-gray-700"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {canSpeak && (
          <button
            role="switch"
            aria-checked={voice}
            onClick={() => setVoice(v => !v)}
            className="flex items-center gap-3 text-sm font-medium text-gray-600 dark:text-gray-300"
          >
            <span className={`relative h-6 w-11 rounded-full transition-colors ${voice ? "bg-indigo-500" : "bg-gray-300 dark:bg-gray-700"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${voice ? "left-[22px]" : "left-0.5"}`} />
            </span>
            Say the note out loud
          </button>
        )}

        <span className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
          <span className={`h-2.5 w-2.5 rounded-full ${monitor ? "bg-green-400" : "bg-red-500"}`} aria-hidden />
          {monitor ? "Listening via Monitor" : "Activate the monitor to detect notes"}
        </span>
      </div>

      {canSpeak && voice && voices.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
          <label className="flex items-center gap-2">
            Voice
            <select
              value={voiceURI}
              onChange={e => setVoiceURI(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <option value="">Automatic (US English)</option>
              {voices.map(v => (
                <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>
              ))}
            </select>
          </label>
          <button
            onClick={() => speak("Aa. Bee. See. Dee. Ee. Eff. Gee.", () => {}, voiceURI || null)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 dark:border-[#333847] dark:text-gray-200 dark:hover:bg-gray-800"
          >
            Test voice
          </button>
        </div>
      )}

      {/* Prompt stage */}
      <div
        className={`flex min-h-[22rem] flex-col items-center justify-center gap-2 rounded-2xl border-2 px-6 py-8 text-center transition-colors duration-150 ${
          matched
            ? "border-green-400 bg-green-400/10"
            : "border-gray-200 bg-white dark:border-[#23262f] dark:bg-gray-950/50"
        }`}
        aria-live="polite"
      >
        {started && current ? (
          <>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-400">Find</span>
            <span
              className={`font-display text-[9rem] leading-none font-bold tracking-tighter transition-colors ${
                matched ? "text-green-400" : "text-amber-500"
              }`}
            >
              {current.note}
            </span>
            <span className="flex items-center gap-3 text-xl text-gray-600 dark:text-gray-300">
              on the
              <b className="inline-flex h-10 min-w-10 items-center justify-center rounded-lg bg-indigo-500/15 px-3 font-display text-indigo-600 dark:text-indigo-400">
                {current.string}
              </b>
              string
            </span>

            {shouldListen && (
              <div className="mt-4 flex h-9 items-center">
                {micError ? (
                  <span className="rounded-full bg-red-400/15 px-4 py-1.5 text-sm font-semibold text-red-500 dark:text-red-400">
                    Input error: {micError}
                  </span>
                ) : !ready ? (
                  <span className="rounded-full border border-gray-200 px-4 py-1.5 text-sm text-gray-400 dark:border-[#2a2e3a]">
                    Get ready…
                  </span>
                ) : detectedNote ? (
                  <span
                    className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                      isMatch
                        ? "bg-green-400/15 text-green-600 dark:text-green-400"
                        : "bg-red-400/15 text-red-600 dark:text-red-400"
                    }`}
                  >
                    Heard {NOTES[detectedNote.midi % 12]} · {isMatch ? "correct" : "try again"}
                  </span>
                ) : (
                  <span className="rounded-full border border-gray-200 px-4 py-1.5 text-sm text-gray-400 dark:border-[#2a2e3a]">
                    {stream ? "Listening for your note" : "Connecting…"}
                  </span>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <span className="font-display text-7xl font-bold leading-none text-gray-300 dark:text-gray-700" aria-hidden>?</span>
            <p className="mt-3 max-w-xs text-sm text-gray-500 dark:text-gray-400">
              You'll get a note and a string at random. Find it on your {instrument} and play it.
            </p>
          </>
        )}
      </div>

      {/* Buttons */}
      <div className="flex justify-center gap-3">
        {started ? (
          <>
            <button onClick={nextPrompt} disabled={activeStrings.length === 0} className={btnPrimary}>
              Next
            </button>
            <button onClick={reset} className={btnSecondary}>Reset</button>
          </>
        ) : (
          <button onClick={nextPrompt} disabled={activeStrings.length === 0} className={btnPrimary}>
            Start
          </button>
        )}
      </div>
    </div>
      <FretStats stats={stats} instrument={instrument} onReset={resetStats} />
    </div>
  );
}
