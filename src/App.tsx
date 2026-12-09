import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { decodeMediaFileTo16kHz } from './audio/fileDecoder';
import { LiveAudioCapture } from './audio/liveCapture';
import { CaptureControls } from './components/CaptureControls';
import {
  EditorialHeader,
  type ActivePageView,
} from './components/EditorialHeader';
import { HomePage } from './components/HomePage';
import {
  DeployGuideModal,
  ExportModal,
  SettingsModal,
} from './components/Modals';
import { Sidebar } from './components/Sidebar';
import { TranscriptView } from './components/TranscriptView';
import { sliceAudioChunks } from './lib/audioUtils';
import {
  broadcastDashboardState,
  notifyDashboardReady,
  parseExtensionCommandResult,
  parseExtensionPayload,
  parseExtensionStatus,
  sendExtensionCommand,
} from './lib/extensionBridge';
import { DEFAULT_SETTINGS } from './lib/models';
import {
  deleteSession,
  listSessions,
  loadSettings,
  saveSession,
  saveSettings,
} from './lib/storage';
import { cleanTranscriptText } from './lib/textFilters';
import type {
  AppSettings,
  AudioLevels,
  ExtensionStatus,
  InterimTranscript,
  ModelLoadProgress,
  SourceMode,
  SpeakerChannel,
  TranscriptSegment,
  TranscriptSession,
} from './types/transcript';
import { WhisperWorkerClient } from './workers/whisperClient';

function createEmptySession(
  mode: SourceMode,
  settings: AppSettings,
): TranscriptSession {
  const now = Date.now();
  const labelMap: Record<SourceMode, string> = {
    gmeet: 'Google Meet Transcript',
    youtube: 'YouTube Live Transcript',
    'youtube-captions': 'YouTube Captions',
    file: 'Media File Transcript',
    mic: 'Voice Note Transcript',
  };
  return {
    id: crypto.randomUUID(),
    title: `${labelMap[mode]} — ${new Date(now).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`,
    source: mode,
    modelId: settings.modelId,
    language: settings.language,
    createdAt: now,
    updatedAt: now,
    durationMs: 0,
    segments: [],
  };
}

function getInitialView(): ActivePageView {
  if (typeof window === 'undefined') return 'home';
  const params = new URLSearchParams(window.location.search);
  return params.get('view') === 'dashboard' ? 'dashboard' : 'home';
}

function getInitialMode(): SourceMode | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('mode');
  if (raw === 'gmeet' || raw === 'youtube' || raw === 'file' || raw === 'mic') {
    return raw;
  }
  return null;
}

export function App() {
  const [activeView, setActiveView] = useState<ActivePageView>(getInitialView);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<TranscriptSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [mode, setMode] = useState<SourceMode>(() => getInitialMode() ?? 'gmeet');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>({
    connected: false,
    hasYouTubeTab: false,
    hasMeetTab: false,
    meetAutoSync: false,
  });
  const [isSyncingExtension, setIsSyncingExtension] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [fileProgressText, setFileProgressText] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<AudioLevels>({
    micRms: 0,
    tabRms: 0,
    micSpeaking: false,
    tabSpeaking: false,
  });
  const [interims, setInterims] = useState<Record<string, InterimTranscript>>(
    {},
  );
  const [modelProgress, setModelProgress] = useState<ModelLoadProgress>({
    status: 'idle',
  });
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [activeMeetSpeaker, setActiveMeetSpeaker] = useState<string | null>(
    null,
  );

  const [showExportModal, setShowExportModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showDeployModal, setShowDeployModal] = useState(false);

  const workerRef = useRef<WhisperWorkerClient | null>(null);
  const captureRef = useRef<LiveAudioCapture | null>(null);
  const timerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);
  const settingsRef = useRef<AppSettings>(settings);
  const activeSessionIdRef = useRef<string>(activeSessionId);
  const activeMeetSpeakerRef = useRef<string | null>(activeMeetSpeaker);

  settingsRef.current = settings;
  activeSessionIdRef.current = activeSessionId;
  activeMeetSpeakerRef.current = activeMeetSpeaker;

  // Bootstrap IndexedDB state + Whisper worker
  useEffect(() => {
    const client = new WhisperWorkerClient((progress) => {
      setModelProgress(progress);
    });
    workerRef.current = client;

    void (async () => {
      const [loadedSettings, loadedSessions] = await Promise.all([
        loadSettings(),
        listSessions(),
      ]);
      setSettings(loadedSettings);

      if (loadedSessions.length > 0) {
        setSessions(loadedSessions);
        setActiveSessionId(loadedSessions[0].id);
        setMode(getInitialMode() ?? loadedSessions[0].source);
      } else {
        const startMode = getInitialMode() ?? 'gmeet';
        const fresh = createEmptySession(startMode, loadedSettings);
        setSessions([fresh]);
        setActiveSessionId(fresh.id);
        await saveSession(fresh);
      }
    })();

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      void captureRef.current?.stop();
      client.dispose();
    };
  }, []);

  const persistUpdatedSession = useCallback(
    (
      sessionId: string,
      updater: (prev: TranscriptSession) => TranscriptSession,
    ) => {
      setSessions((prevList) => {
        const nextList = prevList.map((s) => {
          if (s.id !== sessionId) return s;
          const updated = updater(s);
          void saveSession(updated);
          return updated;
        });
        return nextList;
      });
    },
    [],
  );

  // Two-way Chrome extension bridge (handshake, commands, imports, and mode switching)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') {
        return;
      }

      const status = parseExtensionStatus(event.data);
      if (status) {
        setExtensionStatus(status);
        return;
      }

      const cmdResult = parseExtensionCommandResult(event.data);
      if (cmdResult) {
        setIsSyncingExtension(false);
        if (!cmdResult.ok && cmdResult.error) {
          setErrorBanner(cmdResult.error);
        } else if (typeof cmdResult.observing === 'boolean') {
          setExtensionStatus((prev) => ({
            ...prev,
            meetAutoSync: Boolean(cmdResult.observing),
          }));
        }
        return;
      }

      const raw = event.data as Record<string, unknown>;
      if (
        raw.type === 'OPENTRANSCRIBE_SWITCH_MODE' &&
        (raw.mode === 'gmeet' ||
          raw.mode === 'youtube' ||
          raw.mode === 'file' ||
          raw.mode === 'mic')
      ) {
        setMode(raw.mode);
        setActiveView('dashboard');
        return;
      }

      const payload = parseExtensionPayload(event.data);
      if (!payload) return;

      if (payload.source === 'gmeet-speaker' && payload.speakerName) {
        setActiveMeetSpeaker(payload.speakerName);
        return;
      }

      if (payload.source === 'youtube-captions' && payload.segments?.length) {
        const now = Date.now();
        const segments: TranscriptSegment[] = payload.segments.map((seg) => ({
          id: crypto.randomUUID(),
          speaker: seg.speaker || 'YouTube',
          channel: 'caption',
          startMs: seg.startMs,
          endMs: seg.endMs,
          text: seg.text,
          createdAt: now,
        }));
        const lastEnd = segments[segments.length - 1]?.endMs ?? 0;

        const importedSession: TranscriptSession = {
          id: crypto.randomUUID(),
          title: payload.title || 'YouTube Captions Import',
          source: 'youtube-captions',
          sourceUrl: payload.sourceUrl,
          modelId: 'youtube-captions',
          language: 'auto',
          createdAt: now,
          updatedAt: now,
          durationMs: lastEnd,
          segments,
        };

        setSessions((prev) => [importedSession, ...prev]);
        setActiveSessionId(importedSession.id);
        setMode('youtube');
        setActiveView('dashboard');
        void saveSession(importedSession);
      }
    };

    window.addEventListener('message', onMessage);
    notifyDashboardReady();
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!isSyncingExtension) return;
    const id = window.setTimeout(() => {
      setIsSyncingExtension(false);
    }, 12_000);
    return () => window.clearTimeout(id);
  }, [isSyncingExtension]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ??
    sessions[0] ??
    createEmptySession(mode, settings);

  // Mirror active session & live recording status to the Extension Side Panel
  useEffect(() => {
    if (!extensionStatus.connected) return;
    broadcastDashboardState({
      title: activeSession.title,
      isRecording,
      isPaused,
      elapsedMs,
      activeMeetSpeaker,
      segments: activeSession.segments,
    });
  }, [
    extensionStatus.connected,
    activeSession.id,
    activeSession.title,
    activeSession.segments,
    isRecording,
    isPaused,
    elapsedMs,
    activeMeetSpeaker,
  ]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      captureRef.current?.setEchoGuard(next.echoGuard);
      return next;
    });
  }, []);

  const ensureModelLoaded = useCallback(async () => {
    const worker = workerRef.current;
    if (!worker) throw new Error('Worker not initialized');
    await worker.loadModel(
      settingsRef.current.modelId,
      settingsRef.current.preferredDevice,
      settingsRef.current.transformersCdnUrl,
    );
  }, []);

  const appendSegment = useCallback(
    (
      sessionId: string,
      channel: SpeakerChannel,
      speaker: string,
      startMs: number,
      endMs: number,
      rawText: string,
    ) => {
      const cleaned = cleanTranscriptText(rawText);
      if (!cleaned) return;

      const segment: TranscriptSegment = {
        id: crypto.randomUUID(),
        speaker,
        channel,
        startMs,
        endMs,
        text: cleaned,
        createdAt: Date.now(),
      };

      persistUpdatedSession(sessionId, (prev) => ({
        ...prev,
        updatedAt: Date.now(),
        durationMs: Math.max(prev.durationMs, endMs),
        segments: [...prev.segments, segment],
      }));
    },
    [persistUpdatedSession],
  );

  const handleStopLive = useCallback(async () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setIsPaused(false);
    setInterims({});
    workerRef.current?.clearPendingInterims();
    await captureRef.current?.stop();
  }, []);

  const handleStartLive = useCallback(async () => {
    setErrorBanner(null);

    try {
      await ensureModelLoaded();

      let targetSessionId = activeSessionIdRef.current;
      const current = sessions.find((s) => s.id === targetSessionId);
      if (!current || (current.segments.length > 0 && current.source !== mode)) {
        const fresh = createEmptySession(mode, settingsRef.current);
        setSessions((prev) => [fresh, ...prev]);
        setActiveSessionId(fresh.id);
        targetSessionId = fresh.id;
        await saveSession(fresh);
      } else {
        persistUpdatedSession(targetSessionId, (prev) => ({
          ...prev,
          source: mode,
          modelId: settingsRef.current.modelId,
          language: settingsRef.current.language,
        }));
      }

      const capture = new LiveAudioCapture({
        onLevels: (nextLevels) => setLevels(nextLevels),
        onStreamEnded: () => {
          void handleStopLive();
        },
        onUtterance: (channel, utterance) => {
          const worker = workerRef.current;
          if (!worker) return;

          const speakerLabel =
            channel === 'mic'
              ? settingsRef.current.youLabel
              : mode === 'gmeet' && activeMeetSpeakerRef.current
                ? activeMeetSpeakerRef.current
                : mode === 'youtube'
                  ? 'YouTube'
                  : settingsRef.current.remoteLabel;

          void worker
            .transcribe({
              samples: utterance.samples,
              language: settingsRef.current.language,
              channel,
              speaker: speakerLabel,
              startMs: utterance.startMs,
              endMs: utterance.endMs,
              isFinal: utterance.isFinal,
            })
            .then((res) => {
              if (!res.isFinal) {
                if (res.text) {
                  setInterims((prev) => ({
                    ...prev,
                    [channel]: {
                      channel,
                      speaker: res.speaker,
                      text: res.text,
                      startMs: res.startMs,
                    },
                  }));
                }
                return;
              }

              setInterims((prev) => {
                const next = { ...prev };
                delete next[channel];
                return next;
              });

              appendSegment(
                targetSessionId,
                channel,
                res.speaker,
                res.startMs,
                res.endMs,
                res.text,
              );
            })
            .catch((err) => {
              setErrorBanner(
                err instanceof Error ? err.message : String(err),
              );
            });
        },
      });

      captureRef.current = capture;
      const startInfo = await capture.start({
        captureTab: mode === 'gmeet' || mode === 'youtube',
        captureMic: mode === 'gmeet' || mode === 'mic',
        echoGuard: settingsRef.current.echoGuard,
      });

      if (startInfo.tabLabel) {
        persistUpdatedSession(targetSessionId, (prev) => ({
          ...prev,
          title: startInfo.tabLabel || prev.title,
        }));
      }

      recordingStartRef.current = Date.now();
      setElapsedMs(0);
      setIsRecording(true);
      setIsPaused(false);

      timerRef.current = window.setInterval(() => {
        setElapsedMs(Date.now() - recordingStartRef.current);
      }, 500);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
      await handleStopLive();
    }
  }, [
    appendSegment,
    ensureModelLoaded,
    handleStopLive,
    mode,
    persistUpdatedSession,
    sessions,
  ]);

  const handleSelectFile = useCallback(
    async (file: File) => {
      setErrorBanner(null);
      setIsProcessingFile(true);
      setFileProgressText(`Decoding ${file.name} locally...`);

      try {
        await ensureModelLoaded();
        const { samples16k, durationMs } = await decodeMediaFileTo16kHz(file);
        const chunks = sliceAudioChunks(samples16k, 25, 3);

        const now = Date.now();
        const fileSession: TranscriptSession = {
          id: crypto.randomUUID(),
          title: file.name,
          source: 'file',
          modelId: settingsRef.current.modelId,
          language: settingsRef.current.language,
          createdAt: now,
          updatedAt: now,
          durationMs,
          segments: [],
        };

        setSessions((prev) => [fileSession, ...prev]);
        setActiveSessionId(fileSession.id);
        await saveSession(fileSession);

        const worker = workerRef.current;
        if (!worker) throw new Error('Whisper worker unavailable');

        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          setFileProgressText(
            `Transcribing ${file.name} (${i + 1}/${chunks.length} segments)...`,
          );

          const res = await worker.transcribe({
            samples: chunk.samples,
            language: settingsRef.current.language,
            channel: 'file',
            speaker: 'Audio',
            startMs: chunk.startMs,
            endMs: chunk.endMs,
            isFinal: true,
            returnChunks: true,
          });

          if (res.chunks && res.chunks.length > 0) {
            for (const sub of res.chunks) {
              appendSegment(
                fileSession.id,
                'file',
                'Audio',
                sub.startMs,
                sub.endMs,
                sub.text,
              );
            }
          } else if (res.text) {
            appendSegment(
              fileSession.id,
              'file',
              'Audio',
              chunk.startMs,
              chunk.endMs,
              res.text,
            );
          }
        }

        setFileProgressText(null);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : String(err));
        setFileProgressText(null);
      } finally {
        setIsProcessingFile(false);
      }
    },
    [appendSegment, ensureModelLoaded],
  );

  const handleNewSession = () => {
    if (isRecording) return;
    const fresh = createEmptySession(mode, settings);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    void saveSession(fresh);
  };

  const handleDeleteSession = (id: string) => {
    if (isRecording && id === activeSessionId) return;
    void deleteSession(id);
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptySession(mode, settings);
        void saveSession(fresh);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleSwitchView = (nextView: ActivePageView) => {
    setActiveView(nextView);
    if (nextView === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const dashboardWorkspace = (
    <div className="flex min-h-0 h-full flex-1 w-full overflow-hidden bg-[#faf6ef]/65 text-[#1c1917]">
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSession.id}
        searchQuery={sidebarSearch}
        onSearchChange={setSidebarSearch}
        onSelectSession={(id) => {
          if (isRecording) return;
          setActiveSessionId(id);
          const found = sessions.find((s) => s.id === id);
          if (found) setMode(found.source);
        }}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenDeployGuide={() => setShowDeployModal(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        {errorBanner && (
          <div className="flex items-center justify-between gap-3 border-b border-rose-700/40 bg-rose-100/80 px-5 py-2.5 font-micro text-xs text-rose-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded p-1 hover:bg-rose-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <CaptureControls
          mode={mode}
          onModeChange={(nextMode) => setMode(nextMode)}
          isRecording={isRecording}
          isPaused={isPaused}
          isProcessingFile={isProcessingFile}
          fileProgressText={fileProgressText}
          elapsedMs={elapsedMs}
          levels={levels}
          settings={settings}
          modelProgress={modelProgress}
          activeMeetSpeaker={activeMeetSpeaker}
          extensionStatus={extensionStatus}
          isSyncingExtension={isSyncingExtension}
          onUpdateSettings={handleUpdateSettings}
          onStartLive={() => void handleStartLive()}
          onTogglePause={() => {
            const next = !isPaused;
            setIsPaused(next);
            captureRef.current?.setPaused(next);
          }}
          onStopLive={() => void handleStopLive()}
          onSelectFile={(file) => void handleSelectFile(file)}
          onPreloadModel={() => {
            setErrorBanner(null);
            void ensureModelLoaded().catch((err) => {
              setErrorBanner(err instanceof Error ? err.message : String(err));
            });
          }}
          onImportYouTubeFromExtension={() => {
            setErrorBanner(null);
            setIsSyncingExtension(true);
            sendExtensionCommand('grab-youtube');
          }}
          onToggleMeetSync={() => {
            setErrorBanner(null);
            setIsSyncingExtension(true);
            sendExtensionCommand('sync-meet-speaker', {
              enabled: !extensionStatus.meetAutoSync,
            });
          }}
          onRefreshExtension={() => {
            notifyDashboardReady();
            sendExtensionCommand('refresh-status');
          }}
        />

        <TranscriptView
          session={activeSession}
          interims={interims}
          autoScroll={settings.autoScroll}
          onToggleAutoScroll={() =>
            handleUpdateSettings({ autoScroll: !settings.autoScroll })
          }
          onRenameSession={(title) =>
            persistUpdatedSession(activeSession.id, (prev) => ({
              ...prev,
              title,
              updatedAt: Date.now(),
            }))
          }
          onUpdateSegment={(segmentId, text) =>
            persistUpdatedSession(activeSession.id, (prev) => ({
              ...prev,
              updatedAt: Date.now(),
              segments: prev.segments.map((seg) =>
                seg.id === segmentId ? { ...seg, text } : seg,
              ),
            }))
          }
          onRenameSpeaker={(segmentId, newSpeaker, applyAll) =>
            persistUpdatedSession(activeSession.id, (prev) => {
              const target = prev.segments.find((s) => s.id === segmentId);
              if (!target) return prev;
              const oldSpeaker = target.speaker;
              return {
                ...prev,
                updatedAt: Date.now(),
                segments: prev.segments.map((seg) => {
                  if (applyAll ? seg.speaker === oldSpeaker : seg.id === segmentId) {
                    return { ...seg, speaker: newSpeaker };
                  }
                  return seg;
                }),
              };
            })
          }
          onDeleteSegment={(segmentId) =>
            persistUpdatedSession(activeSession.id, (prev) => ({
              ...prev,
              updatedAt: Date.now(),
              segments: prev.segments.filter((seg) => seg.id !== segmentId),
            }))
          }
          onOpenExport={() => setShowExportModal(true)}
        />
      </main>
    </div>
  );

  return (
    <div
      className={
        activeView === 'home'
          ? 'editorial-grid flex min-h-screen flex-col text-[#1c1917]'
          : 'editorial-grid flex h-screen min-h-[640px] flex-col overflow-hidden text-[#1c1917]'
      }
    >
      <EditorialHeader
        activeView={activeView}
        onSwitchView={handleSwitchView}
        sessionCount={sessions.length}
        extensionConnected={extensionStatus.connected}
      />

      {activeView === 'home' ? (
        <HomePage
          onOpenDashboard={() => setActiveView('dashboard')}
          dashboardEmbed={dashboardWorkspace}
        />
      ) : (
        <div className="flex min-h-[580px] flex-1 w-full overflow-hidden">
          {dashboardWorkspace}
        </div>
      )}

      {showExportModal && (
        <ExportModal
          session={activeSession}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          onSave={(next) => handleUpdateSettings(next)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showDeployModal && (
        <DeployGuideModal onClose={() => setShowDeployModal(false)} />
      )}
    </div>
  );
}

export default App;
