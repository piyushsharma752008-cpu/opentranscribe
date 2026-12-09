/**
 * OpenTranscribe Companion — MV3 Service Worker
 * Coordinates reliable message queuing, YouTube caption extraction (API + DOM fallback),
 * Google Meet speaker observation, and live Dashboard <-> Side Panel state sync.
 */

const DEFAULT_APP_URL = 'https://opentranscribe.pages.dev';

async function getStoredUrl() {
  const res = await chrome.storage.local.get(['openTranscribeUrl']);
  return res.openTranscribeUrl || DEFAULT_APP_URL;
}

async function setStoredUrl(rawUrl) {
  const parsed = new URL((rawUrl || DEFAULT_APP_URL).trim());
  const normalized = parsed.origin + parsed.pathname;
  await chrome.storage.local.set({ openTranscribeUrl: normalized });
  return parsed;
}

async function getTabSummary() {
  const tabs = await chrome.tabs.query({});
  const ytTab = tabs.find(
    (t) => t.url && t.url.includes('youtube.com/watch'),
  );
  const meetTab = tabs.find(
    (t) => t.url && t.url.includes('meet.google.com/') && !t.url.endsWith('meet.google.com/'),
  );
  const storedUrl = await getStoredUrl();
  let dashOrigin = DEFAULT_APP_URL;
  try {
    dashOrigin = new URL(storedUrl).origin;
  } catch {
    // Fallback
  }
  const dashTab = tabs.find(
    (t) =>
      t.url &&
      (t.url.startsWith(dashOrigin) ||
        t.url.startsWith('https://opentranscribe.pages.dev') ||
        t.url.startsWith('https://piyushsharma752008-cpu.github.io/opentranscribe') ||
        t.url.startsWith('http://localhost')),
  );

  return {
    hasYouTubeTab: Boolean(ytTab),
    youtubeTitle: ytTab?.title?.replace(/\s*-\s*YouTube$/, '').trim() || null,
    youtubeTabId: ytTab?.id || null,
    hasMeetTab: Boolean(meetTab),
    meetTitle: meetTab?.title?.replace(/\s*-\s*Google Meet$/, '').trim() || null,
    meetTabId: meetTab?.id || null,
    hasDashboardTab: Boolean(dashTab),
    dashboardTabId: dashTab?.id || null,
    dashboardTabUrl: dashTab?.url || null,
  };
}

async function queueAndDeliverPayload(targetRawUrl, payload, options = {}) {
  const { focusTab = true, preferredMode } = options;
  const targetUrl = await setStoredUrl(targetRawUrl);

  const existingQueueRes = await chrome.storage.local.get(['pendingImports']);
  const queue = Array.isArray(existingQueueRes.pendingImports)
    ? existingQueueRes.pendingImports
    : [];

  // Keep queue bounded; avoid queueing old speaker heartbeats if many pile up
  const filteredQueue =
    payload.source === 'gmeet-speaker'
      ? queue.filter((p) => p.source !== 'gmeet-speaker')
      : queue;

  filteredQueue.push(payload);
  await chrome.storage.local.set({ pendingImports: filteredQueue.slice(-10) });

  const tabs = await chrome.tabs.query({});
  const existing = tabs.find(
    (t) =>
      t.url &&
      (t.url.startsWith(targetUrl.origin) ||
        t.url.startsWith('https://opentranscribe.pages.dev') ||
        t.url.startsWith('https://piyushsharma752008-cpu.github.io/opentranscribe') ||
        t.url.startsWith('http://localhost')),
  );

  if (existing && existing.id) {
    if (focusTab) {
      await chrome.tabs.update(existing.id, { active: true });
      if (existing.windowId) {
        await chrome.windows.update(existing.windowId, { focused: true }).catch(() => undefined);
      }
    }
    try {
      await chrome.tabs.sendMessage(existing.id, { type: 'FLUSH_PENDING_IMPORTS' });
    } catch {
      // Content bridge will flush once page finishes ready handshake
    }
    return { tabId: existing.id, openedNew: false };
  }

  const launchUrl = new URL(targetUrl.href);
  launchUrl.searchParams.set('view', 'dashboard');
  if (preferredMode) {
    launchUrl.searchParams.set('mode', preferredMode);
  }

  const created = await chrome.tabs.create({
    url: launchUrl.href,
    active: focusTab,
  });

  return { tabId: created.id, openedNew: true };
}

/**
 * Injected into the YouTube watch tab (MAIN world) to extract captions.
 * Tries (1) YouTube player captionTracks JSON3/XML, and (2) YouTube's built-in
 * transcript DOM panel so PO-token empty timedtext responses still succeed.
 */
async function extractYouTubeCaptionsInPage() {
  const videoId = new URLSearchParams(window.location.search).get('v');
  if (!videoId) {
    throw new Error('Open a YouTube video watch page (?v=...) first.');
  }

  const parseTimestampToMs = (str) => {
    const parts = String(str || '')
      .trim()
      .split(':')
      .map((n) => Number.parseInt(n, 10));
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
    if (parts.length === 3) {
      return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
    }
    return 0;
  };

  // Helper: balanced bracket extractor so nested arrays inside captionTracks never break JSON.parse
  const extractJsonArrayAfterKey = (text, key) => {
    const marker = `"${key}":`;
    const idx = text.indexOf(marker);
    if (idx === -1) return null;
    const start = text.indexOf('[', idx + marker.length);
    if (start === -1) return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          return JSON.parse(text.slice(start, i + 1));
        }
      }
    }
    return null;
  };

  // Strategy 1: YouTube Player API / captionTracks
  let tracks = null;
  try {
    const player = document.getElementById('movie_player');
    const playerResp = player?.getPlayerResponse?.();
    const pTracks =
      playerResp?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    if (Array.isArray(pTracks) && pTracks.length > 0) {
      tracks = pTracks;
    }
  } catch {
    // Fallback below
  }

  if (!tracks) {
    const watchFlexy = document.querySelector('ytd-watch-flexy');
    const flexyTracks =
      watchFlexy?.playerData?.captions?.playerCaptionsTracklistRenderer
        ?.captionTracks;
    if (Array.isArray(flexyTracks) && flexyTracks.length > 0) {
      tracks = flexyTracks;
    }
  }

  if (!tracks) {
    try {
      const html = await fetch(window.location.href, {
        credentials: 'include',
      }).then((r) => r.text());
      tracks = extractJsonArrayAfterKey(html, 'captionTracks');
    } catch {
      // Fallback to DOM scraper
    }
  }

  const segments = [];

  if (Array.isArray(tracks) && tracks.length > 0) {
    const preferred =
      tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
      tracks.find((t) => t.languageCode?.startsWith('en')) ||
      tracks[0];

    try {
      const urlObj = new URL(preferred.baseUrl);
      if (!urlObj.searchParams.has('fmt')) {
        urlObj.searchParams.set('fmt', 'json3');
      }
      const rawText = await fetch(urlObj.toString(), {
        credentials: 'include',
      }).then((r) => r.text());

      if (rawText && rawText.trim().startsWith('{')) {
        const captionJson = JSON.parse(rawText);
        const events = Array.isArray(captionJson?.events)
          ? captionJson.events
          : [];
        for (const ev of events) {
          if (!Array.isArray(ev.segs)) continue;
          const text = ev.segs
            .map((s) => s.utf8 || '')
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
          if (!text) continue;
          const startMs = typeof ev.tStartMs === 'number' ? ev.tStartMs : 0;
          const durMs =
            typeof ev.dDurationMs === 'number' ? ev.dDurationMs : 2500;
          segments.push({
            startMs,
            endMs: startMs + durMs,
            text,
            speaker: 'YouTube',
          });
        }
      } else if (rawText && rawText.trim().startsWith('<')) {
        const doc = new DOMParser().parseFromString(rawText, 'text/xml');
        const nodes = Array.from(doc.querySelectorAll('text, p'));
        for (const node of nodes) {
          const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
          if (!text) continue;
          const startAttr = node.getAttribute('start') || node.getAttribute('t');
          const durAttr = node.getAttribute('dur') || node.getAttribute('d');
          const startMs = node.hasAttribute('t')
            ? Number(startAttr || 0)
            : Math.round(Number(startAttr || 0) * 1000);
          const durMs = node.hasAttribute('d')
            ? Number(durAttr || 2500)
            : Math.round(Number(durAttr || 2.5) * 1000);
          segments.push({
            startMs,
            endMs: startMs + durMs,
            text,
            speaker: 'YouTube',
          });
        }
      }
    } catch {
      // Fall through to Strategy 2 (DOM transcript panel)
    }
  }

  // Strategy 2: Open/read YouTube's built-in Transcript DOM panel (works even when timedtext returns 0 bytes)
  if (segments.length === 0) {
    const readDomSegments = () => {
      const legacy = Array.from(
        document.querySelectorAll('ytd-transcript-segment-renderer'),
      );
      if (legacy.length > 0) {
        return legacy
          .map((el) => {
            const ts = el.querySelector('.segment-timestamp')?.textContent || '0:00';
            const txt =
              el.querySelector('.segment-text')?.textContent?.replace(/\s+/g, ' ').trim() || '';
            const startMs = parseTimestampToMs(ts);
            return txt ? { startMs, endMs: startMs + 3000, text: txt, speaker: 'YouTube' } : null;
          })
          .filter(Boolean);
      }

      const modern = Array.from(
        document.querySelectorAll('transcript-segment-view-model'),
      );
      if (modern.length > 0) {
        return modern
          .map((el) => {
            const ts =
              el.querySelector('.ytwTranscriptSegmentViewModelTimestamp')?.textContent || '0:00';
            const txt =
              el.querySelector('span[role="text"], .yt-core-attributed-string')
                ?.textContent?.replace(/\s+/g, ' ').trim() || '';
            const startMs = parseTimestampToMs(ts);
            return txt ? { startMs, endMs: startMs + 3000, text: txt, speaker: 'YouTube' } : null;
          })
          .filter(Boolean);
      }
      return [];
    };

    let domSegs = readDomSegments();
    if (domSegs.length === 0) {
      // Expand description if needed, then click Show transcript button
      const expandBtn = document.querySelector('tp-yt-paper-button#expand, #description-inline-expander #expand');
      if (expandBtn && typeof expandBtn.click === 'function') {
        expandBtn.click();
        await new Promise((r) => setTimeout(r, 250));
      }
      const transcriptBtn =
        document.querySelector('ytd-video-description-transcript-section-renderer button') ||
        document.querySelector('button[aria-label*="transcript" i]');
      if (transcriptBtn && typeof transcriptBtn.click === 'function') {
        transcriptBtn.click();
        for (let attempt = 0; attempt < 12; attempt++) {
          await new Promise((r) => setTimeout(r, 250));
          domSegs = readDomSegments();
          if (domSegs.length > 0) break;
        }
      }
    }

    for (let i = 0; i < domSegs.length; i++) {
      const cur = domSegs[i];
      const next = domSegs[i + 1];
      if (next && next.startMs > cur.startMs) {
        cur.endMs = next.startMs;
      }
      segments.push(cur);
    }
  }

  if (segments.length === 0) {
    throw new Error(
      'No captions found on this YouTube video. Use "YouTube Tab (Live Audio)" in the Dashboard to transcribe it with Whisper AI.',
    );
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

/**
 * Injected into Google Meet (ISOLATED world) to detect active speakers & call title
 * and stream speaker changes directly to the service worker.
 */
function toggleMeetObserverInPage(enable) {
  const key = '__openTranscribeMeetObserver';
  if (window[key]?.timer) {
    clearInterval(window[key].timer);
    delete window[key];
  }
  if (!enable) return { observing: false };

  let lastSpeaker = null;
  const detectSpeaker = () => {
    // 1. Prefer participant tiles currently indicating speech via Meet's audio wave/speaking state
    const activeNodes = Array.from(
      document.querySelectorAll(
        '[data-participant-id], [data-self-name]',
      ),
    );
    for (const tile of activeNodes) {
      const hasActiveIndicator =
        tile.querySelector('[aria-label*="speaking" i], [data-is-speaking="true"]') ||
        tile.getAttribute('data-is-speaking') === 'true';
      if (hasActiveIndicator) {
        const label =
          tile.querySelector('[data-self-name]')?.textContent?.trim() ||
          tile.textContent?.split('\n')[0]?.trim();
        if (label && label.length > 1 && label.length < 48) {
          return label;
        }
      }
    }

    // 2. Fallback: first visible remote participant name tile
    for (const tile of activeNodes) {
      const text = tile.textContent?.split('\n')[0]?.trim();
      if (
        text &&
        text.length > 1 &&
        text.length < 40 &&
        !/^(you|more_vert|mic|videocam)/i.test(text)
      ) {
        return text;
      }
    }
    return null;
  };

  const poll = () => {
    const speakerName = detectSpeaker();
    if (speakerName && speakerName !== lastSpeaker) {
      lastSpeaker = speakerName;
      chrome.runtime.sendMessage({
        type: 'MEET_SPEAKER_OBSERVED',
        speakerName,
        meetingTitle: document.title.replace(/\s*-\s*Google Meet$/, '').trim(),
      });
    }
  };

  poll();
  const timer = setInterval(poll, 1500);
  window[key] = { timer };
  return { observing: true, initialSpeaker: lastSpeaker };
}

async function resolveYouTubeTabId(preferredTabId) {
  if (preferredTabId) return preferredTabId;
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active?.id && active.url?.includes('youtube.com/watch')) {
    return active.id;
  }
  const summary = await getTabSummary();
  if (summary.youtubeTabId) return summary.youtubeTabId;
  throw new Error('Open a YouTube video tab (youtube.com/watch?v=...) first.');
}

async function resolveMeetTabId(preferredTabId) {
  if (preferredTabId) return preferredTabId;
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active?.id && active.url?.includes('meet.google.com/')) {
    return active.id;
  }
  const summary = await getTabSummary();
  if (summary.meetTabId) return summary.meetTabId;
  throw new Error('Open an active Google Meet tab (meet.google.com/...) first.');
}

async function runExtractYouTube(preferredTabId) {
  const tabId = await resolveYouTubeTabId(preferredTabId);
  const [execResult] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: extractYouTubeCaptionsInPage,
  });
  if (execResult?.error) {
    throw new Error(execResult.error.message || 'YouTube extraction failed.');
  }
  if (!execResult?.result) {
    throw new Error('Could not read captions from the YouTube video tab.');
  }
  return execResult.result;
}

async function runMeetAutoSync(enable, preferredTabId) {
  const tabId = await resolveMeetTabId(preferredTabId);
  await chrome.storage.local.set({ meetAutoSync: enable });
  const [execResult] = await chrome.scripting.executeScript({
    target: { tabId },
    func: toggleMeetObserverInPage,
    args: [enable],
  });
  return execResult?.result || { observing: enable };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case 'GET_STATUS': {
        const [tabs, stored] = await Promise.all([
          getTabSummary(),
          chrome.storage.local.get([
            'openTranscribeUrl',
            'meetAutoSync',
            'dashboardState',
          ]),
        ]);
        sendResponse({
          ok: true,
          version: chrome.runtime.getManifest().version,
          dashboardUrl: stored.openTranscribeUrl || DEFAULT_APP_URL,
          meetAutoSync: Boolean(stored.meetAutoSync),
          dashboardState: stored.dashboardState || null,
          ...tabs,
        });
        return;
      }

      case 'EXTRACT_YOUTUBE': {
        const payload = await runExtractYouTube(message.tabId);
        if (message.sendToDashboard) {
          const url = message.dashboardUrl || (await getStoredUrl());
          await queueAndDeliverPayload(url, payload, {
            focusTab: message.focusDashboard !== false,
            preferredMode: 'youtube',
          });
        }
        sendResponse({ ok: true, payload });
        return;
      }

      case 'SET_MEET_AUTOSYNC': {
        const res = await runMeetAutoSync(
          Boolean(message.enabled),
          message.tabId,
        );
        sendResponse({ ok: true, ...res });
        return;
      }

      case 'MEET_SPEAKER_OBSERVED': {
        const url = await getStoredUrl();
        await queueAndDeliverPayload(
          url,
          {
            type: 'OPENTRANSCRIBE_IMPORT',
            version: 1,
            source: 'gmeet-speaker',
            speakerName: message.speakerName,
            title: message.meetingTitle,
          },
          { focusTab: false },
        );
        chrome.runtime.sendMessage({
          type: 'SIDE_PANEL_MEET_SPEAKER',
          speakerName: message.speakerName,
        }).catch(() => undefined);
        sendResponse({ ok: true });
        return;
      }

      case 'OPEN_DASHBOARD': {
        const url = await setStoredUrl(message.dashboardUrl);
        const launchUrl = new URL(url.href);
        launchUrl.searchParams.set('view', 'dashboard');
        if (message.mode) {
          launchUrl.searchParams.set('mode', message.mode);
        }

        const tabs = await chrome.tabs.query({});
        const existing = tabs.find(
          (t) =>
            t.url &&
            (t.url.startsWith(url.origin) ||
              t.url.startsWith('https://opentranscribe.pages.dev') ||
              t.url.startsWith('https://piyushsharma752008-cpu.github.io/opentranscribe') ||
              t.url.startsWith('http://localhost')),
        );
        if (existing?.id) {
          await chrome.tabs.update(existing.id, { active: true });
          if (existing.windowId) {
            await chrome.windows.update(existing.windowId, { focused: true }).catch(() => undefined);
          }
          if (message.mode) {
            await chrome.tabs.sendMessage(existing.id, {
              type: 'SWITCH_DASHBOARD_MODE',
              mode: message.mode,
            }).catch(() => undefined);
          }
          sendResponse({ ok: true, tabId: existing.id });
          return;
        }
        const created = await chrome.tabs.create({ url: launchUrl.href, active: true });
        sendResponse({ ok: true, tabId: created.id });
        return;
      }

      case 'DASHBOARD_STATE_UPDATE': {
        await chrome.storage.local.set({ dashboardState: message.state });
        chrome.runtime
          .sendMessage({ type: 'SIDE_PANEL_DASHBOARD_STATE', state: message.state })
          .catch(() => undefined);
        sendResponse({ ok: true });
        return;
      }

      default:
        sendResponse({ ok: false, error: 'Unknown message type' });
    }
  })().catch((err) => {
    sendResponse({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  });

  return true;
});
