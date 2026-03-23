import { AmbientProfile } from "@/types/pomodoro";

type AmbientNoiseController = {
  start: (volume: number, profile: AmbientProfile) => Promise<void>;
  stop: () => void;
  setVolume: (volume: number) => void;
};

export function createAmbientNoiseController(): AmbientNoiseController {
  let context: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let gainNode: GainNode | null = null;
  let currentProfile: AmbientProfile | null = null;

  function clampVolume(value: number): number {
    return Math.max(0, Math.min(1, value));
  }

  function ensureContext(): AudioContext | null {
    if (typeof window === "undefined") {
      return null;
    }

    const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }

    if (!context) {
      context = new AudioCtx();
    }

    return context;
  }

  function buildNoiseBuffer(audioContext: AudioContext): AudioBuffer {
    const sampleRate = audioContext.sampleRate;
    const durationInSeconds = 2;
    const buffer = audioContext.createBuffer(1, sampleRate * durationInSeconds, sampleRate);
    const channelData = buffer.getChannelData(0);

    for (let index = 0; index < channelData.length; index += 1) {
      channelData[index] = Math.random() * 2 - 1;
    }

    return buffer;
  }

  function buildProfileFilter(audioContext: AudioContext, profile: AmbientProfile): BiquadFilterNode {
    const filter = audioContext.createBiquadFilter();

    if (profile === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 1200;
      filter.Q.value = 0.5;
      return filter;
    }

    if (profile === "cafe") {
      filter.type = "lowpass";
      filter.frequency.value = 900;
      filter.Q.value = 0.8;
      return filter;
    }

    filter.type = "lowpass";
    filter.frequency.value = 650;
    filter.Q.value = 0.7;
    return filter;
  }

  return {
    async start(volume: number, profile: AmbientProfile): Promise<void> {
      const audioContext = ensureContext();
      if (!audioContext) {
        return;
      }

      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }

      if (source && gainNode && currentProfile === profile) {
        gainNode.gain.value = clampVolume(volume) * 0.18;
        return;
      }

      if (source && currentProfile !== profile) {
        source.stop();
        source.disconnect();
        source = null;
      }

      const noiseSource = audioContext.createBufferSource();
      noiseSource.buffer = buildNoiseBuffer(audioContext);
      noiseSource.loop = true;

      const filter = buildProfileFilter(audioContext, profile);

      const gain = audioContext.createGain();
      gain.gain.value = clampVolume(volume) * 0.18;

      noiseSource.connect(filter);
      filter.connect(gain);
      gain.connect(audioContext.destination);

      noiseSource.start();
      source = noiseSource;
      gainNode = gain;
      currentProfile = profile;
    },

    stop(): void {
      if (source) {
        source.stop();
        source.disconnect();
        source = null;
      }

      if (gainNode) {
        gainNode.disconnect();
        gainNode = null;
      }

      currentProfile = null;
    },

    setVolume(volume: number): void {
      if (!gainNode) {
        return;
      }

      gainNode.gain.value = clampVolume(volume) * 0.18;
    },
  };
}
