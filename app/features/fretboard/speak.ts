/** Spoken prompts via the browser's speech synthesis (English). */

export const speechSupported = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

// Spelled so engines say the letter name ("ay", "bee"…) and not a word like "a".
const LETTER: Record<string, string> = {
  A: "Aa", B: "Bee", C: "See", D: "Dee", E: "Ee", F: "Eff", G: "Gee",
};

export function noteToSpeech(note: string): string {
  const name = LETTER[note[0]] ?? note[0];
  return note.length > 1 ? `${name} sharp` : name;
}

export function stringToSpeech(string: string, instrument: "guitar" | "bass"): string {
  const base = string.toUpperCase() === "E" && instrument === "guitar"
    ? (string === "e" ? "high Ee" : "low Ee")
    : noteToSpeech(string.toUpperCase());
  return `${base} string`;
}

export function cancelSpeech() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

/** Speaks `text`; `onDone` fires when it ends (or fails). Returns a cancel function. */
export function speak(text: string, onDone: () => void, voiceURI?: string | null): () => void {
  if (!speechSupported()) {
    onDone();
    return () => {};
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.95;
  const voices = synth.getVoices();
  const voice =
    (voiceURI ? voices.find(v => v.voiceURI === voiceURI) : undefined) ??
    voices.find(v => v.lang.replace("_", "-").toLowerCase() === "en-us") ??
    voices.find(v => v.lang.toLowerCase().startsWith("en"));
  if (voice) u.voice = voice;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    onDone();
  };
  u.onend = finish;
  u.onerror = finish;
  synth.speak(u);
  return () => {
    done = true;
    synth.cancel();
  };
}

/** English voices installed in this browser, US ones first. */
export function englishVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const rank = (v: SpeechSynthesisVoice) => (v.lang.replace("_", "-").toLowerCase() === "en-us" ? 0 : 1);
  return window.speechSynthesis
    .getVoices()
    .filter(v => v.lang.toLowerCase().startsWith("en"))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
