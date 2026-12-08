export const WHISPER_SAMPLE_RATE = 16_000;

/**
 * Computes root-mean-square energy of a PCM sample buffer.
 */
export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSquares += s * s;
  }
  return Math.sqrt(sumSquares / samples.length);
}

/**
 * Downsamples arbitrary-rate mono PCM Float32 audio down to 16 kHz for Whisper
 * using averaging over source windows to minimize aliasing.
 */
export function downsampleTo16kHz(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate = WHISPER_SAMPLE_RATE,
): Float32Array {
  if (samples.length === 0 || inputSampleRate <= 0) {
    return new Float32Array(0);
  }
  if (inputSampleRate === targetSampleRate) {
    return samples;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(outputLength);

  if (ratio > 1) {
    // Box-filter averaging for clean anti-aliased downsampling
    let offsetBuffer = 0;
    for (let i = 0; i < outputLength; i++) {
      const nextOffset = Math.min(
        samples.length,
        Math.round((i + 1) * ratio),
      );
      let accum = 0;
      let count = 0;
      for (let j = offsetBuffer; j < nextOffset; j++) {
        accum += samples[j];
        count++;
      }
      result[i] = count > 0 ? accum / count : samples[Math.min(offsetBuffer, samples.length - 1)];
      offsetBuffer = nextOffset;
    }
    return result;
  }

  // Linear interpolation if upsampling (e.g., 8 kHz phone audio -> 16 kHz)
  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const a = samples[Math.min(idx, samples.length - 1)];
    const b = samples[Math.min(idx + 1, samples.length - 1)];
    result[i] = a + (b - a) * frac;
  }
  return result;
}

/**
 * Mixes a multi-channel Web AudioBuffer into a single mono Float32Array.
 */
export function mixChannelsToMono(
  channels: Float32Array[],
): Float32Array {
  if (channels.length === 0) return new Float32Array(0);
  if (channels.length === 1) return channels[0];

  const length = channels[0].length;
  const mono = new Float32Array(length);
  const scale = 1 / channels.length;

  for (let c = 0; c < channels.length; c++) {
    const ch = channels[c];
    for (let i = 0; i < length; i++) {
      mono[i] += ch[i] * scale;
    }
  }
  return mono;
}

export interface AudioFileChunk {
  samples: Float32Array;
  startMs: number;
  endMs: number;
}

/**
 * Splits a 16 kHz mono recording into overlapping windows suitable for batch
 * Whisper inference with bounded memory usage.
 */
export function sliceAudioChunks(
  samples: Float32Array,
  chunkSeconds = 25,
  strideSeconds = 3,
  sampleRate = WHISPER_SAMPLE_RATE,
): AudioFileChunk[] {
  if (samples.length === 0) return [];

  const chunkSamples = Math.max(sampleRate, Math.round(chunkSeconds * sampleRate));
  const strideSamples = Math.max(0, Math.round(strideSeconds * sampleRate));
  const stepSamples = Math.max(sampleRate, chunkSamples - strideSamples);

  const chunks: AudioFileChunk[] = [];
  for (let start = 0; start < samples.length; start += stepSamples) {
    const end = Math.min(samples.length, start + chunkSamples);
    const slice = samples.subarray(start, end);
    // Skip pure silence windows (< -60dB) to avoid Whisper hallucinations
    if (computeRms(slice) > 0.0015) {
      chunks.push({
        samples: slice,
        startMs: Math.round((start / sampleRate) * 1000),
        endMs: Math.round((end / sampleRate) * 1000),
      });
    }
    if (end >= samples.length) break;
  }

  return chunks;
}

export function concatFloat32Arrays(arrays: Float32Array[]): Float32Array {
  let total = 0;
  for (let i = 0; i < arrays.length; i++) {
    total += arrays[i].length;
  }
  const out = new Float32Array(total);
  let offset = 0;
  for (let i = 0; i < arrays.length; i++) {
    out.set(arrays[i], offset);
    offset += arrays[i].length;
  }
  return out;
}
