import { useState } from "react";
import { Link, NavLink } from "react-router";
import { useTheme } from "@/providers/ThemeProvider";
import MonitorControl from "@/components/MonitorControl";
import InstrumentToggle from "@/components/InstrumentToggle";

const LINKS = [
  { to: "/rhythm",    label: "Rhythm" },
  { to: "/fretboard", label: "Fretboard" },
  { to: "/blues",     label: "Blues" },
];

function NavItem({ to, label, onClick }: { to: string; label: string; onClick?: () => void }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `rounded-[10px] px-3.5 py-2 text-sm font-semibold transition-colors ${
          isActive
            ? "bg-gray-100 text-blue-600 dark:bg-gray-800 dark:text-blue-500"
            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
        }`
      }
    >
      {label}
    </NavLink>
  );
}

export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <nav className="border-b border-gray-200 dark:border-[#23262f] bg-white dark:bg-gray-950">
      <div className="flex items-center justify-between px-6 py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-gray-900 dark:text-white">
            <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden className="text-blue-500">
              <path d="M9 25 L12 4 H16 L19 25 Z" /><path d="M14 20 L19 8" /><circle cx="19" cy="8" r="1.6" fill="currentColor" />
            </svg>
            MetroDrum
          </Link>
          {/* Desktop links */}
          <div className="hidden sm:flex gap-1">
            {LINKS.map(l => <NavItem key={l.to} to={l.to} label={l.label} />)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Guitar / Bass — applies to every page */}
          <InstrumentToggle />
          {/* Input monitoring — available on every page */}
          <MonitorControl />
          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="rounded-lg p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            {theme === "dark" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" /></svg>
            )}
          </button>
          {/* Hamburger — mobile only */}
          <button
            onClick={() => setMenuOpen(o => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="sm:hidden rounded-lg p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            {menuOpen ? (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {menuOpen && (
        <div className="sm:hidden flex flex-col gap-4 px-6 py-4 border-t border-gray-100 dark:border-gray-800">
          {LINKS.map(l => (
            <NavItem key={l.to} to={l.to} label={l.label} onClick={() => setMenuOpen(false)} />
          ))}
        </div>
      )}
    </nav>
  );
}
