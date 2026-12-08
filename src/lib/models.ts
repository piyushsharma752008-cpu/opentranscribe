import type { AppSettings, ComputeDevice, ModelPreset, WhisperModelId } from '../types/transcript';

export const DEFAULT_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.3.3/+esm',
  'https://esm.sh/@huggingface/transformers@3.3.3',
];

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'onnx-community/whisper-tiny.en',
    label: 'Whisper Tiny (English)',
    description: 'Fastest live speed on any laptop. Best while sharing Google Meet video.',
    sizeLabel: '~65 MB',
    multilingual: false,
    recommendedFor: 'Live Google Meet & CPU fallback',
  },
  {
    id: 'onnx-community/whisper-tiny',
    label: 'Whisper Tiny (Multilingual)',
    description: 'Fast multi-language transcription across 90+ languages.',
    sizeLabel: '~75 MB',
    multilingual: true,
    recommendedFor: 'Multilingual live calls',
  },
  {
    id: 'onnx-community/whisper-base.en',
    label: 'Whisper Base (English)',
    description: 'Balanced speed and noticeably sharper punctuation & names.',
    sizeLabel: '~140 MB',
    multilingual: false,
    recommendedFor: 'WebGPU laptops & YouTube',
  },
  {
    id: 'onnx-community/whisper-base',
    label: 'Whisper Base (Multilingual)',
    description: 'Strong multi-language accuracy with moderate memory usage.',
    sizeLabel: '~160 MB',
    multilingual: true,
    recommendedFor: 'Multilingual YouTube & Meet',
  },
  {
    id: 'onnx-community/whisper-small.en',
    label: 'Whisper Small (English)',
    description: 'High accuracy for dense technical discussions and uploaded recordings.',
    sizeLabel: '~320 MB',
    multilingual: false,
    recommendedFor: 'Audio/Video file uploads (WebGPU)',
  },
  {
    id: 'onnx-community/whisper-large-v3-turbo',
    label: 'Whisper Large v3 Turbo',
    description: 'Top-tier multilingual accuracy; requires WebGPU with 4+ GB VRAM.',
    sizeLabel: '~800 MB',
    multilingual: true,
    recommendedFor: 'Desktop GPU file transcription',
  },
];

export const SUPPORTED_LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'auto', name: 'Auto-detect' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'hi', name: 'Hindi' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ar', name: 'Arabic' },
  { code: 'it', name: 'Italian' },
  { code: 'ru', name: 'Russian' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  modelId: 'onnx-community/whisper-tiny.en',
  language: 'en',
  preferredDevice: 'auto',
  echoGuard: true,
  autoScroll: true,
  youLabel: 'You',
  remoteLabel: 'Meeting / Tab',
  transformersCdnUrl: DEFAULT_CDN_URLS[0],
};

export function getModelPreset(modelId: WhisperModelId | string): ModelPreset {
  return (
    MODEL_PRESETS.find((preset) => preset.id === modelId) ?? MODEL_PRESETS[0]
  );
}

/**
 * Per-module quantization mapping tailored to Transformers.js v3 WebGPU vs WASM
 * stability so encoder-decoder models avoid fp16/q8 WebGPU matmul glitches.
 */
export function getRecommendedDtype(
  modelId: string,
  device: ComputeDevice,
): Record<string, string> {
  if (device === 'webgpu') {
    if (modelId.includes('large-v3-turbo')) {
      return {
        encoder_model: 'fp32',
        decoder_model_merged: 'q4',
      };
    }
    return {
      encoder_model: 'fp32',
      decoder_model_merged: 'q4',
    };
  }

  return {
    encoder_model: 'q8',
    decoder_model_merged: 'q8',
  };
}
