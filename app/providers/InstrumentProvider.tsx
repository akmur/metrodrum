import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";

export type Instrument = "guitar" | "bass";

const STORAGE_KEY = "metrodrum-instrument";

interface InstrumentContextState {
  instrument: Instrument;
  setInstrument: (instrument: Instrument) => void;
}

const InstrumentCtx = createContext<InstrumentContextState | null>(null);

function getInitialInstrument(): Instrument {
  if (typeof window === "undefined") return "guitar";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "bass" ? "bass" : "guitar";
}

export function InstrumentProvider({ children }: { children: ReactNode }) {
  const [instrument, setInstrumentState] = useState<Instrument>(getInitialInstrument);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, instrument);
  }, [instrument]);

  const setInstrument = useCallback((next: Instrument) => setInstrumentState(next), []);

  return (
    <InstrumentCtx.Provider value={{ instrument, setInstrument }}>
      {children}
    </InstrumentCtx.Provider>
  );
}

export function useInstrument(): InstrumentContextState {
  const context = useContext(InstrumentCtx);
  if (!context) {
    throw new Error("useInstrument must be used within an InstrumentProvider");
  }
  return context;
}
