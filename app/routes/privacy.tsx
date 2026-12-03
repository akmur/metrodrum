import { useI18n } from "@/i18n/I18nProvider";

export default function PrivacyRoute() {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 py-10">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t.privacy.title}</h1>
      {t.privacy.sections.map(s => (
        <section key={s.heading} className="flex flex-col gap-1.5">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{s.heading}</h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">{s.body}</p>
        </section>
      ))}
      <a href="https://ale.muraro.xyz" className="text-sm underline text-gray-600 dark:text-gray-300">
        ale.muraro.xyz
      </a>
    </div>
  );
}
