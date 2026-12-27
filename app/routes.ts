import { type RouteConfig, index, route, layout } from "@react-router/dev/routes";

export default [
  layout("components/Layout.tsx", [
    index("routes/home.tsx"),
    route("rhythm", "routes/rhythm.tsx"),
    route("metronome", "routes/metronome.tsx"),
    route("beats", "routes/beats.tsx"),
    route("fretboard", "routes/fretboard.tsx"),
    route("fretboard/fret", "routes/fretboard.fret.tsx"),
    route("chords", "routes/chords.tsx"),
    route("triads", "routes/triads.tsx"),
    route("blues", "routes/blues.tsx"),
    route("wheel", "routes/wheel.tsx"),
    route("intervals", "routes/intervals.tsx"),
    route("tuner", "routes/tuner.tsx"),
    route("privacy", "routes/privacy.tsx"),
  ]),
] satisfies RouteConfig;
