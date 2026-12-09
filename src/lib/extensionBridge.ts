import type {
  ExtensionCommandResult,
  ExtensionImportPayload,
  ExtensionStatus,
  TranscriptSegment,
} from '../types/transcript';

/**
 * Validates payloads sent by the companion Chrome extension via window.postMessage.
 */
export function parseExtensionPayload(
  data: unknown,
): ExtensionImportPayload | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as Record<string, unknown>;
  if (candidate.type !== 'OPENTRANSCRIBE_IMPORT') return null;
  if (candidate.version !== 1) return null;
  if (
    candidate.source !== 'youtube-captions' &&
    candidate.source !== 'gmeet-speaker'
  ) {
    return null;
  }

  const segments = Array.isArray(candidate.segments)
    ? candidate.segments
        .filter((seg): seg is Record<string, unknown> =>
          Boolean(seg && typeof seg === 'object'),
        )
        .map((seg) => ({
          startMs: typeof seg.startMs === 'number' ? seg.startMs : 0,
          endMs: typeof seg.endMs === 'number' ? seg.endMs : 0,
          text: typeof seg.text === 'string' ? seg.text.trim() : '',
          speaker: typeof seg.speaker === 'string' ? seg.speaker : undefined,
        }))
        .filter((seg) => seg.text.length > 0)
    : undefined;

  return {
    type: 'OPENTRANSCRIBE_IMPORT',
    version: 1,
    source: candidate.source,
    title: typeof candidate.title === 'string' ? candidate.title : undefined,
    sourceUrl:
      typeof candidate.sourceUrl === 'string' ? candidate.sourceUrl : undefined,
    speakerName:
      typeof candidate.speakerName === 'string'
        ? candidate.speakerName
        : undefined,
    segments,
  };
}

export function parseExtensionStatus(data: unknown): ExtensionStatus | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as Record<string, unknown>;
  if (candidate.type !== 'OPENTRANSCRIBE_EXT_STATUS') return null;

  return {
    connected: Boolean(candidate.connected),
    extVersion:
      typeof candidate.extVersion === 'string'
        ? candidate.extVersion
        : undefined,
    hasYouTubeTab: Boolean(candidate.hasYouTubeTab),
    youtubeTitle:
      typeof candidate.youtubeTitle === 'string' ? candidate.youtubeTitle : null,
    hasMeetTab: Boolean(candidate.hasMeetTab),
    meetTitle:
      typeof candidate.meetTitle === 'string' ? candidate.meetTitle : null,
    meetAutoSync: Boolean(candidate.meetAutoSync),
  };
}

export function parseExtensionCommandResult(
  data: unknown,
): ExtensionCommandResult | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as Record<string, unknown>;
  if (candidate.type !== 'OPENTRANSCRIBE_EXT_RESULT') return null;

  return {
    requestId:
      typeof candidate.requestId === 'string' ? candidate.requestId : '',
    ok: Boolean(candidate.ok),
    message:
      typeof candidate.message === 'string' ? candidate.message : undefined,
    error: typeof candidate.error === 'string' ? candidate.error : undefined,
    observing:
      typeof candidate.observing === 'boolean'
        ? candidate.observing
        : undefined,
  };
}

export function notifyDashboardReady(): void {
  if (typeof window === 'undefined') return;
  window.postMessage(
    { type: 'OPENTRANSCRIBE_DASHBOARD_READY' },
    window.location.origin,
  );
}

export function sendExtensionCommand(
  action: 'refresh-status' | 'grab-youtube' | 'sync-meet-speaker',
  extra: Record<string, unknown> = {},
): string {
  const requestId = `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  if (typeof window !== 'undefined') {
    window.postMessage(
      {
        type: 'OPENTRANSCRIBE_EXT_CMD',
        requestId,
        action,
        ...extra,
      },
      window.location.origin,
    );
  }
  return requestId;
}

export function broadcastDashboardState(state: {
  title: string;
  isRecording: boolean;
  isPaused: boolean;
  elapsedMs: number;
  activeMeetSpeaker: string | null;
  segments: TranscriptSegment[];
}): void {
  if (typeof window === 'undefined') return;
  window.postMessage(
    {
      type: 'OPENTRANSCRIBE_DASHBOARD_STATE',
      state: {
        ...state,
        segments: state.segments.slice(-80).map((s) => ({
          id: s.id,
          speaker: s.speaker,
          startMs: s.startMs,
          text: s.text,
        })),
      },
    },
    window.location.origin,
  );
}
