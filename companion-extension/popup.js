const ext = window.OpenTranscribeExt;
const appUrlInput = document.getElementById('appUrl');
const connBadge = document.getElementById('connBadge');
const tabContext = document.getElementById('tabContext');
const ytBtn = document.getElementById('ytBtn');
const meetBtn = document.getElementById('meetBtn');
const sidePanelBtn = document.getElementById('sidePanelBtn');
const openDashBtn = document.getElementById('openDashBtn');
const statusEl = document.getElementById('status');

let meetAutoSync = false;

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? 'err' : '';
}

async function refreshPopupStatus() {
  try {
    const status = await ext.getStatus();
    appUrlInput.value = status.dashboardUrl || ext.DEFAULT_APP_URL;
    meetAutoSync = Boolean(status.meetAutoSync);

    if (status.hasDashboardTab) {
      connBadge.textContent = 'Dashboard Linked ✓';
      connBadge.className = 'tag connected';
    } else {
      connBadge.textContent = 'Dashboard Closed';
      connBadge.className = 'tag';
    }

    const parts = [];
    if (status.hasYouTubeTab) {
      parts.push(`YT: ${status.youtubeTitle || 'Video ready'}`);
    }
    if (status.hasMeetTab) {
      parts.push(`Meet: ${status.meetTitle || 'Call open'}`);
    }
    tabContext.textContent =
      parts.length > 0
        ? parts.join(' | ')
        : 'Open a YouTube video or Google Meet tab to sync.';

    meetBtn.textContent = meetAutoSync
      ? 'Stop Meet Speaker Auto-Sync'
      : 'Auto-Sync Meet Speakers → Dashboard';
  } catch (err) {
    connBadge.textContent = 'Offline';
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
}

void refreshPopupStatus();

ytBtn.addEventListener('click', async () => {
  try {
    setStatus('Extracting YouTube captions...');
    const res = await ext.extractYouTube({
      sendToDashboard: true,
      dashboardUrl: appUrlInput.value,
      focusDashboard: true,
    });
    setStatus(
      `Sent ${res.payload.segments.length} caption lines to Dashboard!`,
    );
    await refreshPopupStatus();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

meetBtn.addEventListener('click', async () => {
  try {
    const nextEnabled = !meetAutoSync;
    const res = await ext.setMeetAutoSync(nextEnabled);
    meetAutoSync = Boolean(res.observing);
    if (nextEnabled) {
      await ext.openDashboard(appUrlInput.value, 'gmeet');
    }
    setStatus(
      meetAutoSync
        ? `Live Meet speaker sync enabled${
            res.initialSpeaker ? ` (${res.initialSpeaker})` : ''
          }.`
        : 'Meet speaker sync paused.',
    );
    await refreshPopupStatus();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

sidePanelBtn.addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.windowId && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
    } else {
      setStatus('Side Panel requires Chrome 114+.', true);
    }
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

openDashBtn.addEventListener('click', async () => {
  try {
    await ext.openDashboard(appUrlInput.value);
    setStatus('Opened Dashboard.');
    await refreshPopupStatus();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});
