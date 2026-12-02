import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

/** useState backed by localStorage. Invalid or missing stored values fall back to `initial`. */
export function usePersistentState<T>(
  key: string,
  initial: T,
  isValid?: (value: unknown) => value is T,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed: unknown = JSON.parse(raw);
      if (isValid) return isValid(parsed) ? parsed : initial;
      return parsed as T;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch { /* storage full or unavailable */ }
  }, [key, value]);

  return [value, setValue];
}
