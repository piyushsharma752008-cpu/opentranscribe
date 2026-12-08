/**
 * Shared helpers for OpenTranscribe Companion popup and side panel.
 * Extracts YouTube timedtext captions same-origin, detects active Meet speakers,
 * and delivers structured payloads to the hosted OpenTranscribe Web Dashboard.
 */
window.OpenTranscribeExt = (() => {
  const DEFAULT_APP_URL = 'https://piyushsharma752008-cpu.github.io/opentranscribe/';

  function formatMs(ms) {
    const safe = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async function loadDashboardUrl() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['openTranscribeUrl'], (res) => {
        resolve(res.openTranscribeUrl || DEFAULT_APP_URL);
      });
    });
  }

  function normalizeDashboardUrl(raw) {
    const cleaned = (raw || DEFAULT_APP_URL).trim();
    const parsed = new URL(cleaned);
    const baseHref = parsed.origin + parsed.pathname;
    chrome.storage.local.set({ openTranscribeUrl: baseHref });
    return parsed;
  }

  async function ensureOriginPermission(origin) {
    const pattern = `${origin}/*`;
    const already = await chrome.permissions.contains({ origins: [pattern] });
    if (already) return true;
    return chrome.permissions.request({ origins: [pattern] });
  }

  async function findOrOpenDashboardTab(targetUrl, focusTab = true) {
    const tabs = await chrome.tabs.query({});
    const existing = tabs.find(
      (t) => t.url && t.url.startsWith(targetUrl.origin),
    );
    if (existing && existing.id) {
      if (focusTab) {
        await chrome.tabs.update(existing.id, { active: true });
      }
      return existing.id;
    }

    const launchUrl = new URL(targetUrl.href);
    launchUrl.searchParams.set('view', 'dashboard');

    const created = await chrome.tabs.create({
      url: launchUrl.href,
      active: focusTab,
    });

    await new Promise((resolve) => {
      const listener = (tabId, info) => {
        if (tabId === created.id && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    });
    return created.id;
  }

  async function sendPayloadToDashboard(rawUrl, payload, focusTab = true) {
    const targetUrl = normalizeDashboardUrl(rawUrl);
    const granted = await ensureOriginPermission(targetUrl.origin);
    if (!granted) {
      throw new Error(
        'Website permission was declined. Allow access to your OpenTranscribe URL to send data directly.',
      );
    }

    const appTabId = await findOrOpenDashboardTab(targetUrl, focusTab);
    await chrome.scripting.executeScript({
      target: { tabId: appTabId },
      func: (data) => {
        window.postMessage(data, window.location.origin);
      },
      args: [payload],
    });
  }

  // Executed in the YouTube page MAIN world so SPA navigation always resolves fresh captions
  async function extractYouTubeCaptionsInPage() {
    const videoId = new URLSearchParams(window.location.search).get('v');
    if (!videoId) {
      throw new Error('Open a YouTube watch video page (?v=...) first.');
    }

    let tracks = null;
    const watchFlexy = document.querySelector('ytd-watch-flexy');
    const flexyTracks =
      watchFlexy?.playerData?.captions?.playerCaptionsTracklistRenderer
        ?.captionTracks;
    if (Array.isArray(flexyTracks) && flexyTracks.length > 0) {
      tracks = flexyTracks;
    }

    if (!tracks) {
      const html = await fetch(window.location.href, {
        credentials: 'include',
      }).then((r) => r.text());
      const match = html.match(/"captionTracks":(\[.*?\])/);
      if (match) {
        tracks = JSON.parse(match[1]);
      }
    }

    if (!Array.isArray(tracks) || tracks.length === 0) {
      throw new Error(
        'No captions track found on this video. Use "YouTube Tab" live audio in the Web Dashboard instead.',
      );
    }

    const preferred =
      tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
      tracks.find((t) => t.languageCode === 'en') ||
      tracks[0];

    const jsonUrl = `${preferred.baseUrl}&fmt=json3`;
    const captionJson = await fetch(jsonUrl).then((r) => r.json());
    const events = Array.isArray(captionJson?.events) ? captionJson.events : [];

    const segments = [];
    for (const ev of events) {
      if (!Array.isArray(ev.segs)) continue;
      const text = ev.segs
        .map((s) => s.utf8 || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) continue;

      const startMs = typeof ev.tStartMs === 'number' ? ev.tStartMs : 0;
      const durMs = typeof ev.dDurationMs === 'number' ? ev.dDurationMs : 2500;
      segments.push({
        startMs,
        endMs: startMs + durMs,
        text,
        speaker: 'YouTube',
      });
    }

    const rawTitle = document.title.replace(/\s*-\s*YouTube$/, '').trim();
    return {
      type: 'OPENTRANSCRIBE_IMPORT',
      version: 1,
      source: 'youtube-captions',
      title: rawTitle || `YouTube (${videoId})`,
      sourceUrl: window.location.href,
      segments,
    };
  }

  async function extractFromActiveYouTubeTab() {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!activeTab?.id || !activeTab.url?.includes('youtube.com')) {
      throw new Error('Switch to a YouTube video tab first.');
    }

    const [execResult] = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      world: 'MAIN',
      func: extractYouTubeCaptionsInPage,
    });

    const payload = execResult?.result;
    if (!payload || !payload.segments?.length) {
      throw new Error('No caption lines were found for this video.');
    }
    return payload;
  }

  async function detectActiveMeetSpeaker() {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!activeTab?.id || !activeTab.url?.includes('meet.google.com')) {
      throw new Error('Switch to a Google Meet tab first.');
    }

    const [execResult] = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      func: () => {
        const candidates = Array.from(
          document.querySelectorAll('[data-self-name], [data-participant-id]'),
        );
        for (const el of candidates) {
          const text = el.textContent?.trim();
          if (text && text.length > 1 && text.length < 40) {
            return text.split('\n')[0].trim();
          }
        }
        return null;
      },
    });

    const speakerName = execResult?.result;
    if (!speakerName) {
      throw new Error('No active speaker tile detected on the Google Meet tab.');
    }
    return speakerName;
  }

  function toMarkdown(payload) {
    const lines = [
      `# ${payload.title || 'YouTube Transcript'}`,
      '',
      ...(payload.sourceUrl ? [`- URL: ${payload.sourceUrl}`, ''] : []),
    ];
    for (const seg of payload.segments || []) {
      lines.push(`- **[${formatMs(seg.startMs)}] ${seg.speaker || 'YouTube'}:** ${seg.text}`);
    }
    return lines.join('\n');
  }

  return {
    DEFAULT_APP_URL,
    formatMs,
    loadDashboardUrl,
    normalizeDashboardUrl,
    findOrOpenDashboardTab,
    sendPayloadToDashboard,
    extractFromActiveYouTubeTab,
    detectActiveMeetSpeaker,
    toMarkdown,
  };
})();
