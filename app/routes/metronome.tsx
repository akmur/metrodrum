import { redirect } from "react-router";

// Old URL: the metronome now lives in the Rhythm page (Click mode).
export function clientLoader() {
  return redirect("/rhythm?mode=click");
}

export default function MetronomePage() {
  return null;
}
