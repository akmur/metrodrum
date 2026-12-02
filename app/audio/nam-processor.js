// @ts-nocheck — runs in the AudioWorkletGlobalScope, which the app's DOM typings don't cover.
//
// Neural Amp Modeler (WebAssembly) as an AudioWorklet. The wasm binary is fetched
// on the main thread and passed in via processorOptions, because worklets have no fetch().
//
// Messages in:  { type: "loadModel", json } | { type: "clearModel" }
// Messages out: { type: "ready" } | { type: "modelLoaded", success, loudness? } | { type: "error", message }
import { createNamModule, NamWasmModule } from "@opendaw/nam-wasm";

class NamProcessor extends AudioWorkletProcessor {
  nam = null;
  instanceId = -1;
  pendingModel = null;
  modelLoaded = false;

  constructor(options) {
    super();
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

  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    const output = outputs[0] && outputs[0][0];
    if (!output) return true;
    if (!input) {
      output.fill(0);
      return true;
    }
    if (this.nam && this.modelLoaded) {
      this.nam.process(this.instanceId, input, output);
    } else {
      output.set(input); // no model yet: pass the dry signal through
    }
    return true;
  }
}

registerProcessor("nam-processor", NamProcessor);
