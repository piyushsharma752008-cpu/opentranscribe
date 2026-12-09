import { ArrowRight, CheckCircle2, Download } from 'lucide-react';

export type ActivePageView = 'home' | 'dashboard';

interface EditorialHeaderProps {
  activeView: ActivePageView;
  onSwitchView: (view: ActivePageView) => void;
  sessionCount: number;
  extensionConnected: boolean;
}

export function EditorialHeader({
  activeView,
  onSwitchView,
  sessionCount,
  extensionConnected,
}: EditorialHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#1c1917]/15 bg-[#faf6ef]/92 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-3.5 md:px-10">
        {/* Left: Two-Tone Editorial Logo */}
        <div className="flex items-baseline gap-2.5">
          <button
            type="button"
            onClick={() => onSwitchView('home')}
            className="font-editorial text-xl font-bold tracking-tight transition hover:opacity-80 md:text-2xl"
          >
            <span className="text-[#c2410c]">Open</span>
            <span className="text-[#1c1917]">Transcribe</span>
          </button>
          <span className="hidden font-editorial text-xs italic text-[#57534e] lg:inline">
            $0 Local Edition
          </span>
        </div>

        {/* Center: Clean Editorial Nav */}
        <nav className="hidden items-center gap-7 md:flex">
          {activeView === 'home' ? (
            <>
              <a
                href="#hero"
                className="font-micro text-xs font-medium text-[#1c1917] underline decoration-[#c2410c] decoration-2 underline-offset-8 transition hover:text-[#c2410c]"
              >
                Home
              </a>
              <a
                href="#features"
                className="font-micro text-xs font-medium text-[#57534e] transition hover:text-[#c2410c]"
              >
                Features
              </a>
              <a
                href="#pricing"
                className="font-micro text-xs font-medium text-[#57534e] transition hover:text-[#c2410c]"
              >
                Pricing
              </a>
              <a
                href="#dashboard"
                className="font-micro text-xs font-medium text-[#57534e] transition hover:text-[#c2410c]"
              >
                Dashboard
              </a>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onSwitchView('home')}
              className="font-micro text-xs font-semibold text-[#1c1917] underline decoration-[#c2410c] decoration-2 underline-offset-4 transition hover:text-[#c2410c]"
            >
              ← Back to Homepage &amp; Extension Download
            </button>
          )}
        </nav>

        {/* Right: Extension Status + Install Pill + Dashboard Switcher */}
        <div className="flex items-center gap-2.5">
          {extensionConnected && (
            <span className="hidden items-center gap-1 rounded-full border border-[#c2410c]/50 bg-[#c2410c]/10 px-3 py-1 font-micro text-[11px] font-semibold text-[#c2410c] lg:inline-flex">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Extension Linked
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              onSwitchView(activeView === 'home' ? 'dashboard' : 'home')
            }
            className="hidden rounded-full border border-[#1c1917]/70 bg-transparent px-4 py-1.5 font-micro text-xs font-semibold text-[#1c1917] transition hover:bg-[#1c1917] hover:text-[#faf6ef] sm:inline-flex"
          >
            {activeView === 'dashboard'
              ? 'Editorial Home'
              : `Dashboard (${sessionCount})`}
          </button>

          <a
            href="./opentranscribe-extension.zip"
            download="opentranscribe-extension.zip"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#c2410c] px-4 py-2 font-micro text-xs font-semibold text-[#fffdf9] transition hover:bg-[#9a3412]"
          >
            <Download className="h-3.5 w-3.5 sm:hidden" />
            <span>
              {extensionConnected ? 'Extension (.zip)' : 'Install Extension'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </header>
  );
}
