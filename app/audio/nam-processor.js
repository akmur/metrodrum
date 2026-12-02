// @ts-nocheck — runs in the AudioWorkletGlobalScope, which the app's DOM typings don't cover.
//
// Neural Amp Modeler (WebAssembly) as an AudioWorklet. The wasm binary is fetched
// on the main thread and passed in via processorOptions, because worklets have no fetch().
//
// Messages in:  { type: "loadModel", json } | { type: "clearModel" } | { type: "gate", thresholdDb }
// Messages out: { type: "ready" } | { type: "modelLoaded", success, loudness? } | { type: "error", message }
import { createNamModule, NamWasmModule } from "@opendaw/nam-wasm";

class NamProcessor extends AudioWorkletProcessor {
  nam = null;
  instanceId = -1;
  pendingModel = null;
  modelLoaded = false;

  // Noise gate in front of the model: high-gain profiles amplify hiss and hum
  // enormously, so quiet input is muted before it reaches them. 0 = off.
  gateThreshold = 0;
  gateEnv = 0;
  gateOpen = true;
  gateHold = 0;
  gateGain = 1;
  scratch = new Float32Array(128);

  constructor(options) {
    super();
    this.envDecay = Math.exp(-1 / (0.005 * sampleRate));       // peak follower, ~5 ms
    this.attackCoef = 1 - Math.exp(-1 / (0.001 * sampleRate));  // opens in ~1 ms
    this.releaseCoef = 1 - Math.exp(-1 / (0.04 * sampleRate));  // closes smoothly, ~40 ms
    this.holdSamples = Math.round(0.08 * sampleRate);            // stays open 80 ms after the last peak
    this.port.onmessage = e => this.onMessage(e.data);
    this.init(options?.processorOptions?.wasmBinary);
  }

  async init(wasmBinary) {
    try {
      // locateFile keeps Emscripten from building a URL: the binary is supplied directly.
      const mod = await createNamModule({ wasmBinary, locateFile: path => path });
      this.nam = NamWasmModule.fromModule(mod);
      this.nam.setSampleRate(sampleRate);
      this.instanceId = this.nam.createInstance();
      this.port.postMessage({ type: "ready" });
      if (this.pendingModel !== null) {
        const json = this.pendingModel;
        this.pendingModel = null;
        this.loadModel(json);
      }
    } catch (err) {
      this.port.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
    }
  }

  onMessage(data) {
    if (!data) return;
    if (data.type === "loadModel") {
      if (this.nam) this.loadModel(data.json);
      else this.pendingModel = data.json;
    } else if (data.type === "gate") {
      this.gateThreshold = data.thresholdDb <= -80 ? 0 : Math.pow(10, data.thresholdDb / 20);
    } else if (data.type === "clearModel") {
      this.pendingModel = null;
      if (this.nam && this.modelLoaded) {
        this.modelLoaded = false;
        this.nam.unloadModel(this.instanceId);
      }
    }
  }

  loadModel(json) {
    // A malformed model makes the C++ side throw, so keep it contained.
    let success = false;
    try {
      success = this.nam.loadModel(this.instanceId, json);
    } catch {
      success = false;
    }
    this.modelLoaded = success;
    const loudness = success && this.nam.hasModelLoudness(this.instanceId)
      ? this.nam.getModelLoudness(this.instanceId)
      : null;
    this.port.postMessage({ type: "modelLoaded", success, loudness });
  }

  applyGate(input, out) {
    const thr = this.gateThreshold;
    let env = this.gateEnv;
    let gain = this.gateGain;
    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      const a = x < 0 ? -x : x;
      env = a > env ? a : env * this.envDecay;
      if (env > thr) {
        this.gateOpen = true;
        this.gateHold = this.holdSamples;
      } else if (this.gateHold > 0) {
        this.gateHold--;
      } else {
        this.gateOpen = false;
      }
      gain += ((this.gateOpen ? 1 : 0) - gain) * (this.gateOpen ? this.attackCoef : this.releaseCoef);
      out[i] = x * gain;
    }
    this.gateEnv = env;
    this.gateGain = gain;
  }

  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    const output = outputs[0] && outputs[0][0];
    if (!output) return true;
    if (!input) {
      output.fill(0);
      return true;
    }
    if (this.nam && this.modelLoaded) {
      if (this.gateThreshold > 0) {
        if (this.scratch.length !== input.length) this.scratch = new Float32Array(input.length);
        this.applyGate(input, this.scratch);
        this.nam.process(this.instanceId, this.scratch, output);
      } else {
        this.gateGain = 1;
        this.gateOpen = true;
        this.nam.process(this.instanceId, input, output);
      }
    } else {
      output.set(input); // no model yet: pass the dry signal through
    }
    return true;
  }
}

registerProcessor("nam-processor", NamProcessor);
