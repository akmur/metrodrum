---
name: Start MetroDrum
description: Start and verify the MetroDrum dev server, then work on this React Router audio app (metronome, beats, fretboard, triads, blues, input monitoring). Use when starting work on this project, running it locally, or changing app code.
---

# MetroDrum

A React Router 7 app for guitar practice: metronome, drum loops, fretboard
trainer with pitch detection, triads, blues, and a global input monitor.

## Start the dev server

1. Check whether it is already running:

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:5173/
   ```

   `200` means it is up — do **not** start another instance (Vite would pick a
   different port and leave you with two servers).

2. If it is not running, start it in the background:

   ```sh
   npm run dev
   ```

   Run it with the shell tool's `background: true`; it is a long-running
   process.

3. Wait for the `Local: http://localhost:5173/` line, then re-check the
   `curl` above. Report the URL to the user.

`npm install` is only needed when `node_modules` is missing or dependencies
changed.

## Quality gates

Run these after code changes, before saying a task is done:

```sh
npm run typecheck   # react-router typegen + tsc
npm run build       # Vite production build
```

E2E tests use Playwright on port 5199 and start their own server:

```sh
npm run test:e2e
```

## Project map

- `app/routes.ts` — route table (all routes live under `components/Layout.tsx`).
- `app/features/<feature>/` — one folder per feature (component + data + utils):
  `metronome`, `beats`, `blues`, `fretboard`, `triads`, `chords`, `midi`.
- `app/providers/` — app-wide state:
  - `AudioProvider` — Tone.js context, master volume.
  - `InputProvider` — one shared input `MediaStream`, device selection, monitor
    on/off, volume and tone. Consumers call `acquireStream()`/`releaseStream()`.
  - `tone-chain.ts` — monitor presets (`dry` / `clean` / `crunch` + synthetic
    reverb) and `createMonoInput` (routes the active stereo channel to both
    outputs, so a mono guitar is heard on both ears).
  - `ThemeProvider` — dark/light mode.
- `app/hooks/` — `useMetronome`, `useAudioInputs`.
- `app/components/` — `Layout`, `Navbar`, `MonitorControl` (the 🎸 menu).
- `app/types/` — module declarations for virtual manifests.
- `public/samples/` — beats, blues, drums, MIDI. Beat files are named
  `<slug>-<bars>bars-<bpm>bpm.wav`; `vite.config.ts` builds virtual manifests
  from these folders (`virtual:beats-manifest`, `virtual:midi-manifest`).
- `tests/e2e/` — Playwright specs.

## Conventions

- Path alias `@/` maps to `app/`.
- Keep feature code in `app/features/<feature>/`; shared hooks in `app/hooks/`;
  cross-page state in `app/providers/`.
- Styling is Tailwind utility classes inline, always with `dark:` variants.
- UI copy is English, lowercase headings except proper names.
- The app is SPA mode (`react-router.config.ts` → `ssr: false`), so code may
  assume `window` after hydration, but keep initial render SSR-safe: read
  `localStorage` inside `useEffect`, never during render.
- Commit messages use `area: lowercase summary`, e.g.
  `fretboard: add audio input device picker`. Commit and push **only when the
  user asks**.

## Audio gotchas

- Audio input needs a real browser with microphone permission. The in-app
  browser often blocks the mic or exposes no device labels, so **do not**
  conclude the code is broken when audio does not start there. Ask the user to
  test in Chrome.
- Chrome is the target for device selection and `AudioContext` output routing;
  Safari only partially supports picking input/output devices.
- Built-in mic + speakers causes feedback. Monitoring is off by default; use
  headphones or a Hi-Z/instrument input.
- Keep `echoCancellation`, `noiseSuppression` and `autoGainControl` disabled and
  request `latency: 0` on the input; use `new AudioContext({ latencyHint: 0 })`
  for anything live.
- `pitchy` detection rejects notes outside 60–1500 Hz and needs
  `clarity >= 0.95`; the UI uses hysteresis, so do not lower these blindly.
- Interfaces expose a mono guitar on one channel of a stereo stream; monitoring
  goes through `createMonoInput` so both ears get sound.
- The `latency` constraint is valid but missing from TypeScript's DOM lib; cast
  it as `MediaTrackConstraints & { latency?: number }`.

## When done

Summarize the changed files and what was verified, leave the dev server running,
and offer to commit/push rather than doing it unasked.
