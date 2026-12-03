import { useI18n } from "@/i18n/I18nProvider";
import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import * as Tone from "tone";
import { useAudio } from "@/providers/AudioProvider";
import { useInstrument, type Instrument } from "@/providers/InstrumentProvider";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useSpaceToggle } from "@/hooks/useSpaceToggle";
import { useWakeLock } from "@/hooks/useWakeLock";
import ChordDiagram from "@/features/chords/ChordDiagram";
import { CHORDS, OPEN_STRING_MIDI } from "@/features/chords/chord-data";
import ScaleFretboard from "./ScaleFretboard";
import {
  BLUES_KEYS,
  KEY_PC,
  NOTE_NAMES,
  PROGRESSIONS,
  SCALES,
  FUNCTION_COLORS,
  FUNCTION_BADGE,
  availableKeys,
  chordName,
  type BluesKey,
  type ChordSlot,
  type ScaleId,
} from "./blues-data";

// Available drum loops: { bpm, url }. The loops are rhythm only (no harmony),
// so bass and chords are generated here in the selected key.
const LOOPS = [
  { bpm: 80,  url: "/samples/blues/blues-loop-80bpm.m4a"  },
  { bpm: 90,  url: "/samples/blues/blues-loop-90bpm.m4a"  },
  { bpm: 100, url: "/samples/blues/blues-loop-100bpm.m4a" },
  { bpm: 110, url: "/samples/blues/blues-loop-110bpm.m4a" },
  { bpm: 120, url: "/samples/blues/blues-loop-120bpm.m4a" },
] as const;
type LoopBpm = (typeof LOOPS)[number]["bpm"];

interface Layers { bass: boolean; chords: boolean }
type LayerPrefs = Record<Instrument, Layers>;
// Defaults: a guitarist wants bass under them, a bassist wants chords.
const DEFAULT_LAYERS: LayerPrefs = {
  guitar: { bass: true, chords: false },
  bass: { bass: false, chords: true },
};
const isLayerPrefs = (v: unknown): v is LayerPrefs => {
  const p = v as LayerPrefs;
  return !!p && ["guitar", "bass"].every(k => typeof p[k as Instrument]?.bass === "boolean" && typeof p[k as Instrument]?.chords === "boolean");
};

const rootPcOf = (key: BluesKey, slot: ChordSlot) => (KEY_PC[key] + slot.semis) % 12;

// Bass: root / fifth / octave in the low register (root between E1 and D#2).
function bassLine(key: BluesKey, slot: ChordSlot) {
  const rootPc = rootPcOf(key, slot);
  const rootMidi = 28 + ((rootPc - 4 + 12) % 12);
  const midis = [rootMidi, rootMidi + 7, rootMidi + 12];
  return {
    midis,
    labels: [
      { role: "root" as const, note: NOTE_NAMES[midis[0] % 12] },
      { role: "fifth" as const, note: NOTE_NAMES[midis[1] % 12] },
      { role: "octave" as const, note: NOTE_NAMES[midis[2] % 12] },
    ],
  };
}

// Walking bass for one bar (quarter notes): 1 – 3 – 5 – 6 on dominant chords, 1 – b3 – 5 – b7 on minor.
function walkingBassMidis(key: BluesKey, slot: ChordSlot): number[] {
  const rootPc = rootPcOf(key, slot);
  const root = 28 + ((rootPc - 4 + 12) % 12);
  const steps = slot.quality === "m7" ? [0, 3, 7, 10] : [0, 4, 7, 9];
  return steps.map(s => root + s);
}

function chordVoicingNotes(key: BluesKey, slot: ChordSlot): string[] {
  const def = CHORDS.find(c => c.name === chordName(key, slot));
  if (!def) return [];
  return def.frets
    .map((fret, i) => (fret < 0 ? null : OPEN_STRING_MIDI[i] + fret))
    .filter((m): m is number => m !== null)
    .map(m => Tone.Frequency(m, "midi").toNote());
}

const SECTION_LABEL = "text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider";
const pill = (active: boolean) =>
  `rounded-xl px-4 py-2 text-sm font-bold transition-all active:scale-95 ${
    active
      ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/30"
      : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
  }`;

export default function Blues() {
  const { t } = useI18n();
  const { isAudioStarted, startAudio } = useAudio();
  const { instrument } = useInstrument();
  const isBass = instrument === "bass";

  const arpeggioSynthRef = useRef<Tone.Synth | null>(null);
  const clickSynthRef = useRef<Tone.Synth | null>(null);
  const bassSynthRef = useRef<Tone.MonoSynth | null>(null);
  const chordSynthRef = useRef<Tone.PolySynth | null>(null);
  const loopRef = useRef<Tone.Loop | null>(null);
  const playerRef = useRef<Tone.Player | null>(null);
  const beatRef = useRef(0);

  const [progId, setProgId] = usePersistentState<string>(
    "metrodrum-blues-progression", PROGRESSIONS[0].id,
    (v): v is string => typeof v === "string" && PROGRESSIONS.some(p => p.id === v),
  );
  const [activeKey, setActiveKey] = usePersistentState<BluesKey>(
    "metrodrum-blues-key", "E",
    (v): v is BluesKey => typeof v === "string" && (BLUES_KEYS as readonly string[]).includes(v),
  );
  const [selectedBpm, setSelectedBpm] = usePersistentState<LoopBpm>(
    "metrodrum-blues-bpm", 100,
    (v): v is LoopBpm => typeof v === "number" && LOOPS.some(l => l.bpm === v),
  );
  const [layerPrefs, setLayerPrefs] = usePersistentState<LayerPrefs>("metrodrum-blues-layers", DEFAULT_LAYERS, isLayerPrefs);
  const [scaleId, setScaleId] = usePersistentState<ScaleId>(
    "metrodrum-blues-scale", "minor-pent",
    (v): v is ScaleId => typeof v === "string" && SCALES.some(s => s.id === v),
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [countIn, setCountIn] = useState<number | null>(null);
  const [currentBar, setCurrentBar] = useState<number | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  const prog = PROGRESSIONS.find(p => p.id === progId) ?? PROGRESSIONS[0];
  const keys = useMemo(() => availableKeys(prog), [prog]);
  const layers = layerPrefs[instrument];

  // If the chosen key has no chord diagrams for this progression, fall back to the first that does.
  useEffect(() => {
    if (!keys.includes(activeKey)) setActiveKey(keys[0]);
  }, [keys, activeKey, setActiveKey]);

  // The scheduler reads the latest chart/layers through refs, so changes apply while playing.
  const liveRef = useRef({ bars: prog.bars, key: activeKey, layers });
  liveRef.current = { bars: prog.bars, key: activeKey, layers };

  const setLayer = (name: keyof Layers, on: boolean) =>
    setLayerPrefs(prev => ({ ...prev, [instrument]: { ...prev[instrument], [name]: on } }));

  // Load the drum loop (or reload when the tempo changes)
  useEffect(() => {
    setAudioReady(false);
    const loop = LOOPS.find(l => l.bpm === selectedBpm)!;
    // Exact 12-bar duration to avoid DAW export tail/silence
    const exactLoopEnd = (12 * 4 * 60) / loop.bpm;
    const player = new Tone.Player({
      url: loop.url,
      loop: true,
      loopStart: 0,
      loopEnd: exactLoopEnd,
      onload: () => setAudioReady(true),
    }).toDestination();
    playerRef.current = player;
    return () => {
      try { player.stop(); player.unsync(); player.dispose(); } catch { /* */ }
      if (playerRef.current === player) playerRef.current = null;
    };
  }, [selectedBpm]);

  const stopTransport = useCallback(() => {
    loopRef.current?.stop();
    try { loopRef.current?.dispose(); } catch { /* already disposed */ }
    loopRef.current = null;

    try { playerRef.current?.stop(); playerRef.current?.unsync(); } catch { /* */ }

    for (const ref of [clickSynthRef, bassSynthRef, chordSynthRef] as const) {
      try { ref.current?.dispose(); } catch { /* */ }
      ref.current = null;
    }

    Tone.getTransport().stop();
    Tone.getTransport().cancel();
    beatRef.current = 0;
  }, []);

  useEffect(() => () => stopTransport(), [stopTransport]);

  const togglePlay = useCallback(async () => {
    if (!isAudioStarted) await startAudio();

    if (isPlaying) {
      stopTransport();
      setIsPlaying(false);
      setCountIn(null);
      setCurrentBar(null);
      return;
    }

    if (!playerRef.current || !audioReady) return;

    // Click synth for the count-in only
    clickSynthRef.current = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.07 },
      volume: -10,
    }).toDestination();

    bassSynthRef.current = new Tone.MonoSynth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.01, decay: 0.25, sustain: 0.5, release: 0.15 },
      filter: { Q: 1, type: "lowpass", rolloff: -24 },
      filterEnvelope: { attack: 0.005, decay: 0.2, sustain: 0.3, release: 0.2, baseFrequency: 180, octaves: 2.5 },
      volume: -4,
    }).toDestination();

    chordSynthRef.current = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.01, decay: 0.25, sustain: 0.1, release: 0.3 },
      volume: -16,
    }).toDestination();

    const transport = Tone.getTransport();
    transport.bpm.value = selectedBpm;
    transport.loop = false;

    // Sync player to transport — starts after the 4-beat count-in ("1m")
    playerRef.current.sync().start("1m");

    // Beat-tracking loop: first 4 beats = count-in click, then bars with bass / chord stabs
    beatRef.current = 0;
    loopRef.current = new Tone.Loop((time) => {
      const beat = beatRef.current;
      if (beat < 4) {
        clickSynthRef.current?.triggerAttackRelease(beat % 4 === 0 ? "C5" : "G4", "64n", time);
      } else {
        const { bars, key, layers: live } = liveRef.current;
        const barIdx = Math.floor((beat - 4) / 4) % bars.length;
        const inBar = (beat - 4) % 4;
        const slot = bars[barIdx];
        if (live.bass) {
          const midi = walkingBassMidis(key, slot)[inBar];
          bassSynthRef.current?.triggerAttackRelease(Tone.Frequency(midi, "midi").toNote(), "8n", time);
        }
        if (live.chords && (inBar === 1 || inBar === 3)) {
          chordSynthRef.current?.triggerAttackRelease(chordVoicingNotes(key, slot), "8n", time);
        }
      }
      Tone.getDraw().schedule(() => {
        if (beat < 4) {
          setCountIn(4 - beat);
          setCurrentBar(null);
        } else {
          setCountIn(null);
          setCurrentBar(Math.floor((beat - 4) / 4) % 12);
        }
      }, time);
      beatRef.current++;
    }, "4n");

    loopRef.current.start(0);
    transport.start();
    setIsPlaying(true);
  }, [isAudioStarted, startAudio, isPlaying, selectedBpm, audioReady, stopTransport]);

  useSpaceToggle(togglePlay);
  useWakeLock(isPlaying);

  // Tap a card to hear the chord (guitar) or its bass notes (bass).
  const playChord = useCallback(async (slot: ChordSlot) => {
    const name = chordName(activeKey, slot);
    if (!isAudioStarted) await startAudio();
    if (!arpeggioSynthRef.current) {
      arpeggioSynthRef.current = new Tone.Synth({
        oscillator: { type: "triangle" },
        envelope: { attack: 0.005, decay: 0.4, sustain: 0.15, release: 1.2 },
        volume: -8,
      }).toDestination();
    }
    const synth = arpeggioSynthRef.current;
    const now = Tone.now();
    if (isBass) {
      bassLine(activeKey, slot).midis.forEach((midi, i) => {
        synth.triggerAttackRelease(Tone.Frequency(midi, "midi").toNote(), "8n", now + i * 0.2);
      });
    } else {
      chordVoicingNotes(activeKey, slot).forEach((note, i) => {
        synth.triggerAttackRelease(note, "8n", now + i * 0.08);
      });
    }
    setHighlighted(name);
    setTimeout(() => setHighlighted(null), 700);
  }, [isAudioStarted, startAudio, activeKey, isBass]);

  useEffect(() => () => { try { arpeggioSynthRef.current?.dispose(); } catch { /* */ } }, []);

  const activeSlot = currentBar !== null ? prog.bars[currentBar] : null;
  const activeChordName = activeSlot ? chordName(activeKey, activeSlot) : null;

  // Distinct chords of the progression, in order of first appearance
  const uniqueSlots = useMemo(() => {
    const seen = new Set<string>();
    return prog.bars.filter(s => {
      const n = chordName(activeKey, s);
      if (seen.has(n)) return false;
      seen.add(n);
      return true;
    });
  }, [prog, activeKey]);

  const scale = SCALES.find(s => s.id === scaleId) ?? SCALES[0];

  return (
    <div className="flex flex-col gap-6 px-4 py-8 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t.blues.title}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {t.blues.subtitle}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Main content */}
        <div className="flex-1 flex flex-col gap-6 min-w-0">
          {/* Progression selector */}
          <fieldset>
            <legend className={`${SECTION_LABEL} mb-2`}>{t.blues.progression}</legend>
            <div className="flex gap-2 flex-wrap">
              {PROGRESSIONS.map(p => (
                <button key={p.id} onClick={() => setProgId(p.id)} aria-pressed={p.id === prog.id} className={pill(p.id === prog.id)}>
                  {t.blues.progressions[p.id].name}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t.blues.progressions[prog.id].blurb}</p>
          </fieldset>

          {/* Key selector */}
          <fieldset>
            <legend className={`${SECTION_LABEL} mb-2`}>{t.blues.key}</legend>
            <div className="flex gap-2 flex-wrap">
              {keys.map(k => (
                <button key={k} onClick={() => setActiveKey(k)} aria-pressed={activeKey === k} className={pill(activeKey === k)}>
                  {t.note(k)}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Backing layers */}
          <fieldset>
            <legend className={`${SECTION_LABEL} mb-2`}>{t.blues.backing}</legend>
            <div className="flex gap-4 flex-wrap text-sm text-gray-600 dark:text-gray-300">
              <label className="flex items-center gap-2 opacity-60">
                <input type="checkbox" checked disabled className="w-4 h-4 accent-indigo-500" /> {t.blues.drums}
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={layers.bass} onChange={e => setLayer("bass", e.target.checked)} className="w-4 h-4 accent-indigo-500" /> {t.blues.bass}
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={layers.chords} onChange={e => setLayer("chords", e.target.checked)} className="w-4 h-4 accent-indigo-500" /> {t.blues.chords}
              </label>
            </div>
          </fieldset>

          {/* Bar grid */}
          <div>
            <p className={`${SECTION_LABEL} mb-2`}>{t.blues.chart}</p>
            <div className="grid grid-cols-4 gap-2">
              {prog.bars.map((slot, i) => {
                const isActive = currentBar === i;
                return (
                  <button
                    key={i}
                    onClick={() => playChord(slot)}
                    className={`relative flex flex-col items-center justify-center rounded-xl border px-2 py-3 transition-all duration-150 active:scale-95 ${
                      FUNCTION_COLORS[slot.fn]
                    } ${isActive ? "ring-2 ring-offset-1 ring-gray-900 dark:ring-white scale-105 shadow-lg" : ""}`}
                  >
                    <span className="text-[10px] font-semibold opacity-60 mb-0.5">{i + 1}</span>
                    <span className="text-base font-bold leading-tight">{t.note(chordName(activeKey, slot))}</span>
                    <span className="text-[11px] opacity-70 mt-0.5">{slot.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full border-t border-gray-100 dark:border-gray-700" />

          {/* Chord diagrams / bass notes */}
          <div>
            <p className={`${SECTION_LABEL} mb-3`}>{isBass ? t.blues.bassNotes : t.blues.chords}</p>
            <div className="flex flex-wrap gap-6">
              {uniqueSlots.map(slot => {
                const name = chordName(activeKey, slot);
                const chordDef = CHORDS.find(c => c.name === name);
                if (!chordDef) return null;
                const isActive = activeChordName === name || highlighted === name;
                const bass = isBass ? bassLine(activeKey, slot) : null;
                return (
                  <div
                    key={name}
                    className={`flex flex-col items-center gap-1 rounded-2xl transition-all duration-150 ${
                      isActive ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-gray-900" : ""
                    }`}
                  >
                    <span className={`text-[11px] font-bold text-white rounded-md px-2 py-0.5 ${FUNCTION_BADGE[slot.fn]}`}>
                      {slot.label}
                    </span>
                    {bass ? (
                      <button
                        onClick={() => playChord(slot)}
                        className="flex flex-col items-center gap-2 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 px-5 py-4 transition-all active:scale-95"
                      >
                        <span className="text-lg font-bold text-gray-900 dark:text-white">{t.note(name)}</span>
                        <div className="flex gap-3">
                          {bass.labels.map(l => (
                            <div key={l.role} className="flex flex-col items-center">
                              <span className="text-xl font-black text-gray-900 dark:text-white">{t.note(l.note)}</span>
                              <span className="text-[10px] uppercase tracking-wider text-gray-400 dark:text-gray-500">{t.blues[l.role]}</span>
                            </div>
                          ))}
                        </div>
                      </button>
                    ) : (
                      <ChordDiagram chord={chordDef} onClick={() => playChord(slot)} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="w-full border-t border-gray-100 dark:border-gray-700" />

          {/* Scale to improvise with */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <p className={SECTION_LABEL}>{t.blues.scaleTitle(t.note(activeKey))}</p>
              <div className="flex gap-2 flex-wrap">
                {SCALES.map(s => (
                  <button key={s.id} onClick={() => setScaleId(s.id)} aria-pressed={s.id === scale.id} className={pill(s.id === scale.id)}>
                    {t.blues.scales[s.id]}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-4">
              <ScaleFretboard
                instrument={instrument}
                rootPc={KEY_PC[activeKey]}
                intervals={scale.intervals}
                blueNote={scale.blueNote}
                chordPc={activeSlot ? rootPcOf(activeKey, activeSlot) : null}
              />
            </div>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              <span className="text-indigo-500 font-semibold">{t.blues.indigo}</span> = {t.note(activeKey)} {t.blues.keyNote}
              {scale.blueNote !== undefined && <>, <span className="text-amber-500 font-semibold">{t.blues.amber}</span> = {t.blues.blueNote}</>}.
              {t.blues.whilePlaying} <span className="text-green-500 font-semibold">{t.blues.greenRing}</span> {t.blues.marksRoot}
            </p>
          </div>
        </div>

        {/* Sidebar: player */}
        <div className="w-full lg:w-52 shrink-0 lg:sticky lg:top-4 flex flex-col gap-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-5">
          {/* Tempo selector */}
          <div className="flex flex-col items-center gap-2">
            <label className={SECTION_LABEL}>{t.blues.tempo}</label>
            <div className="flex gap-2 flex-wrap justify-center">
              {LOOPS.map(l => (
                <button
                  key={l.bpm}
                  disabled={isPlaying}
                  onClick={() => setSelectedBpm(l.bpm)}
                  className={`rounded-xl px-3 py-1.5 text-sm font-bold transition-all active:scale-95 disabled:opacity-40 ${
                    selectedBpm === l.bpm
                      ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/30"
                      : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                  }`}
                >
                  {l.bpm}
                </button>
              ))}
            </div>
            <span className="text-xs text-gray-400 dark:text-gray-500">BPM</span>
          </div>

          {/* Play/Stop */}
          <button
            onClick={togglePlay}
            disabled={!audioReady}
            className={`w-full rounded-xl py-3 font-bold text-white transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
              isPlaying
                ? "bg-rose-500 hover:bg-rose-600"
                : "bg-indigo-500 hover:bg-indigo-600 shadow-md shadow-indigo-500/30"
            }`}
          >
            {isPlaying ? `⏹ ${t.common.stop}` : audioReady ? `▶ ${t.common.play}` : t.common.loading}
          </button>

          {/* Status / count-in */}
          <div className="flex flex-col items-center justify-center min-h-[52px] gap-1">
            {countIn !== null && (
              <>
                <p className="text-xs text-gray-400 dark:text-gray-500">{t.blues.countIn}</p>
                <span className="text-5xl font-black text-indigo-500 leading-none">{countIn}</span>
              </>
            )}
            {isPlaying && currentBar !== null && (
              <p className="text-sm text-center text-gray-500 dark:text-gray-400">
                {t.blues.bar} <span className="font-bold text-gray-900 dark:text-white">{currentBar + 1}</span>
                <span className="text-gray-400"> / 12</span>
              </p>
            )}
            {!isPlaying && (
              <p className="text-xs text-center text-gray-400 dark:text-gray-500 leading-relaxed">
                4/4 · {t.blues.progressions[prog.id].name}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
