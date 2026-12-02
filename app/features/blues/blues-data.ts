import { CHORDS } from "@/features/chords/chord-data";

export const BLUES_KEYS = ["E", "A", "D", "G", "C"] as const;
export type BluesKey = (typeof BLUES_KEYS)[number];

export const KEY_PC: Record<BluesKey, number> = { C: 0, D: 2, E: 4, G: 7, A: 9 };
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export type ChordFunction = "tonic" | "sub" | "dom" | "other";
export type ChordQuality = "7" | "m7";

export interface ChordSlot {
  /** Roman-numeral label shown on the card (I7, iv7, bVI7…) */
  label: string;
  /** Semitones above the key's tonic */
  semis: number;
  quality: ChordQuality;
  fn: ChordFunction;
}

const I7: ChordSlot = { label: "I7", semis: 0, quality: "7", fn: "tonic" };
const IV7: ChordSlot = { label: "IV7", semis: 5, quality: "7", fn: "sub" };
const V7: ChordSlot = { label: "V7", semis: 7, quality: "7", fn: "dom" };
const i7: ChordSlot = { label: "i7", semis: 0, quality: "m7", fn: "tonic" };
const iv7: ChordSlot = { label: "iv7", semis: 5, quality: "m7", fn: "sub" };
const bVI7: ChordSlot = { label: "bVI7", semis: 8, quality: "7", fn: "other" };

export interface Progression {
  id: string;
  name: string;
  blurb: string;
  bars: readonly ChordSlot[]; // always 12 bars (matches the 12-bar drum loops)
  /** Scale shown by default on the fretboard panel */
  defaultScale: ScaleId;
}

export const PROGRESSIONS: readonly Progression[] = [
  {
    id: "twelve-bar",
    name: "12-bar blues",
    blurb: "The standard: I for four bars, IV, back to I, then V–IV–I–V.",
    bars: [I7, I7, I7, I7, IV7, IV7, I7, I7, V7, IV7, I7, V7],
    defaultScale: "minor-pent",
  },
  {
    id: "quick-change",
    name: "Quick change",
    blurb: "Like the 12-bar, but bar 2 jumps to the IV chord.",
    bars: [I7, IV7, I7, I7, IV7, IV7, I7, I7, V7, IV7, I7, V7],
    defaultScale: "minor-pent",
  },
  {
    id: "minor-blues",
    name: "Minor blues",
    blurb: "Minor i and iv, with bVI7 → V7 in bars 9–10.",
    bars: [i7, i7, i7, i7, iv7, iv7, i7, i7, bVI7, V7, i7, V7],
    defaultScale: "minor-blues",
  },
];

export type ScaleId = "minor-pent" | "major-pent" | "minor-blues";
export const SCALES: { id: ScaleId; label: string; intervals: readonly number[]; blueNote?: number }[] = [
  { id: "minor-pent", label: "Minor pentatonic", intervals: [0, 3, 5, 7, 10] },
  { id: "major-pent", label: "Major pentatonic", intervals: [0, 2, 4, 7, 9] },
  { id: "minor-blues", label: "Minor blues", intervals: [0, 3, 5, 6, 7, 10], blueNote: 6 },
];

export function chordName(key: BluesKey, slot: ChordSlot): string {
  return NOTE_NAMES[(KEY_PC[key] + slot.semis) % 12] + slot.quality;
}

/** Keys where every chord of the progression has a diagram (no sharps/flats in the chord book). */
export function availableKeys(p: Progression): BluesKey[] {
  return BLUES_KEYS.filter(k => p.bars.every(s => CHORDS.some(c => c.name === chordName(k, s))));
}

export const FUNCTION_COLORS: Record<ChordFunction, string> = {
  tonic: "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-700",
  sub:   "bg-amber-100  dark:bg-amber-900/40  text-amber-800  dark:text-amber-200  border-amber-200  dark:border-amber-700",
  dom:   "bg-rose-100   dark:bg-rose-900/40   text-rose-800   dark:text-rose-200   border-rose-200   dark:border-rose-700",
  other: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700",
};

export const FUNCTION_BADGE: Record<ChordFunction, string> = {
  tonic: "bg-indigo-500",
  sub: "bg-amber-500",
  dom: "bg-rose-500",
  other: "bg-emerald-500",
};
