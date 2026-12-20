import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { usePersistentState } from "@/hooks/usePersistentState";
import WheelChordDiagram from "./WheelChordDiagram";
import { useChordSynth, type Strum } from "./useChordSynth";
import {
  BORROWED, BORROWED_PROGRESSIONS, DIATONIC, FORMULA, PRESETS, chordOf, chordTones, isValidToken,
  keyAt, keyLabel, relativeLabel, scaleNotes, signature, voicingMidi, type Chord, type Fn, type Mode,
} from "./wheel-theory";

type Pattern = "one" | "pop";
const PATTERNS: Record<Pattern, [number, "d" | "u"][]> = {
  one: [[0, "d"]],
  pop: [[0, "d"], [1, "d"], [1.5, "u"], [2.5, "u"], [3, "d"], [3.5, "u"]],
};
const FN_STYLE: Record<Fn, { text: string; border: string }> = {
  T: { text: "text-green-500", border: "border-t-green-500" },
  S: { text: "text-sky-500", border: "border-t-sky-500" },
  D: { text: "text-red-400", border: "border-t-red-400" },
};
const KEY = "metrodrum-wheel-";
const isIdx = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 12;
const isMode = (v: unknown): v is Mode => v === "maj" || v === "min";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isBpm = (v: unknown): v is number => typeof v === "number" && v >= 50 && v <= 140;
const isPattern = (v: unknown): v is Pattern => v === "one" || v === "pop";
const isProg = (v: unknown): v is string[] => Array.isArray(v) && v.every(isValidToken);

const card = "rounded-3xl bg-white dark:bg-gray-800 shadow-xl p-5 sm:p-6";
const btn = "rounded-xl px-3.5 py-2 text-sm font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors active:scale-95 disabled:opacity-40";
const btnPrimary = "rounded-xl px-4 py-2 text-sm font-bold bg-indigo-500 text-[#1a1204] hover:bg-indigo-600 transition-colors active:scale-95";

function Seg<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
      {options.map(o => (
        <button
          key={String(o.v)} type="button" onClick={() => onChange(o.v)} aria-pressed={value === o.v}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
            value === o.v ? "bg-indigo-500 text-[#1a1204]" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function polar(r: number, a: number): [number, number] {
  const t = (a * Math.PI) / 180;
  return [r * Math.sin(t), -r * Math.cos(t)];
}
function wedge(r1: number, r2: number, a0: number, a1: number) {
  const p = (r: number, a: number) => polar(r, a).map(n => n.toFixed(2)).join(" ");
  return `M${p(r2, a0)}A${r2} ${r2} 0 0 1 ${p(r2, a1)}L${p(r1, a1)}A${r1} ${r1} 0 0 0 ${p(r1, a0)}Z`;
}

function Wheel({ idx, mode, onPick }: { idx: number; mode: Mode; onPick: (i: number) => void }) {
  const { t } = useI18n();
  const w = t.wheel;
  const [rot, setRot] = useState(-idx * 30);
  const rotRef = useRef(rot);
  useEffect(() => {
    const from = rotRef.current;
    const target = from + ((((-idx * 30 - from) % 360) + 540) % 360) - 180;
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / 450);
      const r = from + (target - from) * (1 - Math.pow(1 - p, 3));
      rotRef.current = r;
      setRot(r);
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [idx]);

  const maj = mode === "maj";
  const sig = signature(idx);
  const tags: [number, string][] = [[-30, maj ? "IV" : "iv"], [0, maj ? "I" : "i"], [30, maj ? "V" : "v"]];
  return (
    <svg viewBox="-165 -165 330 330" className="mx-auto block w-full max-w-[400px] touch-manipulation" role="group" aria-label={w.wheelAria}>
      <g transform={`rotate(${rot})`}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = i * 30, [kx, ky] = polar(123, a), [rx, ry] = polar(81, a), sel = i === idx;
          return (
            <g
              key={i} role="button" tabIndex={0} aria-label={keyLabel(i, mode)} aria-pressed={sel}
              className="cursor-pointer outline-none [&:focus-visible_path]:stroke-indigo-500"
              onClick={() => onPick(i)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(i); } }}
            >
              <path d={wedge(100, 146, a - 14.6, a + 14.6)} strokeWidth={1.5} className={`stroke-white dark:stroke-gray-800 ${sel ? "fill-gray-300 dark:fill-gray-600" : "fill-gray-100 dark:fill-gray-700 hover:fill-gray-200 dark:hover:fill-gray-600"}`} />
              <path d={wedge(64, 98, a - 14.6, a + 14.6)} strokeWidth={1.5} className={`stroke-white dark:stroke-gray-800 ${sel ? "fill-gray-200 dark:fill-gray-700" : "fill-gray-50 dark:fill-gray-900 hover:fill-gray-100 dark:hover:fill-gray-700"}`} />
              <text transform={`rotate(${-rot} ${kx} ${ky})`} x={kx} y={ky} textAnchor="middle" dominantBaseline="central" fontSize={15} fontWeight={600} className={`pointer-events-none ${sel ? "fill-indigo-500" : "fill-gray-800 dark:fill-gray-100"}`}>
                {keyLabel(i, mode)}
              </text>
              <text transform={`rotate(${-rot} ${rx} ${ry})`} x={rx} y={ry} textAnchor="middle" dominantBaseline="central" fontSize={11} className="pointer-events-none fill-gray-500 dark:fill-gray-400">
                {relativeLabel(i, mode)}
              </text>
            </g>
          );
        })}
      </g>
      <path d={wedge(100, 146, -44, 44)} fill="none" strokeWidth={2.2} className="pointer-events-none stroke-indigo-500" />
      <path d={wedge(64, 98, -14.6, 14.6)} fill="none" strokeWidth={2.2} className="pointer-events-none stroke-indigo-500" />
      {tags.map(([a, label]) => {
        const [x, y] = polar(155, a);
        return <text key={a} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={700} className="fill-indigo-500">{label}</text>;
      })}
      <circle r={60} className="fill-white dark:fill-gray-800" />
      <text y={-12} textAnchor="middle" dominantBaseline="central" fontSize={30} fontWeight={700} className="fill-gray-900 dark:fill-white">{keyLabel(idx, mode)}</text>
      <text y={12} textAnchor="middle" fontSize={10.5} className="fill-gray-500 dark:fill-gray-400">{maj ? w.major : w.minor}</text>
      <text y={28} textAnchor="middle" fontSize={10.5} className="fill-gray-500 dark:fill-gray-400">{w.accidentals(sig.count, sig.sharp)}</text>
    </svg>
  );
}

export default function ChordWheel() {
  const { t } = useI18n();
  const w = t.wheel;
  const [idx, setIdx] = usePersistentState<number>(KEY + "key", 0, isIdx);
  const [mode, setMode] = usePersistentState<Mode>(KEY + "mode", "maj", isMode);
  const [sev, setSev] = usePersistentState<boolean>(KEY + "sevenths", false, isBool);
  const [prog, setProg] = usePersistentState<string[]>(KEY + "prog", PRESETS.maj[0].tokens, isProg);
  const [bpm, setBpm] = usePersistentState<number>(KEY + "bpm", 90, isBpm);
  const [pattern, setPattern] = usePersistentState<Pattern>(KEY + "pattern", "pop", isPattern);
  const [loop, setLoop] = usePersistentState<boolean>(KEY + "loop", true, isBool);
  const [sel, setSel] = useState<string>(DIATONIC.maj[0]);
  const [selIdx, setSelIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [copied, setCopied] = useState(false);
  const { ready } = useChordSynth();
  const builderRef = useRef<HTMLElement>(null);

  const resolve = useCallback((tok: string) => chordOf(tok, idx, mode, sev), [idx, mode, sev]);
  const chordList = useMemo(() => prog.map(resolve).filter((c): c is Chord => c !== null), [prog, resolve]);
  const selChord = resolve(sel) ?? resolve(DIATONIC[mode][0])!;

  // Live values for the sequencer's timers.
  const live = useRef({ chordList, bpm, pattern, loop });
  live.current = { chordList, bpm, pattern, loop };
  const run = useRef({ on: false, timer: 0 });
  const stop = useCallback(() => {
    run.current.on = false;
    window.clearTimeout(run.current.timer);
    setPlaying(false);
    setCurrent(-1);
  }, []);
  useEffect(() => stop, [stop]);

  const hear = useCallback(async (c: Chord) => {
    try {
      const strum: Strum = await ready();
      strum(voicingMidi(c), "d");
    } catch { /* audio unavailable */ }
  }, [ready]);

  const togglePlay = useCallback(async () => {
    if (run.current.on) { stop(); return; }
    let strum: Strum;
    try { strum = await ready(); } catch { return; }
    if (!live.current.chordList.length) return;
    run.current.on = true;
    setPlaying(true);
    let i = 0;
    let nextAt = performance.now();
    const step = () => {
      if (!run.current.on) return;
      const { chordList: list, bpm: tempo, pattern: pat, loop: again } = live.current;
      if (i >= list.length) {
        if (again && list.length) i = 0; else { stop(); return; }
      }
      const spb = 60 / tempo, c = list[i];
      setCurrent(i);
      const midis = voicingMidi(c);
      PATTERNS[pat].forEach(([beat, dir]) => strum(midis, dir, 0.03 + beat * spb, dir === "d" && beat % 1 === 0 ? 1 : 0.7));
      i++;
      nextAt += 4 * spb * 1000;
      run.current.timer = window.setTimeout(step, Math.max(0, nextAt - performance.now()));
    };
    step();
  }, [ready, stop]);

  const add = (tok: string) => {
    const c = resolve(tok);
    setProg(p => [...p, tok]);
    setSelIdx(prog.length);
    if (c) void hear(c);
  };
  const loadProg = (tokens: string[], sevenths?: boolean) => {
    stop();
    setProg(tokens);
    if (sevenths) setSev(true);
    setSelIdx(null);
    // wait a tick so the sequencer sees the new chords
    window.setTimeout(() => { void togglePlay(); }, 50);
    if (window.matchMedia("(max-width: 1023px)").matches) builderRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const changeMode = (m: Mode) => {
    if (m === mode) return;
    stop();
    setMode(m);
    setProg(PRESETS[m][0].tokens);
    setSel(DIATONIC[m][0]);
    setSelIdx(null);
  };
  const copy = async () => {
    const text = chordList.map(c => c.name).join(" – ") + "   (" + chordList.map(c => c.roman).join(" – ") + ")";
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };
  const move = (d: -1 | 1) => {
    if (selIdx === null) return;
    const j = selIdx + d;
    if (j < 0 || j >= prog.length) return;
    setProg(p => { const n = [...p]; [n[selIdx], n[j]] = [n[j], n[selIdx]]; return n; });
    setSelIdx(j);
  };

  const k = keyAt(idx, mode);
  const parallel: Mode = mode === "maj" ? "min" : "maj";
  const selDegree = DIATONIC[mode].indexOf(selChord.token);
  const degreeInfo = selDegree >= 0 ? w.degrees[mode][selDegree] : null;
  const prevName = (tokens: string[]) => tokens.map(x => resolve(x)?.name ?? x).join(" – ");
  const prevRoman = (tokens: string[]) => tokens.map(x => resolve(x)?.roman ?? x).join(" – ");

  return (
    <div className="flex justify-center py-8 px-0 sm:px-4">
      <div className="flex w-full max-w-5xl flex-col gap-5">
        <header>
          <h1 className="font-display text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{w.title}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{w.subtitle}</p>
        </header>

        <div className="grid gap-5 lg:grid-cols-[430px_1fr] lg:items-start">
          {/* 1 · Key */}
          <section className={card}>
            <h2 className="font-bold text-gray-900 dark:text-white">{w.pickKey}</h2>
            <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{w.pickKeyHint}</p>
            <div className="mb-2 flex justify-center">
              <Seg<Mode> label={w.modeAria} value={mode} onChange={changeMode} options={[{ v: "maj", label: w.major }, { v: "min", label: w.minor }]} />
            </div>
            <Wheel idx={idx} mode={mode} onPick={setIdx} />
            <div className="rounded-xl bg-gray-100 p-3 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">
              <div>
                <b className="text-indigo-500">{k.name} {mode === "maj" ? w.major.toLowerCase() : w.minor.toLowerCase()}</b> · {w.scale}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {scaleNotes(idx, mode).map((n, i) => (
                  <span key={i} className={`rounded-lg bg-white px-2.5 py-0.5 font-semibold dark:bg-gray-800 ${i === 0 ? "text-indigo-500" : ""}`}>{n}</span>
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{w.wheelNote(relativeLabel(idx, mode), mode)}</p>
            </div>
          </section>

          <div className="flex min-w-0 flex-col gap-5">
            {/* 2 · Chords */}
            <section className={card}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-gray-900 dark:text-white">{w.chordsTitle}</h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{w.chordsHint}</p>
                </div>
                <Seg<number> label={w.sevenths} value={sev ? 1 : 0} onChange={v => setSev(v === 1)} options={[{ v: 0, label: w.triads }, { v: 1, label: w.sevenths }]} />
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
                {DIATONIC[mode].map((tok, i) => {
                  const c = resolve(tok)!, st = FN_STYLE[c.fn];
                  return (
                    <div
                      key={tok} role="button" tabIndex={0} aria-pressed={sel === tok}
                      onClick={() => { setSel(tok); void hear(c); }}
                      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(tok); void hear(c); } }}
                      className={`relative flex cursor-pointer flex-col items-center rounded-xl border-2 border-t-4 bg-gray-50 px-1 pb-1.5 pt-2 text-center transition-colors hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-700 ${st.border} ${sel === tok ? "border-indigo-500" : "border-transparent"}`}
                    >
                      <button
                        type="button" aria-label={w.add}
                        onClick={e => { e.stopPropagation(); add(tok); }}
                        className="absolute right-1 top-1 h-6 w-6 rounded-full bg-gray-200 text-sm font-bold leading-none text-indigo-600 dark:bg-gray-700 dark:text-indigo-500"
                      >+</button>
                      <span className={`text-sm font-bold ${st.text}`}>{c.roman}</span>
                      <span className="text-xl font-bold leading-tight text-gray-900 dark:text-white">{c.name}</span>
                      <span className={`text-[11px] ${st.text}`}>{w.fn[c.fn]}</span>
                      <WheelChordDiagram chord={c} width={64} />
                      <span className="sr-only">{w.degrees[mode][i].name}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Detail */}
            <section className={`${card} flex gap-4`}>
              <WheelChordDiagram chord={selChord} width={120} />
              <div className="min-w-0">
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white">
                  {selChord.name} <span className="text-base font-normal text-gray-500 dark:text-gray-400">· {selChord.roman}</span>
                </h3>
                <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
                  <b>{w.notes}:</b> {chordTones(selChord).join(" – ")} <span className="text-gray-500 dark:text-gray-400">({FORMULA[selChord.quality]})</span>
                </p>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {degreeInfo ? <><b className={FN_STYLE[selChord.fn].text}>{degreeInfo.name}.</b> {degreeInfo.desc}</> : w.borrowedInfo}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{w.diagramHint(selChord.root)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btnPrimary} onClick={() => void hear(selChord)}>🔊 {w.hear}</button>
                  <button className={btn} onClick={() => add(selChord.token)}>+ {w.add}</button>
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* 3 · Presets */}
        <section className={card}>
          <h2 className="font-bold text-gray-900 dark:text-white">{w.presetsTitle}</h2>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{w.presetsHint}</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PRESETS[mode].map(p => (
              <button key={p.id} onClick={() => loadProg(p.tokens, p.sevenths)} className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-left transition-colors hover:border-indigo-500 dark:border-gray-700 dark:bg-gray-900">
                <div className="font-bold text-gray-900 dark:text-white">{w.presets[p.id].name}</div>
                <div className="text-sm font-semibold text-indigo-500">{prevRoman(p.tokens)}</div>
                <div className="text-sm text-gray-800 dark:text-gray-200">{prevName(p.tokens)}</div>
                <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{w.presets[p.id].desc}</div>
              </button>
            ))}
          </div>
        </section>

        {/* 4 · Builder */}
        <section ref={builderRef} className={`${card} scroll-mt-4`}>
          <h2 className="font-bold text-gray-900 dark:text-white">{w.builderTitle}</h2>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{w.builderHint}</p>
          <div className="flex min-h-[64px] flex-wrap gap-2">
            {chordList.length === 0 && (
              <div className="flex-1 rounded-xl border border-dashed border-gray-300 p-4 text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">{w.empty}</div>
            )}
            {prog.map((tok, i) => {
              const c = resolve(tok);
              if (!c) return null;
              const st = FN_STYLE[c.fn];
              return (
                <button
                  key={i} onClick={() => { setSelIdx(i); setSel(tok); void hear(c); }} aria-pressed={selIdx === i}
                  className={`flex w-[92px] flex-col items-center rounded-xl border-2 border-t-4 bg-gray-50 px-1 pb-1 pt-1.5 dark:bg-gray-900 ${st.border} ${current === i ? "bg-gray-200 ring-2 ring-indigo-500 dark:bg-gray-700" : ""} ${selIdx === i ? "border-indigo-500" : "border-transparent"}`}
                >
                  <span className={`text-sm font-bold ${st.text}`}>{c.roman}</span>
                  <span className="text-lg font-bold text-gray-900 dark:text-white">{c.name}</span>
                  <WheelChordDiagram chord={c} width={60} />
                </button>
              );
            })}
          </div>
          {selIdx !== null && selIdx < prog.length && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={btn} disabled={selIdx === 0} onClick={() => move(-1)}>◀ {w.move}</button>
              <button className={btn} disabled={selIdx === prog.length - 1} onClick={() => move(1)}>{w.move} ▶</button>
              <button className={btn} onClick={() => { setProg(p => p.filter((_, j) => j !== selIdx)); setSelIdx(null); }}>✕ {w.remove}</button>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
            <button className={btnPrimary} onClick={() => void togglePlay()} disabled={!chordList.length}>{playing ? `■ ${t.common.stop}` : `▶ ${t.common.play}`}</button>
            <label className="flex items-center gap-2">{w.tempo}
              <input type="range" min={50} max={140} step={2} value={bpm} onChange={e => setBpm(Number(e.target.value))} className="accent-indigo-500" />
              <span className="w-16 tabular-nums">{bpm} BPM</span>
            </label>
            <label className="flex items-center gap-2">{w.rhythm}
              <select value={pattern} onChange={e => setPattern(e.target.value as Pattern)} className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 dark:border-gray-600 dark:bg-gray-700">
                <option value="one">{w.rhythmOne}</option>
                <option value="pop">{w.rhythmPop}</option>
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={loop} onChange={e => setLoop(e.target.checked)} className="accent-indigo-500" />{w.loop}</label>
            <button className={btn} onClick={() => void copy()} disabled={!chordList.length}>{copied ? w.copied : w.copy}</button>
            <button className={btn} onClick={() => { stop(); setProg([]); setSelIdx(null); }}>{w.clear}</button>
          </div>
        </section>

        {/* 5 · Borrowed chords */}
        <section className={card}>
          <h2 className="font-bold text-gray-900 dark:text-white">{w.borrowTitle}</h2>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{w.borrowHint(`${k.name} ${parallel === "min" ? w.minor.toLowerCase() : w.major.toLowerCase()}`, scaleNotes(idx, parallel).join(" "))}</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {BORROWED[mode].map(b => {
              const c = resolve(b.token)!;
              return (
                <div key={b.id} className="rounded-xl border-l-4 border-indigo-500 bg-gray-50 p-3 dark:bg-gray-900">
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-lg text-gray-900 dark:text-white">{c.name} <span className="text-sm font-normal text-gray-500 dark:text-gray-400">{c.roman}</span></b>
                    <span className="flex gap-1.5">
                      <button className={btn} aria-label={w.hear} onClick={() => { setSel(b.token); void hear(c); }}>🔊</button>
                      <button className={btn} aria-label={w.add} onClick={() => add(b.token)}>+</button>
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{w.borrowed[b.id]}</p>
                </div>
              );
            })}
            {BORROWED_PROGRESSIONS[mode].map((tokens, i) => (
              <div key={i} className="rounded-xl border-l-4 border-sky-500 bg-gray-50 p-3 dark:bg-gray-900">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-gray-900 dark:text-white">{prevRoman(tokens)}</b>
                  <button className={btn} onClick={() => loadProg(tokens)}>{w.load} ▶</button>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{prevName(tokens)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Theory */}
        <section className={card}>
          <h2 className="mb-3 font-bold text-gray-900 dark:text-white">{w.theoryTitle}</h2>
          <div className="flex flex-col gap-2">
            {w.theory.map(item => (
              <details key={item.q} className="rounded-xl bg-gray-50 px-4 py-2.5 dark:bg-gray-900">
                <summary className="cursor-pointer font-semibold text-gray-800 dark:text-gray-100">{item.q}</summary>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
