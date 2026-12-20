// Pure music theory for the chord wheel: key spelling, diatonic chords,
// roman-numeral parsing and guitar voicings. No UI, no strings to translate.

export type Mode = "maj" | "min";
export type Fn = "T" | "S" | "D";
export type ChordQuality = "maj" | "min" | "dim" | "7" | "maj7" | "m7" | "m7b5";

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const ACC: Record<number, string> = { [-2]: "♭♭", [-1]: "♭", 0: "", 1: "♯", 2: "𝄪" };
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

/** The 12 wheel positions (circle of fifths); each minor key sits under its relative major. */
const MAJOR_KEYS: [string, number][] = [["C", 0], ["G", 0], ["D", 0], ["A", 0], ["E", 0], ["B", 0], ["F", 1], ["D", -1], ["A", -1], ["E", -1], ["B", -1], ["F", 0]];
const MINOR_KEYS: [string, number][] = [["A", 0], ["E", 0], ["B", 0], ["F", 1], ["C", 1], ["G", 1], ["D", 1], ["B", -1], ["F", 0], ["C", 0], ["G", 0], ["D", 0]];
const INTERVALS: Record<Mode, number[]> = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10] };

export const DIATONIC: Record<Mode, string[]> = {
  maj: ["I", "ii", "iii", "IV", "V", "vi", "vii°"],
  min: ["i", "ii°", "III", "iv", "v", "VI", "VII"],
};
/** Harmonic function of each diatonic degree. */
export const DEGREE_FN: Record<Mode, Fn[]> = {
  maj: ["T", "S", "T", "S", "D", "T", "D"],
  min: ["T", "S", "T", "S", "D", "S", "D"],
};

const SUFFIX: Record<ChordQuality, string> = { maj: "", min: "m", dim: "dim", "7": "7", maj7: "maj7", m7: "m7", m7b5: "m7♭5" };
const ROMAN_SUFFIX: Record<ChordQuality, string> = { maj: "", min: "", dim: "°", "7": "7", maj7: "maj7", m7: "7", m7b5: "ø7" };
const TONES: Record<ChordQuality, [number, number][]> = {
  maj: [[0, 0], [2, 4], [4, 7]],
  min: [[0, 0], [2, 3], [4, 7]],
  dim: [[0, 0], [2, 3], [4, 6]],
  "7": [[0, 0], [2, 4], [4, 7], [6, 10]],
  maj7: [[0, 0], [2, 4], [4, 7], [6, 11]],
  m7: [[0, 0], [2, 3], [4, 7], [6, 10]],
  m7b5: [[0, 0], [2, 3], [4, 6], [6, 10]],
};
export const FORMULA: Record<ChordQuality, string> = {
  maj: "1 – 3 – 5", min: "1 – ♭3 – 5", dim: "1 – ♭3 – ♭5", "7": "1 – 3 – 5 – ♭7",
  maj7: "1 – 3 – 5 – 7", m7: "1 – ♭3 – 5 – ♭7", m7b5: "1 – ♭3 – ♭5 – ♭7",
};

function spell(letterIndex: number, pc: number) {
  const l = ((letterIndex % 7) + 7) % 7;
  let d = (((pc - LETTER_PC[l]) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return { letter: l, name: LETTERS[l] + (ACC[d] ?? "") };
}

export interface KeyInfo { letter: number; pc: number; name: string; ints: number[] }

export function keyAt(idx: number, mode: Mode): KeyInfo {
  const [l, acc] = (mode === "maj" ? MAJOR_KEYS : MINOR_KEYS)[idx];
  const letter = LETTERS.indexOf(l as (typeof LETTERS)[number]);
  return { letter, pc: (LETTER_PC[letter] + acc + 12) % 12, name: l + ACC[acc], ints: INTERVALS[mode] };
}
export const keyLabel = (idx: number, mode: Mode) => keyAt(idx, mode).name + (mode === "min" ? "m" : "");
export const relativeLabel = (idx: number, mode: Mode) => keyLabel(idx, mode === "maj" ? "min" : "maj");
/** Number of sharps (idx ≤ 6) or flats on the wheel position. */
export const signature = (idx: number) => ({ count: idx <= 6 ? idx : 12 - idx, sharp: idx <= 6 });
export function scaleNotes(idx: number, mode: Mode): string[] {
  const k = keyAt(idx, mode);
  return k.ints.map((n, i) => spell(k.letter + i, (k.pc + n) % 12).name);
}

export interface Chord {
  token: string;
  pc: number;
  quality: ChordQuality;
  letter: number;
  root: string;
  name: string;
  roman: string;
  fn: Fn;
}

/** Resolves a roman-numeral token ("vi", "♭VII", "ii°") in a key. Returns null if invalid. */
export function chordOf(token: string, idx: number, mode: Mode, sevenths: boolean): Chord | null {
  const m = token.match(/^([b♭#♯])?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(°|ø)?$/);
  if (!m) return null;
  const k = keyAt(idx, mode);
  const deg = ROMAN.indexOf(m[2].toUpperCase());
  const shift = /[b♭]/.test(m[1] ?? "") ? -1 : /[#♯]/.test(m[1] ?? "") ? 1 : 0;
  const rel = (k.ints[deg] + shift + 12) % 12;
  const pc = (k.pc + rel) % 12;
  const sp = spell(k.letter + deg, pc);
  let q: ChordQuality = m[3] === "°" ? "dim" : m[3] === "ø" ? "m7b5" : m[2] === m[2].toLowerCase() ? "min" : "maj";
  if (sevenths) {
    if (q === "maj") q = rel === 7 || rel === 10 ? "7" : "maj7";
    else if (q === "min") q = "m7";
    else if (q === "dim") q = "m7b5";
  }
  const di = DIATONIC[mode].indexOf(token);
  const fn: Fn = shift ? "S" : di >= 0 ? DEGREE_FN[mode][di] : deg === 4 || deg === 6 ? "D" : deg === 0 || deg === 2 || deg === 5 ? "T" : "S";
  return {
    token, pc, quality: q, letter: sp.letter, root: sp.name,
    name: sp.name + SUFFIX[q],
    roman: (shift < 0 ? "♭" : shift > 0 ? "♯" : "") + m[2] + ROMAN_SUFFIX[q],
    fn,
  };
}
export const isValidToken = (t: unknown): t is string => typeof t === "string" && chordOf(t, 0, "maj", false) !== null;

export const chordTones = (c: Chord) => TONES[c.quality].map(([ls, st]) => spell(c.letter + ls, (c.pc + st) % 12).name);

/* ── Progressions ─────────────────────────────────────────── */
export interface Preset { id: string; tokens: string[]; sevenths?: boolean }
export const PRESETS: Record<Mode, Preset[]> = {
  maj: [
    { id: "pop", tokens: ["I", "V", "vi", "IV"] },
    { id: "fifties", tokens: ["I", "vi", "IV", "V"] },
    { id: "threeChords", tokens: ["I", "IV", "V"] },
    { id: "melancholic", tokens: ["vi", "IV", "I", "V"] },
    { id: "jazz", tokens: ["ii", "V", "I"], sevenths: true },
    { id: "climb", tokens: ["I", "iii", "IV", "V"] },
    { id: "openRock", tokens: ["I", "♭VII", "IV", "I"] },
    { id: "canon", tokens: ["I", "V", "vi", "iii", "IV", "I", "IV", "V"] },
  ],
  min: [
    { id: "epic", tokens: ["i", "VI", "III", "VII"] },
    { id: "andalusian", tokens: ["i", "VII", "VI", "V"] },
    { id: "threeMinor", tokens: ["i", "iv", "v"] },
    { id: "tragicBright", tokens: ["i", "iv", "VII", "III"] },
    { id: "minorCadence", tokens: ["ii°", "V", "i"], sevenths: true },
    { id: "dramaticRise", tokens: ["VI", "VII", "i"] },
  ],
};
/** Borrowed chords from the parallel key. */
export const BORROWED: Record<Mode, { id: string; token: string }[]> = {
  maj: [{ id: "iv", token: "iv" }, { id: "bVII", token: "♭VII" }, { id: "bVI", token: "♭VI" }, { id: "bIII", token: "♭III" }],
  min: [{ id: "V", token: "V" }, { id: "IV", token: "IV" }, { id: "I", token: "I" }],
};
export const BORROWED_PROGRESSIONS: Record<Mode, string[][]> = {
  maj: [["I", "IV", "iv", "I"], ["I", "♭VII", "IV", "I"], ["I", "♭VI", "♭VII", "I"]],
  min: [["i", "iv", "V", "i"], ["i", "VI", "III", "V"]],
};

/* ── Guitar voicings ──────────────────────────────────────── */
export const OPEN_PC = [4, 9, 2, 7, 11, 4];
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const OPEN: Record<string, number[]> = {
  "0-maj": [-1, 3, 2, 0, 1, 0], "2-maj": [-1, -1, 0, 2, 3, 2], "4-maj": [0, 2, 2, 1, 0, 0], "7-maj": [3, 2, 0, 0, 0, 3], "9-maj": [-1, 0, 2, 2, 2, 0],
  "9-min": [-1, 0, 2, 2, 1, 0], "2-min": [-1, -1, 0, 2, 3, 1], "4-min": [0, 2, 2, 0, 0, 0], "4-7": [0, 2, 0, 1, 0, 0], "9-7": [-1, 0, 2, 0, 2, 0],
  "2-7": [-1, -1, 0, 2, 1, 2], "7-7": [3, 2, 0, 0, 0, 1], "0-7": [-1, 3, 2, 3, 1, 0], "11-7": [-1, 2, 1, 2, 0, 2], "0-maj7": [-1, 3, 2, 0, 0, 0],
  "5-maj7": [-1, -1, 3, 2, 1, 0], "7-maj7": [3, 2, 0, 0, 0, 2], "9-maj7": [-1, 0, 2, 1, 2, 0], "2-maj7": [-1, -1, 0, 2, 2, 2],
  "9-m7": [-1, 0, 2, 0, 1, 0], "2-m7": [-1, -1, 0, 2, 1, 1], "4-m7": [0, 2, 0, 0, 0, 0],
};
const X = -9; // muted, relative offset
const SHAPE_E: Partial<Record<ChordQuality, number[]>> = {
  maj: [0, 2, 2, 1, 0, 0], min: [0, 2, 2, 0, 0, 0], "7": [0, 2, 0, 1, 0, 0], maj7: [0, 2, 1, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0],
};
const SHAPE_A: Partial<Record<ChordQuality, number[]>> = {
  maj: [X, 0, 2, 2, 2, 0], min: [X, 0, 2, 2, 1, 0], "7": [X, 0, 2, 0, 2, 0], maj7: [X, 0, 2, 1, 2, 0],
  m7: [X, 0, 2, 0, 1, 0], dim: [X, 0, 1, 2, 1, X], m7b5: [X, 0, 1, 0, 1, X],
};

export interface Voicing { frets: number[]; barre: { fret: number; from: number; to: number } | null }

export function voicing(pc: number, q: ChordQuality): Voicing {
  const open = OPEN[`${pc}-${q}`];
  if (open) return { frets: open, barre: null };
  const cands: { f: number; shape: number[]; from: number }[] = [];
  const e = SHAPE_E[q];
  if (e) cands.push({ f: ((pc - 4 + 12) % 12) || 12, shape: e, from: 0 });
  const a = SHAPE_A[q];
  if (a) cands.push({ f: ((pc - 9 + 12) % 12) || 12, shape: a, from: 1 });
  cands.sort((x, y) => x.f - y.f);
  const b = cands[0];
  return {
    frets: b.shape.map(o => (o === X ? -1 : b.f + o)),
    barre: q === "dim" || q === "m7b5" ? null : { fret: b.f, from: b.from, to: 5 },
  };
}
export const voicingMidi = (c: Chord) =>
  voicing(c.pc, c.quality).frets.flatMap((f, i) => (f < 0 ? [] : [OPEN_MIDI[i] + f]));
