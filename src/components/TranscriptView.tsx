import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  ListChecks,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  analyzeTranscriptLocally,
  buildSummaryPrompt,
} from '../lib/exporters';
import { formatTimestamp } from '../lib/textFilters';
import type {
  InterimTranscript,
  SpeakerChannel,
  TranscriptSegment,
  TranscriptSession,
} from '../types/transcript';

interface TranscriptViewProps {
  session: TranscriptSession;
  interims: Record<string, InterimTranscript>;
  autoScroll: boolean;
  onToggleAutoScroll: () => void;
  onRenameSession: (title: string) => void;
  onUpdateSegment: (segmentId: string, text: string) => void;
  onRenameSpeaker: (
    segmentId: string,
    newSpeaker: string,
    applyToAllWithSameName: boolean,
  ) => void;
  onDeleteSegment: (segmentId: string) => void;
  onOpenExport: () => void;
}

function getSpeakerBadgeStyle(channel: SpeakerChannel): string {
  switch (channel) {
    case 'mic':
      return 'border-[#c2410c] bg-[#c2410c] text-[#faf6ef]';
    case 'tab':
      return 'border-[#1c1917] bg-[#1c1917] text-[#faf6ef]';
    case 'caption':
      return 'border-[#c2410c] bg-transparent text-[#c2410c]';
    case 'file':
    default:
      return 'border-[#1c1917] bg-transparent text-[#1c1917]';
  }
}

export function TranscriptView({
  session,
  interims,
  autoScroll,
  onToggleAutoScroll,
  onRenameSession,
  onUpdateSegment,
  onRenameSpeaker,
  onDeleteSegment,
  onOpenExport,
}: TranscriptViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showInsights, setShowInsights] = useState(false);
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingSpeakerSeg, setEditingSpeakerSeg] =
    useState<TranscriptSegment | null>(null);
  const [speakerDraft, setSpeakerDraft] = useState('');
  const [applySpeakerToAll, setApplySpeakerToAll] = useState(true);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  const analysis = useMemo(() => analyzeTranscriptLocally(session), [session]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleSegments = normalizedQuery
    ? session.segments.filter(
        (seg) =>
          seg.text.toLowerCase().includes(normalizedQuery) ||
          seg.speaker.toLowerCase().includes(normalizedQuery),
      )
    : session.segments;

  const activeInterims = Object.values(interims).filter((item) =>
    Boolean(item.text.trim()),
  );

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session.segments.length, activeInterims.length, autoScroll]);

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(buildSummaryPrompt(session));
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Main Transcript Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Session Sub-Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1917]/25 bg-[#faf6ef]/70 px-5 py-3">
          <input
            type="text"
            aria-label="Session Title"
            value={session.title}
            onChange={(e) => onRenameSession(e.target.value)}
            className="min-w-[200px] flex-1 bg-transparent font-editorial text-lg font-bold text-[#1c1917] outline-none focus:underline focus:decoration-[#c2410c]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#1c1917]/50" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter lines..."
                className="surface-input w-40 rounded-full border border-[#1c1917]/60 py-1 pr-2.5 pl-8 font-micro text-xs text-[#1c1917] placeholder-[#1c1917]/45 outline-none focus:border-[#c2410c]"
              />
            </div>

            <button
              type="button"
              onClick={onToggleAutoScroll}
              className={`rounded-full border px-3 py-1 font-micro text-xs font-medium transition ${
                autoScroll
                  ? 'border-[#c2410c] bg-[#c2410c]/15 text-[#c2410c]'
                  : 'border-[#1c1917]/40 bg-transparent text-[#1c1917]/70 hover:border-[#1c1917]'
              }`}
            >
              Auto-scroll: {autoScroll ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => setShowInsights((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-micro text-xs font-semibold transition ${
                showInsights
                  ? 'border-[#c2410c] bg-[#c2410c] text-[#faf6ef]'
                  : 'border-[#1c1917] bg-transparent text-[#1c1917] hover:bg-[#1c1917] hover:text-[#faf6ef]'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              Insights ({analysis.actionItems.length})
            </button>

            <button
              type="button"
              disabled={session.segments.length === 0}
              onClick={onOpenExport}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-3.5 py-1 font-editorial text-xs font-bold text-[#faf6ef] transition hover:bg-[#c2410c] disabled:opacity-35"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
          </div>
        </div>

        {/* Speaker Rename Bar */}
        {editingSpeakerSeg && (
          <div className="surface-editorial flex flex-wrap items-center gap-3 border-b border-[#1c1917]/30 px-5 py-2.5 font-micro text-xs">
            <UserCheck className="h-4 w-4 text-[#c2410c]" />
            <span className="text-[#1c1917]">
              Rename <strong>{editingSpeakerSeg.speaker}</strong>:
            </span>
            <input
              type="text"
              autoFocus
              value={speakerDraft}
              onChange={(e) => setSpeakerDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && speakerDraft.trim()) {
                  onRenameSpeaker(
                    editingSpeakerSeg.id,
                    speakerDraft.trim(),
                    applySpeakerToAll,
                  );
                  setEditingSpeakerSeg(null);
                } else if (e.key === 'Escape') {
                  setEditingSpeakerSeg(null);
                }
              }}
              className="rounded-full border border-[#1c1917] bg-white/80 px-3 py-1 text-xs text-[#1c1917] outline-none focus:border-[#c2410c]"
            />
            <label className="flex items-center gap-1.5 text-[#57534e]">
              <input
                type="checkbox"
                checked={applySpeakerToAll}
                onChange={(e) => setApplySpeakerToAll(e.target.checked)}
                className="accent-[#c2410c]"
              />
              Apply to all &quot;{editingSpeakerSeg.speaker}&quot; lines
            </label>
            <button
              type="button"
              onClick={() => {
                if (speakerDraft.trim()) {
                  onRenameSpeaker(
                    editingSpeakerSeg.id,
                    speakerDraft.trim(),
                    applySpeakerToAll,
                  );
                }
                setEditingSpeakerSeg(null);
              }}
              className="rounded-full bg-[#c2410c] px-3 py-1 font-bold text-[#faf6ef]"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditingSpeakerSeg(null)}
              className="text-[#1c1917]/60 hover:text-[#1c1917]"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Transcript Lines Feed */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {visibleSegments.length === 0 && activeInterims.length === 0 ? (
            <div className="surface-editorial mx-auto mt-10 max-w-lg rounded-md border border-[#1c1917]/40 p-7 text-center">
              <img
                src="./assets/spot-boom-mic.png"
                alt="Studio microphone engraving"
                className="mx-auto h-20 w-auto select-none mix-blend-multiply"
              />
              <h2 className="mt-3 font-editorial text-lg font-bold text-[#1c1917]">
                Zero-Server Transcription Ready
              </h2>
              <p className="mt-2 font-editorial text-sm leading-relaxed text-[#57534e]">
                Start live capture from <strong>Google Meet</strong>,{' '}
                <strong>YouTube</strong>, or your <strong>Microphone</strong>,
                or drop a media file above. Whisper AI runs locally inside your
                browser and saves every transcript on this device.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/15">
              {visibleSegments.map((seg) => {
                const isEditing = editingSegmentId === seg.id;
                return (
                  <div
                    key={seg.id}
                    className="group py-3 transition hover:bg-white/35 px-2 rounded"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSpeakerSeg(seg);
                            setSpeakerDraft(seg.speaker);
                          }}
                          title="Click to rename speaker"
                          className={`rounded-full border px-2.5 py-0.5 font-micro text-[10px] font-bold uppercase tracking-wider transition hover:opacity-85 ${getSpeakerBadgeStyle(
                            seg.channel,
                          )}`}
                        >
                          {seg.speaker}
                        </button>
                        <span className="font-micro text-[11px] font-medium tabular-nums text-[#57534e]">
                          {formatTimestamp(seg.startMs)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          title="Edit line"
                          onClick={() => {
                            setEditingSegmentId(seg.id);
                            setEditingText(seg.text);
                          }}
                          className="rounded p-1 text-[#1c1917]/55 hover:bg-[#1c1917]/10 hover:text-[#1c1917]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete line"
                          onClick={() => onDeleteSegment(seg.id)}
                          className="rounded p-1 text-[#1c1917]/55 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          autoFocus
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onUpdateSegment(seg.id, editingText.trim());
                              setEditingSegmentId(null);
                            } else if (e.key === 'Escape') {
                              setEditingSegmentId(null);
                            }
                          }}
                          className="flex-1 rounded-full border border-[#c2410c] bg-white px-3.5 py-1.5 font-editorial text-sm text-[#1c1917] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSegment(seg.id, editingText.trim());
                            setEditingSegmentId(null);
                          }}
                          className="rounded-full bg-[#c2410c] p-1.5 text-[#faf6ef]"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSegmentId(null)}
                          className="rounded-full border border-[#1c1917] p-1.5 text-[#1c1917]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1.5 font-editorial text-[15px] leading-relaxed text-[#1c1917]">
                        {seg.text}
                      </p>
                    )}
                  </div>
                );
              })}

              {/* Interim Live Utterances */}
              {activeInterims.map((item) => (
                <div
                  key={`interim-${item.channel}`}
                  className="mt-2 rounded-md border border-dashed border-[#c2410c] bg-[#c2410c]/8 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-micro text-[10px] font-bold uppercase ${getSpeakerBadgeStyle(
                        item.channel,
                      )}`}
                    >
                      {item.speaker} (listening...)
                    </span>
                    <span className="font-micro text-[11px] tabular-nums text-[#57534e]">
                      {formatTimestamp(item.startMs)}
                    </span>
                  </div>
                  <p className="mt-1.5 font-editorial text-[15px] italic leading-relaxed text-[#1c1917]/80">
                    {item.text}
                  </p>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* Zero-Cost Local Insights Drawer */}
      {showInsights && (
        <aside className="surface-editorial w-80 shrink-0 overflow-y-auto border-l border-[#1c1917]/30 p-4">
          <div className="flex items-center justify-between border-b border-[#1c1917] pb-2.5">
            <h3 className="font-editorial text-sm font-bold text-[#1c1917]">
              Local Insights
            </h3>
            <button
              type="button"
              onClick={() => setShowInsights(false)}
              className="rounded p-1 text-[#1c1917]/60 hover:text-[#1c1917]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 font-editorial text-xs italic text-[#57534e]">
            Extracted deterministically in your browser — $0 AI usage.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 border-b border-[#1c1917]/25 pb-3">
            <div className="rounded border border-[#1c1917]/30 bg-white/50 p-2.5">
              <div className="font-micro text-[10px] uppercase text-[#57534e]">
                Words
              </div>
              <div className="mt-0.5 font-editorial text-lg font-bold text-[#1c1917]">
                {analysis.wordCount}
              </div>
            </div>
            <div className="rounded border border-[#1c1917]/30 bg-white/50 p-2.5">
              <div className="font-micro text-[10px] uppercase text-[#57534e]">
                Lines
              </div>
              <div className="mt-0.5 font-editorial text-lg font-bold text-[#1c1917]">
                {analysis.segmentCount}
              </div>
            </div>
          </div>

          {analysis.speakerBreakdown.length > 0 && (
            <div className="mt-4">
              <h4 className="font-micro text-[11px] font-bold uppercase tracking-wider text-[#1c1917]">
                Talk Share
              </h4>
              <div className="mt-2 space-y-2">
                {analysis.speakerBreakdown.map((sp) => {
                  const pct =
                    analysis.wordCount > 0
                      ? Math.round((sp.words / analysis.wordCount) * 100)
                      : 0;
                  return (
                    <div key={sp.speaker} className="font-micro text-xs">
                      <div className="flex justify-between text-[#1c1917]">
                        <span className="truncate font-medium">
                          {sp.speaker}
                        </span>
                        <span className="text-[#c2410c] font-bold">{pct}%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1c1917]/15">
                        <div
                          className="h-full bg-[#c2410c]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {analysis.topKeywords.length > 0 && (
            <div className="mt-4">
              <h4 className="font-micro text-[11px] font-bold uppercase tracking-wider text-[#1c1917]">
                Key Topics
              </h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analysis.topKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full border border-[#1c1917]/50 bg-white/55 px-2.5 py-0.5 font-micro text-[11px] text-[#1c1917]"
                  >
                    #{kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4">
            <h4 className="font-micro text-[11px] font-bold uppercase tracking-wider text-[#1c1917]">
              Action Items ({analysis.actionItems.length})
            </h4>
            {analysis.actionItems.length === 0 ? (
              <p className="mt-1.5 font-editorial text-xs italic text-[#57534e]">
                No explicit action phrases detected yet.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {analysis.actionItems.map((item, i) => (
                  <li
                    key={i}
                    className="rounded border border-[#1c1917]/25 bg-white/55 p-2 font-editorial text-xs text-[#1c1917]"
                  >
                    <div className="font-micro text-[10px] font-bold text-[#c2410c]">
                      [{item.timestamp}] {item.speaker}
                    </div>
                    <div className="mt-0.5">{item.text}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4">
            <h4 className="font-micro text-[11px] font-bold uppercase tracking-wider text-[#1c1917]">
              Questions Raised ({analysis.questions.length})
            </h4>
            {analysis.questions.length === 0 ? (
              <p className="mt-1.5 font-editorial text-xs italic text-[#57534e]">
                No questions detected yet.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {analysis.questions.map((q, i) => (
                  <li
                    key={i}
                    className="rounded border border-[#1c1917]/25 bg-white/55 p-2 font-editorial text-xs text-[#1c1917]"
                  >
                    <div className="font-micro text-[10px] font-bold text-[#1c1917]">
                      [{q.timestamp}] {q.speaker}
                    </div>
                    <div className="mt-0.5">{q.text}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            disabled={session.segments.length === 0}
            onClick={handleCopyPrompt}
            className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#c2410c] px-4 py-2 font-editorial text-xs font-bold text-[#faf6ef] transition hover:opacity-90 disabled:opacity-40"
          >
            {copiedPrompt ? (
              <>
                <Check className="h-3.5 w-3.5" /> Copied AI Summary Prompt!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy Summary Prompt
              </>
            )}
          </button>
        </aside>
      )}
    </div>
  );
}
