import { useState } from 'react';
import { Check, Copy, Download, Puzzle, Rocket, X } from 'lucide-react';
import {
  exportToJson,
  exportToMarkdown,
  exportToSrt,
  exportToTxt,
  exportToVtt,
} from '../lib/exporters';
import { DEFAULT_CDN_URLS, MODEL_PRESETS } from '../lib/models';
import type {
  AppSettings,
  ComputeDevice,
  TranscriptSession,
  WhisperModelId,
} from '../types/transcript';

type ExportFormat = 'md' | 'txt' | 'srt' | 'vtt' | 'json';

export function ExportModal({
  session,
  onClose,
}: {
  session: TranscriptSession;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>('md');
  const [copied, setCopied] = useState(false);

  const getContent = () => {
    switch (format) {
      case 'md':
        return exportToMarkdown(session);
      case 'txt':
        return exportToTxt(session);
      case 'srt':
        return exportToSrt(session);
      case 'vtt':
        return exportToVtt(session);
      case 'json':
        return exportToJson(session);
    }
  };

  const content = getContent();

  const handleDownload = () => {
    const safeName =
      session.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'transcript';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-md border border-[#1c1917] bg-[#faf6ef] shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between border-b border-[#1c1917] px-5 py-4">
          <h2 className="font-editorial text-base font-bold text-[#1c1917]">
            Export Transcript
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-[#1c1917]/60 hover:bg-[#1c1917]/10 hover:text-[#1c1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-[#1c1917]/25 px-5 py-3">
          {(['md', 'txt', 'srt', 'vtt', 'json'] as ExportFormat[]).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormat(fmt)}
              className={`rounded-full border px-3.5 py-1 font-micro text-xs font-bold uppercase transition ${
                format === fmt
                  ? 'border-[#c2410c] bg-[#c2410c] text-[#faf6ef]'
                  : 'border-[#1c1917]/50 bg-transparent text-[#1c1917] hover:border-[#1c1917]'
              }`}
            >
              .{fmt}
            </button>
          ))}
        </div>

        <pre className="flex-1 overflow-auto bg-white/65 p-4 font-mono text-xs leading-relaxed text-[#1c1917]">
          {content}
        </pre>

        <div className="flex items-center justify-end gap-2 border-t border-[#1c1917] px-5 py-3.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1c1917] px-4 py-2 font-editorial text-xs font-bold text-[#1c1917] hover:bg-[#1c1917] hover:text-[#faf6ef]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#c2410c] px-5 py-2 font-editorial text-xs font-bold text-[#faf6ef] hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            Download .{format}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onSave,
  onClose,
}: {
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<AppSettings>(settings);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-md border border-[#1c1917] bg-[#faf6ef] shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between border-b border-[#1c1917] px-5 py-4">
          <h2 className="font-editorial text-base font-bold text-[#1c1917]">
            Model &amp; Audio Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-[#1c1917]/60 hover:bg-[#1c1917]/10 hover:text-[#1c1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 font-micro text-xs">
          <div>
            <label className="block font-bold text-[#1c1917]">
              Default Whisper Model
            </label>
            <select
              value={draft.modelId}
              onChange={(e) =>
                setDraft({ ...draft, modelId: e.target.value as WhisperModelId })
              }
              className="surface-input mt-1.5 w-full rounded-full border border-[#1c1917] px-3.5 py-2 text-[#1c1917] outline-none focus:border-[#c2410c]"
            >
              {MODEL_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.sizeLabel}) — {m.recommendedFor}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#1c1917]">
                Compute Accelerator
              </label>
              <select
                value={draft.preferredDevice}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    preferredDevice: e.target.value as 'auto' | ComputeDevice,
                  })
                }
                className="surface-input mt-1.5 w-full rounded-full border border-[#1c1917] px-3.5 py-2 text-[#1c1917] outline-none focus:border-[#c2410c]"
              >
                <option value="auto">Auto (WebGPU with WASM fallback)</option>
                <option value="webgpu">Force WebGPU</option>
                <option value="wasm">Force WASM CPU</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#1c1917]">
                Echo Guard (Meet speakers)
              </label>
              <select
                value={draft.echoGuard ? 'on' : 'off'}
                onChange={(e) =>
                  setDraft({ ...draft, echoGuard: e.target.value === 'on' })
                }
                className="surface-input mt-1.5 w-full rounded-full border border-[#1c1917] px-3.5 py-2 text-[#1c1917] outline-none focus:border-[#c2410c]"
              >
                <option value="on">Enabled (suppress speaker bleed)</option>
                <option value="off">Disabled (headphones mode)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#1c1917]">
                Your Speaker Label
              </label>
              <input
                type="text"
                value={draft.youLabel}
                onChange={(e) => setDraft({ ...draft, youLabel: e.target.value })}
                className="surface-input mt-1.5 w-full rounded-full border border-[#1c1917] px-3.5 py-2 text-[#1c1917] outline-none focus:border-[#c2410c]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#1c1917]">
                Tab / Meeting Label
              </label>
              <input
                type="text"
                value={draft.remoteLabel}
                onChange={(e) =>
                  setDraft({ ...draft, remoteLabel: e.target.value })
                }
                className="surface-input mt-1.5 w-full rounded-full border border-[#1c1917] px-3.5 py-2 text-[#1c1917] outline-none focus:border-[#c2410c]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="font-bold text-[#1c1917]">
                Transformers.js Runtime CDN URL
              </label>
              <button
                type="button"
                onClick={() =>
                  setDraft({ ...draft, transformersCdnUrl: DEFAULT_CDN_URLS[0] })
                }
                className="text-[11px] font-semibold text-[#c2410c] hover:underline"
              >
                Reset default
              </button>
            </div>
            <input
              type="text"
              value={draft.transformersCdnUrl}
              onChange={(e) =>
                setDraft({ ...draft, transformersCdnUrl: e.target.value })
              }
              className="surface-input mt-1.5 w-full rounded-full border border-[#1c1917] px-3.5 py-2 font-mono text-[11px] text-[#1c1917] outline-none focus:border-[#c2410c]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#1c1917] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#1c1917] px-4 py-2 font-editorial text-xs font-bold text-[#1c1917] hover:bg-[#1c1917] hover:text-[#faf6ef]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-full bg-[#c2410c] px-5 py-2 font-editorial text-xs font-bold text-[#faf6ef] hover:opacity-90"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export function DeployGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/50 p-4 backdrop-blur-xs">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-md border border-[#1c1917] bg-[#faf6ef] shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between border-b border-[#1c1917] px-5 py-4">
          <div className="flex items-center gap-2">
            <Rocket className="h-4 w-4 text-[#c2410c]" />
            <h2 className="font-editorial text-base font-bold text-[#1c1917]">
              Download Extension &amp; Free Host ($0 Forever)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-[#1c1917]/60 hover:bg-[#1c1917]/10 hover:text-[#1c1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 font-micro text-xs leading-relaxed text-[#1c1917]">
          <section className="surface-editorial rounded-md border border-[#c2410c] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-editorial text-sm font-bold text-[#c2410c]">
                <Puzzle className="h-4 w-4" />
                Chrome Companion Extension (YouTube CC + Meet Speakers)
              </div>
              <a
                href="./opentranscribe-extension.zip"
                download="opentranscribe-extension.zip"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#c2410c] px-4 py-1.5 font-editorial text-xs font-bold text-[#faf6ef]"
              >
                <Download className="h-3.5 w-3.5" />
                Download .zip
              </a>
            </div>
            <ol className="mt-3 list-decimal space-y-1 pl-4 text-[#57534e]">
              <li>Unzip <code>opentranscribe-extension.zip</code>.</li>
              <li>
                Open <code>chrome://extensions</code> and turn on{' '}
                <strong>Developer mode</strong>.
              </li>
              <li>
                Click <strong>Load unpacked</strong> and select the extracted
                folder.
              </li>
              <li>
                Open the extension Side Panel on YouTube or Google Meet and
                connect your Dashboard URL.
              </li>
            </ol>
          </section>

          <section className="surface-editorial rounded-md border border-[#1c1917]/40 p-4">
            <h3 className="font-editorial text-sm font-bold text-[#1c1917]">
              Free Hosting on Cloudflare Pages or GitHub Pages
            </h3>
            <p className="mt-1.5 text-[#57534e]">
              Push this repository to GitHub, connect it to Cloudflare Pages (
              <code>npm run build</code> → <code>dist</code>) or enable GitHub
              Actions Pages (workflow included at{' '}
              <code>.github/workflows/deploy.yml</code>). Zero server bills or
              credit cards required.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
