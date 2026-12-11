// Web Audio API Synthesizer + Custom Short Audio Clip Player for Taps, Chimes & Reminder Alerts

import type {
  CustomSoundClip,
  IntroSoundPreset,
  ReminderSoundPreset,
  TapSoundPreset,
} from './timetableAndWorkspace';

const REMINDERS_KEY = 'ptt_smart_reminders_v1';

let audioCtx: AudioContext | null = null;
let cachedReminderSound: ReminderSoundPreset = 'chime';
let cachedTapSound: TapSoundPreset = 'bubble';
let cachedIntroSound: IntroSoundPreset = 'chime';
let cachedCustomReminder: CustomSoundClip | null = null;
let cachedCustomTap: CustomSoundClip | null = null;
let cachedCustomIntro: CustomSoundClip | null = null;
let didInitPrefs = false;

const decodedBufferCache = new Map<string, AudioBuffer>();
let activeCustomSource: AudioBufferSourceNode | null = null;
let activeFallbackAudio: HTMLAudioElement | null = null;
let lastDeskClickAtMs = 0;
let lastPointerTapAtMs = 0;
let lastPointerUpAtMs = 0;
let isPointerGestureActive = false;

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    return audioCtx;
  } catch (e) {
    console.warn('AudioContext not available:', e);
    return null;
  }
}

function withReadyAudioContext(fn: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'running') {
    fn(ctx);
    return;
  }
  void ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running') {
        fn(ctx);
      }
    })
    .catch(() => {
      // ignore browser autoplay restriction
    });
}

function preloadAudioClipBuffer(clip: CustomSoundClip | null): void {
  if (!clip || !clip.dataUrl || decodedBufferCache.has(clip.dataUrl)) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const ab = dataUrlToArrayBuffer(clip.dataUrl);
  if (!ab) return;
  void ctx
    .decodeAudioData(ab.slice(0))
    .then((buf) => {
      decodedBufferCache.set(clip.dataUrl, buf);
    })
    .catch(() => {
      // ignore decode error during preload
    });
}

function ensurePrefsLoaded(): void {
  if (didInitPrefs) return;
  didInitPrefs = true;
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return;
    if (typeof parsed.reminderSound === 'string') {
      cachedReminderSound = parsed.reminderSound as ReminderSoundPreset;
    }
    if (typeof parsed.tapSound === 'string') {
      cachedTapSound = parsed.tapSound as TapSoundPreset;
    }
    if (typeof parsed.introSound === 'string') {
      cachedIntroSound = parsed.introSound as IntroSoundPreset;
    }
    if (
      parsed.customReminderSound &&
      typeof parsed.customReminderSound === 'object' &&
      typeof (parsed.customReminderSound as CustomSoundClip).dataUrl === 'string'
    ) {
      cachedCustomReminder = parsed.customReminderSound as CustomSoundClip;
      preloadAudioClipBuffer(cachedCustomReminder);
    }
    if (
      parsed.customTapSound &&
      typeof parsed.customTapSound === 'object' &&
      typeof (parsed.customTapSound as CustomSoundClip).dataUrl === 'string'
    ) {
      cachedCustomTap = parsed.customTapSound as CustomSoundClip;
      preloadAudioClipBuffer(cachedCustomTap);
    }
    if (
      parsed.customIntroSound &&
      typeof parsed.customIntroSound === 'object' &&
      typeof (parsed.customIntroSound as CustomSoundClip).dataUrl === 'string'
    ) {
      cachedCustomIntro = parsed.customIntroSound as CustomSoundClip;
      preloadAudioClipBuffer(cachedCustomIntro);
    }
  } catch {
    // ignore storage read error
  }
}

export function syncAudioSoundPreferences(prefs: {
  reminderSound: ReminderSoundPreset;
  tapSound: TapSoundPreset;
  introSound?: IntroSoundPreset;
  customReminderSound: CustomSoundClip | null;
  customTapSound: CustomSoundClip | null;
  customIntroSound?: CustomSoundClip | null;
}): void {
  didInitPrefs = true;
  cachedReminderSound = prefs.reminderSound;
  cachedTapSound = prefs.tapSound;
  if (prefs.introSound) cachedIntroSound = prefs.introSound;
  cachedCustomReminder = prefs.customReminderSound;
  cachedCustomTap = prefs.customTapSound;
  if (prefs.customIntroSound !== undefined) {
    cachedCustomIntro = prefs.customIntroSound;
    preloadAudioClipBuffer(prefs.customIntroSound);
  }
  preloadAudioClipBuffer(prefs.customReminderSound);
  preloadAudioClipBuffer(prefs.customTapSound);
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const b64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

function stopActiveCustomPlayback(): void {
  try {
    if (activeCustomSource) {
      activeCustomSource.stop();
      activeCustomSource.disconnect();
      activeCustomSource = null;
    }
  } catch {
    activeCustomSource = null;
  }
  try {
    if (activeFallbackAudio) {
      activeFallbackAudio.pause();
      activeFallbackAudio.currentTime = 0;
      activeFallbackAudio = null;
    }
  } catch {
    activeFallbackAudio = null;
  }
}

async function playCustomAudioClip(
  clip: CustomSoundClip | null,
  volume = 0.72,
  maxPlaySeconds = 4.2
): Promise<boolean> {
  if (!clip || !clip.dataUrl) return false;
  const ctx = getAudioContext();
  stopActiveCustomPlayback();

  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      let buffer = decodedBufferCache.get(clip.dataUrl);
      if (!buffer) {
        const ab = dataUrlToArrayBuffer(clip.dataUrl);
        if (ab) {
          buffer = await ctx.decodeAudioData(ab.slice(0));
          decodedBufferCache.set(clip.dataUrl, buffer);
        }
      }
      if (buffer) {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        source.connect(gain);
        gain.connect(ctx.destination);
        activeCustomSource = source;
        source.onended = () => {
          if (activeCustomSource === source) activeCustomSource = null;
        };
        source.start(0, 0, Math.min(buffer.duration, maxPlaySeconds));
        return true;
      }
    } catch {
      // fall through to HTMLAudioElement fallback
    }
  }

  try {
    const audio = new Audio(clip.dataUrl);
    audio.volume = volume;
    activeFallbackAudio = audio;
    void audio.play().catch(() => {
      // ignore autoplay blocks
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Encode a mono Float32Array at targetSampleRate into a compact 16-bit PCM WAV data URL
 */
function encodeMonoWavDataUrl(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Import a user-selected audio file and trim/compress it cleanly to <= 4.0 seconds
 * so it plays instantaneously offline and saves safely in local preferences.
 */
export async function importShortAudioClip(
  file: File,
  maxSeconds = 4.0
): Promise<{
  clip: CustomSoundClip;
  wasTrimmed: boolean;
  originalDurationSec: number;
}> {
  if (!file || !file.type.startsWith('audio/')) {
    throw new Error('Please choose a valid audio file (.mp3, .wav, .ogg, .m4a).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Audio file is too large (max 15 MB before trimming).');
  }

  const ctx = getAudioContext();
  if (!ctx) {
    throw new Error('Web Audio is not available in this browser.');
  }

  const arrayBuf = await file.arrayBuffer();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
  } catch {
    throw new Error('Could not decode this audio format. Try MP3, WAV, or OGG.');
  }

  const originalDurationSec = Math.round(decoded.duration * 10) / 10;
  const targetSec = Math.max(0.15, Math.min(maxSeconds, decoded.duration));
  const wasTrimmed = decoded.duration > maxSeconds + 0.05;

  // Downsample to mono 22050Hz (max 4s = ~176KB WAV, ~235KB base64)
  const targetRate = 22050;
  const srcLen = Math.max(1, Math.floor(targetSec * decoded.sampleRate));
  const outLen = Math.max(1, Math.floor(targetSec * targetRate));
  const monoOut = new Float32Array(outLen);

  const numChannels = Math.max(1, decoded.numberOfChannels);
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(decoded.getChannelData(c));
  }

  const ratio = srcLen / outLen;
  const fadeSamples = Math.min(Math.floor(outLen * 0.15), Math.floor(0.05 * targetRate));

  for (let i = 0; i < outLen; i++) {
    const srcIdx = Math.min(srcLen - 1, Math.floor(i * ratio));
    let sum = 0;
    for (let c = 0; c < numChannels; c++) {
      sum += channels[c][srcIdx] || 0;
    }
    let sample = sum / numChannels;
    if (wasTrimmed && i >= outLen - fadeSamples && fadeSamples > 0) {
      sample *= (outLen - i) / fadeSamples;
    }
    monoOut[i] = sample;
  }

  const dataUrl = encodeMonoWavDataUrl(monoOut, targetRate);
  const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 48) || 'Custom Sound';
  const durationSec = Math.round(targetSec * 10) / 10;

  return {
    clip: {
      name: cleanName,
      durationSec,
      dataUrl,
    },
    wasTrimmed,
    originalDurationSec,
  };
}

/**
 * High-urgency alert when 2-hour break quota is exhausted
 */
export function playBreakExhaustedAlert() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = 'sawtooth';
  osc2.type = 'sine';

  osc1.frequency.setValueAtTime(587.33, now);
  osc1.frequency.exponentialRampToValueAtTime(329.63, now + 0.35);

  osc2.frequency.setValueAtTime(622.25, now);
  osc2.frequency.exponentialRampToValueAtTime(311.13, now + 0.35);

  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.5);
  osc2.stop(now + 0.5);
}

/**
 * Inspiring ascending chime when earning break reserve or completing study blocks
 */
export function playEarnedChime() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [440, 554.37, 659.25, 880];

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const noteStart = now + idx * 0.08;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, noteStart);

    gain.gain.setValueAtTime(0.2, noteStart);
    gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.4);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(noteStart);
    osc.stop(noteStart + 0.4);
  });
}

export function playTapPreset(
  preset: TapSoundPreset,
  customClip?: CustomSoundClip | null
): void {
  if (preset === 'mute') return;

  if (preset === 'custom') {
    if (customClip) {
      void playCustomAudioClip(customClip, 0.55, 4.2);
      return;
    }
    // fallback to desk click if no clip loaded
  }

  withReadyAudioContext((ctx) => {
    const now = ctx.currentTime;

    if (preset === 'mechanical') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.028);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
      return;
    }

    if (preset === 'wood') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(460, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
      return;
    }

    if (preset === 'bubble') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.065);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
      return;
    }

    // Default: 'desk' subtle click
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.04);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  });
}

/**
 * Plays tap sound immediately from the global pointerdown listener and marks the active pointer gesture
 * so component onClick playDeskClick() handlers do not fire a duplicate second sound on release.
 */
export function playGlobalPointerTap() {
  const nowMs = Date.now();
  isPointerGestureActive = true;
  lastPointerTapAtMs = nowMs;
  if (nowMs - lastDeskClickAtMs < 40) return;
  lastDeskClickAtMs = nowMs;
  ensurePrefsLoaded();
  playTapPreset(cachedTapSound, cachedCustomTap);
}

export function endGlobalPointerTapGesture() {
  if (isPointerGestureActive) {
    isPointerGestureActive = false;
    lastPointerUpAtMs = Date.now();
  }
}

/**
 * Subtle keystroke / desk click sound (honors user's chosen Tap sound or imported custom tap).
 * Suppresses duplicate playback when a pointerdown tap already sounded for the same gesture.
 */
export function playDeskClick() {
  const nowMs = Date.now();
  if (
    isPointerGestureActive ||
    nowMs - lastPointerUpAtMs < 350 ||
    nowMs - lastPointerTapAtMs < 850 ||
    nowMs - lastDeskClickAtMs < 45
  ) {
    return;
  }
  lastDeskClickAtMs = nowMs;
  ensurePrefsLoaded();
  playTapPreset(cachedTapSound, cachedCustomTap);
}

/**
 * Affirmative desk login beep (affirmative ascending high-clarity chime)
 */
export function playDeskLoginBeep() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tones = [523.25, 659.25, 783.99];

  tones.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.06;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.2, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + 0.28);
  });
}

/**
 * Calming desk logout beep (deep sealing completion resonance)
 */
export function playDeskLogoutBeep() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tones = [659.25, 440, 220];

  tones.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.09;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.22, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + 0.38);
  });
}

export function playReminderPreset(
  preset: ReminderSoundPreset,
  customClip?: CustomSoundClip | null,
  variant: 'timetable' | 'motivation' = 'timetable'
): void {
  if (preset === 'custom' && customClip) {
    void playCustomAudioClip(customClip, 0.78, 4.2);
    return;
  }

  withReadyAudioContext((ctx) => {
    const now = ctx.currentTime;

    if (preset === 'crystal') {
      const tones = [1046.5, 1318.51, 1567.98, 2093.0];
      tones.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.14, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.55);
      });
      return;
    }

    if (preset === 'cosmic') {
      const tones = [392.0, 587.33, 739.99, 987.77];
      tones.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.14;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.16, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.7);
      });
      return;
    }

    if (preset === 'zen') {
      const freqs = [293.66, 587.33];
      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(i === 0 ? 0.22 : 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.4);
      });
      return;
    }

    if (preset === 'alert') {
      [0, 0.2].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + offset;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, start);
        osc.frequency.setValueAtTime(1174.66, start + 0.07);
        gain.gain.setValueAtTime(0.2, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.16);
      });
      return;
    }

    // Default: 'chime'
    const tones =
      variant === 'timetable'
        ? [587.33, 880, 1174.66]
        : [523.25, 659.25, 783.99, 1046.5];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * (variant === 'timetable' ? 0.11 : 0.085);
      osc.type = variant === 'timetable' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.42);
    });
  });
}

/**
 * Crisp timetable period alert sound (uses user's configured Reminder Sound or custom audio)
 */
export function playTimetableAlertChime() {
  ensurePrefsLoaded();
  playReminderPreset(cachedReminderSound, cachedCustomReminder, 'timetable');
}

/**
 * Warm nudge sound for study check-ins and break return reminders
 */
export function playMotivationNudgeChime() {
  ensurePrefsLoaded();
  playReminderPreset(cachedReminderSound, cachedCustomReminder, 'motivation');
}

export function playIntroPreset(
  preset: IntroSoundPreset,
  customClip?: CustomSoundClip | null
): void {
  if (preset === 'mute') return;

  if (preset === 'custom' && customClip) {
    void playCustomAudioClip(customClip, 0.72, 5.2);
    return;
  }

  withReadyAudioContext((ctx) => {
    const now = ctx.currentTime;

    if (preset === 'cosmic') {
      const tones = [261.63, 392.0, 587.33, 783.99];
      tones.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.16;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.14, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.95);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.95);
      });
      return;
    }

    if (preset === 'rise') {
      const tones = [329.63, 440.0, 659.25, 880.0];
      tones.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.11;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.16, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.65);
      });
      return;
    }

    // Default: 'chime' harmonic intro motif
    const tones = [392.0, 523.25, 659.25, 783.99];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.12;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.72);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.72);
    });
  });
}

export function playIntroSound(): void {
  ensurePrefsLoaded();
  playIntroPreset(cachedIntroSound, cachedCustomIntro);
}

export function stopIntroSound(): void {
  stopActiveCustomPlayback();
}
