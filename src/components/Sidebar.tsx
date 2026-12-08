import {
  FileAudio,
  MessageSquare,
  Mic,
  Plus,
  Rocket,
  Search,
  Settings,
  Trash2,
  Video,
  Youtube,
} from 'lucide-react';
import { formatTimestamp } from '../lib/textFilters';
import type { SourceMode, TranscriptSession } from '../types/transcript';

interface SidebarProps {
  sessions: TranscriptSession[];
  activeSessionId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
  onOpenSettings: () => void;
  onOpenDeployGuide: () => void;
}

function getSourceIcon(source: SourceMode) {
  switch (source) {
    case 'gmeet':
      return <Video className="h-3.5 w-3.5 text-[#c2410c]" />;
    case 'youtube':
    case 'youtube-captions':
      return <Youtube className="h-3.5 w-3.5 text-[#1c1917]" />;
    case 'file':
      return <FileAudio className="h-3.5 w-3.5 text-[#c2410c]" />;
    case 'mic':
    default:
      return <Mic className="h-3.5 w-3.5 text-[#1c1917]" />;
  }
}

function getSourceLabel(source: SourceMode): string {
  switch (source) {
    case 'gmeet':
      return 'Meet';
    case 'youtube':
      return 'YouTube';
    case 'youtube-captions':
      return 'YT Captions';
    case 'file':
      return 'File';
    case 'mic':
      return 'Mic';
  }
}

export function Sidebar({
  sessions,
  activeSessionId,
  searchQuery,
  onSearchChange,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onOpenSettings,
  onOpenDeployGuide,
}: SidebarProps) {
  const normalized = searchQuery.trim().toLowerCase();
  const filtered = normalized
    ? sessions.filter(
        (s) =>
          s.title.toLowerCase().includes(normalized) ||
          s.segments.some((seg) => seg.text.toLowerCase().includes(normalized)),
      )
    : sessions;

  return (
    <aside className="flex h-full w-68 shrink-0 flex-col border-r border-[#1c1917]/30 bg-[#faf6ef]/85">
      <div className="flex items-center justify-between border-b border-[#1c1917]/25 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#1c1917] bg-[#c2410c] text-[#faf6ef]">
            <MessageSquare className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="font-editorial text-sm font-bold text-[#1c1917]">
              Sessions
            </div>
            <div className="font-micro text-[10px] font-semibold uppercase tracking-wider text-[#c2410c]">
              Saved in Browser
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onNewSession}
          title="New Transcript"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#1c1917] bg-transparent text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#1c1917]/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search transcripts..."
            className="surface-input w-full rounded-full border border-[#1c1917]/60 py-1.5 pr-3 pl-8 font-micro text-xs text-[#1c1917] placeholder-[#1c1917]/45 outline-none transition focus:border-[#c2410c]"
          />
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto px-2.5 pb-3">
        {filtered.length === 0 ? (
          <div className="px-3 py-8 text-center font-editorial text-xs italic text-[#57534e]">
            {sessions.length === 0
              ? 'No saved transcripts yet.'
              : 'No matches found.'}
          </div>
        ) : (
          filtered.map((session) => {
            const isActive = session.id === activeSessionId;
            return (
              <div
                key={session.id}
                onClick={() => onSelectSession(session.id)}
                className={`group flex cursor-pointer items-start justify-between gap-2 rounded-md border px-2.5 py-2 transition ${
                  isActive
                    ? 'surface-editorial border-[#c2410c] shadow-xs'
                    : 'border-transparent hover:border-[#1c1917]/25 hover:bg-white/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {getSourceIcon(session.source)}
                    <span className="truncate font-editorial text-xs font-bold text-[#1c1917]">
                      {session.title}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-micro text-[10px] text-[#57534e]">
                    <span className="font-semibold text-[#c2410c]">
                      {getSourceLabel(session.source)}
                    </span>
                    <span>•</span>
                    <span>{session.segments.length} lines</span>
                    {session.durationMs > 0 && (
                      <>
                        <span>•</span>
                        <span>{formatTimestamp(session.durationMs)}</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(session.id);
                  }}
                  title="Delete transcript"
                  className="rounded p-1 text-[#1c1917]/45 opacity-0 transition hover:text-rose-700 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="space-y-2 border-t border-[#1c1917]/25 p-3">
        <button
          type="button"
          onClick={onOpenDeployGuide}
          className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#c2410c] bg-[#c2410c] px-3 py-1.5 font-editorial text-xs font-bold text-[#faf6ef] transition hover:opacity-90"
        >
          <Rocket className="h-3.5 w-3.5" />
          Extension &amp; Free Host
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#1c1917] bg-transparent px-3 py-1.5 font-editorial text-xs font-bold text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef]"
        >
          <Settings className="h-3.5 w-3.5" />
          Model &amp; Audio Settings
        </button>
      </div>
    </aside>
  );
}
