import { useInstrument, type Instrument } from "@/providers/InstrumentProvider";

const OPTIONS: { value: Instrument; label: string }[] = [
  { value: "guitar", label: "Guitar" },
  { value: "bass", label: "Bass" },
];

export default function InstrumentToggle() {
  const { instrument, setInstrument } = useInstrument();

  return (
    <div
      role="group"
      aria-label="Instrument"
      className="flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5"
    >
      {OPTIONS.map(o => (
        <button
          key={o.value}
          onClick={() => setInstrument(o.value)}
          aria-pressed={instrument === o.value}
          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
            instrument === o.value
              ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
              : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
