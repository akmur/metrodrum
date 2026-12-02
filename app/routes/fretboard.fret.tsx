import { redirect } from "react-router";

// Old URL: "Find the fret" is now the Fretboard page itself.
export function clientLoader() {
  return redirect("/fretboard");
}

export default function FretboardFretRoute() {
  return null;
}
