import Metronome from "@/features/metronome/Metronome";

// Render directly instead of <Navigate>, which flashed a blank page on load.
export default function Home() {
  return <Metronome />;
}
