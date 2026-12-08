const ext = window.OpenTranscribeExt;
const appUrlInput = document.getElementById('appUrl');
const grabYtBtn = document.getElementById('grabYtBtn');
const sendDashBtn = document.getElementById('sendDashBtn');
const meetSyncBtn = document.getElementById('meetSyncBtn');
const copyMdBtn = document.getElementById('copyMdBtn');
const statusEl = document.getElementById('status');
const transcriptBox = document.getElementById('transcriptBox');

let latestPayload = null;

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? 'err' : '';
}

function renderPayload(payload) {
  transcriptBox.innerHTML = '';
  const heading = document.createElement('div');
  heading.style.fontWeight = '700';
  heading.style.fontSize = '14px';
  heading.style.marginBottom = '8px';
  heading.textContent = payload.title || 'YouTube Captions';
  transcriptBox.appendChild(heading);

  for (const seg of payload.segments || []) {
    const row = document.createElement('div');
    row.className = 'line';

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `[${ext.formatMs(seg.startMs)}] ${seg.speaker || 'YouTube'}`;

    const body = document.createElement('div');
    body.textContent = seg.text;

    row.appendChild(meta);
    row.appendChild(body);
    transcriptBox.appendChild(row);
  }
}

ext.loadDashboardUrl().then((url) => {
  appUrlInput.value = url;
});

grabYtBtn.addEventListener('click', async () => {
  try {
    setStatus('Reading YouTube captions...');
    const payload = await ext.extractFromActiveYouTubeTab();
    latestPayload = payload;
    renderPayload(payload);
    setStatus(`Loaded ${payload.segments.length} lines cleanly.`);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

sendDashBtn.addEventListener('click', async () => {
  try {
    if (!latestPayload) {
      latestPayload = await ext.extractFromActiveYouTubeTab();
      renderPayload(latestPayload);
    }
    await ext.sendPayloadToDashboard(appUrlInput.value, latestPayload, true);
    setStatus(`Sent ${latestPayload.segments.length} lines to Web Dashboard.`);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

meetSyncBtn.addEventListener('click', async () => {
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

copyMdBtn.addEventListener('click', async () => {
  if (!latestPayload) {
    setStatus('Preview YouTube captions first.', true);
    return;
  }
  await navigator.clipboard.writeText(ext.toMarkdown(latestPayload));
  setStatus('Copied Markdown transcript to clipboard.');
});
