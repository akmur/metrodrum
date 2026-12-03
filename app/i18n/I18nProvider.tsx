import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { en, type Messages } from "./en";
import { it } from "./it";

export type Lang = "it" | "en";

const STORAGE_KEY = "metrodrum-lang";

export const MESSAGES: Record<Lang, Messages> = { en, it };

/** The saved choice if there is one, otherwise the browser language (Italian, else English). */
export function detectLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "it" || stored === "en") return stored;
  } catch { /* storage unavailable */ }
  const preferred = window.navigator.languages?.[0] ?? window.navigator.language ?? "";
  return preferred.toLowerCase().startsWith("it") ? "it" : "en";
}

interface I18nState {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Messages;
}

const I18nCtx = createContext<I18nState | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Only an explicit choice is saved: until then the browser language wins.
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* ignore */ }
  }, []);

  return (
    <I18nCtx.Provider value={{ lang, setLang, t: MESSAGES[lang] }}>
      {children}
    </I18nCtx.Provider>
  );
}

export function useI18n(): I18nState {
  const context = useContext(I18nCtx);
  if (!context) throw new Error("useI18n must be used within an I18nProvider");
  return context;
}
