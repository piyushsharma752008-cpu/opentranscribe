import { downsampleTo16kHz, WHISPER_SAMPLE_RATE } from '../lib/audioUtils';
import { shouldSuppressMicForEcho, VadSegmenter, type VadUtterance } from '../lib/vadSegmenter';
import type { AudioLevels, SpeakerChannel } from '../types/transcript';

/**
 * Self-contained AudioWorkletProcessor loaded via Blob URL so it works cleanly
 * across Vite base paths, GitHub Pages subpaths, and Cloudflare Pages.
 */
const WORKLET_PROCESSOR_SOURCE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._bufferSize = 0;
    this._targetFrames = 2048;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channelData = input[0];
    if (!channelData || channelData.length === 0) return true;

    const copy = new Float32Array(channelData.length);
    copy.set(channelData);
    this._buffer.push(copy);
    this._bufferSize += copy.length;

    if (this._bufferSize >= this._targetFrames) {
      const merged = new Float32Array(this._bufferSize);
      let offset = 0;
      for (let i = 0; i < this._buffer.length; i++) {
        merged.set(this._buffer[i], offset);
        offset += this._buffer[i].length;
      }
      this.port.postMessage(merged, [merged.buffer]);
      this._buffer = [];
      this._bufferSize = 0;
    }
    return true;
  }
}
registerProcessor('opentranscribe-pcm-processor', PcmCaptureProcessor);
`;

export interface LiveCaptureCallbacks {
  onUtterance: (channel: SpeakerChannel, utterance: VadUtterance) => void;
  onLevels: (levels: AudioLevels) => void;
  onStreamEnded: (reason: string) => void;
}

export interface LiveCaptureOptions {
  captureTab: boolean;
  captureMic: boolean;
  echoGuard: boolean;
}

interface ChannelGraph {
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  node: AudioNode;
  cleanup: () => void;
}

export class LiveAudioCapture {
  private audioCtx: AudioContext | null = null;
  private workletBlobUrl: string | null = null;
  private micGraph: ChannelGraph | null = null;
  private tabGraph: ChannelGraph | null = null;

  private readonly micVad = new VadSegmenter();
  private readonly tabVad = new VadSegmenter();

  private latestMicRms = 0;
  private latestTabRms = 0;
  private paused = false;
  private echoGuard = true;
  private callbacks: LiveCaptureCallbacks;

  constructor(callbacks: LiveCaptureCallbacks) {
    this.callbacks = callbacks;
  }

  setEchoGuard(enabled: boolean): void {
    this.echoGuard = enabled;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Maps browser getDisplayMedia failures to actionable capture instructions. */
  private normalizeDisplayMediaError(err: unknown): Error {
    const name = err instanceof Error ? err.name : '';
    const message = err instanceof Error ? err.message : String(err);

    if (name === 'NotSupportedError' || /not supported/i.test(message)) {
      return new Error(
        'Live tab-audio capture (getDisplayMedia) is not supported in this embedded webview or mobile browser. Open this app in desktop Chrome, Edge, or Brave to capture YouTube or Google Meet tab audio live, use Mic Only, or upload audio in Media File.',
      );
    }

    if (name === 'NotAllowedError' || name === 'AbortError') {
      return new Error(
        'Tab share prompt was cancelled or permission was denied. Click Start again, pick your Chrome Tab, and enable "Also share tab audio".',
      );
    }

    return err instanceof Error ? err : new Error(message);
  }

  async start(options: LiveCaptureOptions): Promise<{
    hasTab: boolean;
    hasMic: boolean;
    tabLabel?: string;
  }> {
    this.echoGuard = options.echoGuard;
    this.paused = false;
    this.micVad.reset();
    this.tabVad.reset();

    if (!options.captureTab && !options.captureMic) {
      throw new Error('Select at least one audio source (Tab audio or Microphone).');
    }

    let tabStream: MediaStream | null = null;
    let micStream: MediaStream | null = null;

    try {
      if (options.captureTab) {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error(
            'Tab audio capture requires a modern desktop Chromium browser (Chrome, Edge, or Brave).',
          );
        }

        try {
          tabStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            } as MediaTrackConstraints,
          });
        } catch (displayErr) {
          throw this.normalizeDisplayMediaError(displayErr);
        }

        // Disable video frames immediately to save CPU while keeping the audio session active
        for (const videoTrack of tabStream.getVideoTracks()) {
          videoTrack.enabled = false;
        }

        const audioTracks = tabStream.getAudioTracks();
        if (audioTracks.length === 0) {
          for (const track of tabStream.getTracks()) track.stop();
          throw new Error(
            'No tab audio detected. In the Chrome share popup, select a Chrome Tab (Google Meet / YouTube) and enable "Also share tab audio".',
          );
        }

        audioTracks[0].addEventListener('ended', () => {
          this.callbacks.onStreamEnded('Tab sharing ended');
        });
      }

      if (options.captureMic) {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStream.getAudioTracks()[0]?.addEventListener('ended', () => {
          this.callbacks.onStreamEnded('Microphone disconnected');
        });
      }

      this.audioCtx = new AudioContext();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      const workletReady = await this.tryLoadWorklet(this.audioCtx);

      if (tabStream) {
        this.tabGraph = this.attachChannel(
          this.audioCtx,
          tabStream,
          'tab',
          workletReady,
        );
      }

      if (micStream) {
        this.micGraph = this.attachChannel(
          this.audioCtx,
          micStream,
          'mic',
          workletReady,
        );
      }

      const tabLabel = tabStream?.getAudioTracks()[0]?.label || undefined;

      return {
        hasTab: Boolean(tabStream),
        hasMic: Boolean(micStream),
        tabLabel,
      };
    } catch (err) {
      if (tabStream) {
        for (const track of tabStream.getTracks()) track.stop();
      }
      if (micStream) {
        for (const track of micStream.getTracks()) track.stop();
      }
      await this.disposeAudioContext();
      throw err;
    }
  }

  async stop(): Promise<void> {
    const pendingTab = this.tabVad.flush();
    if (pendingTab) {
      this.callbacks.onUtterance('tab', pendingTab);
    }

    const pendingMic = this.micVad.flush();
    if (pendingMic) {
      this.callbacks.onUtterance('mic', pendingMic);
    }

    this.micGraph?.cleanup();
    this.tabGraph?.cleanup();
    this.micGraph = null;
    this.tabGraph = null;

    await this.disposeAudioContext();

    this.latestMicRms = 0;
    this.latestTabRms = 0;
    this.callbacks.onLevels({
      micRms: 0,
      tabRms: 0,
      micSpeaking: false,
      tabSpeaking: false,
    });
  }

  private async tryLoadWorklet(ctx: AudioContext): Promise<boolean> {
    if (!ctx.audioWorklet) return false;
    try {
      const blob = new Blob([WORKLET_PROCESSOR_SOURCE], {
        type: 'application/javascript',
      });
      this.workletBlobUrl = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(this.workletBlobUrl);
      return true;
    } catch {
      return false;
    }
  }

  private attachChannel(
    ctx: AudioContext,
    stream: MediaStream,
    channel: 'mic' | 'tab',
    useWorklet: boolean,
  ): ChannelGraph {
    const source = ctx.createMediaStreamSource(stream);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;
    silentGain.connect(ctx.destination);

    const handlePcm = (rawFrame: Float32Array) => {
      if (this.paused) return;
      const pcm16k = downsampleTo16kHz(
        rawFrame,
        ctx.sampleRate,
        WHISPER_SAMPLE_RATE,
      );
      this.processChannelFrame(channel, pcm16k);
    };

    if (useWorklet) {
      const workletNode = new AudioWorkletNode(
        ctx,
        'opentranscribe-pcm-processor',
      );
      workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (event.data instanceof Float32Array) {
          handlePcm(event.data);
        }
      };
      source.connect(workletNode);
      workletNode.connect(silentGain);

      return {
        stream,
        source,
        node: workletNode,
        cleanup: () => {
          workletNode.port.onmessage = null;
          source.disconnect();
          workletNode.disconnect();
          silentGain.disconnect();
          for (const track of stream.getTracks()) track.stop();
        },
      };
    }

    // Fallback for environments where AudioWorklet blob URL is blocked
    const scriptNode = ctx.createScriptProcessor(4096, 1, 1);
    scriptNode.onaudioprocess = (event: AudioProcessingEvent) => {
      const input = event.inputBuffer.getChannelData(0);
      handlePcm(new Float32Array(input));
    };
    source.connect(scriptNode);
    scriptNode.connect(silentGain);

    return {
      stream,
      source,
      node: scriptNode,
      cleanup: () => {
        scriptNode.onaudioprocess = null;
        source.disconnect();
        scriptNode.disconnect();
        silentGain.disconnect();
        for (const track of stream.getTracks()) track.stop();
      },
    };
  }

  private processChannelFrame(
    channel: 'mic' | 'tab',
    pcm16k: Float32Array,
  ): void {
    if (channel === 'tab') {
      const { rms, utterances } = this.tabVad.push(pcm16k);
      this.latestTabRms = rms;
      for (const utt of utterances) {
        this.callbacks.onUtterance('tab', utt);
      }
    } else {
      const { rms, utterances } = this.micVad.push(pcm16k);
      this.latestMicRms = rms;
      const suppress = shouldSuppressMicForEcho(
        rms,
        this.latestTabRms,
        this.tabVad.speaking,
        this.echoGuard,
      );
      if (!suppress) {
        for (const utt of utterances) {
          this.callbacks.onUtterance('mic', utt);
        }
      }
    }

    this.callbacks.onLevels({
      micRms: this.latestMicRms,
      tabRms: this.latestTabRms,
      micSpeaking: this.micVad.speaking,
      tabSpeaking: this.tabVad.speaking,
    });
  }

  private async disposeAudioContext(): Promise<void> {
    if (this.workletBlobUrl) {
      URL.revokeObjectURL(this.workletBlobUrl);
      this.workletBlobUrl = null;
    }
    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {
        // Ignore already-closed context
      }
      this.audioCtx = null;
    }
  }
}
