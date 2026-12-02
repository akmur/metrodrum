import { Link } from "react-router";
import { LAST_PAGE_KEY } from "@/lib/storage-keys";
import { useInstrument } from "@/providers/InstrumentProvider";
import { NOTES, STRINGS_BY_INSTRUMENT, cellKey, firstTryRate, loadStats } from "@/features/fretboard/fret-stats";

interface PracticeCard {
  to: string;
  title: string;
  description: string;
}

export default function Home() {
  const { instrument } = useInstrument();
  const isBass = instrument === "bass";

  const sections: { heading: string; cards: PracticeCard[] }[] = [
    {
      heading: "Train",
      cards: [
        {
          to: "/fretboard",
          title: "Fretboard",
          description: `Find notes on the ${instrument}. Listens to your playing; weak notes come back more often.`,
        },
      ],
    },
    {
      heading: "Play along",
      cards: [
        {
          to: "/rhythm?mode=beats",
          title: "Beats",
          description: "Drum loops you can slow down or speed up to any tempo.",
        },
        {
          to: "/blues",
          title: "12-Bar Blues",
          description: `Backing track with the changes on screen — ${isBass ? "root, 5th and octave for each chord" : "chord diagrams for each chord"}.`,
        },
      ],
    },
    {
      heading: "Keep time",
      cards: [
        {
          to: "/rhythm?mode=click",
          title: "Click",
          description: "Metronome with tap tempo, accents and any time signature.",
        },
      ],
    },
  ];

  let last: string | null = null;
  try { last = window.localStorage.getItem(LAST_PAGE_KEY); } catch { /* ignore */ }
  const all = sections.flatMap(s => s.cards);
  const continueCard = last ? all.find(c => c.to === last) : undefined;

  const stats = loadStats();
  const heatStrings = [...STRINGS_BY_INSTRUMENT[instrument]].reverse();
  const asked = Object.values(stats.cells[instrument]).some(c => c.shown > 0);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 py-10">
      <div>
        <h1 className="text-4xl font-bold text-gray-900 dark:text-white">Practice</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Pick something to work on. Your settings are remembered on this device.
        </p>
      </div>

      {continueCard && (
        <Link
          to={continueCard.to}
          className="flex items-center justify-between rounded-2xl bg-indigo-500 px-7 py-6 text-[#1a1204] shadow-lg shadow-indigo-500/20 transition-transform active:scale-[0.99]"
        >
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Continue</div>
            <div className="font-display text-2xl font-bold">{continueCard.title}</div>
          </div>
          <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </Link>
      )}

      {asked && (
        <Link
          to="/fretboard"
          aria-label="Your weak spots on the fretboard"
          className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-6 dark:border-[#23262f] dark:bg-gray-900"
        >
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Your weak spots</span>
          <div className="flex flex-col gap-1">
            {heatStrings.map(str => (
              <div key={str} className="flex items-center gap-1">
                <span className="w-4 text-xs font-semibold text-gray-400">{str}</span>
                {NOTES.map(n => {
                  const rate = firstTryRate(stats.cells[instrument][cellKey(str, n)]);
                  const tone =
                    rate === null ? "bg-gray-200 dark:bg-gray-800"
                    : rate >= 0.8 ? "bg-green-400/80"
                    : rate >= 0.5 ? "bg-amber-400/80"
                    : "bg-red-400/80";
                  return <i key={n} className={`block h-5 flex-1 rounded ${tone}`} />;
                })}
              </div>
            ))}
          </div>
        </Link>
      )}

      {sections.map(section => (
        <section key={section.heading} className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">
            {section.heading}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {section.cards.map(card => (
              <Link
                key={card.to}
                to={card.to}
                className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-6 transition-all hover:border-indigo-400 active:scale-[0.99] dark:border-[#23262f] dark:bg-gray-900"
              >
                <span className="font-display text-xl font-semibold text-gray-900 dark:text-white">
                  {card.title}
                </span>
                <span className="text-sm text-gray-500 dark:text-gray-400">{card.description}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
