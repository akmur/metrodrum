import { redirect } from "react-router";

// Old URL: beats now live in the Rhythm page (Beats mode).
export function clientLoader() {
  return redirect("/rhythm?mode=beats");
}

export default function BeatsPage() {
  return null;
}
