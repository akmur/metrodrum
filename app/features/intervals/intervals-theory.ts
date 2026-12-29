// Pure music theory for the interval map: spelling and basic chord shapes.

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

export type ChordId = "major" | "minor" | "augmented" | "diminished" | "seventh";

export interface Tone { semis: number; label: string; letterSteps: number }
export interface VoicingDef {
  id: ChordId;
  /** Low → high, semitones above the chord root (may exceed an octave). */
  tones: Tone[];
  /** Preferred guitar strings, 0 = low E. */
  strings: number[];
}

const tone = (label: string, semis: number, letterSteps: number): Tone => ({ label, semis, letterSteps });
const R = tone("1", 0, 0);
const M3 = tone("3", 4, 2);
const m3 = tone("♭3", 3, 2);
const P5 = tone("5", 7, 4);
const b7 = tone("♭7", 10, 6);
const up = (t: Tone, octaves = 1): Tone => ({ ...t, semis: t.semis + 12 * octaves });

export interface ChordDef extends VoicingDef {
  symbol: string;
  /** Root position first, then each inversion (next chord tone in the bass). */
  inversions: Tone[][];
}

const chordDef = (id: ChordId, symbol: string, strings: number[], inversions: Tone[][]): ChordDef =>
  ({ id, symbol, strings, inversions, tones: inversions[0] });

/** A triad in close position, with its two inversions. */
const triad = (id: ChordId, symbol: string, third: Tone, fifth: Tone) =>
  chordDef(id, symbol, [1, 2, 3], [[R, third, fifth], [third, fifth, up(R)], [fifth, up(R), up(third)]]);

export const CHORDS: ChordDef[] = [
  triad("major", "", M3, P5),
  triad("minor", "m", m3, P5),
  triad("augmented", "+", M3, tone("♯5", 8, 4)),
  triad("diminished", "°", m3, tone("♭5", 6, 4)),
  // Close position is out of a hand's reach, so the 7th uses "drop 2" shapes.
  chordDef("seventh", "7", [1, 2, 3, 4], [
    [R, P5, b7, up(M3)],
    [M3, b7, up(R), up(P5)],
    [P5, up(R), up(M3), up(b7)],
    [b7, up(M3), up(P5), up(R, 2)],
  ]),
];

export const OPEN_MIDI = { guitar: [40, 45, 50, 55, 59, 64], bass: [28, 33, 38, 43] };
export const STRING_NAMES = { guitar: ["E", "A", "D", "G", "B", "e"], bass: ["E", "A", "D", "G"] };
export const LAST_FRET = 12;

export interface Shape { strings: number[]; frets: number[] }

/** Playable positions within frets 0–12 (up to 15 if there are none), lowest first. Notes keep the voicing's order. */
export function findShapes(open: number[], rootPc: number, def: VoicingDef, maxFret = LAST_FRET): Shape[] {
  const semis = def.tones.map(t => t.semis);
  const size = semis.length;
  const found: Shape[] = [];
  // String sets, low → high, with at most one string skipped.
  const sets = open.reduce<number[][]>(
    (acc, _, i) => acc.concat(acc.map(set => [...set, i]), [[i]]), [],
  ).filter(set => set.length === size && set[size - 1] - set[0] <= size);
  for (const strings of sets) {
    for (let f = 0; f <= maxFret; f++) {
      const low = open[strings[0]] + f;
      if (low % 12 !== (rootPc + semis[0]) % 12) continue;
      const frets = strings.map((s, i) => low + (semis[i] - semis[0]) - open[s]);
      if (frets.some(x => x < 0 || x > maxFret)) continue;
      const fretted = frets.filter(x => x > 0);
      if (Math.max(...fretted) - Math.min(...fretted) > 4) continue;
      if (fretted.length < size && Math.max(...frets) > 5) continue;
      found.push({ strings, frets });
    }
  }
  // E♭7 on bass only fits above the 12th fret.
  if (!found.length && maxFret === LAST_FRET) return findShapes(open, rootPc, def, 15);
  found.sort((x, y) => x.strings.join().localeCompare(y.strings.join()));
  const position = (s: Shape) => Math.min(...s.frets.filter(x => x > 0));
  return found.sort((x, y) => position(x) - position(y));
}

/** The shape to show first: the preferred strings if possible. */
export function defaultShape(shapes: Shape[], def: VoicingDef): number {
  const i = shapes.findIndex(s => s.strings.join() === def.strings.join());
  return Math.max(i, 0);
}
