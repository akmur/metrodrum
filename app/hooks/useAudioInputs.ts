import { useCallback, useEffect, useState } from "react";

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
            label: d.label || `Microphone ${i + 1}`,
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

  return { inputs, refresh };
}
