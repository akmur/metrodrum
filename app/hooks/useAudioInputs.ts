import { useI18n } from "@/i18n/I18nProvider";
import { useCallback, useEffect, useMemo, useState } from "react";

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

/**
 * Lists the available audio input devices. Device labels are only exposed by
 * the browser after the page has been granted microphone permission, so call
 * `refresh()` once a stream is live to pick up friendly names (e.g. an audio
 * interface instead of "Microphone 1").
 */
export function useAudioInputs() {
  const { t } = useI18n();
  const [inputs, setInputs] = useState<AudioInputDevice[]>([]);

  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setInputs(
        devices
          .filter(d => d.kind === "audioinput")
          .map((d, i) => ({
            deviceId: d.deviceId,
            label: d.label,
          })),
      );
    } catch {
      // enumerateDevices can fail before permission is granted — keep the old list.
    }
  }, []);

  useEffect(() => {
    refresh();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    md.addEventListener("devicechange", refresh);
    return () => md.removeEventListener("devicechange", refresh);
  }, [refresh]);

  // Unnamed devices get a placeholder here, so it follows the current language.
  const named = useMemo(
    () => inputs.map((d, i) => ({ ...d, label: d.label || t.monitor.microphone(i + 1) })),
    [inputs, t],
  );

  return { inputs: named, refresh };
}
