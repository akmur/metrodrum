import type { ReactNode } from "react";
import { Link } from "react-router";
import { LAST_PAGE_KEY } from "@/lib/storage-keys";
import { useInstrument } from "@/providers/InstrumentProvider";
import { PROGRESSIONS } from "@/features/blues/blues-data";
import {
  NOTES,
  STRINGS_BY_INSTRUMENT,
  avgMs,
  cellKey,
  firstTryRate,
  loadStats,
} from "@/features/fretboard/fret-stats";

/* ---------- small helpers ---------- */

function readStored<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- decorative art (one per practice page) ---------- */

function FretboardArt({ big = false }: { big?: boolean }) {
  return big ? (
    <svg viewBox="0 0 400 220" fill="none" aria-hidden className="absolute -bottom-2 -right-5 hidden w-[62%] opacity-45 sm:block">
      <g stroke="#2F3442" strokeWidth="2"><path d="M60 20V200" /><path d="M130 20V200" /><path d="M195 20V200" /><path d="M255 20V200" /><path d="M310 20V200" /><path d="M360 20V200" /></g>
      <g stroke="#454B5C"><path d="M20 40H400" strokeWidth="1" /><path d="M20 75H400" strokeWidth="1.3" /><path d="M20 110H400" strokeWidth="1.7" /><path d="M20 145H400" strokeWidth="2.2" /><path d="M20 180H400" strokeWidth="2.8" /></g>
      <circle cx="162" cy="110" r="15" fill="#ffb547" />
    </svg>
  ) : (
    <svg viewBox="0 0 200 64" width="100%" height="64" fill="none" aria-hidden>
      <g stroke="#363B49" strokeWidth="1.5"><path d="M10 10H190" /><path d="M10 24H190" /><path d="M10 38H190" /><path d="M10 52H190" /><path d="M60 6V56" /><path d="M110 6V56" /><path d="M160 6V56" /></g>
      <circle cx="85" cy="38" r="7" fill="#ffb547" />
    </svg>
  );
}

function BeatsArt() {
  const bars = [12, 36, 20, 48, 28, 40, 16, 44, 24, 34, 14, 42];
  return (
    <svg viewBox="0 0 200 64" width="100%" height="64" fill="#ffb547" aria-hidden>
      {bars.map((h, i) => (
        <rect key={i} x={10 + i * 15} y={32 - h / 2} width="6" height={h} rx="3" opacity={i % 3 === 0 ? 1 : 0.55} />
      ))}
    </svg>
  );
}

function BluesArt() {
  return (
    <svg viewBox="0 0 200 64" width="100%" height="64" aria-hidden>
      <g fill="#262A36">
        {[10, 56, 102, 148].map(x => <rect key={x} x={x} y="4" width="40" height="26" rx="5" />)}
        {[10, 56, 102, 148].map(x => <rect key={x} x={x} y="34" width="40" height="26" rx="5" />)}
      </g>
      <rect x="148" y="4" width="40" height="26" rx="5" fill="#FF6B5E" opacity=".8" />
      <rect x="10" y="4" width="40" height="26" rx="5" fill="#ffb547" opacity=".9" />
    </svg>
  );
}

function ClickArt() {
  return (
    <svg viewBox="0 0 200 64" width="100%" height="64" fill="none" stroke="#363B49" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M30 58A90 90 0 0 1 170 58" />
      <path d="M100 58L128 14" stroke="#ffb547" strokeWidth="3" />
      <circle cx="100" cy="58" r="4" fill="#ffb547" stroke="none" />
    </svg>
  );
}

function TunerArt() {
  return (
    <svg viewBox="0 0 200 64" width="100%" height="64" fill="none" aria-hidden>
      <g stroke="#363B49" strokeWidth="2" strokeLinecap="round">
        {Array.from({ length: 11 }, (_, i) => (
          <path key={i} d={`M${30 + i * 14} ${i === 5 ? 14 : 28}V${i === 5 ? 54 : 44}`} />
        ))}
      </g>
      <path d="M100 8V58" stroke="#4adbc8" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- page data ---------- */

interface PracticeCard {
  to: string;
  title: string;
  kicker: string;
  description: string;
  art: ReactNode;
  heroArt?: ReactNode;
  chips: string[];
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <i className="rounded-full bg-gray-100 px-2.5 py-1 text-xs not-italic text-gray-600 dark:bg-[#1f222b] dark:text-[#c9cdd8]">
      {children}
    </i>
  );
}

export default function Home() {
  const { instrument } = useInstrument();
  const isBass = instrument === "bass";

  const stats = loadStats();
  const cells = stats.cells[instrument];
  const strings = STRINGS_BY_INSTRUMENT[instrument];
  let prompts = 0, firstTry = 0, ms = 0, timed = 0;
  for (const c of Object.values(cells)) {
    prompts += c.shown; firstTry += c.firstTry; ms += c.ms; timed += c.timed;
  }

  const beatSlug = readStored<string>("metrodrum-beats-slug");
  const beatBpm = readStored<number>("metrodrum-beats-bpm");
  const bluesKey = readStored<string>("metrodrum-blues-key") ?? "E";
  const bluesProg = PROGRESSIONS.find(p => p.id === readStored<string>("metrodrum-blues-progression")) ?? PROGRESSIONS[0];
  const bluesBpm = readStored<number>("metrodrum-blues-bpm") ?? 100;
  const clickBpm = readStored<number>("metrodrum-metronome-bpm") ?? 90;
  const a4 = readStored<number>("metrodrum-tuner-a4") ?? 440;

  const cards: PracticeCard[] = [
    {
      to: "/fretboard", title: "Fretboard", kicker: "Train",
      description: "Name the note on a string. It listens to you play.",
      art: <FretboardArt />, heroArt: <FretboardArt big />,
      chips: [cap(instrument), ...(prompts > 0 ? [`${prompts} prompts`, `avg ${(ms / Math.max(timed, 1) / 1000).toFixed(1)}s`] : [])],
    },
    {
      to: "/rhythm?mode=beats", title: "Beats", kicker: "Play along",
      description: "Drum loops at any tempo.",
      art: <BeatsArt />,
      chips: [...(beatSlug ? [cap(beatSlug)] : []), ...(beatBpm ? [`${beatBpm} BPM`] : [])],
    },
    {
      to: "/blues", title: "Blues backing track", kicker: "Play along",
      description: `Drums, bass and chords in any key${isBass ? ", with root, 5th and octave" : ""}.`,
      art: <BluesArt />,
      chips: [`Key of ${bluesKey}`, bluesProg.name, `${bluesBpm} BPM`],
    },
    {
      to: "/rhythm?mode=click", title: "Click", kicker: "Keep time",
      description: "Metronome with tap tempo and accents.",
      art: <ClickArt />,
      chips: [`${clickBpm} BPM`],
    },
    {
      to: "/tuner", title: "Tuner", kicker: "Tools",
      description: `Standard-tuning tuner for ${instrument}, with a cents meter.`,
      art: <TunerArt />,
      chips: ["Standard tuning", `A4 = ${a4} Hz`],
    },
  ];

  let last: string | null = null;
  try { last = window.localStorage.getItem(LAST_PAGE_KEY); } catch { /* ignore */ }
  const hero =
    (last && (cards.find(c => c.to === last) ?? cards.find(c => c.to.split("?")[0] === last!.split("?")[0]))) ||
    cards[0];

  const heat = (r: number | null) =>
    r === null ? "#262A36" : r >= 0.8 ? "#2FBFA9" : r >= 0.5 ? "#E3A22F" : "#F0685B";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7 py-10">
      <div>
        <h1 className="text-4xl font-bold text-gray-900 dark:text-white">Practice</h1>
        <p className="mt-1.5 text-[15px] text-gray-500 dark:text-gray-400">
          Pick up where you left off. Your settings are remembered on this device.
        </p>
      </div>

      <div className="flex flex-wrap gap-5">
        {/* Hero: the page visited last */}
        <section className="relative flex min-w-0 flex-[1.5_1_520px] flex-col gap-4 overflow-hidden rounded-[20px] border border-gray-200 bg-white p-8 dark:border-[#23262f] dark:bg-gray-900">
          {hero.heroArt}
          <div className="relative flex flex-col gap-4">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-500">Continue</span>
            <h2 className="text-5xl font-bold leading-[1.05] text-gray-900 dark:text-white">{hero.title}</h2>
            <p className="max-w-sm text-[15px] leading-relaxed text-gray-500 dark:text-[#9aa0ae]">{hero.description}</p>
            <div className="mt-1.5 flex flex-wrap gap-3">
              <Link to={hero.to} className="rounded-xl bg-indigo-500 px-6 py-3.5 text-[15px] font-bold text-[#1a1204] transition-colors hover:bg-indigo-600 active:scale-95">
                Resume
              </Link>
            </div>
            {hero.chips.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {hero.chips.map(c => <Chip key={c}>{c}</Chip>)}
              </div>
            )}
          </div>
        </section>

        {/* Weak spots */}
        <Link
          to="/fretboard"
          aria-label="Your weak spots on the fretboard"
          className="flex min-w-0 flex-[1_1_380px] flex-col gap-4 rounded-[20px] border border-gray-200 bg-white p-7 dark:border-[#23262f] dark:bg-gray-900"
        >
          <div>
            <h3 className="font-display text-xl font-semibold text-gray-900 dark:text-white">Your weak spots</h3>
            <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">
              {prompts > 0
                ? `String by note. ${Math.round((firstTry / prompts) * 100)}% right first try so far.`
                : "Play a few prompts on the Fretboard and your weak notes show up here."}
            </p>
          </div>
          <div className="flex gap-2">
            <div className="flex flex-col justify-between py-0.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              {[...strings].reverse().map(s => (
                <span key={s} className="flex h-[22px] items-center">{s}</span>
              ))}
            </div>
            <div className="grid flex-1 grid-cols-12 gap-1">
              {[...strings].reverse().flatMap(s =>
                NOTES.map(n => (
                  <i
                    key={`${s}${n}`}
                    title={`${s} string, ${n}`}
                    className="block h-[22px] rounded-[5px]"
                    style={{ background: heat(firstTryRate(cells[cellKey(s, n)])) }}
                  />
                )),
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-gray-500 dark:text-gray-400">
            {[["#2FBFA9", "Solid"], ["#E3A22F", "Shaky"], ["#F0685B", "Weak"], ["#262A36", "Not asked yet"]].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c }} />{l}
              </span>
            ))}
          </div>
        </Link>
      </div>

      {/* All practice pages */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-5">
        {cards.map(card => (
          <Link
            key={card.to}
            to={card.to}
            className="flex flex-col gap-3 rounded-[18px] border border-gray-200 bg-white p-[22px] transition-colors hover:border-indigo-400 active:scale-[0.99] dark:border-[#23262f] dark:bg-gray-900"
          >
            {card.art}
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">{card.kicker}</span>
            <span className="font-display text-[21px] font-semibold text-gray-900 dark:text-white">{card.title}</span>
            <span className="text-sm leading-snug text-gray-500 dark:text-[#9aa0ae]">{card.description}</span>
            {card.chips.length > 0 && (
              <span className="flex flex-wrap gap-2">
                {card.chips.map(c => <Chip key={c}>{c}</Chip>)}
              </span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
