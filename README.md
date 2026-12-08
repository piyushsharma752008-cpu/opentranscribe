# OpenTranscribe

100% client-side, **\$0 server / \$0 AI bill** transcription website for **Google Meet**, **YouTube**, **Microphone**, and **Audio/Video Files** powered by in-browser **WebGPU / WASM Whisper** (`Transformers.js`).

## Why It Costs \$0 Forever

- **No backend server:** Pure static React + Vite site (`dist/`). Host free on Cloudflare Pages, GitHub Pages, or Vercel.
- **No paid AI APIs:** Whisper runs locally inside the user's browser via WebGPU (with automatic WASM CPU fallback).
- **No database server:** Transcripts and settings stay saved locally in browser `IndexedDB`.

## Features

- **Google Meet Mode:** Captures Meet tab audio (`getDisplayMedia`) + your microphone (`getUserMedia`) on separate channels (`You` vs `Meeting / Tab`), with an optional Echo Guard toggle.
- **YouTube Mode:** Live YouTube tab-audio transcription in the browser, plus an optional zero-dependency `companion-extension/` to extract existing YouTube captions in 1 click without cloud IP blocks.
- **File Upload Mode:** Drag & drop `.mp3`, `.wav`, `.m4a`, `.mp4`, `.webm`, or `.ogg` files and transcribe locally with timestamps.
- **Smart Local Insights & Exports:** Zero-AI action-item & question extraction, speaker talk-share, editable speaker names/lines, and export to `.md`, `.txt`, `.srt`, `.vtt`, and `.json`.

## Local Development

```bash
npm install
npm run dev
```

## Build & Run Tests

```bash
npm test
npm run typecheck
npm run build
```

## Free Deployment

### Cloudflare Pages (Free, Unlimited Static Bandwidth)
1. Push this repo to GitHub.
2. Go to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Set build command to `npm run build` and output directory to `dist`.

### GitHub Pages (Free)
1. Push to `main`.
2. In your repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` builds and publishes automatically.

## Optional Companion Chrome Extension (`companion-extension/`)

1. Open `chrome://extensions` in Chrome, Edge, or Brave and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `companion-extension/` folder.
3. Click the extension on any YouTube video to send its captions directly into your hosted OpenTranscribe tab.
