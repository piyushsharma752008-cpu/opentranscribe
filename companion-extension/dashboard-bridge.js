/**
 * Content script injected automatically into the OpenTranscribe Web Dashboard.
 * Provides a zero-race two-way bridge between the Dashboard React app and
 * the Chrome Extension background worker / Side Panel.
 */
(() => {
  const ORIGIN = window.location.origin;

  function postToPage(payload) {
    window.postMessage(payload, ORIGIN);
  }

  async function flushPendingImports() {
    const res = await chrome.storage.local.get(['pendingImports']);
    const queue = Array.isArray(res.pendingImports) ? res.pendingImports : [];
    if (queue.length === 0) return;

    await chrome.storage.local.set({ pendingImports: [] });
    for (const item of queue) {
      postToPage(item);
    }
  }

  async function pushExtensionStatus() {
    try {
      const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
      if (status?.ok) {
        postToPage({
          type: 'OPENTRANSCRIBE_EXT_STATUS',
          version: 1,
          extVersion: status.version,
          connected: true,
          hasYouTubeTab: status.hasYouTubeTab,
          youtubeTitle: status.youtubeTitle,
          hasMeetTab: status.hasMeetTab,
          meetTitle: status.meetTitle,
          meetAutoSync: status.meetAutoSync,
        });
      }
    } catch {
      // Extension reloaded or disabled
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') {
      return;
    }

    const msg = event.data;

    if (msg.type === 'OPENTRANSCRIBE_DASHBOARD_READY') {
      void pushExtensionStatus();
      void flushPendingImports();
      return;
    }

    if (msg.type === 'OPENTRANSCRIBE_DASHBOARD_STATE' && msg.state) {
      chrome.runtime
        .sendMessage({ type: 'DASHBOARD_STATE_UPDATE', state: msg.state })
        .catch(() => undefined);
      return;
    }

    if (msg.type === 'OPENTRANSCRIBE_EXT_CMD') {
      const requestId = msg.requestId || '';
      void (async () => {
        try {
          if (msg.action === 'refresh-status') {
            await pushExtensionStatus();
            postToPage({
              type: 'OPENTRANSCRIBE_EXT_RESULT',
              requestId,
              ok: true,
            });
            return;
          }

          if (msg.action === 'grab-youtube') {
            const res = await chrome.runtime.sendMessage({
              type: 'EXTRACT_YOUTUBE',
              sendToDashboard: false,
            });
            if (!res?.ok) throw new Error(res?.error || 'YouTube extraction failed');
            postToPage(res.payload);
            postToPage({
              type: 'OPENTRANSCRIBE_EXT_RESULT',
              requestId,
              ok: true,
              message: `Imported ${res.payload.segments.length} YouTube lines`,
            });
            return;
          }

          if (msg.action === 'sync-meet-speaker') {
            const res = await chrome.runtime.sendMessage({
              type: 'SET_MEET_AUTOSYNC',
              enabled: Boolean(msg.enabled),
            });
            if (!res?.ok) throw new Error(res?.error || 'Meet speaker sync failed');
            if (res.initialSpeaker) {
              postToPage({
                type: 'OPENTRANSCRIBE_IMPORT',
                version: 1,
                source: 'gmeet-speaker',
                speakerName: res.initialSpeaker,
              });
            }
            await pushExtensionStatus();
            postToPage({
              type: 'OPENTRANSCRIBE_EXT_RESULT',
              requestId,
              ok: true,
              observing: res.observing,
            });
          }
        } catch (err) {
          postToPage({
            type: 'OPENTRANSCRIBE_EXT_RESULT',
            requestId,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      })();
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'FLUSH_PENDING_IMPORTS') {
      void flushPendingImports();
    } else if (msg?.type === 'SWITCH_DASHBOARD_MODE' && msg.mode) {
      postToPage({
        type: 'OPENTRANSCRIBE_SWITCH_MODE',
        mode: msg.mode,
      });
    }
  });

  // Announce presence proactively if bridge mounts after React
  void pushExtensionStatus();
  void flushPendingImports();
})();
