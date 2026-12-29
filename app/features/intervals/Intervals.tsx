import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useI18n } from "@/i18n/I18nProvider";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useInstrument } from "@/providers/InstrumentProvider";
import { useChordSynth } from "@/features/wheel/useChordSynth";
import {
  CHORDS, DEGREES, LAST_FRET, OPEN_MIDI, ROOTS, STEPS, STRING_NAMES,
  chordRoot, defaultShape, findShapes, spell,
  type ChordDef, type ChordId, type Step, type VoicingDef,
} from "./intervals-theory";

type Filter = "all" | "blues" | "shell";
const FILTERS: Record<Filter, number[] | null> = {
  all: null,
  blues: [0, 3, 5, 6, 7, 10],
  shell: [0, 4, 10],
};
const isPc = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 12;

const card = "rounded-3xl bg-white dark:bg-gray-800 shadow-xl p-4 sm:p-6";
const chip = (on: boolean) =>
  `rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors active:scale-95 ${
    on ? "bg-indigo-500 text-[#1a1204]" : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-700"
  }`;

function cellColor(semis: number) {
  if (semis === 0) return "bg-indigo-500 text-[#1a1204]";
  if (semis === 5 || semis === 7) return "bg-green-400 text-[#06231f]";
  return "bg-gray-100 text-gray-900 dark:bg-gray-700 dark:text-white";
}

export default function Intervals() {
  const { t } = useI18n();
  const x = t.intervals;
  const { instrument } = useInstrument();
  const { ready } = useChordSynth();
  const [keyPc, setKeyPc] = usePersistentState<number>("metrodrum-intervals-key", 2, isPc);
  const [step, setStep] = useState<Step>("I");
  const [filter, setFilter] = useState<Filter>("all");
  const [active, setActive] = useState<{ id: ChordId; index: number | null } | null>(null);
  const [inversions, setInversions] = useState<Partial<Record<ChordId, number>>>({});
  const boardRef = useRef<HTMLElement>(null);

  const open = OPEN_MIDI[instrument];
  const names = STRING_NAMES[instrument];
  const root = chordRoot(keyPc, step);

  const play = async (midis: number[]) => {
    try {
      (await ready())(midis, "d");
    } catch { /* audio unavailable */ }
  };

  /** A chord in its chosen inversion. */
  const inverted = (c: ChordDef, n = inversions[c.id] ?? 0): VoicingDef => ({ ...c, tones: c.inversions[n] });
  const defOf = (id: ChordId) => inverted(CHORDS.find(c => c.id === id)!);

  // The chord on show, if any, resolved against the current chord and instrument.
  const def = active ? defOf(active.id) : null;
  const shapes = def ? findShapes(open, root.pc, def) : [];
  const index = def && shapes.length ? (active!.index ?? defaultShape(shapes, def)) % shapes.length : 0;
  const voicingShape = shapes[index] ?? null;

  const shape = def && voicingShape ? { ...voicingShape, tones: def.tones } : null;
  const highlighting = shape !== null;
  const lastFret = Math.max(LAST_FRET, ...(shape?.frets ?? []));
  const frets = Array.from({ length: lastFret + 1 }, (_, i) => i);

  const clearShapes = () => setActive(null);
  const toBoard = () => boardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });

  const pickCell = (string: number, fret: number) => {
    const midi = open[string] + fret;
    setKeyPc(midi % 12);
    setStep("I");
    clearShapes();
    void play([midi]);
  };

  const showShape = (d: VoicingDef, list: ReturnType<typeof findShapes>, i: number) => {
    clearShapes();
    setActive({ id: d.id, index: i });
    void play(list[i].frets.map((f, n) => open[list[i].strings[n]] + f));
    toBoard();
  };

  const show = (id: ChordId, next: boolean) => {
    const d = defOf(id);
    const list = findShapes(open, root.pc, d);
    if (!list.length) return;
    const current = active?.id === id ? (active.index ?? defaultShape(list, d)) : defaultShape(list, d);
    showShape(d, list, (current + (next ? 1 : 0)) % list.length);
  };

  const invert = (c: ChordDef, n: number) => {
    setInversions(all => ({ ...all, [c.id]: n }));
    const d = inverted(c, n);
    const list = findShapes(open, root.pc, d);
    if (list.length) showShape(d, list, defaultShape(list, d));
  };

  const voicingCard = (v: VoicingDef, title: string, desc: string, extra?: ReactNode) => {
    const list = findShapes(open, root.pc, v);
    const on = active?.id === v.id;
    const s = list[on ? index : defaultShape(list, v)];
    return (
      <li key={v.id} className={`flex flex-col gap-1.5 rounded-xl border-2 bg-gray-50 p-3 dark:bg-gray-900 ${on ? "border-indigo-500" : "border-transparent"}`}>
        <div className="flex items-baseline justify-between gap-2">
          <b className="text-gray-900 dark:text-white">{title}</b>
          <span className="shrink-0 text-sm font-semibold text-indigo-500">{v.tones.map(n => n.label).join(" – ")}</span>
        </div>
        <p className="text-sm text-gray-800 dark:text-gray-200">
          {v.tones.map(n => spell(root, n.semis, n.letterSteps)).join(" – ")}
          {s && <span className="text-gray-500 dark:text-gray-400"> · {s.strings.map((str, n) => x.position(names[str], s.frets[n])).join(", ")}</span>}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">{desc}</p>
        {extra}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <button type="button" className={chip(on)} disabled={!s} onClick={() => show(v.id, false)}>🔊 {x.show}</button>
          {list.length > 1 && (
            <button type="button" className={chip(false)} onClick={() => show(v.id, true)}>
              {x.otherPosition}{on ? ` (${index + 1}/${list.length})` : ""}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="flex justify-center py-8 px-0 sm:px-4">
      <div className="flex w-full max-w-5xl min-w-0 flex-col gap-5">
        <header>
          <h1 className="font-display text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{x.title(root.name)}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{x.subtitle}</p>
        </header>

        <section ref={boardRef} className={`${card} scroll-mt-4`}>
          <div className="mb-3 flex flex-wrap items-center gap-1" role="group" aria-label={x.rootLabel}>
            <span className="mr-1 text-sm font-semibold text-gray-500 dark:text-gray-400">{x.rootLabel}</span>
            {ROOTS.map(r => (
              <button
                key={r.pc} type="button" aria-pressed={r.pc === keyPc} className={chip(r.pc === keyPc)}
                onClick={() => { setKeyPc(r.pc); setStep("I"); }}
              >
                {r.name}
              </button>
            ))}
          </div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={x.chordLabel}>
              <span className="mr-1 text-sm font-semibold text-gray-500 dark:text-gray-400">{x.chordLabel}</span>
              {STEPS.map(s => (
                <button key={s} type="button" aria-pressed={s === step} className={chip(s === step)} onClick={() => setStep(s)}>
                  {s} · {chordRoot(keyPc, s).name}7
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label={x.showLabel}>
              {(Object.keys(FILTERS) as Filter[]).map(f => (
                <button
                  key={f} type="button" aria-pressed={!highlighting && f === filter} className={chip(!highlighting && f === filter)}
                  onClick={() => { setFilter(f); clearShapes(); }}
                >
                  {x.filters[f]}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto p-1">
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `28px repeat(${frets.length}, minmax(0, 1fr))`, minWidth: frets.length * 52 }}
            >
              <span className="sticky left-0 z-10 bg-white dark:bg-gray-800" />
              {frets.map(f => (
                <span key={f} className={`text-center text-xs font-semibold ${f === 5 ? "text-indigo-500" : "text-gray-500 dark:text-gray-400"}`}>
                  {f === 0 ? x.open : f}
                </span>
              ))}
              {names.map((_, i) => names.length - 1 - i).map(s => (
                <div key={s} className="contents">
                  <span className="sticky left-0 z-10 flex items-center justify-center bg-white text-sm font-bold text-gray-600 dark:bg-gray-800 dark:text-gray-400">{names[s]}</span>
                  {frets.map(f => {
                    const semis = (open[s] + f - root.pc + 120) % 12;
                    const n = shape ? shape.strings.indexOf(s) : -1;
                    const inShape = n >= 0 && shape!.frets[n] === f;
                    const shown = highlighting ? inShape : !FILTERS[filter] || FILTERS[filter]!.includes(semis);
                    const toneInShape = inShape ? shape!.tones[n] : null;
                    const degree = toneInShape?.label ?? DEGREES[semis];
                    const note = toneInShape ? spell(root, toneInShape.semis, toneInShape.letterSteps) : spell(root, semis);
                    return (
                      <button
                        key={f} type="button" onClick={() => pickCell(s, f)}
                        aria-label={x.cellAria(names[s], f, note, degree)}
                        className={`flex h-11 flex-col items-center justify-center rounded-lg leading-none transition-opacity active:scale-95 ${cellColor(semis)} ${shown ? "" : "opacity-15"} ${inShape ? "ring-2 ring-indigo-500 ring-offset-1 ring-offset-white dark:ring-offset-gray-800" : ""} ${f === 0 ? "mr-1" : ""}`}
                      >
                        <span className="text-base font-bold">{degree}</span>
                        <span className="text-[11px]">{note}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{x.legend}</p>
        </section>

        <section className={card}>
          <h2 className="font-bold text-gray-900 dark:text-white">{x.chords.title(root.name)}</h2>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{x.chords.intro}</p>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CHORDS.map(c => {
              const info = x.chords.items[c.id];
              const n = inversions[c.id] ?? 0;
              const bass = c.inversions[n][0];
              const slash = n ? `/${spell(root, bass.semis, bass.letterSteps)}` : "";
              return voicingCard(inverted(c), `${root.name}${c.symbol}${slash} · ${info.name}`, info.desc, (
                <div className="flex flex-wrap gap-1" role="group" aria-label={x.chords.inversionLabel}>
                  {c.inversions.map((_, i) => (
                    <button key={i} type="button" aria-pressed={i === n} className={`${chip(i === n)} !px-2`} onClick={() => invert(c, i)}>
                      {x.chords.inversions[i]}
                    </button>
                  ))}
                </div>
              ));
            })}
          </ol>
        </section>

        <section className={card}>
          <h2 className="mb-2 font-bold text-gray-900 dark:text-white">{x.tipsTitle}</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-gray-600 dark:text-gray-300">
            {x.tips.map(tip => <li key={tip}>{tip}</li>)}
          </ul>
          <Link to="/blues" className="mt-3 inline-block text-sm font-semibold text-indigo-500 underline">{x.toBacking}</Link>
        </section>
      </div>
    </div>
  );
}
