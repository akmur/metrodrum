// Pure music theory for the interval map: spelling, basic chords and three-note blues voicings.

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
export type VoicingId = ChordId | "shell3" | "shell7" | "ninth" | "thirteenth" | "fifth" | "hendrix" | "dim" | "minor7";

export interface Tone { semis: number; label: string; letterSteps: number }
export interface VoicingDef {
  id: VoicingId;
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
  id: ChordId;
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

export const VOICINGS: VoicingDef[] = [
  { id: "shell3", tones: [R, M3, b7], strings: [1, 2, 3] },
  { id: "shell7", tones: [R, b7, up(M3)], strings: [0, 2, 3] },
  { id: "ninth", tones: [M3, b7, up(tone("9", 2, 1))], strings: [2, 3, 4] },
  { id: "thirteenth", tones: [b7, up(M3), up(tone("13", 9, 5))], strings: [2, 3, 4] },
  { id: "fifth", tones: [b7, up(M3), up(P5)], strings: [2, 3, 4] },
  { id: "hendrix", tones: [M3, b7, up(tone("♯9", 3, 1))], strings: [2, 3, 4] },
  { id: "dim", tones: [M3, P5, b7], strings: [2, 3, 4] },
  { id: "minor7", tones: [R, b7, up(m3)], strings: [0, 2, 3] },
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

/* ── Blues triads ─────────────────────────────────────────────
 * Shapes from Jay EuDaly, "Triads in the Blues" (Master Guitar School):
 * one minor shape per chord, slid down a fret at a time. */

export type TriadId = "sixth" | "passing" | "fifth" | "ninth";
export const TRIAD_IDS: TriadId[] = ["sixth", "passing", "fifth", "ninth"];
/** The three steps of the slide, in playing order. */
export const SLIDE: TriadId[] = ["sixth", "passing", "fifth"];
export type RootString = "E" | "A";
export type StringSet = "top" | "middle";

const six = tone("6", 9, 5);
const nine = tone("9", 2, 1);
/** Tones by guitar string (0 = low E). */
const at = (string: number, t: Tone) => ({ string, tone: t });

const passingTones = { b6: tone("♭6", 8, 5), M7: tone("7", 11, 0), b3: m3 };

/** For each root string and string set: the sixth-triad, as fret offsets from the root fret. */
const TRIAD_SHAPES = {
  E: {
    top: { offsets: [1, 2, 0], strings: [3, 4, 5], order: [2, 0, 1] },
    middle: { offsets: [2, 1, 2], strings: [2, 3, 4], order: [1, 2, 0] },
  },
  A: {
    top: { offsets: [2, 2, 2], strings: [3, 4, 5], order: [1, 2, 0] },
    middle: { offsets: [4, 2, 2], strings: [2, 3, 4], order: [0, 1, 2] },
  },
};
/** Triad members as root, third, fifth of the minor triad; `order` maps them onto the strings. */
const TRIAD_TONES: Record<Exclude<TriadId, "ninth">, Tone[]> = {
  sixth: [six, R, M3],
  passing: [passingTones.b6, passingTones.M7, passingTones.b3],
  fifth: [P5, b7, nine],
};
const SLIDE_OFFSET = { sixth: 0, passing: -1, fifth: -2 };

/** The ninth chord the fifth-triad grows into: [string, fret offset, tone]. */
const NINTH: Record<RootString, [number, number, Tone][]> = {
  E: [[1, -1, M3], [2, 0, b7], [3, -1, nine], [4, 0, P5]],
  A: [[1, 0, R], [2, -1, M3], [3, 0, b7], [4, 0, nine], [5, 0, P5]],
};

export interface BoardShape { strings: number[]; frets: number[]; tones: Tone[] }

function offsetsFor(id: TriadId, rootString: RootString, set: StringSet) {
  if (id === "ninth") return NINTH[rootString].map(([string, offset, t]) => ({ offset, ...at(string, t) }));
  const s = TRIAD_SHAPES[rootString][set];
  return s.strings.map((string, i) => ({
    offset: s.offsets[i] + SLIDE_OFFSET[id],
    ...at(string, TRIAD_TONES[id][s.order[i]]),
  }));
}

/** Low-E fret of the key, kept at 2 or above so the whole slide fits. */
const zoneFret = (keyPc: number) => {
  const f = (keyPc - 4 + 12) % 12;
  return f < 2 ? f + 12 : f;
};

/** The article's choice: I from the low E root, IV and V from the A root, all in one area of the neck. */
export const homeString = (step: Step): RootString => (step === "I" ? "E" : "A");

/** Fret of the chord root on the chosen string, as close as possible to the key's area. */
export function triadRootFret(keyPc: number, step: Step, rootString: RootString, set: StringSet): number {
  const open = rootString === "E" ? 4 : 9;
  const low = (chordRoot(keyPc, step).pc - open + 12) % 12;
  const offsets = TRIAD_IDS.flatMap(id => offsetsFor(id, rootString, set).map(n => n.offset));
  const lowest = Math.min(...offsets), highest = Math.max(...offsets);
  const target = zoneFret(keyPc) + (step === "V" ? 2 : 0);
  // Stay near the key's area, but avoid going past fret 15 when an octave down works.
  const cost = (f: number) => Math.abs(f - target) + (f + highest > 15 ? 100 : 0);
  return [low, low + 12].filter(f => f + lowest >= 0).sort((a, b) => cost(a) - cost(b))[0];
}

export function triadShape(id: TriadId, rootFret: number, rootString: RootString, set: StringSet): BoardShape {
  const notes = offsetsFor(id, rootString, set);
  return { strings: notes.map(n => n.string), frets: notes.map(n => rootFret + n.offset), tones: notes.map(n => n.tone) };
}

/** "F♯m", "Fm", "Em" or "A9" over the given chord root. */
export function triadName(id: TriadId, root: Root): string {
  if (id === "ninth") return `${root.name}9`;
  const t = TRIAD_TONES[id][0];
  return `${spell(root, t.semis, t.letterSteps)}m`;
}
