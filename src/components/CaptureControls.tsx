import { useRef, useState } from 'react';
import {
  Cpu,
  FileAudio,
  Info,
  Loader2,
  Mic,
  Pause,
  Play,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Square,
  Upload,
  Video,
  Youtube,
} from 'lucide-react';
import {
  getModelPreset,
  MODEL_PRESETS,
  SUPPORTED_LANGUAGES,
} from '../lib/models';
import { formatTimestamp } from '../lib/textFilters';
import type {
  AppSettings,
  AudioLevels,
  ExtensionStatus,
  ModelLoadProgress,
  SourceMode,
  WhisperModelId,
} from '../types/transcript';

interface CaptureControlsProps {
  mode: SourceMode;
  onModeChange: (mode: SourceMode) => void;
  isRecording: boolean;
  isPaused: boolean;
  isProcessingFile: boolean;
  fileProgressText: string | null;
  elapsedMs: number;
  levels: AudioLevels;
  settings: AppSettings;
  modelProgress: ModelLoadProgress;
  activeMeetSpeaker: string | null;
  extensionStatus: ExtensionStatus;
  isSyncingExtension: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onStartLive: () => void;
  onTogglePause: () => void;
  onStopLive: () => void;
  onSelectFile: (file: File) => void;
  onPreloadModel: () => void;
  onImportYouTubeFromExtension: () => void;
  onToggleMeetSync: () => void;
  onRefreshExtension: () => void;
}

const MODES: Array<{
  id: Extract<SourceMode, 'gmeet' | 'youtube' | 'file' | 'mic'>;
  label: string;
  hint: string;
}> = [
  { id: 'gmeet', label: 'Google Meet', hint: 'Tab + Mic' },
  { id: 'youtube', label: 'YouTube Tab', hint: 'Live Audio' },
  { id: 'file', label: 'Media File', hint: 'Upload' },
  { id: 'mic', label: 'Mic Only', hint: 'Voice' },
];

export function CaptureControls({
  mode,
  onModeChange,
  isRecording,
  isPaused,
  isProcessingFile,
  fileProgressText,
  elapsedMs,
  levels,
  settings,
  modelProgress,
  activeMeetSpeaker,
  extensionStatus,
  isSyncingExtension,
  onUpdateSettings,
  onStartLive,
  onTogglePause,
  onStopLive,
  onSelectFile,
  onPreloadModel,
  onImportYouTubeFromExtension,
  onToggleMeetSync,
  onRefreshExtension,
}: CaptureControlsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const preset = getModelPreset(settings.modelId);
  const isBusyModel =
    modelProgress.status === 'downloading' ||
    modelProgress.status === 'loading';
  const effectiveMode = mode === 'youtube-captions' ? 'youtube' : mode;

  const micPercent = Math.min(100, Math.round(levels.micRms * 550));
  const tabPercent = Math.min(100, Math.round(levels.tabRms * 550));

  return (
    <div className="border-b border-[#1c1917]/30 bg-[#faf6ef]/85 px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Editorial Mode Pill Selector */}
        <div className="surface-input flex flex-wrap items-center gap-1 rounded-full border border-[#1c1917] p-1">
          {MODES.map((m) => {
            const active = effectiveMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={isRecording || isProcessingFile}
                onClick={() => onModeChange(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-editorial text-xs font-bold transition-colors duration-75 disabled:opacity-50 ${
                  active
                    ? 'bg-[#c2410c] text-[#faf6ef]'
                    : 'text-[#1c1917] hover:bg-[#1c1917]/10'
                }`}
              >
                {m.id === 'gmeet' && <Video className="h-3.5 w-3.5" />}
                {m.id === 'youtube' && <Youtube className="h-3.5 w-3.5" />}
                {m.id === 'file' && <FileAudio className="h-3.5 w-3.5" />}
                {m.id === 'mic' && <Mic className="h-3.5 w-3.5" />}
                <span>{m.label}</span>
                <span className="hidden font-micro text-[10px] font-normal opacity-75 sm:inline">
                  ({m.hint})
                </span>
              </button>
            );
          })}
        </div>

        {/* Model + Compute Status Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Whisper Model"
            disabled={isRecording || isProcessingFile || isBusyModel}
            value={settings.modelId}
            onChange={(e) =>
              onUpdateSettings({ modelId: e.target.value as WhisperModelId })
            }
            className="surface-input rounded-full border border-[#1c1917]/60 px-3 py-1.5 font-micro text-xs text-[#1c1917] outline-none focus:border-[#c2410c] disabled:opacity-50"
          >
            {MODEL_PRESETS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} ({m.sizeLabel})
              </option>
            ))}
          </select>

          {preset.multilingual && (
            <select
              aria-label="Spoken Language"
              disabled={isRecording || isProcessingFile}
              value={settings.language}
              onChange={(e) => onUpdateSettings({ language: e.target.value })}
              className="surface-input rounded-full border border-[#1c1917]/60 px-3 py-1.5 font-micro text-xs text-[#1c1917] outline-none focus:border-[#c2410c] disabled:opacity-50"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={isBusyModel}
            onClick={onPreloadModel}
            title="Download / verify Whisper model cache now"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#c2410c] bg-transparent px-3 py-1.5 font-editorial text-xs font-bold text-[#c2410c] transition hover:bg-[#c2410c] hover:text-[#faf6ef] disabled:opacity-60"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>
              {modelProgress.status === 'ready'
                ? `Ready (${modelProgress.activeDevice?.toUpperCase() ?? 'LOCAL'})`
                : isBusyModel
                  ? 'Loading AI...'
                  : 'Preload AI'}
            </span>
          </button>
        </div>
      </div>

      {/* Model Download / Init Bar */}
      {(isBusyModel || modelProgress.status === 'error') && (
        <div className="surface-editorial mt-3 rounded-md border border-[#1c1917]/40 px-3 py-2">
          {modelProgress.status === 'error' ? (
            <p className="font-micro text-xs text-rose-700">
              AI Engine Error: {modelProgress.errorMessage}
            </p>
          ) : (
            <div>
              <div className="flex items-center justify-between font-micro text-[11px] text-[#1c1917]">
                <span className="flex items-center gap-1.5 truncate">
                  <Loader2 className="h-3 w-3 animate-spin text-[#c2410c]" />
                  {modelProgress.file ||
                    'Downloading Whisper weights (cached in browser after first run)...'}
                </span>
                {typeof modelProgress.progress === 'number' && (
                  <span className="font-bold text-[#c2410c]">
                    {modelProgress.progress}%
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1c1917]/15">
                <div
                  className="h-full bg-[#c2410c] transition-all duration-200"
                  style={{ width: `${modelProgress.progress ?? 20}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Area: File Dropzone OR Live Capture Bar */}
      {effectiveMode === 'file' ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped && !isProcessingFile) {
              onSelectFile(dropped);
            }
          }}
          onClick={() => !isProcessingFile && fileInputRef.current?.click()}
          className={`mt-3 flex cursor-pointer items-center justify-between rounded-md border border-dashed px-4 py-3 transition ${
            isDragging
              ? 'border-[#c2410c] bg-[#c2410c]/10'
              : 'surface-editorial border-[#1c1917]/60 hover:border-[#c2410c]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.webm,.ogg"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onSelectFile(file);
              e.target.value = '';
            }}
          />
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#1c1917] bg-[#c2410c] text-[#faf6ef]">
              {isProcessingFile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
            </div>
            <div>
              <div className="font-editorial text-sm font-bold text-[#1c1917]">
                {fileProgressText ||
                  'Drop an audio or video file here, or click to browse'}
              </div>
              <div className="font-micro text-[11px] text-[#57534e]">
                MP3, WAV, M4A, MP4, WebM, OGG — decoded 100% locally in browser
                memory.
              </div>
            </div>
          </div>
          {!isProcessingFile && (
            <span className="rounded-full border border-[#1c1917] bg-[#1c1917] px-4 py-1.5 font-editorial text-xs font-bold text-[#faf6ef]">
              Choose File
            </span>
          )}
        </div>
      ) : (
        <div className="surface-editorial mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#1c1917]/50 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            {!isRecording ? (
              <button
                type="button"
                disabled={isBusyModel || isProcessingFile}
                onClick={onStartLive}
                className="inline-flex items-center gap-2 rounded-full bg-[#c2410c] px-4 py-2 font-editorial text-xs font-bold text-[#faf6ef] transition hover:opacity-90 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {effectiveMode === 'gmeet'
                  ? 'Capture Google Meet (Tab + Mic)'
                  : effectiveMode === 'youtube'
                    ? 'Capture YouTube Tab Audio'
                    : 'Start Microphone'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onStopLive}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-4 py-2 font-editorial text-xs font-bold text-[#faf6ef] transition hover:bg-rose-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </button>
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#1c1917] bg-transparent px-3.5 py-2 font-editorial text-xs font-bold text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef]"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  )}
                </button>
              </>
            )}

            <div className="flex items-center gap-2">
              {isRecording && !isPaused && (
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#c2410c]" />
              )}
              <span className="font-micro text-xs font-semibold tabular-nums text-[#1c1917]">
                {formatTimestamp(elapsedMs)}
              </span>
            </div>

            {effectiveMode === 'gmeet' && (
              <label className="flex cursor-pointer items-center gap-1.5 font-micro text-xs text-[#57534e]">
                <input
                  type="checkbox"
                  checked={settings.echoGuard}
                  onChange={(e) =>
                    onUpdateSettings({ echoGuard: e.target.checked })
                  }
                  className="accent-[#c2410c]"
                />
                <ShieldCheck className="h-3.5 w-3.5 text-[#c2410c]" />
                <span>Echo Guard</span>
              </label>
            )}

            {activeMeetSpeaker && (
              <span className="rounded-full border border-[#c2410c] bg-[#c2410c]/10 px-2.5 py-0.5 font-micro text-[11px] font-semibold text-[#c2410c]">
                Active Speaker: {activeMeetSpeaker}
              </span>
            )}

            {/* Integrated Extension Actions directly inside Dashboard */}
            {effectiveMode === 'youtube' && extensionStatus.connected && (
              <button
                type="button"
                disabled={isSyncingExtension}
                onClick={onImportYouTubeFromExtension}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1c1917] bg-[#fffdf9] px-3.5 py-1.5 font-editorial text-xs font-bold text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef] disabled:opacity-50"
              >
                {isSyncingExtension ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Puzzle className="h-3.5 w-3.5 text-[#c2410c]" />
                )}
                <span>
                  {extensionStatus.hasYouTubeTab
                    ? 'Import Open YouTube Captions'
                    : 'Grab YouTube Tab Captions'}
                </span>
              </button>
            )}

            {effectiveMode === 'gmeet' && extensionStatus.connected && (
              <button
                type="button"
                disabled={isSyncingExtension}
                onClick={onToggleMeetSync}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-editorial text-xs font-bold transition disabled:opacity-50 ${
                  extensionStatus.meetAutoSync
                    ? 'border-[#c2410c] bg-[#c2410c]/15 text-[#c2410c]'
                    : 'border-[#1c1917] bg-[#fffdf9] text-[#1c1917] hover:bg-[#1c1917] hover:text-[#faf6ef]'
                }`}
              >
                <Puzzle className="h-3.5 w-3.5" />
                <span>
                  {extensionStatus.meetAutoSync
                    ? 'Meet Speaker Sync: On'
                    : 'Sync Meet Speakers'}
                </span>
              </button>
            )}
          </div>

          {/* Dual Live Audio Level Meters */}
          <div className="flex items-center gap-4">
            {effectiveMode !== 'mic' && (
              <div className="flex items-center gap-2">
                <span className="font-micro text-[11px] font-bold text-[#1c1917]">
                  Tab
                </span>
                <div className="h-2 w-20 overflow-hidden rounded-full border border-[#1c1917]/30 bg-white/60">
                  <div
                    className={`h-full transition-all duration-75 ${
                      levels.tabSpeaking ? 'bg-[#c2410c]' : 'bg-[#1c1917]/45'
                    }`}
                    style={{ width: `${tabPercent}%` }}
                  />
                </div>
              </div>
            )}

            {effectiveMode !== 'youtube' && (
              <div className="flex items-center gap-2">
                <span className="font-micro text-[11px] font-bold text-[#c2410c]">
                  Mic
                </span>
                <div className="h-2 w-20 overflow-hidden rounded-full border border-[#1c1917]/30 bg-white/60">
                  <div
                    className={`h-full transition-all duration-75 ${
                      levels.micSpeaking ? 'bg-[#c2410c]' : 'bg-[#1c1917]/45'
                    }`}
                    style={{ width: `${micPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Practical Browser Hint & Extension Link Status */}
      {!isRecording && effectiveMode !== 'file' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-micro text-[11px] text-[#57534e]">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c2410c]" />
            {effectiveMode === 'gmeet' ? (
              <span>
                In Chrome/Edge, click <strong>Capture Google Meet</strong> → pick
                the <strong>Chrome Tab</strong> running Meet → check{' '}
                <strong>&quot;Also share tab audio&quot;</strong>. Your voice is
                tagged <em>{settings.youLabel}</em> and meeting audio is tagged{' '}
                <em>{settings.remoteLabel}</em>.
              </span>
            ) : effectiveMode === 'youtube' ? (
              <span>
                {extensionStatus.connected ? (
                  <>
                    Extension connected
                    {extensionStatus.youtubeTitle
                      ? ` (${extensionStatus.youtubeTitle})`
                      : ''}
                    ! Click <strong>Import Open YouTube Captions</strong> for
                    instant text, or <strong>Capture YouTube Tab Audio</strong>{' '}
                    for live Whisper AI.
                  </>
                ) : (
                  <>
                    Pick your <strong>YouTube tab</strong> and check{' '}
                    <strong>&quot;Also share tab audio&quot;</strong> for live AI
                    transcription — or install the Chrome extension for 1-click
                    captions.
                  </>
                )}
              </span>
            ) : (
              <span>
                Records directly from your microphone and runs Whisper locally in
                your browser at $0.
              </span>
            )}
          </div>

          {!extensionStatus.connected && (
            <button
              type="button"
              onClick={onRefreshExtension}
              className="inline-flex items-center gap-1 rounded-full border border-[#1c1917]/40 px-2.5 py-0.5 font-micro text-[10px] font-semibold text-[#1c1917] transition hover:border-[#c2410c] hover:text-[#c2410c]"
            >
              <RefreshCw className="h-3 w-3" />
              Check Extension Link
            </button>
          )}
        </div>
      )}
    </div>
  );
}
