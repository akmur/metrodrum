import { useI18n } from "@/i18n/I18nProvider";
import type { Messages } from "@/i18n/en";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAudioInputs, type AudioInputDevice } from "@/hooks/useAudioInputs";
import { createMonoInput, createToneChain, type MonitorTone } from "@/providers/tone-chain";
import {
  NAM_SAMPLE_RATE,
  clearStoredNamModel,
  createNamChain,
  loadStoredNamModel,
  parseNamFile,
  saveNamModel,
  type NamChain,
  type NamModelFile,
  NamError,
} from "@/audio/nam";

const DEVICE_STORAGE_KEY = "metrodrum:input-device";
const TONE_STORAGE_KEY = "metrodrum:monitor-tone";
const NAM_LEVELS_KEY = "metrodrum:nam-levels";

// `latency` is a valid MediaTrackConstraint but missing from TypeScript's DOM lib.
type InputConstraints = MediaTrackConstraints & { latency?: number };

const BASE_CONSTRAINTS: InputConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  latency: 0,
};

interface InputContextValue {
  devices: AudioInputDevice[];
  deviceId: string;
  setDeviceId: (id: string) => void;
  /** Live input stream, shared by monitoring and pitch detection. */
  stream: MediaStream | null;
  error: string | null;
  monitor: boolean;
  setMonitor: (on: boolean) => void;
  /** Monitor tone: clean, crunch or a custom NAM profile, all with reverb. */
  tone: MonitorTone;
  setTone: (tone: MonitorTone) => void;
  /** Monitor volume, 0–100. */
  volume: number;
  setVolume: (v: number) => void;
  latencyMs: number | null;
  /** The loaded NAM profile, if any (kept on this device). */
  namModel: { name: string } | null;
  namStatus: NamStatus;
  namError: string | null;
  loadNamFile: (file: File) => Promise<void>;
  clearNam: () => void;
  /** NAM input / output trim and noise-gate threshold, in dB. */
  namLevels: NamLevels;
  setNamLevels: (levels: NamLevels) => void;
  /** Consumers (e.g. pitch detection) ask for the input stream while in use. */
  acquireStream: () => void;
  releaseStream: () => void;
}

export type NamStatus = "idle" | "loading" | "ready" | "error";
export interface NamLevels { inputDb: number; outputDb: number; gateDb: number }
const DEFAULT_NAM_LEVELS: NamLevels = { inputDb: 0, outputDb: 0, gateDb: -60 };

const InputCtx = createContext<InputContextValue | null>(null);

type Localized = (m: Messages) => string;

const describe = (e: unknown): Localized =>
  e instanceof NamError ? e.localize : () => (e instanceof Error ? e.message : String(e));

export function InputProvider({ children }: { children: ReactNode }) {
  const { inputs: devices, refresh } = useAudioInputs();

  const [deviceId, setDeviceIdState] = useState("");
  const [monitor, setMonitor] = useState(false);
  const [tone, setToneState] = useState<MonitorTone>("clean");
  const [volume, setVolume] = useState(60);
  const [consumers, setConsumers] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const [namModel, setNamModel] = useState<NamModelFile | null>(null);
  const [namStatus, setNamStatus] = useState<NamStatus>("idle");
  const { t } = useI18n();
  // Kept as a function of the messages, so the text follows a language switch.
  const [namFailure, setNamFailure] = useState<{ text: Localized } | null>(null);
  const setNamError = useCallback((text: Localized | null) => setNamFailure(text ? { text } : null), []);
  const namError = namFailure ? namFailure.text(t) : null;
  const [namLevels, setNamLevelsState] = useState<NamLevels>(DEFAULT_NAM_LEVELS);
  const namChainRef = useRef<NamChain | null>(null);
  const namModelRef = useRef<NamModelFile | null>(null);
  namModelRef.current = namModel;
  const namLevelsRef = useRef(namLevels);
  namLevelsRef.current = namLevels;

  const gainRef = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  // The input is opened when monitoring is on or another feature needs it.
  // A plain boolean keeps the stream alive when both are on (no restart churn).
  const needed = monitor || consumers > 0;

  useEffect(() => {
    const saved = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (saved) setDeviceIdState(saved);
    const savedTone = window.localStorage.getItem(TONE_STORAGE_KEY);
    // "dry" is no longer offered; anyone who had it saved gets the default.
    if (savedTone === "clean" || savedTone === "crunch" || savedTone === "nam") {
      setToneState(savedTone);
    }
    try {
      const raw = JSON.parse(window.localStorage.getItem(NAM_LEVELS_KEY) ?? "null");
      if (raw && Number.isFinite(raw.inputDb) && Number.isFinite(raw.outputDb)) {
        setNamLevelsState({
          inputDb: raw.inputDb,
          outputDb: raw.outputDb,
          gateDb: Number.isFinite(raw.gateDb) ? raw.gateDb : DEFAULT_NAM_LEVELS.gateDb,
        });
      }
    } catch { /* ignore */ }
    loadStoredNamModel().then(m => { if (m) setNamModel(m); }).catch(() => {});
  }, []);

  const setDeviceId = useCallback((id: string) => {
    setDeviceIdState(id);
    if (id) window.localStorage.setItem(DEVICE_STORAGE_KEY, id);
    else window.localStorage.removeItem(DEVICE_STORAGE_KEY);
  }, []);

  const setTone = useCallback((next: MonitorTone) => {
    setToneState(next);
    window.localStorage.setItem(TONE_STORAGE_KEY, next);
  }, []);

  const setNamLevels = useCallback((levels: NamLevels) => {
    setNamLevelsState(levels);
    try { window.localStorage.setItem(NAM_LEVELS_KEY, JSON.stringify(levels)); } catch { /* ignore */ }
  }, []);

  const loadNamFile = useCallback(async (file: File) => {
    try {
      const model = parseNamFile(file.name, await file.text());
      setNamError(null);
      setNamModel(model);
      await saveNamModel(model).catch(() => {});
      setToneState("nam");
      window.localStorage.setItem(TONE_STORAGE_KEY, "nam");
    } catch (e) {
      setNamError(describe(e));
    }
  }, []);

  const clearNam = useCallback(() => {
    setNamModel(null);
    setNamError(null);
    setNamStatus("idle");
    clearStoredNamModel().catch(() => {});
  }, []);

  const acquireStream = useCallback(() => setConsumers(c => c + 1), []);
  const releaseStream = useCallback(() => setConsumers(c => Math.max(0, c - 1)), []);

  // Open / close the shared input stream.
  useEffect(() => {
    if (!needed) {
      setStream(null);
      return;
    }

    let cancelled = false;
    let local: MediaStream | null = null;
    const stop = (s: MediaStream) => s.getTracks().forEach(t => t.stop());

    (async () => {
      try {
        const audio: InputConstraints = { ...BASE_CONSTRAINTS };
        if (deviceId) audio.deviceId = { exact: deviceId };

        let ms: MediaStream;
        try {
          ms = await navigator.mediaDevices.getUserMedia({ audio });
        } catch (e) {
          // The remembered device vanished (e.g. interface unplugged) — fall
          // back to the system default and forget the stale selection.
          const missing =
            deviceId &&
            e instanceof DOMException &&
            (e.name === "OverconstrainedError" || e.name === "NotFoundError");
          if (!missing) throw e;
          ms = await navigator.mediaDevices.getUserMedia({
            audio: { ...BASE_CONSTRAINTS },
          });
          if (!cancelled) setDeviceId("");
        }

        if (cancelled) {
          stop(ms);
          return;
        }
        local = ms;
        setStream(ms);
        setError(null);
        refresh();
      } catch (e) {
        if (!cancelled) {
          setStream(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (local) stop(local);
      setStream(null);
    };
  }, [needed, deviceId, refresh, setDeviceId]);

  // Drop a remembered device that no longer exists once the list is known.
  useEffect(() => {
    if (!needed || !deviceId) return;
    const available = devices.filter(d => d.deviceId);
    if (available.length > 0 && !available.some(d => d.deviceId === deviceId)) {
      setDeviceId("");
    }
  }, [needed, devices, deviceId, setDeviceId]);

  // Monitoring: input → tone chain → gain → system output, with the smallest
  // buffer we can get. The NAM chain is built asynchronously (AudioWorklet).
  useEffect(() => {
    if (!monitor || !stream) return;

    let cancelled = false;
    let disposeMono: (() => void) | null = null;
    let disposeNam: (() => void) | null = null;
    const useNam = tone === "nam";

    let ctx: AudioContext;
    try {
      // NAM models are trained at 48 kHz and are not resampled, so pin the rate.
      ctx = new AudioContext(useNam ? { latencyHint: 0, sampleRate: NAM_SAMPLE_RATE } : { latencyHint: 0 });
    } catch (e) {
      setNamError(describe(e));
      return;
    }

    const gain = ctx.createGain();
    // Short fade-in avoids a click when the chain (re)starts.
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volumeRef.current / 100, ctx.currentTime + 0.05);
    gain.connect(ctx.destination);
    gainRef.current = gain;

    const start = async () => {
      const source = ctx.createMediaStreamSource(stream);
      const mono = createMonoInput(ctx, source);
      disposeMono = mono.dispose;

      if (!useNam) {
        createToneChain(ctx, mono.output, tone).connect(gain);
      } else {
        setNamStatus("loading");
        const chain = await createNamChain(ctx, mono.output, e => {
          if (cancelled) return;
          if (e.type === "modelLoaded") {
            setNamStatus(e.success ? "ready" : "error");
            setNamError(e.success ? null : m => m.nam.modelRejected);
          } else if (e.type === "error") {
            setNamStatus("error");
            setNamError(() => e.message);
          }
        });
        if (cancelled) {
          chain.dispose();
          return;
        }
        namChainRef.current = chain;
        disposeNam = chain.dispose;
        chain.setLevels(namLevelsRef.current.inputDb, namLevelsRef.current.outputDb, namLevelsRef.current.gateDb);
        chain.output.connect(gain);
        const model = namModelRef.current;
        if (model) chain.loadModel(model.json);
        else setNamStatus("idle");
      }

      await ctx.resume().catch(() => {});
      if (!cancelled) setLatencyMs(Math.round((ctx.baseLatency + (ctx.outputLatency ?? 0)) * 1000));
    };

    start().catch(e => {
      if (cancelled) return;
      setNamStatus("error");
      const reason = describe(e);
      setNamError(useNam ? m => m.nam.engineStart(reason(m)) : reason);
    });

    return () => {
      cancelled = true;
      disposeMono?.();
      disposeNam?.();
      namChainRef.current = null;
      gainRef.current = null;
      setLatencyMs(null);
      ctx.close().catch(() => {});
    };
  }, [monitor, stream, tone]);

  // A different model (or removing it) swaps inside the running chain.
  useEffect(() => {
    const chain = namChainRef.current;
    if (!chain) return;
    if (namModel) {
      setNamStatus("loading");
      chain.loadModel(namModel.json);
    } else {
      chain.clearModel();
      setNamStatus("idle");
    }
  }, [namModel]);

  // Level changes apply live.
  useEffect(() => {
    namChainRef.current?.setLevels(namLevels.inputDb, namLevels.outputDb, namLevels.gateDb);
  }, [namLevels]);

  // Volume changes apply to the live graph without restarting the stream.
  useEffect(() => {
    const gain = gainRef.current;
    if (!gain) return;
    gain.gain.setTargetAtTime(volume / 100, gain.context.currentTime, 0.01);
  }, [volume]);

  const value = useMemo<InputContextValue>(
    () => ({
      devices,
      deviceId,
      setDeviceId,
      stream,
      error,
      monitor,
      setMonitor,
      tone,
      setTone,
      volume,
      setVolume,
      latencyMs,
      namModel: namModel ? { name: namModel.name } : null,
      namStatus,
      namError,
      loadNamFile,
      clearNam,
      namLevels,
      setNamLevels,
      acquireStream,
      releaseStream,
    }),
    [devices, deviceId, setDeviceId, stream, error, monitor, tone, setTone, volume, latencyMs, namModel, namStatus, namError, loadNamFile, clearNam, namLevels, setNamLevels, acquireStream, releaseStream],
  );

  return <InputCtx.Provider value={value}>{children}</InputCtx.Provider>;
}

export function useInput(): InputContextValue {
  const ctx = useContext(InputCtx);
  if (!ctx) throw new Error("useInput must be used within an InputProvider");
  return ctx;
}
