import { useI18n, type Lang } from "@/i18n/I18nProvider";

const OPTIONS: { value: Lang; label: string; name: string }[] = [
  { value: "it", label: "IT", name: "Italiano" },
  { value: "en", label: "EN", name: "English" },
];

export default function LanguageToggle() {
  const { lang, setLang, t } = useI18n();

  return (
    <div role="group" aria-label={t.nav.language} className="flex rounded-[10px] bg-gray-100 dark:bg-gray-900 p-[3px]">
      {OPTIONS.map(o => (
        <button
          key={o.value}
          onClick={() => setLang(o.value)}
          aria-pressed={lang === o.value}
          aria-label={o.name}
          lang={o.value}
          className={`rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
            lang === o.value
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
