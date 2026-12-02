import { useEffect, useRef, useState } from "react";
import { useInput } from "@/providers/InputProvider";
import { MONITOR_TONES, type MonitorTone } from "@/providers/tone-chain";

export default function MonitorControl() {
  const {
    monitor,
    setMonitor,
    tone,
    setTone,
    volume,
    setVolume,
    devices,
    deviceId,
    setDeviceId,
    error,
    latencyMs,
    stream,
  } = useInput();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Input monitoring"
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
          monitor
            ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
            : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
        }`}
      >
        <span aria-hidden>🎸</span>
        <span className="hidden sm:inline">Monitor</span>
        {monitor && (
          <span className="h-1.5 w-1.5 rounded-full bg-green-500" aria-hidden />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Input monitoring"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-4 shadow-xl dark:border-gray-700 dark:bg-gray-900"
        >
          <label className="flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={monitor}
              onChange={e => setMonitor(e.target.checked)}
              className="w-4 h-4 accent-indigo-500"
            />
            Monitor input through speakers
          </label>

          <label className="mt-3 flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300">
            <span className="text-gray-500 dark:text-gray-400">Input</span>
            <select
              value={deviceId}
              onChange={e => setDeviceId(e.target.value)}
              aria-label="Audio input device"
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
            >
              <option value="">System default</option>
              {devices.filter(d => d.deviceId).map(d => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-3 flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300">
            <span className="text-gray-500 dark:text-gray-400">Tone</span>
            <select
              value={tone}
              onChange={e => setTone(e.target.value as MonitorTone)}
              aria-label="Monitor tone"
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
            >
              {MONITOR_TONES.map(t => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-3 flex items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={e => setVolume(Number(e.target.value))}
              aria-label="Monitor volume"
              className="min-w-0 flex-1 accent-indigo-500"
            />
            <span className="w-9 text-right text-xs text-gray-500 dark:text-gray-400">
              {volume}%
            </span>
          </label>

          {latencyMs !== null && (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Output latency: ~{latencyMs} ms
            </p>
          )}

          {monitor && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              Use headphones or an instrument input — with the built-in mic and
              speakers the signal will feed back.
            </p>
          )}

          {monitor && !stream && !error && (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Waiting for microphone permission…
            </p>
          )}

          {error && (
            <p className="mt-2 text-xs text-red-500 dark:text-red-400">{error}</p>
          )}
        </div>
      )}
    </div>
  );
}
