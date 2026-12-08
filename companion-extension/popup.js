const ext = window.OpenTranscribeExt;
const appUrlInput = document.getElementById('appUrl');
const ytBtn = document.getElementById('ytBtn');
const meetBtn = document.getElementById('meetBtn');
const sidePanelBtn = document.getElementById('sidePanelBtn');
const openDashBtn = document.getElementById('openDashBtn');
const statusEl = document.getElementById('status');

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? 'err' : '';
}

ext.loadDashboardUrl().then((url) => {
  appUrlInput.value = url;
});

ytBtn.addEventListener('click', async () => {
  try {
    setStatus('Extracting YouTube captions...');
    const payload = await ext.extractFromActiveYouTubeTab();
    await ext.sendPayloadToDashboard(appUrlInput.value, payload, true);
    setStatus(`Sent ${payload.segments.length} caption lines to Dashboard.`);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

meetBtn.addEventListener('click', async () => {
  try {
    const speakerName = await ext.detectActiveMeetSpeaker();
    await ext.sendPayloadToDashboard(
      appUrlInput.value,
      {
        type: 'OPENTRANSCRIBE_IMPORT',
        version: 1,
        source: 'gmeet-speaker',
        speakerName,
      },
      false,
    );
    setStatus(`Synced Meet speaker: ${speakerName}`);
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
    const targetUrl = ext.normalizeDashboardUrl(appUrlInput.value);
    await ext.findOrOpenDashboardTab(targetUrl, true);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});
