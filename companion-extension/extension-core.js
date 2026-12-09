/**
 * Shared UI helpers for OpenTranscribe Companion popup and side panel.
 * Communicates via the MV3 background service worker so popup closure or
 * tab loading never drops payloads or permissions.
 */
window.OpenTranscribeExt = (() => {
  const DEFAULT_APP_URL = 'https://opentranscribe.pages.dev';

  function formatMs(ms) {
    const safe = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async function sendBg(message) {
    const res = await chrome.runtime.sendMessage(message);
    if (!res?.ok) {
      throw new Error(res?.error || 'Extension background request failed');
    }
    return res;
  }

  function getStatus() {
    return sendBg({ type: 'GET_STATUS' });
  }

  function extractYouTube({ sendToDashboard = false, dashboardUrl, focusDashboard = true } = {}) {
    return sendBg({
      type: 'EXTRACT_YOUTUBE',
      sendToDashboard,
      dashboardUrl,
      focusDashboard,
    });
  }

  function setMeetAutoSync(enabled) {
    return sendBg({ type: 'SET_MEET_AUTOSYNC', enabled });
  }

  function openDashboard(dashboardUrl, mode) {
    return sendBg({ type: 'OPEN_DASHBOARD', dashboardUrl, mode });
  }

  function toMarkdown(payload) {
    const lines = [
      `# ${payload.title || 'YouTube Transcript'}`,
      '',
      ...(payload.sourceUrl ? [`- URL: ${payload.sourceUrl}`, ''] : []),
    ];
    for (const seg of payload.segments || []) {
      lines.push(
        `- **[${formatMs(seg.startMs)}] ${seg.speaker || 'YouTube'}:** ${seg.text}`,
      );
    }
    return lines.join('\n');
  }

  return {
    DEFAULT_APP_URL,
    formatMs,
    getStatus,
    extractYouTube,
    setMeetAutoSync,
    openDashboard,
    toMarkdown,
  };
})();
