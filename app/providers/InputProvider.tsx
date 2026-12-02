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

const DEVICE_STORAGE_KEY = "metrodrum:input-device";
const TONE_STORAGE_KEY = "metrodrum:monitor-tone";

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
  /** Monitor tone: clean or crunch, both with reverb. */
  tone: MonitorTone;
  setTone: (tone: MonitorTone) => void;
  /** Monitor volume, 0–100. */
  volume: number;
  setVolume: (v: number) => void;
  latencyMs: number | null;
  /** Consumers (e.g. pitch detection) ask for the input stream while in use. */
  acquireStream: () => void;
  releaseStream: () => void;
}

const InputCtx = createContext<InputContextValue | null>(null);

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
    if (savedTone === "clean" || savedTone === "crunch") {
      setToneState(savedTone);
    }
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
  // buffer we can get.
  useEffect(() => {
    if (!monitor || !stream) return;

    const ctx = new AudioContext({ latencyHint: 0 });
    const source = ctx.createMediaStreamSource(stream);
    const mono = createMonoInput(ctx, source);
    const chain = createToneChain(ctx, mono.output, tone);
    const gain = ctx.createGain();
    // Short fade-in avoids a click when the chain (re)starts.
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volumeRef.current / 100, ctx.currentTime + 0.05);
    chain.connect(gain);
    gain.connect(ctx.destination);
    gainRef.current = gain;
    ctx.resume().catch(() => {});
    setLatencyMs(Math.round((ctx.baseLatency + (ctx.outputLatency ?? 0)) * 1000));

    return () => {
      mono.dispose();
      gainRef.current = null;
      setLatencyMs(null);
      ctx.close().catch(() => {});
    };
  }, [monitor, stream, tone]);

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
      acquireStream,
      releaseStream,
    }),
    [devices, deviceId, setDeviceId, stream, error, monitor, tone, setTone, volume, latencyMs, acquireStream, releaseStream],
  );

  return <InputCtx.Provider value={value}>{children}</InputCtx.Provider>;
}

export function useInput(): InputContextValue {
  const ctx = useContext(InputCtx);
  if (!ctx) throw new Error("useInput must be used within an InputProvider");
  return ctx;
}
