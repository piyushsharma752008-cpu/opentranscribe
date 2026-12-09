export type SourceMode = 'gmeet' | 'youtube' | 'mic' | 'file' | 'youtube-captions';

export type SpeakerChannel = 'mic' | 'tab' | 'file' | 'caption';

export type ComputeDevice = 'webgpu' | 'wasm';

export type WhisperModelId =
  | 'onnx-community/whisper-tiny.en'
  | 'onnx-community/whisper-tiny'
  | 'onnx-community/whisper-base.en'
  | 'onnx-community/whisper-base'
  | 'onnx-community/whisper-small.en'
  | 'onnx-community/whisper-large-v3-turbo';

export interface TranscriptSegment {
  id: string;
  speaker: string;
  channel: SpeakerChannel;
  startMs: number;
  endMs: number;
  text: string;
  createdAt: number;
}

export interface TranscriptSession {
  id: string;
  title: string;
  source: SourceMode;
  sourceUrl?: string;
  modelId: string;
  language: string;
  createdAt: number;
  updatedAt: number;
  durationMs: number;
  segments: TranscriptSegment[];
}

export interface ModelPreset {
  id: WhisperModelId;
  label: string;
  description: string;
  sizeLabel: string;
  multilingual: boolean;
  recommendedFor: string;
}

export interface AppSettings {
  modelId: WhisperModelId;
  language: string;
  preferredDevice: 'auto' | ComputeDevice;
  echoGuard: boolean;
  autoScroll: boolean;
  youLabel: string;
  remoteLabel: string;
  transformersCdnUrl: string;
}

export interface ModelLoadProgress {
  status: 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
  file?: string;
  progress?: number; // 0..100
  loadedBytes?: number;
  totalBytes?: number;
  activeDevice?: ComputeDevice;
  errorMessage?: string;
}

export interface AudioLevels {
  micRms: number;
  tabRms: number;
  micSpeaking: boolean;
  tabSpeaking: boolean;
}

export interface InterimTranscript {
  channel: SpeakerChannel;
  speaker: string;
  text: string;
  startMs: number;
}

export interface ExtensionImportPayload {
  type: 'OPENTRANSCRIBE_IMPORT';
  version: 1;
  source: 'youtube-captions' | 'gmeet-speaker';
  title?: string;
  sourceUrl?: string;
  speakerName?: string;
  segments?: Array<{
    startMs: number;
    endMs: number;
    text: string;
    speaker?: string;
  }>;
}

export interface ExtensionStatus {
  connected: boolean;
  extVersion?: string;
  hasYouTubeTab: boolean;
  youtubeTitle?: string | null;
  hasMeetTab: boolean;
  meetTitle?: string | null;
  meetAutoSync: boolean;
}

export interface ExtensionCommandResult {
  requestId: string;
  ok: boolean;
  message?: string;
  error?: string;
  observing?: boolean;
}
