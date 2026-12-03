import type { Messages } from "@/i18n/en";

/** Spoken prompts via the browser's speech synthesis, in the app language. */

export const speechSupported = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

type Speech = Messages["speech"];

export function noteToSpeech(note: string, words: Speech): string {
  const name = words.letters[note[0]] ?? note[0];
  return note.length > 1 ? words.sharp(name) : name;
}

export function stringToSpeech(string: string, instrument: "guitar" | "bass", words: Speech): string {
  const base = string.toUpperCase() === "E" && instrument === "guitar"
    ? (string === "e" ? words.highE : words.lowE)
    : noteToSpeech(string.toUpperCase(), words);
  return words.string(base);
}

export function cancelSpeech() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

/** Speaks `text` in `lang`; `onDone` fires when it ends (or fails). Returns a cancel function. */
export function speak(text: string, lang: string, onDone: () => void): () => void {
  if (!speechSupported()) {
    onDone();
    return () => {};
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.95;
  const voices = synth.getVoices();
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const voice =
    voices.find(v => tag(v) === lang.toLowerCase()) ??
    voices.find(v => tag(v).startsWith(lang.slice(0, 2)));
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
