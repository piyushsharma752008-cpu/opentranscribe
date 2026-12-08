const HALLUCINATION_PATTERNS: RegExp[] = [
  /^\[.*\]$/,
  /^\(.*\)$/,
  /^thank you( very much)?( for watching)?[.!]*$/i,
  /^thanks for watching[.!]*$/i,
  /^please subscribe( to my channel)?[.!]*$/i,
  /^like and subscribe[.!]*$/i,
  /^subtitles by .+$/i,
  /^amara\.org$/i,
  /^bye[.!]*$/i,
  /^you$/i,
  /^\.+$/,
];

/**
 * Removes common Whisper silence artifacts, bracketed sound tags, and
 * runaway token-repetition loops.
 */
export function cleanTranscriptText(raw: string): string {
  let text = raw
    .replace(/\[BLANK_AUDIO\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  for (const pattern of HALLUCINATION_PATTERNS) {
    if (pattern.test(text)) {
      return '';
    }
  }

  // Detect severe phrase/word repetition hallucinations (e.g. "okay okay okay okay okay")
  const words = text.toLowerCase().split(/\s+/);
  if (words.length >= 6) {
    const uniqueRatio = new Set(words).size / words.length;
    if (uniqueRatio <= 0.22) {
      return '';
    }
  }

  return text;
}

export function formatTimestamp(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
      2,
      '0',
    )}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
