import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Puzzle,
} from 'lucide-react';

interface HomePageProps {
  onOpenDashboard: () => void;
  dashboardEmbed: ReactNode;
}

const SLIDES = [
  {
    id: 'workspace',
    eyebrow: '01 / ZERO-SERVER WEB DASHBOARD',
    title: 'Operate Meet & YouTube in Your Browser',
    subtitle:
      'Run Whisper WebGPU directly on your laptop with live audio VU meters, dual speaker channels ("You" vs "Meeting"), and zero cloud billing.',
    image: './assets/laptop-headphones.png',
    imageAlt: 'Laptop showing OpenTranscribe UI beside studio headphones',
    bullets: [
      'Real-time tab audio + microphone capture via getDisplayMedia',
      'Runs Whisper locally in WebGPU with automatic WASM fallback',
      'All transcripts saved privately in browser IndexedDB',
    ],
  },
  {
    id: 'extension',
    eyebrow: '02 / CHROME COMPANION EXTENSION',
    title: 'Words in Check — Extension Side Panel',
    subtitle:
      'Extract existing timestamped YouTube captions in 1 click without server IP blocks, and relay active Google Meet speaker names to your Dashboard.',
    image: './assets/words-in-check-book.png',
    imageAlt: 'Words in Check emerald linen hardcover graphic',
    bullets: [
      'Matching editorial Side Panel & Popup built for Chrome & Edge',
      'Instant YouTube CC preview, Markdown copy, and 1-click Dashboard sync',
      'Download .zip once and load unpacked in 30 seconds',
    ],
  },
  {
    id: 'exports',
    eyebrow: '03 / INSTANT INSIGHTS & EXPORTS',
    title: 'Zero-Cost Action Items & Subtitles',
    subtitle:
      'Extract action items, open questions, and talk-time share deterministically without paying an LLM API, then export anywhere.',
    image: './assets/waveform-coins.png',
    imageAlt: 'Engraved waveform transcript strip and $0 coins',
    bullets: [
      'Export Markdown (.md), Plain Text (.txt), SRT, VTT & JSON',
      'Click any speaker tag or line to edit inline',
      'Copy formatted summary prompt for any free AI chat',
    ],
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Install Extension',
    desc: 'Download the .zip and load unpacked in Chrome.',
    image: './assets/spot-stamps.png',
  },
  {
    step: '02',
    title: 'Capture Meet or YT',
    desc: 'Grab YouTube captions or live tab + mic audio.',
    image: './assets/spot-mixer.png',
  },
  {
    step: '03',
    title: 'Local Whisper AI',
    desc: 'Silero-style VAD + WebGPU runs at $0.',
    image: './assets/spot-notetaker.png',
  },
  {
    step: '04',
    title: 'Export Anywhere',
    desc: 'Save .md, .srt, .vtt, .txt, or action items.',
    image: './assets/spot-hand-page.png',
  },
];

export function HomePage({ onOpenDashboard, dashboardEmbed }: HomePageProps) {
  const [now, setNow] = useState(() => new Date());
  const [slideIndex, setSlideIndex] = useState(0);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);
  const [scrollRatio, setScrollRatio] = useState(0);

  const originUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://yoursite.pages.dev/';

  const [dashboardUrlDraft, setDashboardUrlDraft] = useState(originUrl);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollRatio(
        max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0,
      );
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const formattedClock = now.toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const currentSlide = SLIDES[slideIndex];

  const handleCopyDashboardUrl = async () => {
    await navigator.clipboard.writeText(dashboardUrlDraft);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="relative overflow-x-clip">
      {/* Right-Edge Editorial N — S Compass Scroll Indicator */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/2 right-3 z-30 hidden -translate-y-1/2 flex-col items-center gap-2 lg:flex"
      >
        <span className="font-editorial text-[10px] font-bold text-[#1c1917]">
          N
        </span>
        <div className="relative h-28 w-[1.5px] bg-[#1c1917]/25">
          <div
            className="absolute left-1/2 h-5 w-[3px] -translate-x-1/2 bg-[#c2410c] transition-all duration-100"
            style={{ top: `${Math.round(scrollRatio * 82)}%` }}
          />
        </div>
        <span className="font-editorial text-[10px] font-bold text-[#1c1917]">
          S
        </span>
      </div>

      {/* SECTION 1: REFERENCE-FAITHFUL EDITORIAL SPLIT HERO */}
      <section
        id="hero"
        className="relative mx-auto max-w-[1440px] border-b border-[#1c1917]/35 px-5 pt-8 pb-0 md:px-10 md:pt-12"
      >
        <div className="grid items-end gap-8 lg:grid-cols-12">
          {/* Left Hero Copy + CTA + Baseline Sketch Listener */}
          <div className="relative pb-10 lg:col-span-5 lg:pb-12">
            <h1 className="font-editorial text-5xl leading-[0.95] font-bold tracking-[-0.02em] sm:text-6xl xl:text-[74px]">
              <span className="block text-[#1c1917]">Turn speech</span>
              <span className="block text-[#c2410c]">into text.</span>
            </h1>

            <p className="mt-5 max-w-md font-editorial text-lg leading-snug text-[#57534e] sm:text-xl">
              Transcribe Google Meet calls, YouTube videos, and recordings right
              in your browser — with zero AI bills.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-2 rounded-full bg-[#c2410c] px-7 py-3 font-editorial text-sm font-bold text-[#fffdf9] transition hover:bg-[#9a3412]"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <a
                href="./opentranscribe-extension.zip"
                download="opentranscribe-extension.zip"
                onClick={() => setDownloadedNotice(true)}
                className="inline-flex items-center gap-2 rounded-full border border-[#1c1917] bg-transparent px-5 py-3 font-editorial text-sm font-bold text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef]"
              >
                <Download className="h-4 w-4" />
                <span>Extension (.zip)</span>
              </a>
            </div>

            <div className="mt-3 flex items-start justify-between gap-4">
              <div>
                <p className="font-editorial text-xs font-medium tracking-wide text-[#57534e]">
                  Free. Fast. Secure.
                </p>
                {downloadedNotice && (
                  <p className="mt-2 font-micro text-xs font-medium text-[#c2410c]">
                    Downloading <code>opentranscribe-extension.zip</code> —
                    unzip and load at <code>chrome://extensions</code>.
                  </p>
                )}
              </div>

              <img
                src="./assets/sketch-listener.png"
                alt="Hand-drawn listener taking notes"
                className="pointer-events-none hidden h-28 w-auto shrink-0 select-none mix-blend-multiply sm:block"
              />
            </div>
          </div>

          {/* Right Hero Collage Composition anchored on Horizon Line */}
          <div className="relative flex items-end justify-end lg:col-span-7">
            <img
              src="./assets/hero-collage.png"
              alt="Vintage studio microphone wrapped in transcript ribbon, $0 coin, and floating waveform notes"
              className="w-full max-w-[700px] select-none object-contain mix-blend-multiply"
            />
            <img
              src="./assets/sketch-laptop.png"
              alt="Ink laptop sketch"
              className="pointer-events-none absolute right-2 bottom-0 hidden h-16 w-auto select-none mix-blend-multiply md:block lg:h-20"
            />
          </div>
        </div>
      </section>

      {/* 4-COLUMN HERO FEATURE BAR (matching reference layout with engraved spot icons) */}
      <section
        id="features"
        className="mx-auto max-w-[1440px] border-b border-[#1c1917]/25 px-5 py-10 md:px-10"
      >
        <div className="grid divide-y divide-black/15 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="flex flex-col items-center px-5 py-5 text-center">
            <img
              src="./assets/spot-boom-mic.png"
              alt="Studio boom microphone"
              className="h-14 w-auto mix-blend-multiply"
            />
            <h2 className="mt-3 font-editorial text-base font-bold text-[#1c1917]">
              Google Meet Dual Audio
            </h2>
            <p className="mt-1 font-editorial text-xs leading-relaxed text-[#57534e]">
              Captures Meet tab audio plus your mic on separate speaker labels.
            </p>
          </div>

          <div className="flex flex-col items-center px-5 py-5 text-center">
            <img
              src="./assets/spot-stopwatch.png"
              alt="Stopwatch"
              className="h-14 w-auto mix-blend-multiply"
            />
            <h2 className="mt-3 font-editorial text-base font-bold text-[#1c1917]">
              Instant Local Whisper
            </h2>
            <p className="mt-1 font-editorial text-xs leading-relaxed text-[#57534e]">
              Runs in-browser via WebGPU or WASM with silence-filtering VAD.
            </p>
          </div>

          <div className="flex flex-col items-center px-5 py-5 text-center">
            <img
              src="./assets/spot-seals.png"
              alt="Zero-cost approval seals"
              className="h-14 w-auto mix-blend-multiply"
            />
            <h2 className="mt-3 font-editorial text-base font-bold text-[#1c1917]">
              Your Privacy &amp; $0 Forever
            </h2>
            <p className="mt-1 font-editorial text-xs leading-relaxed text-[#57534e]">
              Audio never leaves your machine; transcripts stay in IndexedDB.
            </p>
          </div>

          <div className="flex flex-col items-center px-5 py-5 text-center">
            <img
              src="./assets/spot-headphones-person.png"
              alt="Listener wearing headphones"
              className="h-14 w-auto mix-blend-multiply"
            />
            <h2 className="mt-3 font-editorial text-base font-bold text-[#1c1917]">
              YouTube CC &amp; Extension
            </h2>
            <p className="mt-1 font-editorial text-xs leading-relaxed text-[#57534e]">
              Pull YouTube captions in 1 click via the Side Panel or live audio.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2: METADATA STRIP & EDITORIAL MANIFESTO */}
      <section className="mx-auto max-w-[1440px] px-5 py-14 md:px-10 md:py-20">
        <div className="grid grid-cols-2 gap-3 border-b border-[#1c1917] pb-4 font-editorial text-xs sm:grid-cols-4 md:text-sm">
          <div className="font-bold">OpenTranscribe.</div>
          <div className="italic text-[#57534e]">Words in Check · Local AI.</div>
          <div className="font-micro text-xs font-semibold text-[#c2410c] sm:text-center">
            {formattedClock}
          </div>
          <div className="text-right font-bold">In-Browser · $0.00</div>
        </div>

        <div className="mt-12 grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-9">
            <p className="font-editorial text-2xl leading-[1.32] font-normal text-[#1c1917] sm:text-4xl">
              Every Google Meet discussion and YouTube tutorial holds notes worth
              keeping —{' '}
              <span className="text-[#1c1917]/55">
                yet cloud transcription apps meter every minute and send your
                conversations to external servers.
              </span>{' '}
              <span className="text-[#c2410c]">
                Install the free extension, launch the Dashboard, and run
                Whisper locally at $0 forever.
              </span>
            </p>
            <img
              src="./assets/green-swatch.png"
              alt=""
              aria-hidden="true"
              className="mt-5 h-5 w-64 object-cover opacity-90 mix-blend-multiply"
            />
          </div>
          <div className="flex justify-center lg:col-span-3 lg:justify-end">
            <img
              src="./assets/spot-typist.png"
              alt="Editorial illustration of typist transcribing"
              className="h-44 w-auto select-none mix-blend-multiply"
            />
          </div>
        </div>

        {/* 4-Step Visual Workflow with Engraved Spot Art */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="surface-editorial flex items-center gap-4 rounded-md border border-[#1c1917]/35 p-4"
            >
              <img
                src={item.image}
                alt={item.title}
                className="h-16 w-16 shrink-0 object-contain mix-blend-multiply"
              />
              <div>
                <div className="font-micro text-[10px] font-bold tracking-widest text-[#c2410c]">
                  STEP {item.step}
                </div>
                <div className="font-editorial text-base font-bold text-[#1c1917]">
                  {item.title}
                </div>
                <p className="mt-0.5 font-micro text-[11px] leading-snug text-[#57534e]">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 3: EXTENSION SLIDER, COST TABLE & 3-STEP INSTALL (#pricing) */}
      <section
        id="pricing"
        className="mx-auto max-w-[1440px] border-t border-[#1c1917]/25 px-5 py-16 md:px-10 md:py-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-editorial text-4xl font-bold tracking-tight text-[#1c1917] md:text-5xl">
              The Extension &amp; Studio
            </h2>
            <p className="mt-2 font-editorial text-base italic text-[#57534e]">
              1 Chrome Extension. 1 Web Dashboard. $0 Server Bills.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() =>
                setSlideIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length)
              }
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#1c1917] bg-transparent text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setSlideIndex((i) => (i + 1) % SLIDES.length)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#1c1917] bg-[#1c1917] text-[#faf6ef] transition hover:border-[#c2410c] hover:bg-[#c2410c]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Interactive Showcase Slider featuring Extracted Studio Photos */}
        <div className="surface-editorial mt-8 grid items-center gap-8 rounded-md border border-[#1c1917]/50 p-6 md:grid-cols-12 md:p-10">
          <div className="md:col-span-6">
            <span className="font-micro text-[11px] font-bold tracking-widest text-[#c2410c]">
              {currentSlide.eyebrow}
            </span>
            <h3 className="mt-2 font-editorial text-2xl font-bold text-[#1c1917] md:text-4xl">
              {currentSlide.title}
            </h3>
            <p className="mt-3 font-editorial text-base leading-relaxed text-[#57534e]">
              {currentSlide.subtitle}
            </p>
            <ul className="mt-5 space-y-2 border-t border-[#1c1917]/25 pt-4 font-micro text-xs text-[#1c1917]">
              {currentSlide.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c2410c]" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex items-center gap-2">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIndex
                      ? 'w-8 bg-[#c2410c]'
                      : 'w-2 bg-[#1c1917]/25 hover:bg-[#1c1917]/50'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center rounded-md border border-[#1c1917]/20 bg-[#faf6ef] p-6 md:col-span-6">
            <img
              src={currentSlide.image}
              alt={currentSlide.imageAlt}
              className="max-h-72 w-auto select-none object-contain mix-blend-multiply"
            />
          </div>
        </div>

        {/* Lower Split: Cost Table Card + 3-Step Extension Setup */}
        <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="surface-editorial rounded-md border border-[#1c1917]/45 p-6 lg:col-span-5">
            <div className="flex items-baseline justify-between border-b border-[#1c1917] pb-3 font-editorial text-sm font-bold">
              <span>Components</span>
              <span>Price (USD)</span>
            </div>

            <div className="divide-y divide-black/50 font-editorial text-sm">
              <div className="flex items-center justify-between py-3">
                <span>Chrome Extension (.zip)</span>
                <span className="font-bold text-[#c2410c]">$0.00</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span>Whisper WebGPU Engine</span>
                <span className="font-bold">$0.00</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span>Google Meet Tab + Mic</span>
                <span className="font-bold">Included</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span>YouTube Captions + Live</span>
                <span className="font-bold">Included</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span>Cloud Server / API Bills</span>
                <span className="italic text-[#57534e]">None Needed</span>
              </div>
            </div>

            <a
              href="./opentranscribe-extension.zip"
              download="opentranscribe-extension.zip"
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#c2410c] px-5 py-3 font-editorial text-sm font-bold text-[#fffdf9] transition hover:bg-[#9a3412]"
            >
              <Download className="h-4 w-4" />
              Download Chrome Extension (.zip)
            </a>

            <p className="mt-3 font-editorial text-xs italic text-[#57534e]">
              (*) Works in desktop Chrome, Edge, and Brave — no account or credit
              card required.
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-editorial text-2xl leading-snug font-normal text-[#1c1917] md:text-3xl">
                Not a SaaS meter. Not a cloud proxy.{' '}
                <span className="italic">
                  Install the extension in 30 seconds and control everything from
                  your Dashboard.
                </span>
              </h3>
              <img
                src="./assets/spot-clips.png"
                alt="Paperclips illustration"
                className="hidden h-20 w-auto shrink-0 mix-blend-multiply sm:block"
              />
            </div>

            <ol className="mt-6 space-y-3 border-t border-[#1c1917]/25 pt-5 font-micro text-xs leading-relaxed text-[#57534e] sm:text-sm">
              <li>
                <strong className="font-editorial text-[#1c1917]">
                  1. Download &amp; Unzip:
                </strong>{' '}
                Download <code>opentranscribe-extension.zip</code> and extract
                the folder.
              </li>
              <li>
                <strong className="font-editorial text-[#1c1917]">
                  2. Load in Chrome:
                </strong>{' '}
                Visit <code>chrome://extensions</code>, enable{' '}
                <strong>Developer mode</strong>, click{' '}
                <strong>Load unpacked</strong>, and select the extracted folder.
              </li>
              <li>
                <strong className="font-editorial text-[#1c1917]">
                  3. Sync Your Dashboard URL:
                </strong>{' '}
                Open the extension Side Panel on YouTube or Google Meet and
                paste the Dashboard URL below to stream captions &amp; speaker
                labels right into your workspace.
              </li>
            </ol>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 font-editorial text-sm font-bold text-[#1c1917] underline decoration-[#1c1917] underline-offset-4 hover:text-[#c2410c]"
              >
                <span>Open Full-Screen Dashboard</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex items-center gap-1 font-micro text-xs text-[#c2410c]">
                <Puzzle className="h-3.5 w-3.5" />
                Side Panel + Popup UI included
              </span>
            </div>

            {/* Pill-Shaped URL Sync Bar */}
            <div className="mt-5 flex items-center rounded-full border border-[#1c1917] bg-[#fffdf9] p-1.5 pl-4">
              <input
                type="text"
                aria-label="Your Dashboard URL for Extension"
                value={dashboardUrlDraft}
                onChange={(e) => setDashboardUrlDraft(e.target.value)}
                className="min-w-0 flex-1 bg-transparent font-micro text-xs text-[#1c1917] outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyDashboardUrl()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1c1917] px-5 py-2 font-editorial text-xs font-bold text-[#fffdf9] transition hover:bg-[#c2410c]"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy URL
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: LIVE INTERACTIVE DASHBOARD WORKSPACE (#dashboard) */}
      <section
        id="dashboard"
        className="mx-auto max-w-[1440px] border-t border-[#1c1917]/25 px-5 py-16 md:px-10 md:py-20"
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-micro text-[11px] font-bold uppercase tracking-widest text-[#c2410c]">
              Interactive Studio
            </span>
            <h2 className="mt-1 font-editorial text-3xl font-bold text-[#1c1917] md:text-5xl">
              Operate the Transcription Dashboard
            </h2>
            <p className="mt-1 font-editorial text-sm italic text-[#57534e]">
              Run Google Meet live capture, YouTube tab audio, or local file
              transcription directly below — or pop it out full screen.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-2 rounded-full border border-[#1c1917] px-4 py-2 font-editorial text-xs font-bold text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Expand Full Screen
          </button>
        </div>

        <div className="h-[680px] overflow-hidden rounded-md border border-[#1c1917] bg-[#faf6ef] shadow-[0_14px_40px_rgba(0,0,0,0.08)]">
          {dashboardEmbed}
        </div>
      </section>

      {/* SECTION 5: EDITORIAL CLAIM & FOOTER WITH SKETCH ARTWORK */}
      <section className="mx-auto max-w-[1440px] border-t border-[#1c1917]/25 px-5 pt-16 pb-0 md:px-10">
        <div className="grid items-end gap-8 md:grid-cols-12">
          <div className="pb-10 md:col-span-9 md:pb-14">
            <p className="max-w-4xl font-editorial text-3xl leading-tight font-normal text-[#1c1917] sm:text-5xl">
              Meetings, videos, and notes share one rule:{' '}
              <span className="text-[#c2410c]">
                everything changes when your AI runs for free.
              </span>
            </p>
          </div>
          <div className="flex items-end justify-end gap-4 md:col-span-3">
            <img
              src="./assets/spot-papers-carrier.png"
              alt="Character carrying stack of transcripts"
              className="h-28 w-auto select-none mix-blend-multiply"
            />
            <img
              src="./assets/sketch-seated.png"
              alt="Seated listener taking notes"
              className="h-24 w-auto select-none mix-blend-multiply"
            />
          </div>
        </div>
      </section>

      <footer className="border-t border-[#1c1917] bg-[#faf6ef]/95 px-5 py-10 md:px-10">
        <div className="mx-auto grid max-w-[1440px] items-center gap-6 font-editorial text-xs sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-1.5">
            <div className="font-bold text-[#1c1917]">
              <span className="text-[#c2410c]">Open</span>Transcribe.
            </div>
            <div>
              <a href="#features" className="hover:text-[#c2410c]">
                Features
              </a>{' '}
              ·{' '}
              <a href="#pricing" className="hover:text-[#c2410c]">
                Extension
              </a>{' '}
              ·{' '}
              <a href="#dashboard" className="hover:text-[#c2410c]">
                Dashboard
              </a>
            </div>
          </div>

          <div className="text-[#57534e]">
            100% client-side WebGPU Whisper. Zero server or AI API fees.
          </div>

          <div className="text-[#57534e]">
            Ready for free hosting on{' '}
            <span className="font-semibold text-[#1c1917] underline decoration-[#c2410c] underline-offset-4">
              Cloudflare Pages &amp; GitHub Pages
            </span>
          </div>

          <div className="flex items-center gap-3 sm:justify-end">
            <svg
              viewBox="0 0 36 36"
              className="h-8 w-8 shrink-0"
              aria-hidden="true"
            >
              <path
                d="M8 5 H21 L27 11 V30 H8 Z"
                fill="#fed7aa"
                stroke="#431407"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M21 5 V11 H27"
                fill="none"
                stroke="#431407"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M15 9 V18 M13 11 H17 M13 14 H17"
                stroke="#431407"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle
                cx="15"
                cy="21.5"
                r="2.4"
                fill="#faf6ef"
                stroke="#431407"
                strokeWidth="1.6"
              />
              <path
                d="M23 20 H26 C26 18.6 28.5 18.6 28.5 20 H31 V23 C32.4 23 32.4 25.5 31 25.5 V29 H23 V25.5 C21.6 25.5 21.6 23 23 23 Z"
                fill="#c2410c"
                stroke="#431407"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            <a
              href="./opentranscribe-extension.zip"
              download="opentranscribe-extension.zip"
              className="font-bold text-[#c2410c] underline underline-offset-4"
            >
              Download Extension (.zip)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
