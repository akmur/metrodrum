export type MonitorTone = "dry" | "clean" | "crunch" | "nam";

export const MONITOR_TONES: Array<{ value: MonitorTone; label: string }> = [
  { value: "clean", label: "Clean" },
  { value: "crunch", label: "Crunch" },
  { value: "nam", label: "Custom (NAM)" },
];

interface TonePreset {
  /** Pre-gain into the waveshaper; 0 bypasses saturation entirely. */
  drive: number;
  /** Waveshaper hardness (higher = more clipping). */
  shape: number;
  /** Output trim to keep presets roughly level-matched. */
  trim: number;
  highpass: number;
  lowpass: number;
  /** Reverb wet mix, 0–1. */
  reverb: number;
}

const PRESETS: Record<Exclude<MonitorTone, "dry" | "nam">, TonePreset> = {
  clean: { drive: 0, shape: 0, trim: 1, highpass: 70, lowpass: 9000, reverb: 0.2 },
  crunch: { drive: 3, shape: 3.5, trim: 0.3, highpass: 90, lowpass: 4500, reverb: 0.18 },
};

function makeCurve(k: number) {
  const size = 2048;
  const curve = new Float32Array(size);
  const norm = Math.tanh(k);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  return curve;
}

/** Short synthetic impulse response: dark noise with an exponential tail. */
function createReverbIR(ctx: AudioContext, seconds = 1.8, decay = 3) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const ir = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const noise = Math.random() * 2 - 1;
      lp += 0.3 * (noise - lp);
      data[i] = lp * Math.pow(1 - t, decay);
    }
  }
  return ir;
}

/** RMS of a time-domain buffer. */
function rms(buf: Float32Array) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

export interface MonoInput {
  output: AudioNode;
  dispose: () => void;
}

/**
 * A guitar is a mono source, but an audio interface can expose it on a single
 * channel of a stereo stream (e.g. only the right one). This routes whichever
 * channel actually carries signal to both outputs, so headphones get sound on
 * both sides.
 */
export function createMonoInput(ctx: AudioContext, source: AudioNode): MonoInput {
  const splitter = ctx.createChannelSplitter(2);
  source.connect(splitter);

  const left = ctx.createGain();
  const right = ctx.createGain();
  left.gain.value = 1;
  right.gain.value = 0;

  splitter.connect(left, 0);
  splitter.connect(right, 1);

  // Feed the selected channel to both sides of the stereo output.
  const merger = ctx.createChannelMerger(2);
  for (const gain of [left, right]) {
    gain.connect(merger, 0, 0);
    gain.connect(merger, 0, 1);
  }

  const analyserL = ctx.createAnalyser();
  const analyserR = ctx.createAnalyser();
  analyserL.fftSize = 1024;
  analyserR.fftSize = 1024;
  splitter.connect(analyserL, 0);
  splitter.connect(analyserR, 1);

  const bufL = new Float32Array(analyserL.fftSize);
  const bufR = new Float32Array(analyserR.fftSize);
  const MIN_RMS = 0.002; // ~-54 dBFS: ignore channel noise
  let avgL = 0;
  let avgR = 0;

  const pick = (toLeft: boolean) => {
    const [l, r] = toLeft ? [1, 0] : [0, 1];
    left.gain.setTargetAtTime(l, ctx.currentTime, 0.05);
    right.gain.setTargetAtTime(r, ctx.currentTime, 0.05);
  };

  const timer = setInterval(() => {
    analyserL.getFloatTimeDomainData(bufL);
    analyserR.getFloatTimeDomainData(bufR);
    avgL = avgL * 0.7 + rms(bufL) * 0.3;
    avgR = avgR * 0.7 + rms(bufR) * 0.3;

    const activeL = avgL > MIN_RMS;
    const activeR = avgR > MIN_RMS;

    if (activeL && activeR) {
      // Only switch on a clear 12 dB difference, to avoid flip-flopping.
      if (avgL > avgR * 4) pick(true);
      else if (avgR > avgL * 4) pick(false);
    } else if (activeL) {
      pick(true);
    } else if (activeR) {
      pick(false);
    }
  }, 250);

  return { output: merger, dispose: () => clearInterval(timer) };
}

/**
 * Builds the monitoring tone chain for the given preset and returns its output
 * node. `dry` returns the source untouched.
 */
export function createToneChain(
  ctx: AudioContext,
  source: AudioNode,
  tone: MonitorTone,
): AudioNode {
  // "nam" is built separately (it needs the async AudioWorklet): see audio/nam.ts.
  if (tone === "dry" || tone === "nam") return source;

  const preset = PRESETS[tone];
  let node: AudioNode = source;

  if (preset.drive > 0) {
    const pre = ctx.createGain();
    pre.gain.value = preset.drive;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeCurve(preset.shape);
    shaper.oversample = "4x";
    node.connect(pre);
    pre.connect(shaper);
    node = shaper;
  }

  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = preset.highpass;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = preset.lowpass;

  const trim = ctx.createGain();
  trim.gain.value = preset.trim;

  node.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(trim);
  node = trim;

  return addReverb(ctx, node, preset.reverb);
}

/** Splits `node` into dry + a convolution reverb with the given wet mix (0–1). */
export function addReverb(ctx: AudioContext, node: AudioNode, wetMix: number): AudioNode {
  const convolver = ctx.createConvolver();
  convolver.buffer = createReverbIR(ctx);

  const wet = ctx.createGain();
  wet.gain.value = wetMix;

  const output = ctx.createGain();
  node.connect(output);
  node.connect(convolver);
  convolver.connect(wet);
  wet.connect(output);

  return output;
}
