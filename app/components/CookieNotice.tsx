import { Link } from "react-router";
import { useI18n } from "@/i18n/I18nProvider";
import { usePersistentState } from "@/hooks/usePersistentState";

/**
 * Dismissable, informational only: the site sets no tracking cookies, so there
 * is nothing to accept or refuse. Based on github.com/akmur/basic-cookie-banner.
 */
export default function CookieNotice() {
  const { t } = useI18n();
  const [dismissed, setDismissed] = usePersistentState<boolean>(
    "metrodrum-cookie-notice", false,
    (v): v is boolean => typeof v === "boolean",
  );

  if (dismissed) return null;

  return (
    <aside
      aria-label={t.cookie.aria}
      className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 border-t border-gray-200 bg-white px-4 py-3 sm:bottom-0 dark:border-[#23262f] dark:bg-gray-900"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-gray-600 dark:text-gray-300">
        <p>{t.cookie.message}</p>
        <Link to="/privacy" className="underline hover:text-gray-900 dark:hover:text-white">
          {t.cookie.link}
        </Link>
        <button
          onClick={() => setDismissed(true)}
          className="rounded-lg bg-indigo-500 px-5 py-2 text-sm font-bold text-[#1a1204] transition-colors hover:bg-indigo-600 active:scale-95"
        >
          {t.cookie.ok}
        </button>
      </div>
    </aside>
  );
}
