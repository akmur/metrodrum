import { useEffect, useRef } from "react";

function isTextTarget(t: EventTarget | null) {
  return (
    t instanceof HTMLInputElement ||
    t instanceof HTMLTextAreaElement ||
    t instanceof HTMLSelectElement ||
    (t instanceof HTMLElement && t.isContentEditable)
  );
}

/**
 * Space bar = play/stop, even when a button has focus (the keyup default is
 * cancelled too, so the focused button isn't also "clicked").
 */
export function useSpaceToggle(onToggle: () => void) {
  const ref = useRef(onToggle);
  ref.current = onToggle;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || isTextTarget(e.target)) return;
      e.preventDefault();
      if (!e.repeat) ref.current();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" || isTextTarget(e.target)) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);
}
