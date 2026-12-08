import {
  downsampleTo16kHz,
  mixChannelsToMono,
  WHISPER_SAMPLE_RATE,
} from '../lib/audioUtils';

export interface DecodedAudioFile {
  samples16k: Float32Array;
  durationMs: number;
}

/**
 * Decodes any browser-supported audio or video file (mp3, wav, m4a, mp4, webm, ogg)
 * locally in memory into a 16 kHz mono Float32Array for Whisper.
 */
export async function decodeMediaFileTo16kHz(
  file: File,
): Promise<DecodedAudioFile> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext;
  const ctx = new AudioCtx();

  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const channels: Float32Array[] = [];
    for (let i = 0; i < decoded.numberOfChannels; i++) {
      channels.push(decoded.getChannelData(i));
    }
    const mono = mixChannelsToMono(channels);
    const samples16k = downsampleTo16kHz(
      mono,
      decoded.sampleRate,
      WHISPER_SAMPLE_RATE,
    );
    const durationMs = Math.round(decoded.duration * 1000);
    return { samples16k, durationMs };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
