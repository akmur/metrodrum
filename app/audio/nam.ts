import { en, type Messages } from "@/i18n/en";
import namProcessorUrl from "./nam-processor.js?worker&url";
import namWasmUrl from "@opendaw/nam-wasm/nam.wasm?url";
import { addReverb } from "@/providers/tone-chain";

/** NAM models are trained at 48 kHz; there is no resampling, so run the graph at that rate. */
export const NAM_SAMPLE_RATE = 48000;
/** NAM's own loudness target: models are levelled to this so they sit together. */
const TARGET_LOUDNESS_DB = -18;
const NAM_REVERB = 0.2;
/** Gate slider value that means "off". */
export const GATE_OFF_DB = -80;

/* ---------- worklet + wasm loading ---------- */

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();
let wasmBinary: Promise<ArrayBuffer> | null = null;

function loadWorklet(ctx: AudioContext): Promise<void> {
  let p = loaded.get(ctx);
  if (!p) {
    p = ctx.audioWorklet.addModule(namProcessorUrl);
    loaded.set(ctx, p);
  }
  return p;
}

/** An error whose message can be shown in any of the app languages. */
export class NamError extends Error {
  constructor(readonly localize: (m: Messages) => string) {
    super(localize(en));
  }
}

function getWasmBinary(): Promise<ArrayBuffer> {
  if (!wasmBinary) {
    wasmBinary = fetch(namWasmUrl).then(r => {
      if (!r.ok) throw new NamError(m => m.nam.engineLoad(r.status));
      return r.arrayBuffer();
    });
    wasmBinary.catch(() => { wasmBinary = null; });
  }
  return wasmBinary;
}

/* ---------- model files ---------- */

export interface NamModelFile {
  name: string;
  json: string;
}

/** Cheap structural check before sending a file to the engine. Throws with a readable message. */
export function parseNamFile(fileName: string, text: string): NamModelFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new NamError(m => m.nam.notJson);
  }
  const m = data as { architecture?: unknown; config?: unknown; weights?: unknown; metadata?: { name?: unknown } };
  if (!m || typeof m !== "object" || typeof m.architecture !== "string" || !m.config || !Array.isArray(m.weights)) {
    throw new NamError(m => m.nam.missingFields);
  }
  const metaName = typeof m.metadata?.name === "string" ? m.metadata.name.trim() : "";
  return { name: metaName || fileName.replace(/\.nam$/i, ""), json: text };
}

/* ---------- persistence (IndexedDB: models can be a few MB) ---------- */

const DB_NAME = "metrodrum-nam";
const STORE = "models";
const KEY = "current";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export const saveNamModel = (m: NamModelFile) => withStore("readwrite", s => s.put(m, KEY)).then(() => {});
export const clearStoredNamModel = () => withStore("readwrite", s => s.delete(KEY)).then(() => {});
export async function loadStoredNamModel(): Promise<NamModelFile | null> {
  const v = await withStore<unknown>("readonly", s => s.get(KEY));
  const m = v as Partial<NamModelFile> | undefined;
  return m && typeof m.name === "string" && typeof m.json === "string" ? { name: m.name, json: m.json } : null;
}

/* ---------- the audio chain ---------- */

export type NamEvent =
  | { type: "ready" }
  | { type: "modelLoaded"; success: boolean }
  | { type: "error"; message: string };

export interface NamChain {
  output: AudioNode;
  loadModel: (json: string) => void;
  clearModel: () => void;
  /** Input and output trim in dB, and the noise-gate threshold in dB (GATE_OFF_DB or lower = off). */
  setLevels: (inputDb: number, outputDb: number, gateDb: number) => void;
  dispose: () => void;
}

const dbToGain = (db: number) => Math.pow(10, db / 20);

/**
 * input → trim → NAM → loudness compensation → trim → reverb.
 * The context must run at NAM_SAMPLE_RATE. With no model loaded the signal passes through dry.
 */
export async function createNamChain(
  ctx: AudioContext,
  source: AudioNode,
  onEvent: (e: NamEvent) => void,
): Promise<NamChain> {
  const [binary] = await Promise.all([getWasmBinary(), loadWorklet(ctx)]);

  const node = new AudioWorkletNode(ctx, "nam-processor", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: "explicit",
    // Copy: the cached buffer must stay usable for the next context.
    processorOptions: { wasmBinary: binary.slice(0) },
  });

  const inTrim = ctx.createGain();
  const comp = ctx.createGain();
  const outTrim = ctx.createGain();
  source.connect(inTrim);
  inTrim.connect(node);
  node.connect(comp);
  comp.connect(outTrim);
  const output = addReverb(ctx, outTrim, NAM_REVERB);

  node.port.onmessage = (e: MessageEvent) => {
    const d = e.data as { type: string; success?: boolean; loudness?: number | null; message?: string };
    if (d.type === "modelLoaded") {
      const loudness = typeof d.loudness === "number" ? d.loudness : null;
      const compDb = loudness === null ? 0 : Math.max(-24, Math.min(24, TARGET_LOUDNESS_DB - loudness));
      comp.gain.value = dbToGain(compDb);
      onEvent({ type: "modelLoaded", success: !!d.success });
    } else if (d.type === "ready") {
      onEvent({ type: "ready" });
    } else if (d.type === "error") {
      onEvent({ type: "error", message: d.message ?? "NAM engine error" });
    }
  };

  return {
    output,
    loadModel: json => node.port.postMessage({ type: "loadModel", json }),
    clearModel: () => {
      comp.gain.value = 1;
      node.port.postMessage({ type: "clearModel" });
    },
    setLevels: (inputDb, outputDb, gateDb) => {
      inTrim.gain.setTargetAtTime(dbToGain(inputDb), ctx.currentTime, 0.01);
      outTrim.gain.setTargetAtTime(dbToGain(outputDb), ctx.currentTime, 0.01);
      node.port.postMessage({ type: "gate", thresholdDb: gateDb });
    },
    dispose: () => {
      node.port.onmessage = null;
      node.disconnect();
    },
  };
}
