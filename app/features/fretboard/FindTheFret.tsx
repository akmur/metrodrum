import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInput } from "@/providers/InputProvider";
import { useInstrument } from "@/providers/InstrumentProvider";
import { usePitchDetector } from "./usePitchDetector";
import FretDiagram from "./FretDiagram";
import {
  NOTES,
  STRINGS_BY_INSTRUMENT,
  avgMs,
  cellKey,
  firstTryRate,
  fretFor,
  loadStats,
  pickPrompt,
  recordResult,
  saveStats,
  withBestStreak,
  type NoteName,
  type Outcome,
  type StatsStore,
} from "./fret-stats";

type Status = "idle" | "asking" | "solved" | "revealed";
interface Session { solved: number; streak: number; totalMs: number; timed: number }
const EMPTY_SESSION: Session = { solved: 0, streak: 0, totalMs: 0, timed: 0 };

const LISTEN_KEY = "metrodrum-fret-listen";
const GRACE_MS = 500;
const ADVANCE_MS = 1000;

const allSelected = (strings: readonly string[]) =>
  Object.fromEntries(strings.map(s => [s, true])) as Record<string, boolean>;

const fmtSec = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)}s`);

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="flex flex-col items-center rounded-xl bg-white dark:bg-gray-700/60 px-4 py-2 min-w-[5.5rem]">
      <span className="text-2xl font-bold text-gray-900 dark:text-white leading-tight">{value}</span>
      <span className="text-[10px] uppercase tracking-wider text-gray-400 dark:text-gray-500">{label}</span>
      {sub && <span className="text-[10px] text-gray-400 dark:text-gray-500">{sub}</span>}
    </div>
  );
}

export default function FindTheFret() {
  const { instrument } = useInstrument();
  const STRINGS = STRINGS_BY_INSTRUMENT[instrument];

  const [selected, setSelected] = useState<Record<string, boolean>>(() => allSelected(STRINGS));
  const [current, setCurrent] = useState<{ note: NoteName; string: string } | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [session, setSession] = useState<Session>(EMPTY_SESSION);
  const [stats, setStats] = useState<StatsStore>(loadStats);
  const [confirmReset, setConfirmReset] = useState(false);
  // Microphone listening is on by default; the choice is remembered.
  const [listen, setListen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem(LISTEN_KEY) !== "0";
  });

  const startRef = useRef(0);
  const wrongSeenRef = useRef(false);
  const [lastMs, setLastMs] = useState<number | null>(null);

  const { stream, acquireStream, releaseStream, monitor, error: inputError } = useInput();

  const activeStrings = useMemo(() => STRINGS.filter(s => selected[s]), [STRINGS, selected]);
  const started = status !== "idle";

  // Monitoring already implies listening; the checkbox is only needed otherwise.
  const shouldListen = listen || monitor;
  const { note: detectedNote, error: detectionError } = usePitchDetector(
    shouldListen && started,
    stream,
    instrument,
  );
  const micError = inputError ?? detectionError;

  // Only open the input once a session has started (avoids a permission prompt on page load).
  useEffect(() => {
    if (!shouldListen || !started) return;
    acquireStream();
    return () => releaseStream();
  }, [shouldListen, started, acquireStream, releaseStream]);

  useEffect(() => { saveStats(stats); }, [stats]);
  useEffect(() => {
    window.localStorage.setItem(LISTEN_KEY, listen ? "1" : "0");
  }, [listen]);

  // Switching instrument resets the string selection and the running session.
  useEffect(() => {
    setSelected(allSelected(STRINGS));
    setCurrent(null);
    setStatus("idle");
    setSession(EMPTY_SESSION);
  }, [STRINGS]);

  const targetPc = current ? NOTES.indexOf(current.note) : null;
  const isMatch = detectedNote !== null && targetPc !== null && detectedNote.midi % 12 === targetPc;

  // Grace period: after each prompt, wait before listening so the previous note's decay is ignored.
  const [ready, setReady] = useState(true);
  useEffect(() => {
    if (!current) return;
    setReady(false);
    const t = setTimeout(() => setReady(true), GRACE_MS);
    return () => clearTimeout(t);
  }, [current]);

  const nextPrompt = useCallback(() => {
    if (activeStrings.length === 0) return;
    setCurrent(prev => pickPrompt(activeStrings, stats.cells[instrument], prev));
    setStatus("asking");
    wrongSeenRef.current = false;
    startRef.current = performance.now();
  }, [activeStrings, stats, instrument]);

  const finish = useCallback((outcome: Outcome) => {
    if (!current) return;
    const ms = performance.now() - startRef.current;
    setLastMs(ms);
    const nextStreak = outcome === "first" ? session.streak + 1 : 0;
    setStats(prev =>
      withBestStreak(recordResult(prev, instrument, current.string, current.note, outcome, ms), instrument, nextStreak),
    );
    setSession(prev => ({
      solved: prev.solved + (outcome === "skipped" ? 0 : 1),
      streak: nextStreak,
      totalMs: prev.totalMs + (outcome === "skipped" ? 0 : ms),
      timed: prev.timed + (outcome === "skipped" ? 0 : 1),
    }));
  }, [current, instrument, session.streak]);

  // Correct note heard.
  useEffect(() => {
    if (status !== "asking" || !shouldListen || !ready || !isMatch) return;
    finish(wrongSeenRef.current ? "assisted" : "first");
    setStatus("solved");
  }, [status, shouldListen, ready, isMatch, finish]);

  // Remember that a wrong note was played before the right one.
  useEffect(() => {
    if (status === "asking" && shouldListen && ready && detectedNote && !isMatch) {
      wrongSeenRef.current = true;
    }
  }, [status, shouldListen, ready, detectedNote, isMatch]);

  // Auto-advance after a correct answer.
  useEffect(() => {
    if (status !== "solved") return;
    const t = setTimeout(nextPrompt, ADVANCE_MS);
    return () => clearTimeout(t);
  }, [status, nextPrompt]);

  const reveal = () => { finish("skipped"); setStatus("revealed"); };
  const skip = () => { finish("skipped"); nextPrompt(); };
  const foundIt = () => { finish("first"); setStatus("solved"); };

  const toggleString = (s: string) => setSelected(prev => ({ ...prev, [s]: !prev[s] }));
  const endSession = () => { setCurrent(null); setStatus("idle"); setSession(EMPTY_SESSION); };
  const resetStats = () => {
    if (!confirmReset) { setConfirmReset(true); return; }
    setStats(prev => ({
      cells: { ...prev.cells, [instrument]: {} },
      bestStreak: { ...prev.bestStreak, [instrument]: 0 },
    }));
    setConfirmReset(false);
  };

  const answerFret = current ? fretFor(instrument, current.string, current.note) : null;
  const showAnswer = status === "solved" || status === "revealed";
  const sessionAvg = session.timed > 0 ? session.totalMs / session.timed : null;
  const btnPrimary =
    "rounded-xl px-7 py-3 text-base font-bold text-[#1a1204] bg-indigo-500 hover:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors";
  const btnSecondary =
    "rounded-xl px-7 py-3 text-base font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-transparent dark:border dark:border-[#333847] hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors";

  return (
    <div className="w-full max-w-5xl flex flex-col gap-6">
      <div className="bg-gray-50 dark:bg-gray-900 dark:border dark:border-[#23262f] rounded-2xl shadow-md p-6 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 tracking-tight">Find the fret</h2>
          <div className="flex gap-2">
            <Stat label="Solved" value={session.solved} />
            <Stat label="Streak" value={session.streak} sub={`best ${stats.bestStreak[instrument]}`} />
            <Stat label="Avg time" value={fmtSec(sessionAvg)} />
          </div>
        </div>

        {/* Strings + input */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mr-1">
              Strings
            </span>
            {STRINGS.map(s => (
              <button
                key={s}
                onClick={() => toggleString(s)}
                aria-pressed={selected[s]}
                className={`h-8 w-8 rounded-lg text-sm font-bold transition-colors ${
                  selected[s]
                    ? "bg-indigo-500 text-white"
                    : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {monitor ? (
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Monitoring is on — listening automatically (settings in Monitor).
            </span>
          ) : (
            <label className="flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 select-none cursor-pointer">
              <input
                type="checkbox"
                checked={listen}
                onChange={e => setListen(e.target.checked)}
                className="w-4 h-4 accent-indigo-500"
              />
              Listen to my {instrument}
            </label>
          )}
        </div>

        <FretDiagram
          strings={STRINGS}
          selected={selected}
          target={current?.string ?? null}
          answerFret={showAnswer ? answerFret : null}
          tone={status === "solved" ? "correct" : status === "revealed" ? "reveal" : null}
        />

        {/* Prompt */}
        {started && current && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-400">Find</span>
            <span className="font-display text-[8rem] leading-none font-bold text-amber-500 tracking-tighter">{current.note}</span>
            <span className="text-lg text-gray-600 dark:text-gray-300">
              on the <strong className="text-indigo-600 dark:text-indigo-400">{current.string}</strong> string
            </span>

            {shouldListen && (
              <div className="mt-2 min-h-7">
                {micError ? (
                  <span className="text-sm text-red-500 dark:text-red-400">Input error: {micError}</span>
                ) : status === "solved" ? (
                  <span className="text-xl font-bold text-green-600 dark:text-green-400">
                    ✓ Fret {answerFret === 0 ? "0 / 12" : answerFret} · {fmtSec(lastMs)}
                  </span>
                ) : !ready ? (
                  <span className="text-sm text-gray-400 dark:text-gray-500">Get ready…</span>
                ) : detectedNote ? (
                  <span className={`text-xl font-bold ${isMatch ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                    {NOTES[detectedNote.midi % 12]} {isMatch ? "✓" : "✗"}
                  </span>
                ) : (
                  <span className="text-sm text-gray-400 dark:text-gray-500">
                    {stream ? "Listening…" : "Connecting…"}
                  </span>
                )}
              </div>
            )}

            {status === "revealed" && (
              <span className="mt-2 text-lg font-semibold text-amber-500">
                Fret {answerFret === 0 ? "0 / 12" : answerFret}
              </span>
            )}
          </div>
        )}

        {/* Buttons */}
        <div className="flex flex-wrap justify-center gap-3">
          {status === "idle" && (
            <button onClick={nextPrompt} disabled={activeStrings.length === 0} className={btnPrimary}>
              Start
            </button>
          )}
          {status === "asking" && (
            <>
              {!shouldListen && <button onClick={foundIt} className={btnPrimary}>I found it</button>}
              <button onClick={reveal} className={shouldListen ? btnPrimary : btnSecondary}>Show answer</button>
              <button onClick={skip} className={btnSecondary}>Skip</button>
            </>
          )}
          {(status === "solved" || status === "revealed") && (
            <button onClick={nextPrompt} className={btnPrimary}>Next</button>
          )}
          {started && <button onClick={endSession} className={btnSecondary}>End session</button>}
        </div>
      </div>

      {/* Weak spots */}
      <div className="bg-gray-50 dark:bg-gray-900 dark:border dark:border-[#23262f] rounded-2xl shadow-md p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100">Your weak spots</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Notes you miss or answer slowly come up more often. Green = usually right first try.
            </p>
          </div>
          <button onClick={resetStats} onBlur={() => setConfirmReset(false)} className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-red-500">
            {confirmReset ? "Click again to confirm" : "Reset stats"}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th />
                {NOTES.map(n => (
                  <th key={n} className="w-10 font-semibold text-gray-500 dark:text-gray-400">{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...STRINGS].reverse().map(s => (
                <tr key={s}>
                  <th className="pr-2 text-right font-semibold text-gray-500 dark:text-gray-400">{s}</th>
                  {NOTES.map(n => {
                    const cell = stats.cells[instrument][cellKey(s, n)];
                    const rate = firstTryRate(cell);
                    const tone =
                      rate === null ? "bg-gray-200 dark:bg-gray-700"
                      : rate >= 0.8 ? "bg-green-400/80"
                      : rate >= 0.5 ? "bg-amber-400/80"
                      : "bg-red-400/80";
                    return (
                      <td
                        key={n}
                        className={`h-7 rounded ${tone}`}
                        title={
                          cell
                            ? `${s} string, ${n}: ${cell.firstTry}/${cell.shown} first try, avg ${fmtSec(avgMs(cell))}`
                            : `${s} string, ${n}: not asked yet`
                        }
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
