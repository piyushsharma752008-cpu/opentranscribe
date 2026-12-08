import { computeRms, concatFloat32Arrays, WHISPER_SAMPLE_RATE } from './audioUtils';

export interface VadOptions {
  sampleRate?: number;
  /** Minimum RMS threshold above noise floor to start speech */
  baseThreshold?: number;
  /** Multiplier above adaptive noise floor to consider frame speech */
  noiseMultiplier?: number;
  /** Milliseconds of audio preserved before speech trigger */
  preRollMs?: number;
  /** Milliseconds of quiet audio allowed before closing an utterance */
  hangoverMs?: number;
  /** Minimum speech duration required before finalizing (filters clicks/pops) */
  minSpeechMs?: number;
  /** Maximum single utterance length before forced flush */
  maxUtteranceMs?: number;
  /** Interval for interim preview emissions while speaking */
  interimIntervalMs?: number;
}

export interface VadUtterance {
  samples: Float32Array;
  startMs: number;
  endMs: number;
  isFinal: boolean;
}

const DEFAULT_VAD_OPTIONS: Required<VadOptions> = {
  sampleRate: WHISPER_SAMPLE_RATE,
  baseThreshold: 0.012,
  noiseMultiplier: 2.6,
  preRollMs: 380,
  hangoverMs: 750,
  minSpeechMs: 320,
  maxUtteranceMs: 16_000,
  interimIntervalMs: 2_600,
};

/**
 * Streaming Voice Activity Detection & utterance chunker for 16 kHz mono PCM.
 * Prevents Whisper silence hallucinations while maintaining low-latency previews.
 */
export class VadSegmenter {
  private readonly opts: Required<VadOptions>;
  private noiseFloor = 0.004;
  private isSpeaking = false;
  private totalSamplesProcessed = 0;

  private preRollChunks: Float32Array[] = [];
  private preRollSamples = 0;

  private activeChunks: Float32Array[] = [];
  private activeSamples = 0;
  private activeStartMs = 0;
  private silenceSamplesSinceSpeech = 0;
  private samplesSinceLastInterim = 0;

  private readonly maxPreRollSamples: number;
  private readonly maxHangoverSamples: number;
  private readonly minSpeechSamples: number;
  private readonly maxUtteranceSamples: number;
  private readonly interimSamples: number;

  constructor(options: VadOptions = {}) {
    this.opts = { ...DEFAULT_VAD_OPTIONS, ...options };
    const msToSamples = (ms: number) =>
      Math.round((ms / 1000) * this.opts.sampleRate);

    this.maxPreRollSamples = msToSamples(this.opts.preRollMs);
    this.maxHangoverSamples = msToSamples(this.opts.hangoverMs);
    this.minSpeechSamples = msToSamples(this.opts.minSpeechMs);
    this.maxUtteranceSamples = msToSamples(this.opts.maxUtteranceMs);
    this.interimSamples = msToSamples(this.opts.interimIntervalMs);
  }

  get speaking(): boolean {
    return this.isSpeaking;
  }

  /**
   * Feeds a PCM frame and returns zero or more utterances (interim and/or final).
   */
  push(frame: Float32Array): { rms: number; utterances: VadUtterance[] } {
    const utterances: VadUtterance[] = [];
    if (frame.length === 0) {
      return { rms: 0, utterances };
    }

    const rms = computeRms(frame);
    const frameStartMs = Math.round(
      (this.totalSamplesProcessed / this.opts.sampleRate) * 1000,
    );
    this.totalSamplesProcessed += frame.length;

    const threshold = Math.max(
      this.opts.baseThreshold,
      this.noiseFloor * this.opts.noiseMultiplier,
    );
    const speechDetected = rms >= threshold;

    if (!this.isSpeaking) {
      // Smoothly adapt noise floor only during non-speech
      this.noiseFloor = this.noiseFloor * 0.94 + Math.min(rms, 0.025) * 0.06;

      if (speechDetected) {
        this.isSpeaking = true;
        this.activeChunks = [...this.preRollChunks, frame];
        this.activeSamples = this.preRollSamples + frame.length;
        const preRollDurationMs = Math.round(
          (this.preRollSamples / this.opts.sampleRate) * 1000,
        );
        this.activeStartMs = Math.max(0, frameStartMs - preRollDurationMs);
        this.preRollChunks = [];
        this.preRollSamples = 0;
        this.silenceSamplesSinceSpeech = 0;
        this.samplesSinceLastInterim = this.activeSamples;
      } else {
        this.appendPreRoll(frame);
      }

      return { rms, utterances };
    }

    // Currently inside an active speech utterance
    this.activeChunks.push(frame);
    this.activeSamples += frame.length;
    this.samplesSinceLastInterim += frame.length;

    if (speechDetected) {
      this.silenceSamplesSinceSpeech = 0;
    } else {
      this.silenceSamplesSinceSpeech += frame.length;
    }

    // Force-split overly long utterances so latency & memory remain bounded
    if (this.activeSamples >= this.maxUtteranceSamples) {
      const finalized = this.finalizeUtterance();
      if (finalized) utterances.push(finalized);
      return { rms, utterances };
    }

    // Close utterance once hangover silence threshold expires
    if (this.silenceSamplesSinceSpeech >= this.maxHangoverSamples) {
      const finalized = this.finalizeUtterance();
      if (finalized) utterances.push(finalized);
      return { rms, utterances };
    }

    // Emit interim preview periodically while user keeps talking
    if (this.samplesSinceLastInterim >= this.interimSamples) {
      this.samplesSinceLastInterim = 0;
      const samples = concatFloat32Arrays(this.activeChunks);
      const endMs = Math.round(
        (this.totalSamplesProcessed / this.opts.sampleRate) * 1000,
      );
      utterances.push({
        samples,
        startMs: this.activeStartMs,
        endMs,
        isFinal: false,
      });
    }

    return { rms, utterances };
  }

  /**
   * Flushes any buffered active speech immediately (e.g., when user clicks Stop).
   */
  flush(): VadUtterance | null {
    if (!this.isSpeaking || this.activeSamples === 0) {
      this.resetBuffers();
      return null;
    }
    return this.finalizeUtterance();
  }

  reset(): void {
    this.totalSamplesProcessed = 0;
    this.noiseFloor = 0.004;
    this.resetBuffers();
  }

  private resetBuffers(): void {
    this.isSpeaking = false;
    this.preRollChunks = [];
    this.preRollSamples = 0;
    this.activeChunks = [];
    this.activeSamples = 0;
    this.silenceSamplesSinceSpeech = 0;
    this.samplesSinceLastInterim = 0;
  }

  private appendPreRoll(frame: Float32Array): void {
    this.preRollChunks.push(frame);
    this.preRollSamples += frame.length;
    while (
      this.preRollSamples > this.maxPreRollSamples &&
      this.preRollChunks.length > 1
    ) {
      const dropped = this.preRollChunks.shift();
      if (dropped) {
        this.preRollSamples -= dropped.length;
      }
    }
  }

  private finalizeUtterance(): VadUtterance | null {
    const speechSamples = this.activeSamples - this.silenceSamplesSinceSpeech;
    if (speechSamples < this.minSpeechSamples) {
      this.resetBuffers();
      return null;
    }

    const samples = concatFloat32Arrays(this.activeChunks);
    const endMs = Math.round(
      (this.totalSamplesProcessed / this.opts.sampleRate) * 1000,
    );
    const startMs = this.activeStartMs;

    this.resetBuffers();
    return {
      samples,
      startMs,
      endMs,
      isFinal: true,
    };
  }
}

/**
 * Simple speaker-bleed guard: when someone uses speakers instead of headphones
 * during a Google Meet call, tab audio leaks into the microphone. Suppresses
 * mic triggers if tab audio is currently active and significantly louder.
 */
export function shouldSuppressMicForEcho(
  micRms: number,
  tabRms: number,
  tabSpeaking: boolean,
  echoGuardEnabled: boolean,
): boolean {
  if (!echoGuardEnabled || !tabSpeaking) return false;
  return tabRms > 0.015 && micRms < tabRms * 0.65;
}
