import { useI18n } from "@/i18n/I18nProvider";
import { useEffect } from "react";
import { NavLink, useSearchParams } from "react-router";
import Beats from "@/features/beats/Beats";
import Metronome from "@/features/metronome/Metronome";
import { usePersistentState } from "@/hooks/usePersistentState";

type Mode = "beats" | "click";
const MODES: Mode[] = ["beats", "click"];
const isMode = (v: unknown): v is Mode => v === "beats" || v === "click";

export default function RhythmRoute() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [lastMode, setLastMode] = usePersistentState<Mode>("metrodrum-rhythm-mode", "beats", isMode);
  const fromUrl = params.get("mode");
  const mode: Mode = isMode(fromUrl) ? fromUrl : lastMode;

  // Keep the URL canonical (/rhythm?mode=…) and remember the mode for next time.
  useEffect(() => {
    if (isMode(fromUrl)) setLastMode(fromUrl);
    else setParams({ mode: lastMode }, { replace: true });
  }, [fromUrl, lastMode, setLastMode, setParams]);

  return (
    <div className="flex flex-col items-center gap-2 pt-8 px-4">
      <nav className="flex gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl" aria-label={t.rhythm.mode}>
        {MODES.map(m => (
          <NavLink
            key={m}
            to={`/rhythm?mode=${m}`}
            replace
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              mode === m
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            {t.rhythm[m]}
          </NavLink>
        ))}
      </nav>
      {mode === "beats" ? <Beats /> : <Metronome />}
    </div>
  );
}
