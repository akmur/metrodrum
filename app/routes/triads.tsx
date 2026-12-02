import { redirect } from "react-router";

// The Triads page is hidden for now (code kept in features/triads/).
export function clientLoader() {
  return redirect("/");
}

export default function TriadsRoute() {
  return null;
}
