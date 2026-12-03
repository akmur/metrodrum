import { useI18n } from "@/i18n/I18nProvider";
import { useInstrument, type Instrument } from "@/providers/InstrumentProvider";

const OPTIONS: Instrument[] = ["guitar", "bass"];

export default function InstrumentToggle() {
  const { instrument, setInstrument } = useInstrument();
  const { t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t.nav.instrument}
      className="flex rounded-[10px] bg-gray-100 dark:bg-gray-900 p-[3px]"
    >
      {OPTIONS.map(o => (
        <button
          key={o}
          onClick={() => setInstrument(o)}
          aria-pressed={instrument === o}
          className={`rounded-lg px-2 sm:px-3 py-1.5 text-[12px] sm:text-[13px] font-semibold transition-colors ${
            instrument === o
              ? "bg-white dark:bg-[#272b37] text-gray-900 dark:text-white shadow-sm"
              : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          {t.instrument[o]}
        </button>
      ))}
    </div>
  );
}
