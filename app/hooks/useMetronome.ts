import { useState, useCallback, useRef, useEffect } from "react";
import * as Tone from "tone";
import { useAudio } from "@/providers/AudioProvider";
import { usePersistentState } from "./usePersistentState";

export type Beats = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;
export type NoteValue = 2 | 4 | 8;
export type SoundPreset = "click" | "beep" | "tick" | "sticks";

interface MetronomeState {
  bpm: number;
  beats: Beats;
  noteValue: NoteValue;
  isPlaying: boolean;
  currentBeat: number;
  soundPreset: SoundPreset;
  accentEnabled: boolean;
  setBpm: (bpm: number) => void;
  setBeats: (beats: Beats) => void;
  setNoteValue: (noteValue: NoteValue) => void;
  setSoundPreset: (preset: SoundPreset) => void;
  setAccentEnabled: (enabled: boolean) => void;
  toggle: () => Promise<void>;
  stop: () => void;
  tapTempo: () => void;
}

const createSynthForPreset = (preset: SoundPreset): Tone.Synth | Tone.MembraneSynth => {
  switch (preset) {
    case "click":
      return new Tone.Synth({
        oscillator: { type: "triangle" },
        envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.1 },
      }).toDestination();

    case "beep":
      return new Tone.Synth({
        oscillator: { type: "sine" },
        envelope: { attack: 0.005, decay: 0.15, sustain: 0, release: 0.1 },
      }).toDestination();

    case "tick":
      return new Tone.Synth({
        oscillator: { type: "square" },
        envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      }).toDestination();

    case "sticks":
      return new Tone.MembraneSynth({
        pitchDecay: 0.006,
        octaves: 3,
        envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.04 },
      }).toDestination();
  }
};

export function useMetronome(): MetronomeState {
  const { isAudioStarted, startAudio } = useAudio();
  const [bpm, setBpmState] = usePersistentState<number>(
    "metrodrum-metronome-bpm", 90,
    (v): v is number => typeof v === "number" && v >= 40 && v <= 240,
  );
  const [beats, setBeatsState] = usePersistentState<Beats>(
    "metrodrum-metronome-beats", 4,
    (v): v is Beats => typeof v === "number" && [1, 2, 3, 4, 5, 6, 7, 8, 9, 12].includes(v),
  );
  const [noteValue, setNoteValueState] = usePersistentState<NoteValue>(
    "metrodrum-metronome-note-value", 4,
    (v): v is NoteValue => v === 2 || v === 4 || v === 8,
  );
  const [soundPreset, setSoundPresetState] = usePersistentState<SoundPreset>(
    "metrodrum-metronome-sound", "sticks",
    (v): v is SoundPreset => v === "click" || v === "beep" || v === "tick" || v === "sticks",
  );
  const [accentEnabled, setAccentEnabled] = usePersistentState<boolean>(
    "metrodrum-metronome-accent", true,
    (v): v is boolean => typeof v === "boolean",
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(-1);

  const synthRef = useRef<Tone.Synth | Tone.MembraneSynth | null>(null);
  const sticksSamplerRef = useRef<Tone.Sampler | null>(null);
  const accentEnabledRef = useRef(accentEnabled);
  const loopRef = useRef<Tone.Loop | null>(null);
  const beatRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      loopRef.current?.dispose();
      synthRef.current?.dispose();
      sticksSamplerRef.current?.dispose();
      if (Tone.getTransport().state === "started") {
        Tone.getTransport().stop();
      }
    };
  }, []);

  const setBpm = useCallback((value: number) => {
    const clamped = Math.min(240, Math.max(40, value));
    setBpmState(clamped);
    Tone.getTransport().bpm.value = clamped;
  }, []);

  const stop = useCallback(() => {
    const transport = Tone.getTransport();
    transport.stop();
    transport.position = 0;
    loopRef.current?.dispose();
    loopRef.current = null;
    synthRef.current?.dispose();
    synthRef.current = null;
    beatRef.current = 0;
    setIsPlaying(false);
    setCurrentBeat(-1);
  }, []);

  const setBeats = useCallback((b: Beats) => {
    if (isPlaying) stop();
    setBeatsState(b);
  }, [isPlaying, stop]);

  const setNoteValue = useCallback((nv: NoteValue) => {
    if (isPlaying) stop();
    setNoteValueState(nv);
  }, [isPlaying, stop]);

  const setSoundPreset = useCallback((preset: SoundPreset) => {
    if (isPlaying) stop();
    setSoundPresetState(preset);
  }, [isPlaying, stop]);

  const handleSetAccentEnabled = useCallback((enabled: boolean) => {
    accentEnabledRef.current = enabled;
    setAccentEnabled(enabled);
  }, []);

  const ensureSticksSampler = useCallback(async (): Promise<Tone.Sampler> => {
    if (sticksSamplerRef.current) return sticksSamplerRef.current;
    const sampler = new Tone.Sampler({
      urls: { C5: "/samples/drums/stick.wav" },
      release: 0.1,
    }).toDestination();
    sticksSamplerRef.current = sampler;
    await Tone.loaded();
    return sampler;
  }, []);

  const startMetronome = useCallback(async () => {
    const transport = Tone.getTransport();

    loopRef.current?.dispose();
    synthRef.current?.dispose();

    let voice: Tone.Synth | Tone.MembraneSynth | Tone.Sampler;
    let accentNote = "C5";
    let normalNote = "G4";
    let accentVelocity = 1;
    let normalVelocity = 1;

    if (soundPreset === "sticks") {
      voice = await ensureSticksSampler();
      accentNote = "C5";
      normalNote = "C5";
      normalVelocity = 0.4;
      synthRef.current = null;
    } else {
      voice = createSynthForPreset(soundPreset);
      synthRef.current = voice as Tone.Synth | Tone.MembraneSynth;
    }

    transport.bpm.value = bpm;
    beatRef.current = 0;

    const loop = new Tone.Loop((time) => {
      const beat = beatRef.current;
      const isAccent = beat === 0 && accentEnabledRef.current;
      const note = isAccent ? accentNote : normalNote;
      const velocity = isAccent ? accentVelocity : normalVelocity;
      voice.triggerAttackRelease(note, "32n", time, velocity);
      Tone.getDraw().schedule(() => {
        setCurrentBeat(beat);
      }, time);
      beatRef.current = (beat + 1) % beats;
    }, `${noteValue}n`);

    loop.start(0);
    loopRef.current = loop;
    transport.start();
    setIsPlaying(true);
  }, [bpm, beats, noteValue, soundPreset, ensureSticksSampler]);

  const toggle = useCallback(async () => {
    if (!isAudioStarted) {
      await startAudio();
    }
    if (isPlaying) {
      stop();
    } else {
      await startMetronome();
    }
  }, [isAudioStarted, startAudio, isPlaying, stop, startMetronome]);

  const tapTempo = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    
    // Reset if last tap was more than 2 seconds ago
    if (taps.length > 0 && now - taps[taps.length - 1] > 2000) {
      taps.length = 0;
    }
    
    taps.push(now);
    
    // Keep only last 8 taps
    if (taps.length > 8) {
      taps.shift();
    }
    
    // Need at least 2 taps to calculate BPM
    if (taps.length >= 2) {
      // Calculate average interval between taps
      const intervals: number[] = [];
      for (let i = 1; i < taps.length; i++) {
        intervals.push(taps[i] - taps[i - 1]);
      }
      const avgInterval = intervals.reduce((sum, val) => sum + val, 0) / intervals.length;
      
      // Convert to BPM: 60000ms per minute / interval in ms
      const calculatedBpm = Math.round(60000 / avgInterval);
      setBpm(calculatedBpm);
    }
  }, [setBpm]);

  return {
    bpm,
    beats,
    noteValue,
    soundPreset,
    accentEnabled,
    isPlaying,
    currentBeat,
    setBpm,
    setBeats,
    setNoteValue,
    setSoundPreset,
    setAccentEnabled: handleSetAccentEnabled,
    toggle,
    stop,
    tapTempo,
  };
}
