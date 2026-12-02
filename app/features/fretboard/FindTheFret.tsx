import { useCallback, useEffect, useMemo, useState } from "react";
import { useInput } from "@/providers/InputProvider";
import { useInstrument } from "@/providers/InstrumentProvider";
import { usePitchDetector } from "./usePitchDetector";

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
  const [listen, setListen] = useState(false);

  const {
    stream,
    acquireStream,
    releaseStream,
    monitor,
    error: inputError,
  } = useInput();

  const activeStrings = useMemo(() => STRINGS.filter(s => selected[s]), [STRINGS, selected]);

  // Monitoring already implies listening; the checkbox is only needed otherwise.
  const shouldListen = listen || monitor;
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

  const targetPc = current ? NOTES.indexOf(current.note) : null;
  const isMatch = detectedNote !== null && targetPc !== null && detectedNote.midi % 12 === targetPc;

  const nextPrompt = useCallback(() => {
    setCurrent({
      note: pickRandom(NOTES),
      string: pickRandom(activeStrings),
    });
  }, [activeStrings]);

  // Grace period: after each prompt change, wait 0.5s before listening again.
  const [ready, setReady] = useState(true);

  useEffect(() => {
    if (!current) return;
    setReady(false);
    const t = setTimeout(() => setReady(true), 500);
    return () => clearTimeout(t);
  }, [current]);

  // Auto-advance once the correct note has been detected for 150ms.
  useEffect(() => {
    if (!isMatch || !ready) return;
    const t = setTimeout(() => nextPrompt(), 150);
    return () => clearTimeout(t);
  }, [isMatch, ready, nextPrompt]);

  const toggleString = (s: StringName) => {
    setSelected(prev => ({ ...prev, [s]: !prev[s] }));
  };

  const reset = () => {
    setSelected(Object.fromEntries(STRINGS.map(s => [s, true])) as Record<StringName, boolean>);
    setCurrent(null);
  };

  return (
    <div className="w-full max-w-5xl bg-gray-50 dark:bg-gray-900 dark:border dark:border-[#23262f] rounded-2xl shadow-md p-6 flex flex-col gap-6">
      <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 tracking-tight">
        Find the fret
      </h2>

      {/* String checkboxes */}
      <div className="flex flex-col gap-3">
        <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
          Strings
        </span>
        <div className="flex flex-wrap gap-4">
          {STRINGS.map(s => (
            <label
              key={s}
              className="flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 select-none cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected[s]}
                onChange={() => toggleString(s)}
                className="w-4 h-4 accent-indigo-500"
              />
              {s}
            </label>
          ))}
        </div>

        {!monitor && (
          <>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 select-none cursor-pointer mt-2">
              <input
                type="checkbox"
                checked={listen}
                onChange={e => setListen(e.target.checked)}
                className="w-4 h-4 accent-indigo-500"
              />
              Listen to my {instrument}
            </label>
            <p className="ml-6 max-w-md text-xs text-gray-500 dark:text-gray-400">
              Detects the notes you play from your instrument and moves to the next
              prompt as soon as you hit the right one. Pick the input device in the
              Monitor menu.
            </p>
          </>
        )}

        {monitor && (
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Monitoring is on — listening automatically. Input settings are in the Monitor menu.
          </p>
        )}
      </div>

      {/* Prompt */}
      {started && current && (
        <div className="flex flex-col items-center gap-1 py-4">
          <span className="text-sm text-gray-400 dark:text-gray-500">Find</span>
          <span className="font-display text-[8rem] leading-none font-bold text-amber-500 tracking-tighter">
            {current.note}
          </span>
          <span className="text-lg text-gray-600 dark:text-gray-300">
            on the <strong className="text-indigo-600 dark:text-indigo-400">{current.string}</strong> string
          </span>

          {shouldListen && (
            <div className="mt-3">
              {micError ? (
                <span className="text-sm text-red-500 dark:text-red-400">
                  Input error: {micError}
                </span>
              ) : !ready ? (
                <span className="text-sm text-gray-400 dark:text-gray-500">
                  Get ready…
                </span>
              ) : detectedNote ? (
                <span
                  className={`text-xl font-bold ${
                    isMatch
                      ? "text-green-600 dark:text-green-400"
                      : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {NOTES[detectedNote.midi % 12]} {isMatch ? "✓" : "✗"}
                </span>
              ) : (
                <span className="text-sm text-gray-400 dark:text-gray-500">
                  {stream ? "Listening…" : "Connecting…"}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Buttons */}
      <div className="flex justify-center gap-3">
        {started ? (
          <>
            <button
              onClick={nextPrompt}
              disabled={activeStrings.length === 0}
              className="rounded-xl px-7 py-3 text-base font-bold text-[#1a1204] bg-indigo-500 hover:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
            <button
              onClick={reset}
              className="rounded-xl px-7 py-3 text-base font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-transparent dark:border dark:border-[#333847] hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors"
            >
              Reset
            </button>
          </>
        ) : (
          <button
            onClick={nextPrompt}
            disabled={activeStrings.length === 0}
            className="rounded-xl px-7 py-3 text-base font-bold text-[#1a1204] bg-indigo-500 hover:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Start
          </button>
        )}
      </div>
    </div>
  );
}
