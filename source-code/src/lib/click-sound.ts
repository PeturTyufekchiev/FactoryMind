import { deviceStore } from "./consent";
/**
 * Short synthesized click feedback. Sounds are generated with the Web Audio API,
 * so no audio files are downloaded and nothing plays before a user gesture.
 */
export type ClickSoundKind = "tap" | "toggle" | "navigate";

export const CLICK_SOUND_KEY = "factorymind.click-sound.v1";

/** Ignore clicks that arrive closer together than this, so fast clicking stays quiet. */
export const MIN_CLICK_GAP_MS = 70;

const MASTER_VOLUME = 0.03;

interface PreferenceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const tones: Record<
  ClickSoundKind,
  { from: number; to: number; durationMs: number; wave: OscillatorType }
> = {
  tap: { from: 1250, to: 760, durationMs: 45, wave: "triangle" },
  toggle: { from: 880, to: 1320, durationMs: 60, wave: "sine" },
  navigate: { from: 620, to: 940, durationMs: 70, wave: "sine" },
};

let context: AudioContext | null = null;
let lastPlayedAt = Number.NEGATIVE_INFINITY;
/** Holds the choice for this page when the browser refuses to store it. */
let unsavedChoice: boolean | null = null;

/** Sounds are on unless the person has switched them off in this browser. */
export function readClickSoundEnabled(store: PreferenceStore = deviceStore) {
  if (unsavedChoice !== null) return unsavedChoice;
  try {
    return store.getItem(CLICK_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeClickSoundEnabled(
  enabled: boolean,
  store: PreferenceStore = deviceStore,
) {
  try {
    store.setItem(CLICK_SOUND_KEY, enabled ? "on" : "off");
    unsavedChoice = null;
  } catch {
    // Private browsing can block storage; keep the choice until the page reloads.
    unsavedChoice = enabled;
  }
}

export function isClickTooSoon(now: number, previous: number) {
  return now - previous < MIN_CLICK_GAP_MS;
}

function audioContext() {
  if (context) return context;
  const AudioContextClass =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextClass) return null;
  context = new AudioContextClass();
  return context;
}

export function playClickSound(kind: ClickSoundKind) {
  if (!readClickSoundEnabled()) return;
  const now = performance.now();
  if (isClickTooSoon(now, lastPlayedAt)) return;
  lastPlayedAt = now;

  const audio = audioContext();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume().catch(() => undefined);

  const tone = tones[kind];
  const start = audio.currentTime;
  const end = start + tone.durationMs / 1000;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();

  oscillator.type = tone.wave;
  oscillator.frequency.setValueAtTime(tone.from, start);
  oscillator.frequency.exponentialRampToValueAtTime(tone.to, end);
  // A fast attack and exponential decay give a soft tick instead of a beep.
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(MASTER_VOLUME, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(end + 0.01);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
}
