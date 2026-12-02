import { NavLink } from "react-router";

const ICON = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const TABS = [
  { to: "/", label: "Practice", end: true, icon: <path d="M4 11l8-7 8 7v9H4z" /> },
  { to: "/fretboard", label: "Fretboard", end: false, icon: <><path d="M3 7h18M3 12h18M3 17h18" /><circle cx="9" cy="12" r="2.2" fill="currentColor" /></> },
  { to: "/blues", label: "Blues", end: false, icon: <><rect x="3" y="4" width="8" height="7" rx="2" /><rect x="13" y="4" width="8" height="7" rx="2" /><rect x="3" y="13" width="8" height="7" rx="2" /><rect x="13" y="13" width="8" height="7" rx="2" /></> },
  { to: "/tuner", label: "Tuner", end: false, icon: <><path d="M12 4v10" /><path d="M7 9a7 7 0 0 0 0 10M17 9a7 7 0 0 1 0 10" /><circle cx="12" cy="19" r="1.4" fill="currentColor" /></> },
  { to: "/rhythm", label: "Rhythm", end: false, icon: <><path d="M8 21L10 3h4l2 18z" /><path d="M12 16l4-9" /></> },
];

/** Phone-only tab bar; the top navbar links are hidden below `sm`. */
export default function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-gray-200 bg-white px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 dark:border-[#23262f] dark:bg-[#0f1015] sm:hidden"
    >
      {TABS.map(t => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            `flex flex-1 flex-col items-center gap-1 py-1.5 text-[11px] font-semibold ${
              isActive ? "text-blue-600 dark:text-blue-500" : "text-gray-500 dark:text-gray-400"
            }`
          }
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden {...ICON}>{t.icon}</svg>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
