import { useI18n } from "@/i18n/I18nProvider";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useInput } from "@/providers/InputProvider";
import { MONITOR_TONES, type MonitorTone } from "@/providers/tone-chain";

export default function MonitorControl() {
  const { t } = useI18n();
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
    namModel,
    namStatus,
    namError,
    loadNamFile,
    clearNam,
    namLevels,
    setNamLevels,
  } = useInput();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void loadNamFile(file);
  };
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
        aria-label={t.monitor.title}
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
          monitor
            ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
            : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
        }`}
      >
        <span aria-hidden>🎸</span>
        <span className="hidden sm:inline">{t.monitor.button}</span>
        {monitor && (
          <span className="h-1.5 w-1.5 rounded-full bg-green-500" aria-hidden />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t.monitor.title}
          className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-4 shadow-xl dark:border-gray-700 dark:bg-gray-900"
        >
          <label className="flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={monitor}
              onChange={e => setMonitor(e.target.checked)}
              className="w-4 h-4 accent-indigo-500"
            />
            {t.monitor.through}
          </label>

          <label className="mt-3 flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300">
            <span className="text-gray-500 dark:text-gray-400">{t.monitor.input}</span>
            <select
              value={deviceId}
              onChange={e => setDeviceId(e.target.value)}
              aria-label={t.monitor.device}
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
            >
              <option value="">{t.monitor.systemDefault}</option>
              {devices.filter(d => d.deviceId).map(d => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-3 flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300">
            <span className="text-gray-500 dark:text-gray-400">{t.monitor.tone}</span>
            <select
              value={tone}
              onChange={e => setTone(e.target.value as MonitorTone)}
              aria-label={t.monitor.toneAria}
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
            >
              {MONITOR_TONES.map(value => (
                <option key={value} value={value}>
                  {t.monitor.tones[value]}
                </option>
              ))}
            </select>
          </label>

          {tone === "nam" && (
            <div className="mt-3 flex flex-col gap-3 rounded-xl border border-gray-200 p-3 dark:border-[#23262f]">
              <input
                ref={fileRef}
                type="file"
                accept=".nam,application/json"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) void loadNamFile(f);
                  e.target.value = "";
                }}
              />
              <div
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-3 py-4 text-center text-xs transition-colors ${
                  dragging
                    ? "border-indigo-500 bg-indigo-500/10"
                    : "border-gray-300 dark:border-[#2a2e3a]"
                }`}
              >
                {namModel ? (
                  <>
                    <span className="max-w-full truncate text-sm font-semibold text-gray-900 dark:text-white" title={namModel.name}>
                      {namModel.name}
                    </span>
                    <span className={
                      namStatus === "ready" ? "text-green-600 dark:text-green-400"
                      : namStatus === "error" ? "text-red-500 dark:text-red-400"
                      : "text-gray-500 dark:text-gray-400"
                    }>
                      {namStatus === "ready" ? t.monitor.loaded
                        : namStatus === "loading" ? t.common.loading
                        : namStatus === "error" ? t.monitor.loadFailed
                        : monitor ? "" : t.monitor.turnOn}
                    </span>
                    <span className="flex gap-3">
                      <button onClick={() => fileRef.current?.click()} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                        {t.monitor.replace}
                      </button>
                      <button onClick={clearNam} className="font-semibold text-gray-500 hover:text-red-500 dark:text-gray-400">
                        {t.monitor.remove}
                      </button>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-gray-500 dark:text-gray-400">{t.monitor.drop}</span>
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-bold text-[#1a1204] hover:bg-indigo-600"
                    >
                      {t.monitor.choose}
                    </button>
                    <span className="text-gray-400 dark:text-gray-500">{t.monitor.noProfile}</span>
                  </>
                )}
                <span className="text-gray-400 dark:text-gray-500">
                  {t.monitor.download}{" "}
                  <a
                    href="https://www.tone3000.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    TONE3000
                  </a>
                </span>
              </div>

              {namError && <p className="text-xs text-red-500 dark:text-red-400">{namError}</p>}

              <label className="flex items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                <span className="w-14 text-gray-500 dark:text-gray-400">{t.monitor.namInput}</span>
                <input
                  type="range"
                  min={-12}
                  max={24}
                  step={1}
                  value={namLevels.inputDb}
                  onChange={e => setNamLevels({ ...namLevels, inputDb: Number(e.target.value) })}
                  aria-label={t.monitor.namInputAria}
                  className="min-w-0 flex-1 accent-indigo-500"
                />
                <span className="w-12 text-right tabular-nums text-gray-500 dark:text-gray-400">{namLevels.inputDb > 0 ? "+" : ""}{namLevels.inputDb} dB</span>
              </label>
              <label className="flex items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                <span className="w-14 text-gray-500 dark:text-gray-400">{t.monitor.gate}</span>
                <input
                  type="range"
                  min={-80}
                  max={-30}
                  step={1}
                  value={namLevels.gateDb}
                  onChange={e => setNamLevels({ ...namLevels, gateDb: Number(e.target.value) })}
                  aria-label={t.monitor.gateAria}
                  className="min-w-0 flex-1 accent-indigo-500"
                />
                <span className="w-12 text-right tabular-nums text-gray-500 dark:text-gray-400">
                  {namLevels.gateDb <= -80 ? t.monitor.off : `${namLevels.gateDb} dB`}
                </span>
              </label>
              <label className="flex items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                <span className="w-14 text-gray-500 dark:text-gray-400">{t.monitor.namOutput}</span>
                <input
                  type="range"
                  min={-18}
                  max={12}
                  step={1}
                  value={namLevels.outputDb}
                  onChange={e => setNamLevels({ ...namLevels, outputDb: Number(e.target.value) })}
                  aria-label={t.monitor.namOutputAria}
                  className="min-w-0 flex-1 accent-indigo-500"
                />
                <span className="w-12 text-right tabular-nums text-gray-500 dark:text-gray-400">{namLevels.outputDb > 0 ? "+" : ""}{namLevels.outputDb} dB</span>
              </label>
            </div>
          )}

          <label className="mt-3 flex items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={e => setVolume(Number(e.target.value))}
              aria-label={t.monitor.volume}
              className="min-w-0 flex-1 accent-indigo-500"
            />
            <span className="w-9 text-right text-xs text-gray-500 dark:text-gray-400">
              {volume}%
            </span>
          </label>

          {latencyMs !== null && (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {t.monitor.latency(latencyMs)}
            </p>
          )}

          {monitor && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              {t.monitor.feedback}
            </p>
          )}

          {monitor && !stream && !error && (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {t.monitor.waiting}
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
