// src/lib/soundManager.ts
// One sound manager for OneDay. All sounds are synthesized with the Web Audio API.
// No audio files are shipped. AudioContext is created lazily on first user gesture.

export type SoundName = "signup" | "completion" | "levelup";

const MUTE_KEY = "oneday_sound_muted";
const VOLUME_KEY = "oneday_sound_volume";
const DEFAULT_VOLUME = 0.55;

let audioCtx: AudioContext | null = null;

export function resetSoundManager(): void {
  stopAll();
  audioCtx = null;
  masterGain = null;
}
let masterGain: GainNode | null = null;
const activeNodes: AudioScheduledSourceNode[] = [];
let activeStopTimer: ReturnType<typeof setTimeout> | null = null;

function reducedMotion(): boolean {
  try {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setMuted(value: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, value ? "true" : "false");
  } catch {
    // ignore
  }
  if (masterGain && audioCtx) {
    try {
      masterGain.gain.setValueAtTime(value ? 0 : getMasterVolume(), audioCtx.currentTime);
    } catch {
      // ignore
    }
  }
}

export function toggleMute(): boolean {
  const next = !isMuted();
  setMuted(next);
  return next;
}

export function getMasterVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null) return DEFAULT_VOLUME;
    const n = Number(raw);
    if (!Number.isFinite(n)) return DEFAULT_VOLUME;
    return Math.min(1, Math.max(0, n));
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function setMasterVolume(value: number): void {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : DEFAULT_VOLUME));
  try {
    localStorage.setItem(VOLUME_KEY, String(v));
  } catch {
    // ignore
  }
  if (masterGain && audioCtx && !isMuted()) {
    try {
      masterGain.gain.setValueAtTime(v, audioCtx.currentTime);
    } catch {
      // ignore
    }
  }
}

function getContext(): AudioContext | null {
  if (audioCtx) return audioCtx;
  if (typeof window === "undefined") return null;
  const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = isMuted() ? 0 : getMasterVolume();
    masterGain.connect(audioCtx.destination);
    return audioCtx;
  } catch {
    audioCtx = null;
    masterGain = null;
    return null;
  }
}

export function stopAll(): void {
  // Stop any active source nodes
  for (const node of activeNodes.splice(0)) {
    try {
      node.stop();
    } catch {
      // ignore
    }
    try {
      node.disconnect();
    } catch {
      // ignore
    }
  }
  if (activeStopTimer) {
    clearTimeout(activeStopTimer);
    activeStopTimer = null;
  }
}

function track(node: AudioScheduledSourceNode): void {
  activeNodes.push(node);
}

function envelope(gain: GainNode, ctx: AudioContext, peak: number, attack: number, decay: number, start: number): void {
  try {
    gain.gain.cancelScheduledValues(start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  } catch {
    // ignore
  }
}

function makeOsc(ctx: AudioContext, type: OscillatorType, freq: number, gainPeak: number, start: number, dur: number, detune = 0): OscillatorNode {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (detune) osc.detune.value = detune;
  osc.connect(g);
  g.connect(masterGain!);
  envelope(g, ctx, gainPeak, 0.02, Math.max(0.05, dur - 0.02), start);
  osc.start(start);
  osc.stop(start + dur + 0.05);
  track(osc);
  return osc;
}

function scheduleCleanup(totalDur: number): void {
  if (activeStopTimer) clearTimeout(activeStopTimer);
  activeStopTimer = setTimeout(() => {
    // remove finished nodes
    activeNodes.splice(0);
    activeStopTimer = null;
  }, Math.ceil(totalDur * 1000) + 120);
}

// ---- Sound variants ----

function playSignupVariant(ctx: AudioContext, now: number, variant: number): number {
  const dur = 1.0;
  if (variant === 0) {
    // A4 -> E5 -> A5
    makeOsc(ctx, "sine", 440.0, 0.16, now, 0.32);
    makeOsc(ctx, "sine", 659.25, 0.16, now + 0.18, 0.32);
    makeOsc(ctx, "sine", 880.0, 0.18, now + 0.36, 0.55);
  } else if (variant === 1) {
    // C5 -> F#5 -> B5
    makeOsc(ctx, "sine", 523.25, 0.16, now, 0.32);
    makeOsc(ctx, "sine", 739.99, 0.16, now + 0.18, 0.32);
    makeOsc(ctx, "sine", 987.77, 0.18, now + 0.36, 0.55);
  } else {
    // G4 -> D5 -> A5
    makeOsc(ctx, "sine", 392.0, 0.16, now, 0.32);
    makeOsc(ctx, "sine", 587.33, 0.16, now + 0.18, 0.32);
    makeOsc(ctx, "sine", 880.0, 0.18, now + 0.36, 0.55);
  }
  return dur;
}

function playCompletion(ctx: AudioContext, now: number): number {
  const dur = 3.0;
  // Warm rising arpeggio with shimmer
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((f, i) => {
    makeOsc(ctx, "triangle", f, 0.14, now + i * 0.22, 0.9, i % 2 === 0 ? 4 : -4);
  });
  // Shimmer (high sine tremolo)
  const shimmer = ctx.createOscillator();
  const sg = ctx.createGain();
  shimmer.type = "sine";
  shimmer.frequency.value = 2093.0; // C7
  shimmer.connect(sg);
  sg.connect(masterGain!);
  envelope(sg, ctx, 0.06, 0.4, 2.4, now);
  shimmer.start(now);
  shimmer.stop(now + dur + 0.1);
  track(shimmer);
  // Soft resolve chord at end
  [523.25, 659.25, 783.99].forEach((f) => {
    makeOsc(ctx, "sine", f, 0.1, now + 2.3, 0.7);
  });
  return dur;
}

function buildLevelUp(ctx: AudioContext, now: number): number {
  const dur = 3.0;
  // Layered pads rising, bright final chord
  const padFreqs = [196.0, 246.94, 293.66, 392.0]; // G3 B3 D4 G4
  padFreqs.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = i % 2 === 0 ? "sawtooth" : "square";
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 2, now + dur * 0.85);
    osc.detune.value = (i - 1.5) * 7;
    osc.connect(g);
    g.connect(masterGain!);
    envelope(g, ctx, 0.09, 0.6, dur - 0.6, now);
    osc.start(now);
    osc.stop(now + dur + 0.1);
    track(osc);
  });
  // Bright final chord
  [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
    makeOsc(ctx, "sine", f, 0.12, now + 2.5, 0.5);
  });
  return dur;
}

function play(name: SoundName): void {
  try {
    if (isMuted()) return;
    if (reducedMotion()) return;
    const ctx = getContext();
    if (!ctx || !masterGain) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    // Stop previous sound first (no overlap)
    stopAll();
    const now = ctx.currentTime;
    let dur = 1.0;
    if (name === "signup") {
      const variant = Math.floor(Math.random() * 3);
      dur = playSignupVariant(ctx, now, variant);
    } else if (name === "completion") {
      dur = playCompletion(ctx, now);
    } else if (name === "levelup") {
      dur = buildLevelUp(ctx, now);
    }
    scheduleCleanup(dur);
  } catch {
    // fail silently
  }
}

export function playSignupSound(): void { play("signup"); }
export function playWelcomeSound(): void { play("signup"); }
export function playSignup(): void { play("signup"); }

export function playCompletionSound(): void { play("completion"); }
export function playHabitCompleteSound(): void { play("completion"); }
export function playComplete(): void { play("completion"); }

export function playLevelUpSound(): void { play("levelup"); }
export function playLevelUp(): void { play("levelup"); }

export const soundManager = {
  play: (name: SoundName) => play(name),
  playSignup: playSignupSound,
  playWelcome: playWelcomeSound,
  playCompletion: playCompletionSound,
  playComplete: playCompletionSound,
  playLevelUp: playLevelUpSound,
  stopAll,
  isMuted,
  setMuted,
  toggleMute,
  getMasterVolume,
  setMasterVolume,
};

export default soundManager;
