import { useI18n } from "@/i18n/I18nProvider";
import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router";
import Navbar from "@/components/Navbar";
import BottomNav from "@/components/BottomNav";
import CookieNotice from "@/components/CookieNotice";
import { LAST_PAGE_KEY } from "@/lib/storage-keys";

export default function AppLayout() {
  const { t } = useI18n();
  const { pathname, search } = useLocation();

  // Remember the last practice page so Home can offer "Continue".
  useEffect(() => {
    if (pathname === "/" || pathname === "/privacy") return;
    try { window.localStorage.setItem(LAST_PAGE_KEY, pathname + search); } catch { /* ignore */ }
  }, [pathname, search]);

  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-gray-950 text-gray-900 dark:text-white">
      <Navbar />
      <main className="container mx-auto flex-1 px-4">
        <Outlet />
      </main>
      <footer className="py-4 pb-24 sm:pb-4 text-center text-sm" style={{ color: "rgb(64 78 96)" }}>
        {t.footer}{" "}
        <a
          href="https://ale.muraro.xyz"
          className="underline"
          style={{ color: "rgb(64 78 96)" }}
        >
          Alessandro Muraro
        </a>
        {" · "}
        <Link to="/privacy" className="underline">{t.cookie.link}</Link>
      </footer>
      <CookieNotice />
      <BottomNav />
    </div>
  );
}
