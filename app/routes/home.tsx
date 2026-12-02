import { Link } from "react-router";
import { LAST_PAGE_KEY } from "@/lib/storage-keys";
import { useInstrument } from "@/providers/InstrumentProvider";

interface PracticeCard {
  to: string;
  title: string;
  description: string;
  icon: string;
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
          icon: "🎯",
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
          icon: "🥁",
          description: "Drum loops you can slow down or speed up to any tempo.",
        },
        {
          to: "/blues",
          title: "12-Bar Blues",
          icon: "🎶",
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
          icon: "⏱️",
          description: "Metronome with tap tempo, accents and any time signature.",
        },
      ],
    },
  ];

  let last: string | null = null;
  try { last = window.localStorage.getItem(LAST_PAGE_KEY); } catch { /* ignore */ }
  const all = sections.flatMap(s => s.cards);
  const continueCard = last ? all.find(c => c.to === last) : undefined;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 py-10">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Practice</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Pick something to work on. Your settings are remembered on this device.
        </p>
      </div>

      {continueCard && (
        <Link
          to={continueCard.to}
          className="flex items-center justify-between rounded-2xl bg-indigo-500 px-6 py-5 text-white shadow-lg shadow-indigo-500/30 transition-transform active:scale-[0.99]"
        >
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Continue</div>
            <div className="text-xl font-bold">{continueCard.icon} {continueCard.title}</div>
          </div>
          <span aria-hidden className="text-2xl">→</span>
        </Link>
      )}

      {sections.map(section => (
        <section key={section.heading} className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            {section.heading}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {section.cards.map(card => (
              <Link
                key={card.to}
                to={card.to}
                className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-5 transition-all hover:border-indigo-400 active:scale-[0.99] dark:border-gray-700 dark:bg-gray-800"
              >
                <span className="text-lg font-bold text-gray-900 dark:text-white">
                  {card.icon} {card.title}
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
