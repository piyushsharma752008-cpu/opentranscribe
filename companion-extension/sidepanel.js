const ext = window.OpenTranscribeExt;
const appUrlInput = document.getElementById('appUrl');
const connPill = document.getElementById('connPill');
const grabYtBtn = document.getElementById('grabYtBtn');
const sendDashBtn = document.getElementById('sendDashBtn');
const meetSyncBtn = document.getElementById('meetSyncBtn');
const openDashBtn = document.getElementById('openDashBtn');
const viewLiveBtn = document.getElementById('viewLiveBtn');
const viewYtBtn = document.getElementById('viewYtBtn');
const copyMdBtn = document.getElementById('copyMdBtn');
const statusEl = document.getElementById('status');
const transcriptBox = document.getElementById('transcriptBox');

let latestYtPayload = null;
let latestDashboardState = null;
let activeTabView = 'live';
let meetAutoSync = false;

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? 'err' : '';
}

function renderLines(title, subtitle, segments, fallbackText) {
  transcriptBox.innerHTML = '';

  const header = document.createElement('div');
  header.style.marginBottom = '8px';
  header.style.borderBottom = '0.5px solid rgba(28,25,23,0.2)';
  header.style.paddingBottom = '6px';

  const titleEl = document.createElement('div');
  titleEl.style.fontWeight = '700';
  titleEl.style.fontSize = '13px';
  titleEl.textContent = title;
  header.appendChild(titleEl);

  if (subtitle) {
    const subEl = document.createElement('div');
    subEl.style.fontFamily = '"Helvetica Neue", Arial, sans-serif';
    subEl.style.fontSize = '10px';
    subEl.style.color = '#57534e';
    subEl.style.marginTop = '2px';
    subEl.textContent = subtitle;
    header.appendChild(subEl);
  }
  transcriptBox.appendChild(header);

  if (!segments || segments.length === 0) {
    const empty = document.createElement('p');
    empty.style.fontSize = '12px';
    empty.style.color = '#57534e';
    empty.style.margin = '0';
    empty.textContent = fallbackText;
    transcriptBox.appendChild(empty);
    return;
  }

  for (const seg of segments) {
    const row = document.createElement('div');
    row.className = 'line';

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `[${ext.formatMs(seg.startMs || 0)}] ${
      seg.speaker || 'Speaker'
    }`;

    const body = document.createElement('div');
    body.textContent = seg.text;

    row.appendChild(meta);
    row.appendChild(body);
    transcriptBox.appendChild(row);
  }

  transcriptBox.scrollTop = transcriptBox.scrollHeight;
}

function renderActiveView() {
  viewLiveBtn.className =
    activeTabView === 'live' ? 'tab-btn active' : 'tab-btn';
  viewYtBtn.className = activeTabView === 'yt' ? 'tab-btn active' : 'tab-btn';

  if (activeTabView === 'yt') {
    if (!latestYtPayload) {
      renderLines(
        'YouTube Captions Preview',
        'Open a YouTube video tab and click Grab YouTube CC.',
        [],
        'No YouTube captions loaded yet.',
      );
      return;
    }
    renderLines(
      latestYtPayload.title || 'YouTube Captions',
      `${latestYtPayload.segments.length} lines extracted`,
      latestYtPayload.segments,
      'No caption lines available.',
    );
    return;
  }

  if (!latestDashboardState) {
    renderLines(
      'Dashboard Live Feed',
      'Open your Web Dashboard to mirror live transcriptions here.',
      [],
      'Start Google Meet, YouTube Tab, or File transcription on the Web Dashboard — lines will appear here automatically.',
    );
    return;
  }

  const stateTag = latestDashboardState.isRecording
    ? latestDashboardState.isPaused
      ? 'PAUSED'
      : `LIVE • ${ext.formatMs(latestDashboardState.elapsedMs || 0)}`
    : 'SAVED IN DASHBOARD';

  const speakerTag = latestDashboardState.activeMeetSpeaker
    ? ` | Active Meet Speaker: ${latestDashboardState.activeMeetSpeaker}`
    : '';

  renderLines(
    latestDashboardState.title || 'Active Session',
    `${stateTag}${speakerTag}`,
    latestDashboardState.segments || [],
    'Waiting for speech or caption lines from your Dashboard...',
  );
}

async function refreshSidePanelStatus() {
  try {
    const status = await ext.getStatus();
    appUrlInput.value = status.dashboardUrl || ext.DEFAULT_APP_URL;
    meetAutoSync = Boolean(status.meetAutoSync);
    if (status.dashboardState) {
      latestDashboardState = status.dashboardState;
    }

    if (status.hasDashboardTab) {
      connPill.textContent = 'Dashboard Linked ✓';
      connPill.className = 'pill connected';
    } else {
      connPill.textContent = 'Dashboard Closed';
      connPill.className = 'pill';
    }

    meetSyncBtn.textContent = meetAutoSync
      ? 'Stop Meet Sync'
      : 'Auto-Sync Meet';

    renderActiveView();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
}

void refreshSidePanelStatus();

// Listen for real-time updates streamed from Dashboard <-> background.js
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'SIDE_PANEL_DASHBOARD_STATE' && msg.state) {
    latestDashboardState = msg.state;
    connPill.textContent = 'Dashboard Linked ✓';
    connPill.className = 'pill connected';
    if (activeTabView === 'live') {
      renderActiveView();
    }
  } else if (msg?.type === 'SIDE_PANEL_MEET_SPEAKER' && msg.speakerName) {
    setStatus(`Active Meet Speaker: ${msg.speakerName}`);
  }
});

viewLiveBtn.addEventListener('click', () => {
  activeTabView = 'live';
  renderActiveView();
});

viewYtBtn.addEventListener('click', () => {
  activeTabView = 'yt';
  renderActiveView();
});

grabYtBtn.addEventListener('click', async () => {
  try {
    setStatus('Reading YouTube captions...');
    const res = await ext.extractYouTube({ sendToDashboard: false });
    latestYtPayload = res.payload;
    activeTabView = 'yt';
    renderActiveView();
    setStatus(`Loaded ${res.payload.segments.length} lines cleanly.`);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

sendDashBtn.addEventListener('click', async () => {
  try {
    setStatus('Sending transcript to Dashboard...');
    const res = await ext.extractYouTube({
      sendToDashboard: true,
      dashboardUrl: appUrlInput.value,
      focusDashboard: true,
    });
    latestYtPayload = res.payload;
    activeTabView = 'live';
    renderActiveView();
    setStatus(`Synced ${res.payload.segments.length} lines to Dashboard!`);
    await refreshSidePanelStatus();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

meetSyncBtn.addEventListener('click', async () => {
  try {
    const nextEnabled = !meetAutoSync;
    const res = await ext.setMeetAutoSync(nextEnabled);
    meetAutoSync = Boolean(res.observing);
    if (nextEnabled) {
      await ext.openDashboard(appUrlInput.value, 'gmeet');
    }
    setStatus(
      meetAutoSync
        ? `Live Meet speaker sync active${
            res.initialSpeaker ? ` (${res.initialSpeaker})` : ''
          }.`
        : 'Meet speaker sync stopped.',
    );
    await refreshSidePanelStatus();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

openDashBtn.addEventListener('click', async () => {
  try {
    await ext.openDashboard(appUrlInput.value);
    await refreshSidePanelStatus();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
});

copyMdBtn.addEventListener('click', async () => {
  const payload =
    activeTabView === 'yt' && latestYtPayload
      ? latestYtPayload
      : latestDashboardState
        ? {
            title: latestDashboardState.title,
            segments: latestDashboardState.segments,
          }
        : null;

  if (!payload || !payload.segments?.length) {
    setStatus('No transcript lines to copy yet.', true);
    return;
  }
  await navigator.clipboard.writeText(ext.toMarkdown(payload));
  setStatus('Copied Markdown transcript to clipboard.');
});
