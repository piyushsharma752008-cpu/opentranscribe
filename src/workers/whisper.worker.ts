/// <reference lib="webworker" />

import { DEFAULT_CDN_URLS, getModelPreset, getRecommendedDtype } from '../lib/models';
import { cleanTranscriptText } from '../lib/textFilters';
import type { ComputeDevice, SpeakerChannel } from '../types/transcript';

export type WorkerRequest =
  | {
      type: 'load';
      requestId: string;
      modelId: string;
      preferredDevice: 'auto' | ComputeDevice;
      cdnUrl?: string;
    }
  | {
      type: 'transcribe';
      requestId: string;
      samples: Float32Array;
      language: string;
      channel: SpeakerChannel;
      speaker: string;
      startMs: number;
      endMs: number;
      isFinal: boolean;
      returnChunks?: boolean;
    };

export type WorkerResponse =
  | {
      type: 'load-progress';
      requestId: string;
      status: 'downloading' | 'loading' | 'ready' | 'error';
      file?: string;
      progress?: number;
      loadedBytes?: number;
      totalBytes?: number;
      activeDevice?: ComputeDevice;
      errorMessage?: string;
    }
  | {
      type: 'transcribe-result';
      requestId: string;
      channel: SpeakerChannel;
      speaker: string;
      startMs: number;
      endMs: number;
      isFinal: boolean;
      text: string;
      chunks?: Array<{ text: string; startMs: number; endMs: number }>;
    }
  | {
      type: 'transcribe-error';
      requestId: string;
      errorMessage: string;
    };

interface TransformersModule {
  env: {
    allowLocalModels: boolean;
    useBrowserCache: boolean;
    backends?: {
      onnx?: {
        wasm?: {
          proxy?: boolean;
        };
      };
    };
  };
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>,
  ) => Promise<
    (
      audio: Float32Array,
      options?: Record<string, unknown>,
    ) => Promise<{
      text?: string;
      chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
    }>
  >;
}

let transformersMod: TransformersModule | null = null;
let loadedModelId: string | null = null;
let loadedDevice: ComputeDevice | null = null;
let asrPipeline: Awaited<ReturnType<TransformersModule['pipeline']>> | null = null;

async function loadTransformersLibrary(customUrl?: string): Promise<TransformersModule> {
  if (transformersMod) return transformersMod;

  const urls = customUrl
    ? [customUrl, ...DEFAULT_CDN_URLS.filter((u) => u !== customUrl)]
    : DEFAULT_CDN_URLS;

  let lastErr: unknown;
  for (const url of urls) {
    try {
      const mod = (await import(/* @vite-ignore */ url)) as Partial<TransformersModule>;
      if (typeof mod?.pipeline === 'function' && mod?.env) {
        const typedMod = mod as TransformersModule;
        typedMod.env.allowLocalModels = false;
        typedMod.env.useBrowserCache = true;
        if (typedMod.env.backends?.onnx?.wasm) {
          typedMod.env.backends.onnx.wasm.proxy = false;
        }
        transformersMod = typedMod;
        return typedMod;
      }
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `Failed to load Transformers.js runtime from CDN: ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`,
  );
}

async function detectComputeDevice(
  preferred: 'auto' | ComputeDevice,
): Promise<ComputeDevice> {
  if (preferred === 'wasm') return 'wasm';
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable; fall back to WASM
  }
  return 'wasm';
}

async function handleLoad(msg: Extract<WorkerRequest, { type: 'load' }>): Promise<void> {
  const targetDevice = await detectComputeDevice(msg.preferredDevice);

  if (
    asrPipeline &&
    loadedModelId === msg.modelId &&
    loadedDevice === targetDevice
  ) {
    self.postMessage({
      type: 'load-progress',
      requestId: msg.requestId,
      status: 'ready',
      progress: 100,
      activeDevice: targetDevice,
    } satisfies WorkerResponse);
    return;
  }

  try {
    self.postMessage({
      type: 'load-progress',
      requestId: msg.requestId,
      status: 'loading',
      file: 'Initializing Transformers.js runtime...',
      progress: 5,
    } satisfies WorkerResponse);

    const mod = await loadTransformersLibrary(msg.cdnUrl);

    const createWithDevice = async (device: ComputeDevice) => {
      const dtype = getRecommendedDtype(msg.modelId, device);
      return mod.pipeline('automatic-speech-recognition', msg.modelId, {
        device,
        dtype,
        progress_callback: (info: {
          status?: string;
          file?: string;
          progress?: number;
          loaded?: number;
          total?: number;
        }) => {
          if (info.status === 'progress' || info.status === 'download') {
            self.postMessage({
              type: 'load-progress',
              requestId: msg.requestId,
              status: 'downloading',
              file: info.file,
              progress:
                typeof info.progress === 'number'
                  ? Math.round(info.progress)
                  : undefined,
              loadedBytes: info.loaded,
              totalBytes: info.total,
              activeDevice: device,
            } satisfies WorkerResponse);
          }
        },
      });
    };

    let activeDevice: ComputeDevice = targetDevice;
    try {
      asrPipeline = await createWithDevice(targetDevice);
    } catch (primaryErr) {
      // Automatic fallback from WebGPU -> WASM if WebGPU backend fails on device
      if (targetDevice === 'webgpu') {
        activeDevice = 'wasm';
        self.postMessage({
          type: 'load-progress',
          requestId: msg.requestId,
          status: 'loading',
          file: 'WebGPU unavailable for this model, falling back to WASM CPU...',
          progress: 15,
          activeDevice,
        } satisfies WorkerResponse);
        asrPipeline = await createWithDevice('wasm');
      } else {
        throw primaryErr;
      }
    }

    loadedModelId = msg.modelId;
    loadedDevice = activeDevice;

    self.postMessage({
      type: 'load-progress',
      requestId: msg.requestId,
      status: 'ready',
      progress: 100,
      activeDevice,
    } satisfies WorkerResponse);
  } catch (err) {
    asrPipeline = null;
    loadedModelId = null;
    loadedDevice = null;
    self.postMessage({
      type: 'load-progress',
      requestId: msg.requestId,
      status: 'error',
      errorMessage: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
}

async function handleTranscribe(
  msg: Extract<WorkerRequest, { type: 'transcribe' }>,
): Promise<void> {
  if (!asrPipeline || !loadedModelId) {
    self.postMessage({
      type: 'transcribe-error',
      requestId: msg.requestId,
      errorMessage: 'Whisper model is not loaded yet.',
    } satisfies WorkerResponse);
    return;
  }

  try {
    const preset = getModelPreset(loadedModelId);
    const options: Record<string, unknown> = {
      return_timestamps: Boolean(msg.returnChunks),
    };

    if (msg.returnChunks) {
      options.chunk_length_s = 25;
      options.stride_length_s = 3;
    }

    // Only multilingual models accept language & task parameters
    if (preset.multilingual) {
      options.task = 'transcribe';
      if (msg.language && msg.language !== 'auto') {
        options.language = msg.language;
      }
    }

    const result = await asrPipeline(msg.samples, options);
    const cleanedFull = cleanTranscriptText(result.text ?? '');

    const mappedChunks =
      msg.returnChunks && Array.isArray(result.chunks)
        ? result.chunks
            .map((chunk) => {
              const cleaned = cleanTranscriptText(chunk.text ?? '');
              const [startSec, endSec] = chunk.timestamp ?? [0, null];
              const chunkStartMs = msg.startMs + Math.round((startSec ?? 0) * 1000);
              const chunkEndMs =
                endSec !== null && typeof endSec === 'number'
                  ? msg.startMs + Math.round(endSec * 1000)
                  : Math.max(chunkStartMs + 1000, msg.endMs);
              return {
                text: cleaned,
                startMs: chunkStartMs,
                endMs: chunkEndMs,
              };
            })
            .filter((c) => c.text.length > 0)
        : undefined;

    self.postMessage({
      type: 'transcribe-result',
      requestId: msg.requestId,
      channel: msg.channel,
      speaker: msg.speaker,
      startMs: msg.startMs,
      endMs: msg.endMs,
      isFinal: msg.isFinal,
      text: cleanedFull,
      chunks: mappedChunks,
    } satisfies WorkerResponse);
  } catch (err) {
    self.postMessage({
      type: 'transcribe-error',
      requestId: msg.requestId,
      errorMessage: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'load') {
    void handleLoad(msg);
  } else if (msg.type === 'transcribe') {
    void handleTranscribe(msg);
  }
});
