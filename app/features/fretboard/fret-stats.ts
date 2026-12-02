import type { Instrument } from "@/providers/InstrumentProvider";

export const NOTES = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
] as const;
export type NoteName = (typeof NOTES)[number];

/** Open-string pitch class per string name (strings are listed low → high). */
export const OPEN_PC: Record<Instrument, Record<string, number>> = {
  guitar: { E: 4, A: 9, D: 2, G: 7, B: 11, e: 4 },
  bass: { E: 4, A: 9, D: 2, G: 7 },
};

export const STRINGS_BY_INSTRUMENT: Record<Instrument, readonly string[]> = {
  guitar: ["E", "A", "D", "G", "B", "e"],
  bass: ["E", "A", "D", "G"],
};

/** Fret (0–11) where `note` sits on `string`; 0 means open (or 12th fret). */
export function fretFor(instrument: Instrument, string: string, note: NoteName): number {
  return (NOTES.indexOf(note) - OPEN_PC[instrument][string] + 12) % 12;
}

export interface CellStats {
  shown: number;     // times asked
  firstTry: number;  // answered right with no wrong note first
  ms: number;        // summed response time of answered prompts
  timed: number;     // how many prompts contributed to `ms`
}

export interface StatsStore {
  cells: Record<Instrument, Record<string, CellStats>>;
  bestStreak: Record<Instrument, number>;
}

export type Outcome = "first" | "assisted" | "skipped";

const STORAGE_KEY = "metrodrum-fret-stats-v1";

const emptyStore = (): StatsStore => ({
  cells: { guitar: {}, bass: {} },
  bestStreak: { guitar: 0, bass: 0 },
});

export function loadStats(): StatsStore {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<StatsStore>;
    const base = emptyStore();
    return {
      cells: { ...base.cells, ...(parsed.cells ?? {}) },
      bestStreak: { ...base.bestStreak, ...(parsed.bestStreak ?? {}) },
    };
  } catch {
    return emptyStore();
  }
}

export function saveStats(store: StatsStore) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch { /* storage full or unavailable */ }
}

export const cellKey = (string: string, note: NoteName) => `${string}|${note}`;

export function recordResult(
  store: StatsStore,
  instrument: Instrument,
  string: string,
  note: NoteName,
  outcome: Outcome,
  ms: number | null,
): StatsStore {
  const key = cellKey(string, note);
  const prev = store.cells[instrument][key] ?? { shown: 0, firstTry: 0, ms: 0, timed: 0 };
  const timed = outcome !== "skipped" && ms !== null;
  const next: CellStats = {
    shown: prev.shown + 1,
    firstTry: prev.firstTry + (outcome === "first" ? 1 : 0),
    ms: prev.ms + (timed ? ms! : 0),
    timed: prev.timed + (timed ? 1 : 0),
  };
  return {
    ...store,
    cells: { ...store.cells, [instrument]: { ...store.cells[instrument], [key]: next } },
  };
}

export function withBestStreak(store: StatsStore, instrument: Instrument, streak: number): StatsStore {
  if (streak <= store.bestStreak[instrument]) return store;
  return { ...store, bestStreak: { ...store.bestStreak, [instrument]: streak } };
}

export const firstTryRate = (c?: CellStats) => (c && c.shown > 0 ? c.firstTry / c.shown : null);
export const avgMs = (c?: CellStats) => (c && c.timed > 0 ? c.ms / c.timed : null);

/** Higher weight = asked more often. Unseen cells get a mild boost to explore them. */
function weight(c?: CellStats): number {
  if (!c || c.shown === 0) return 2;
  const miss = 1 - c.firstTry / c.shown;
  const avg = avgMs(c);
  const slow = avg === null ? 0 : avg > 5000 ? 1 : avg > 3000 ? 0.5 : 0;
  return 1 + 4 * miss + slow;
}

export function pickPrompt(
  strings: readonly string[],
  cells: Record<string, CellStats>,
  last: { note: NoteName; string: string } | null,
): { note: NoteName; string: string } {
  const candidates: { note: NoteName; string: string; w: number }[] = [];
  for (const s of strings) {
    for (const n of NOTES) {
      if (last && last.string === s && last.note === n) continue;
      candidates.push({ note: n, string: s, w: weight(cells[cellKey(s, n)]) });
    }
  }
  let r = Math.random() * candidates.reduce((sum, c) => sum + c.w, 0);
  for (const c of candidates) {
    r -= c.w;
    if (r <= 0) return { note: c.note, string: c.string };
  }
  const c = candidates[candidates.length - 1];
  return { note: c.note, string: c.string };
}
