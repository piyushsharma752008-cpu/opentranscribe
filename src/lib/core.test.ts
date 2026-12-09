import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeRms,
  downsampleTo16kHz,
  mixChannelsToMono,
  sliceAudioChunks,
} from './audioUtils';
import {
  analyzeTranscriptLocally,
  buildSummaryPrompt,
  exportToMarkdown,
  exportToSrt,
  exportToTxt,
  exportToVtt,
} from './exporters';
import {
  parseExtensionCommandResult,
  parseExtensionPayload,
  parseExtensionStatus,
} from './extensionBridge';
import { cleanTranscriptText, formatTimestamp } from './textFilters';
import { shouldSuppressMicForEcho, VadSegmenter } from './vadSegmenter';
import type { TranscriptSession } from '../types/transcript';

test('audioUtils: computeRms and mixChannelsToMono', () => {
  assert.equal(computeRms(new Float32Array(0)), 0);
  assert.ok(Math.abs(computeRms(new Float32Array([0.5, -0.5, 0.5, -0.5])) - 0.5) < 1e-6);

  const left = new Float32Array([1, 0, -1]);
  const right = new Float32Array([0, 1, 1]);
  const mono = mixChannelsToMono([left, right]);
  assert.deepEqual(Array.from(mono), [0.5, 0.5, 0]);
});

test('audioUtils: downsampleTo16kHz and sliceAudioChunks', () => {
  const input48k = new Float32Array(48_000).fill(0.25);
  const down = downsampleTo16kHz(input48k, 48_000, 16_000);
  assert.equal(down.length, 16_000);
  assert.ok(Math.abs(down[0] - 0.25) < 1e-6);

  // Upsample 8 kHz -> 16 kHz
  const input8k = new Float32Array([0, 1, 0]);
  const up = downsampleTo16kHz(input8k, 8_000, 16_000);
  assert.equal(up.length, 6);

  // Chunk slicing skips pure silence
  const silent = new Float32Array(16_000 * 10);
  assert.equal(sliceAudioChunks(silent, 5, 1).length, 0);

  const voiced = new Float32Array(16_000 * 12).fill(0.1);
  const chunks = sliceAudioChunks(voiced, 5, 1);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].startMs, 0);
  assert.equal(chunks[0].endMs, 5000);
  assert.equal(chunks[1].startMs, 4000);
});

test('vadSegmenter: captures pre-roll, interim, and hangover finalization', () => {
  const vad = new VadSegmenter({
    sampleRate: 16_000,
    baseThreshold: 0.02,
    preRollMs: 200,
    hangoverMs: 300,
    minSpeechMs: 150,
    interimIntervalMs: 500,
    maxUtteranceMs: 4_000,
  });

  const frameSamples = 1600; // 100 ms per frame
  const quiet = new Float32Array(frameSamples).fill(0.001);
  const speech = new Float32Array(frameSamples).fill(0.1);

  // 300ms silence -> no trigger
  for (let i = 0; i < 3; i++) {
    const res = vad.push(quiet);
    assert.equal(res.utterances.length, 0);
    assert.equal(vad.speaking, false);
  }

  // 600ms speech -> triggers speaking + interim at 500ms+
  let sawInterim = false;
  for (let i = 0; i < 6; i++) {
    const res = vad.push(speech);
    if (res.utterances.some((u) => !u.isFinal)) {
      sawInterim = true;
    }
  }
  assert.equal(vad.speaking, true);
  assert.equal(sawInterim, true);

  // 300ms silence -> closes final utterance including pre-roll
  let finalized = null;
  for (let i = 0; i < 3; i++) {
    const res = vad.push(quiet);
    const fin = res.utterances.find((u) => u.isFinal);
    if (fin) finalized = fin;
  }

  assert.ok(finalized);
  assert.equal(vad.speaking, false);
  assert.ok(finalized.samples.length >= frameSamples * 9);
  assert.ok(finalized.startMs <= 200);
});

test('vadSegmenter: rejects micro-pops and supports flush + echo guard', () => {
  const vad = new VadSegmenter({
    sampleRate: 16_000,
    baseThreshold: 0.02,
    hangoverMs: 200,
    minSpeechMs: 300,
  });

  const frameSamples = 1600; // 100 ms
  const quiet = new Float32Array(frameSamples).fill(0.001);
  const pop = new Float32Array(frameSamples).fill(0.1);

  vad.push(pop); // only 100ms speech
  const res1 = vad.push(quiet);
  const res2 = vad.push(quiet);
  assert.equal(res1.utterances.length, 0);
  assert.equal(res2.utterances.length, 0);

  // Echo guard suppresses weak mic bleed while tab audio is speaking loudly
  assert.equal(shouldSuppressMicForEcho(0.02, 0.08, true, true), true);
  assert.equal(shouldSuppressMicForEcho(0.09, 0.08, true, true), false);
  assert.equal(shouldSuppressMicForEcho(0.02, 0.08, true, false), false);
});

test('textFilters: removes Whisper hallucinations and formats timestamps', () => {
  assert.equal(cleanTranscriptText('[BLANK_AUDIO]'), '');
  assert.equal(cleanTranscriptText('Thank you for watching.'), '');
  assert.equal(cleanTranscriptText('Thanks for watching!'), '');
  assert.equal(cleanTranscriptText('okay okay okay okay okay okay'), '');
  assert.equal(
    cleanTranscriptText('  We should   ship the fix on Friday.  '),
    'We should ship the fix on Friday.',
  );

  assert.equal(formatTimestamp(0), '00:00');
  assert.equal(formatTimestamp(65_000), '01:05');
  assert.equal(formatTimestamp(3_661_000), '01:01:01');
});

test('exporters: formats Markdown, TXT, SRT, VTT, and extracts local insights', () => {
  const session: TranscriptSession = {
    id: 'test-1',
    title: 'Weekly Sync',
    source: 'gmeet',
    modelId: 'onnx-community/whisper-tiny.en',
    language: 'en',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_060_000,
    durationMs: 12_500,
    segments: [
      {
        id: 's1',
        speaker: 'You',
        channel: 'mic',
        startMs: 1250,
        endMs: 3500,
        text: 'Can we deploy the Cloudflare Pages build by Friday?',
        createdAt: 1_700_000_001_000,
      },
      {
        id: 's2',
        speaker: 'Alex',
        channel: 'tab',
        startMs: 4000,
        endMs: 9200,
        text: 'Yes, I will push the workflow and verify the deployment.',
        createdAt: 1_700_000_005_000,
      },
    ],
  };

  assert.ok(exportToMarkdown(session).includes('# Weekly Sync'));
  assert.ok(exportToTxt(session).includes('[00:01] You:'));
  assert.ok(exportToSrt(session).includes('00:00:01,250 --> 00:00:03,500'));
  assert.ok(exportToVtt(session).startsWith('WEBVTT'));
  assert.ok(buildSummaryPrompt(session).includes('Executive summary'));

  const analysis = analyzeTranscriptLocally(session);
  assert.equal(analysis.segmentCount, 2);
  assert.equal(analysis.actionItems.length, 2);
  assert.equal(analysis.questions.length, 1);
  assert.equal(analysis.speakerBreakdown[0].speaker, 'Alex');
});

test('extensionBridge: validates extension payloads safely', () => {
  assert.equal(parseExtensionPayload(null), null);
  assert.equal(parseExtensionPayload({ type: 'OTHER', version: 1 }), null);

  const valid = parseExtensionPayload({
    type: 'OPENTRANSCRIBE_IMPORT',
    version: 1,
    source: 'youtube-captions',
    title: 'Demo Video',
    segments: [
      { startMs: 0, endMs: 2000, text: 'Hello world' },
      { startMs: 2000, endMs: 4000, text: '   ' },
    ],
  });

  assert.ok(valid);
  assert.equal(valid.segments?.length, 1);
  assert.equal(valid.segments?.[0].text, 'Hello world');

  const status = parseExtensionStatus({
    type: 'OPENTRANSCRIBE_EXT_STATUS',
    connected: true,
    extVersion: '1.2.0',
    hasYouTubeTab: true,
    youtubeTitle: 'Test Video',
    hasMeetTab: false,
    meetAutoSync: true,
  });
  assert.ok(status);
  assert.equal(status.connected, true);
  assert.equal(status.extVersion, '1.2.0');
  assert.equal(status.youtubeTitle, 'Test Video');
  assert.equal(status.meetAutoSync, true);

  const cmdRes = parseExtensionCommandResult({
    type: 'OPENTRANSCRIBE_EXT_RESULT',
    requestId: 'cmd-1',
    ok: false,
    error: 'Open a YouTube video tab first.',
  });
  assert.ok(cmdRes);
  assert.equal(cmdRes.ok, false);
  assert.equal(cmdRes.error, 'Open a YouTube video tab first.');
});
