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
      className="flex rounded-[10px] bg-gray-100 dark:bg-gray-900 p-[3px]"
    >
      {OPTIONS.map(o => (
        <button
          key={o.value}
          onClick={() => setInstrument(o.value)}
          aria-pressed={instrument === o.value}
          className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${
            instrument === o.value
              ? "bg-white dark:bg-[#272b37] text-gray-900 dark:text-white shadow-sm"
              : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
