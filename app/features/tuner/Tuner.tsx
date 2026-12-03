import { useI18n } from "@/i18n/I18nProvider";
import { useEffect } from "react";
import { useInput } from "@/providers/InputProvider";
import { useInstrument } from "@/providers/InstrumentProvider";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useTuner } from "./useTuner";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** Standard tuning, low → high, as MIDI numbers. */
const TUNING: Record<"guitar" | "bass", { label: string; midi: number }[]> = {
  guitar: [
    { label: "E", midi: 40 }, { label: "A", midi: 45 }, { label: "D", midi: 50 },
    { label: "G", midi: 55 }, { label: "B", midi: 59 }, { label: "e", midi: 64 },
  ],
  bass: [
    { label: "E", midi: 28 }, { label: "A", midi: 33 }, { label: "D", midi: 38 }, { label: "G", midi: 43 },
  ],
};

const IN_TUNE_CENTS = 5;
const TICKS = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

export default function Tuner() {
  const { t } = useI18n();
  const { instrument } = useInstrument();
  const { stream, acquireStream, releaseStream, error: inputError } = useInput();
  const [a4, setA4] = usePersistentState<number>(
    "metrodrum-tuner-a4", 440,
    (v): v is number => typeof v === "number" && v >= 415 && v <= 466,
  );

  // The tuner always listens while this page is open.
  useEffect(() => {
    acquireStream();
    return () => releaseStream();
  }, [acquireStream, releaseStream]);

  const { reading, error: tunerError } = useTuner(true, stream, instrument, a4);
  const error = inputError ?? tunerError;

  const strings = TUNING[instrument];
  // The string being tuned: the closest one to what you're playing.
  const nearest = reading
    ? strings.reduce((best, s) => (Math.abs(s.midi - reading.midi) < Math.abs(best.midi - reading.midi) ? s : best))
    : null;

  const cents = reading?.cents ?? 0;
  const inTune = reading !== null && Math.abs(cents) <= IN_TUNE_CENTS;
  const name = reading ? NOTE_NAMES[((reading.midi % 12) + 12) % 12] : null;
  const octave = reading ? Math.floor(reading.midi / 12) - 1 : null;
  const needle = Math.max(-50, Math.min(50, cents));

  const hint = !reading
    ? stream ? t.tuner.playString : t.tuner.connecting
    : inTune ? t.tuner.inTune : cents < 0 ? t.tuner.tooLow : t.tuner.tooHigh;

  const accent = inTune ? "text-green-400" : "text-amber-500";

  return (
    <div className="w-full max-w-3xl bg-gray-50 dark:bg-gray-900 dark:border dark:border-[#23262f] rounded-3xl shadow-md p-6 sm:p-8 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-gray-900 dark:text-white">{t.tuner.title}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t.tuner.subtitle(instrument)}
          </p>
        </div>
        <div className="flex items-center gap-2" role="group" aria-label={t.tuner.reference}>
          <button
            onClick={() => setA4(Math.max(415, a4 - 1))}
            aria-label={t.tuner.lower}
            className="h-9 w-9 rounded-full text-lg font-bold text-gray-700 dark:text-gray-200 dark:border dark:border-[#333847] bg-gray-100 dark:bg-transparent hover:bg-gray-200 dark:hover:bg-gray-800"
          >−</button>
          <div className="min-w-16 text-center leading-tight">
            <div className="font-display text-lg font-bold text-gray-900 dark:text-white">{a4} Hz</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t.note("A")}4</div>
          </div>
          <button
            onClick={() => setA4(Math.min(466, a4 + 1))}
            aria-label={t.tuner.raise}
            className="h-9 w-9 rounded-full text-lg font-bold text-gray-700 dark:text-gray-200 dark:border dark:border-[#333847] bg-gray-100 dark:bg-transparent hover:bg-gray-200 dark:hover:bg-gray-800"
          >+</button>
        </div>
      </div>

      {/* Display */}
      <div
        className={`flex min-h-[24rem] flex-col items-center justify-center gap-5 rounded-2xl border-2 px-6 py-8 text-center transition-colors duration-150 ${
          inTune
            ? "border-green-400 bg-green-400/10"
            : "border-gray-200 bg-white dark:border-[#23262f] dark:bg-gray-950/50"
        }`}
        aria-live="polite"
      >
        <div className="flex items-start justify-center">
          <span className={`font-display ${name && t.note(name).length > 2 ? "text-[5.5rem] sm:text-[9rem]" : "text-[9rem]"} leading-none font-bold tracking-tighter transition-colors ${reading ? accent : "text-gray-300 dark:text-gray-700"}`}>
            {name ? t.note(name) : "–"}
          </span>
          {octave !== null && (
            <span className="mt-4 font-display text-3xl font-semibold text-gray-400">{octave}</span>
          )}
        </div>

        {/* Cents gauge */}
        <div className="w-full max-w-lg">
          <div className="relative h-14">
            <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gray-200 dark:bg-gray-800" />
            {/* in-tune zone */}
            <div
              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-green-400/40"
              style={{ left: `${50 - IN_TUNE_CENTS}%`, width: `${IN_TUNE_CENTS * 2}%` }}
            />
            {TICKS.map(t => (
              <span
                key={t}
                className={`absolute top-1/2 w-px -translate-x-1/2 -translate-y-1/2 ${
                  t === 0 ? "h-9 bg-gray-400" : "h-3 bg-gray-300 dark:bg-gray-700"
                }`}
                style={{ left: `${50 + t}%` }}
                aria-hidden
              />
            ))}
            {/* needle */}
            <span
              className={`absolute top-1/2 h-12 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-100 ${
                reading ? (inTune ? "bg-green-400" : "bg-amber-500") : "bg-gray-300 opacity-40 dark:bg-gray-700"
              }`}
              style={{ left: `${50 + (reading ? needle : 0)}%` }}
              aria-hidden
            />
          </div>
          <div className="mt-1 flex justify-between text-xs font-semibold text-gray-400">
            <span>{t.tuner.flat}</span>
            <span className="tabular-nums">
              {t.tuner.cents(reading ? `${cents > 0 ? "+" : ""}${Math.round(cents)}` : "0")}
            </span>
            <span>{t.tuner.sharp}</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <span
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${
              error
                ? "bg-red-400/15 text-red-500 dark:text-red-400"
                : inTune
                  ? "bg-green-400/15 text-green-600 dark:text-green-400"
                  : reading
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "border border-gray-200 font-normal text-gray-400 dark:border-[#2a2e3a]"
            }`}
          >
            {error ? t.common.inputError(error) : hint}
          </span>
          <span className="h-5 text-xs tabular-nums text-gray-400">
            {reading ? `${reading.freq.toFixed(1)} Hz` : ""}
          </span>
        </div>
      </div>

      {/* Strings */}
      <div className="flex flex-col gap-3">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">{t.tuner.strings}</span>
        <div className="flex flex-wrap justify-center gap-3">
          {strings.map(s => {
            const active = nearest?.midi === s.midi;
            const sOct = Math.floor(s.midi / 12) - 1;
            return (
              <div
                key={s.midi}
                className={`flex w-16 flex-col items-center rounded-xl border-2 py-2 transition-colors ${
                  active
                    ? inTune
                      ? "border-green-400 bg-green-400/10"
                      : "border-indigo-500 bg-indigo-500/10"
                    : "border-gray-200 dark:border-[#23262f]"
                }`}
              >
                <span className={`font-display text-xl font-bold ${active ? (inTune ? "text-green-400" : "text-indigo-500") : "text-gray-900 dark:text-white"}`}>
                  {t.note(NOTE_NAMES[s.midi % 12])}
                  <span className="text-xs font-semibold text-gray-400">{sOct}</span>
                </span>
                <span className="text-[10px] uppercase tracking-wider text-gray-400">{t.tuner.string(t.note(s.label))}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
