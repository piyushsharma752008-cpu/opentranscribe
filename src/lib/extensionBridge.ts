import type { ExtensionImportPayload } from '../types/transcript';

/**
 * Validates payloads sent by the optional companion Chrome extension via
 * window.postMessage or URL hash parameters.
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
        .filter((seg): seg is Record<string, unknown> => Boolean(seg && typeof seg === 'object'))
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
