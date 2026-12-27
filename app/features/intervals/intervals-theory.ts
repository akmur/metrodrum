// Pure music theory for the interval map: spelling and three-note blues voicings.

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

export interface Root { pc: number; letter: number; name: string }

/** The 12 roots, spelled the usual way for blues keys. Index = pitch class. */
export const ROOTS: Root[] = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"].map(
  (name, pc) => ({ pc, name, letter: LETTERS.indexOf(name[0] as (typeof LETTERS)[number]) }),
);

/** Degree labels by semitones above the root, and how many letters each one is from it. */
export const DEGREES = ["1", "♭2", "2", "♭3", "3", "4", "♭5", "5", "♭6", "6", "♭7", "7"] as const;
const LETTER_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];

/** Note name `semis` above `root`. Double accidentals fall back to the plain name. */
export function spell(root: Root, semis: number, letterSteps = LETTER_STEPS[semis % 12]): string {
  const pc = (root.pc + semis) % 12;
  const letter = (root.letter + letterSteps) % 7;
  let d = (pc - LETTER_PC[letter] + 12) % 12;
  if (d > 6) d -= 12;
  if (Math.abs(d) > 1) return ROOTS[pc].name;
  return LETTERS[letter] + (d === 1 ? "♯" : d === -1 ? "♭" : "");
}

export type Step = "I" | "IV" | "V";
export const STEPS: Step[] = ["I", "IV", "V"];

/** Root of the I, IV or V chord in the given key. */
export function chordRoot(keyPc: number, step: Step): Root {
  const key = ROOTS[keyPc];
  if (step === "I") return key;
  const semis = step === "IV" ? 5 : 7;
  const name = spell(key, semis);
  return { pc: (key.pc + semis) % 12, name, letter: LETTERS.indexOf(name[0] as (typeof LETTERS)[number]) };
}

export type VoicingId = "shell3" | "shell7" | "ninth" | "thirteenth" | "fifth" | "hendrix" | "dim" | "minor";

export interface Tone { semis: number; label: string; letterSteps: number }
export interface VoicingDef {
  id: VoicingId;
  /** Low → high, semitones above the chord root (may exceed an octave). */
  tones: [Tone, Tone, Tone];
  /** Preferred guitar strings, 0 = low E. */
  strings: [number, number, number];
}

const tone = (label: string, semis: number, letterSteps: number): Tone => ({ label, semis, letterSteps });
const R = tone("1", 0, 0);
const M3 = tone("3", 4, 2);
const m3 = tone("♭3", 3, 2);
const P5 = tone("5", 7, 4);
const b7 = tone("♭7", 10, 6);
const up = (t: Tone, octaves = 1): Tone => ({ ...t, semis: t.semis + 12 * octaves });

export const VOICINGS: VoicingDef[] = [
  { id: "shell3", tones: [R, M3, b7], strings: [1, 2, 3] },
  { id: "shell7", tones: [R, b7, up(M3)], strings: [0, 2, 3] },
  { id: "ninth", tones: [M3, b7, up(tone("9", 2, 1))], strings: [2, 3, 4] },
  { id: "thirteenth", tones: [b7, up(M3), up(tone("13", 9, 5))], strings: [2, 3, 4] },
  { id: "fifth", tones: [b7, up(M3), up(P5)], strings: [2, 3, 4] },
  { id: "hendrix", tones: [M3, b7, up(tone("♯9", 3, 1))], strings: [2, 3, 4] },
  { id: "dim", tones: [M3, P5, b7], strings: [2, 3, 4] },
  { id: "minor", tones: [R, b7, up(m3)], strings: [0, 2, 3] },
];

export const OPEN_MIDI = { guitar: [40, 45, 50, 55, 59, 64], bass: [28, 33, 38, 43] };
export const STRING_NAMES = { guitar: ["E", "A", "D", "G", "B", "e"], bass: ["E", "A", "D", "G"] };
export const LAST_FRET = 12;

export interface Shape { strings: number[]; frets: number[] }

/** Playable positions within frets 0–12, lowest first. Notes keep the voicing's order. */
export function findShapes(open: number[], rootPc: number, def: VoicingDef): Shape[] {
  const [a, b, c] = def.tones.map(t => t.semis);
  const found: Shape[] = [];
  const n = open.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // at most one string skipped
      for (let k = j + 1; k < n && k - i <= 3; k++) {
        for (let f = 0; f <= LAST_FRET; f++) {
          const low = open[i] + f;
          if (low % 12 !== (rootPc + a) % 12) continue;
          const frets = [f, low + (b - a) - open[j], low + (c - a) - open[k]];
          if (frets.some(x => x < 0 || x > LAST_FRET)) continue;
          const fretted = frets.filter(x => x > 0);
          if (Math.max(...fretted) - Math.min(...fretted) > 4) continue;
          if (fretted.length < 3 && Math.max(...frets) > 5) continue;
          found.push({ strings: [i, j, k], frets });
        }
      }
    }
  }
  const position = (s: Shape) => Math.min(...s.frets.filter(x => x > 0));
  return found.sort((x, y) => position(x) - position(y));
}

/** The shape to show first: the preferred strings if possible. */
export function defaultShape(shapes: Shape[], def: VoicingDef): number {
  const i = shapes.findIndex(s => s.strings.join() === def.strings.join());
  return Math.max(i, 0);
}
