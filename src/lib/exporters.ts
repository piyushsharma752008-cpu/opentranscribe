import type { TranscriptSession } from '../types/transcript';
import { formatTimestamp } from './textFilters';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)},${pad3(millis)}`;
}

export function formatVttTime(ms: number): string {
  return formatSrtTime(ms).replace(',', '.');
}

export function exportToMarkdown(session: TranscriptSession): string {
  const created = new Date(session.createdAt).toLocaleString();
  const lines: string[] = [
    `# ${session.title}`,
    '',
    `- **Source:** ${session.source}`,
    `- **Date:** ${created}`,
    `- **Model:** ${session.modelId}`,
    `- **Duration:** ${formatTimestamp(session.durationMs)}`,
    ...(session.sourceUrl ? [`- **URL:** ${session.sourceUrl}`] : []),
    '',
    '## Transcript',
    '',
  ];

  for (const seg of session.segments) {
    lines.push(
      `- **[${formatTimestamp(seg.startMs)}] ${seg.speaker}:** ${seg.text}`,
    );
  }

  return lines.join('\n');
}

export function exportToTxt(session: TranscriptSession): string {
  const lines = [
    `${session.title}`,
    `Date: ${new Date(session.createdAt).toLocaleString()} | Source: ${session.source}`,
    '='.repeat(60),
    '',
  ];

  for (const seg of session.segments) {
    lines.push(`[${formatTimestamp(seg.startMs)}] ${seg.speaker}: ${seg.text}`);
  }

  return lines.join('\n');
}

export function exportToSrt(session: TranscriptSession): string {
  return session.segments
    .map((seg, idx) => {
      const start = formatSrtTime(seg.startMs);
      const end = formatSrtTime(Math.max(seg.endMs, seg.startMs + 800));
      return `${idx + 1}\n${start} --> ${end}\n[${seg.speaker}] ${seg.text}`;
    })
    .join('\n\n');
}

export function exportToVtt(session: TranscriptSession): string {
  const cues = session.segments
    .map((seg) => {
      const start = formatVttTime(seg.startMs);
      const end = formatVttTime(Math.max(seg.endMs, seg.startMs + 800));
      return `${start} --> ${end}\n<v ${seg.speaker}>${seg.text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${cues}`;
}

export function exportToJson(session: TranscriptSession): string {
  return JSON.stringify(session, null, 2);
}

export interface LocalTranscriptAnalysis {
  wordCount: number;
  segmentCount: number;
  speakerBreakdown: Array<{ speaker: string; segments: number; words: number }>;
  actionItems: Array<{ speaker: string; timestamp: string; text: string }>;
  questions: Array<{ speaker: string; timestamp: string; text: string }>;
  topKeywords: string[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'that', 'have', 'for', 'not', 'with', 'you', 'this', 'but',
  'his', 'from', 'they', 'say', 'her', 'she', 'will', 'one', 'all', 'would',
  'there', 'their', 'what', 'about', 'which', 'when', 'make', 'can', 'like',
  'time', 'just', 'know', 'take', 'into', 'year', 'your', 'good', 'some',
  'could', 'them', 'see', 'other', 'than', 'then', 'now', 'look', 'only',
  'come', 'its', 'over', 'think', 'also', 'back', 'after', 'use', 'two',
  'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want',
  'because', 'any', 'these', 'give', 'day', 'most', 'very', 'are', 'was',
  'were', 'been', 'being', 'has', 'had', 'did', 'does', 'doing', 'yeah',
  'okay', 'right', 'going', 'really', 'actually', 'basically', 'kind', 'sort',
]);

const ACTION_PATTERN =
  /\b(need to|we should|i will|i'll|we'll|we will|todo|to-do|action item|follow up|follow-up|make sure|remember to|schedule|send|share|deadline|by tomorrow|by monday|by friday|next step|assign)\b/i;

/**
 * Zero-cost deterministic local insight extractor (runs instantaneously without an LLM).
 */
export function analyzeTranscriptLocally(
  session: TranscriptSession,
): LocalTranscriptAnalysis {
  const speakerMap = new Map<string, { segments: number; words: number }>();
  const wordFreq = new Map<string, number>();
  const actionItems: LocalTranscriptAnalysis['actionItems'] = [];
  const questions: LocalTranscriptAnalysis['questions'] = [];

  let totalWords = 0;

  for (const seg of session.segments) {
    const tokens = seg.text
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);
    totalWords += tokens.length;

    const currentSpeaker = speakerMap.get(seg.speaker) ?? {
      segments: 0,
      words: 0,
    };
    currentSpeaker.segments += 1;
    currentSpeaker.words += tokens.length;
    speakerMap.set(seg.speaker, currentSpeaker);

    for (const token of tokens) {
      const normalized = token.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalized.length >= 4 && !STOP_WORDS.has(normalized)) {
        wordFreq.set(normalized, (wordFreq.get(normalized) ?? 0) + 1);
      }
    }

    const timestamp = formatTimestamp(seg.startMs);
    if (ACTION_PATTERN.test(seg.text)) {
      actionItems.push({ speaker: seg.speaker, timestamp, text: seg.text });
    }
    if (seg.text.includes('?')) {
      questions.push({ speaker: seg.speaker, timestamp, text: seg.text });
    }
  }

  const topKeywords = [...wordFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  const speakerBreakdown = [...speakerMap.entries()]
    .map(([speaker, stats]) => ({ speaker, ...stats }))
    .sort((a, b) => b.words - a.words);

  return {
    wordCount: totalWords,
    segmentCount: session.segments.length,
    speakerBreakdown,
    actionItems: actionItems.slice(0, 15),
    questions: questions.slice(0, 15),
    topKeywords,
  };
}

export function buildSummaryPrompt(session: TranscriptSession): string {
  const transcriptBody = session.segments
    .map((s) => `[${formatTimestamp(s.startMs)}] ${s.speaker}: ${s.text}`)
    .join('\n');

  return [
    `Summarize the following ${session.source} transcript cleanly.`,
    'Include:',
    '1. Executive summary (3-5 bullets)',
    '2. Key decisions made',
    '3. Action items (owner + task if mentioned)',
    '4. Open questions / unresolved topics',
    '',
    `Title: ${session.title}`,
    '',
    'Transcript:',
    transcriptBody,
  ].join('\n');
}
