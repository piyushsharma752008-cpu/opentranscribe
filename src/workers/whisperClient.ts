import type {
  ComputeDevice,
  ModelLoadProgress,
  SpeakerChannel,
} from '../types/transcript';
import type { WorkerRequest, WorkerResponse } from './whisper.worker';

export interface TranscribeJobInput {
  samples: Float32Array;
  language: string;
  channel: SpeakerChannel;
  speaker: string;
  startMs: number;
  endMs: number;
  isFinal: boolean;
  returnChunks?: boolean;
}

export interface TranscribeJobOutput {
  channel: SpeakerChannel;
  speaker: string;
  startMs: number;
  endMs: number;
  isFinal: boolean;
  text: string;
  chunks?: Array<{ text: string; startMs: number; endMs: number }>;
}

interface QueuedTranscribeJob {
  requestId: string;
  input: TranscribeJobInput;
  resolve: (result: TranscribeJobOutput) => void;
  reject: (err: Error) => void;
}

/**
 * Serializes Whisper worker calls into a clean FIFO queue and drops stale
 * interim previews if the worker is busy so CPU/GPU never falls behind.
 */
export class WhisperWorkerClient {
  private worker: Worker;
  private nextId = 1;
  private activeLoadResolve: (() => void) | null = null;
  private activeLoadReject: ((err: Error) => void) | null = null;
  private activeLoadRequestId: string | null = null;

  private queue: QueuedTranscribeJob[] = [];
  private activeJob: QueuedTranscribeJob | null = null;
  private onLoadProgressCallback?: (progress: ModelLoadProgress) => void;

  constructor(onLoadProgress?: (progress: ModelLoadProgress) => void) {
    this.onLoadProgressCallback = onLoadProgress;
    this.worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.addEventListener('message', this.handleWorkerMessage);
    this.worker.addEventListener('error', (event) => {
      const err = new Error(event.message || 'Whisper worker crashed');
      this.activeJob?.reject(err);
      this.activeJob = null;
      this.activeLoadReject?.(err);
      this.activeLoadReject = null;
      this.activeLoadResolve = null;
    });
  }

  setOnLoadProgress(cb: (progress: ModelLoadProgress) => void): void {
    this.onLoadProgressCallback = cb;
  }

  async loadModel(
    modelId: string,
    preferredDevice: 'auto' | ComputeDevice,
    cdnUrl?: string,
  ): Promise<void> {
    const requestId = `load-${this.nextId++}`;
    this.activeLoadRequestId = requestId;

    return new Promise<void>((resolve, reject) => {
      this.activeLoadResolve = resolve;
      this.activeLoadReject = reject;

      this.worker.postMessage({
        type: 'load',
        requestId,
        modelId,
        preferredDevice,
        cdnUrl,
      } satisfies WorkerRequest);
    });
  }

  transcribe(input: TranscribeJobInput): Promise<TranscribeJobOutput> {
    const requestId = `tx-${this.nextId++}`;

    // Drop any older queued interim job on the same channel to stay real-time
    if (!input.isFinal) {
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const queued = this.queue[i];
        if (!queued.input.isFinal && queued.input.channel === input.channel) {
          this.queue.splice(i, 1);
          queued.resolve({
            channel: queued.input.channel,
            speaker: queued.input.speaker,
            startMs: queued.input.startMs,
            endMs: queued.input.endMs,
            isFinal: false,
            text: '',
          });
        }
      }
    }

    return new Promise<TranscribeJobOutput>((resolve, reject) => {
      this.queue.push({ requestId, input, resolve, reject });
      this.pumpQueue();
    });
  }

  clearPendingInterims(): void {
    this.queue = this.queue.filter((job) => {
      if (!job.input.isFinal) {
        job.resolve({
          channel: job.input.channel,
          speaker: job.input.speaker,
          startMs: job.input.startMs,
          endMs: job.input.endMs,
          isFinal: false,
          text: '',
        });
        return false;
      }
      return true;
    });
  }

  dispose(): void {
    this.worker.removeEventListener('message', this.handleWorkerMessage);
    this.worker.terminate();
  }

  private pumpQueue(): void {
    if (this.activeJob || this.queue.length === 0) return;
    const next = this.queue.shift();
    if (!next) return;
    this.activeJob = next;

    // Copy sample buffer before transferring ownership to worker
    const copy = new Float32Array(next.input.samples);
    const msg: WorkerRequest = {
      type: 'transcribe',
      requestId: next.requestId,
      samples: copy,
      language: next.input.language,
      channel: next.input.channel,
      speaker: next.input.speaker,
      startMs: next.input.startMs,
      endMs: next.input.endMs,
      isFinal: next.input.isFinal,
      returnChunks: next.input.returnChunks,
    };

    this.worker.postMessage(msg, [copy.buffer]);
  }

  private handleWorkerMessage = (event: MessageEvent<WorkerResponse>): void => {
    const msg = event.data;

    if (msg.type === 'load-progress') {
      if (msg.requestId !== this.activeLoadRequestId) return;

      this.onLoadProgressCallback?.({
        status: msg.status,
        file: msg.file,
        progress: msg.progress,
        loadedBytes: msg.loadedBytes,
        totalBytes: msg.totalBytes,
        activeDevice: msg.activeDevice,
        errorMessage: msg.errorMessage,
      });

      if (msg.status === 'ready') {
        this.activeLoadResolve?.();
        this.activeLoadResolve = null;
        this.activeLoadReject = null;
      } else if (msg.status === 'error') {
        this.activeLoadReject?.(
          new Error(msg.errorMessage || 'Failed to load Whisper model'),
        );
        this.activeLoadResolve = null;
        this.activeLoadReject = null;
      }
      return;
    }

    if (msg.type === 'transcribe-result') {
      if (this.activeJob && this.activeJob.requestId === msg.requestId) {
        const finished = this.activeJob;
        this.activeJob = null;
        finished.resolve({
          channel: msg.channel,
          speaker: msg.speaker,
          startMs: msg.startMs,
          endMs: msg.endMs,
          isFinal: msg.isFinal,
          text: msg.text,
          chunks: msg.chunks,
        });
        this.pumpQueue();
      }
      return;
    }

    if (msg.type === 'transcribe-error') {
      if (this.activeJob && this.activeJob.requestId === msg.requestId) {
        const failed = this.activeJob;
        this.activeJob = null;
        failed.reject(new Error(msg.errorMessage));
        this.pumpQueue();
      }
    }
  };
}
