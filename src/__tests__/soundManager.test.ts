import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

function makeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => { m.clear(); },
  };
}

let oscInstances: any[] = [];
let gainInstances: any[] = [];

class MockGain {
  gain = {
    value: 0,
    setValueAtTime() {},
    cancelScheduledValues() {},
    exponentialRampToValueAtTime() {},
  };
  connect() {}
  disconnect() {}
  constructor() { gainInstances.push(this); }
}

class MockOsc {
  type = "sine";
  frequency = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  detune = { value: 0 };
  connect() {}
  start() {}
  stop() { this.stopped = true; }
  disconnect() {}
  stopped = false;
  constructor() { oscInstances.push(this); }
}

class MockAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  resume = async () => {};
  createOscillator = () => new MockOsc();
  createGain = () => new MockGain();
}

describe("Sound manager", () => {
  beforeEach(() => {
    oscInstances = [];
    gainInstances = [];
    const storage = makeStorage();
    (globalThis as any).localStorage = storage;
    (globalThis as any).window = {
      AudioContext: MockAudioContext,
      matchMedia: () => ({ matches: false }),
    };
  });

  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
  });

  it("mute persists and prevents playback", async () => {
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    sm.setMuted(true);
    assert.equal(sm.isMuted(), true);
    assert.equal((globalThis as any).localStorage.getItem("oneday_sound_muted"), "true");
    const before = oscInstances.length;
    sm.playCompletionSound();
    assert.equal(oscInstances.length, before, "no oscillators when muted");
    sm.setMuted(false);
    assert.equal(sm.isMuted(), false);
  });

  it("plays completion sound when unmuted", async () => {
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    sm.setMuted(false);
    const before = oscInstances.length;
    sm.playCompletionSound();
    assert.ok(oscInstances.length > before, "oscillators created");
  });

  it("no overlapping duplicates: second play stops previous", async () => {
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    sm.setMuted(false);
    sm.playCompletionSound();
    const firstCount = oscInstances.length;
    const firstOscs = oscInstances.slice(0, firstCount);
    sm.playCompletionSound();
    const stopped = firstOscs.filter((o) => o.stopped).length;
    assert.ok(stopped > 0, "previous sound stopped before new one");
  });

  it("fails silently when AudioContext is unavailable", async () => {
    (globalThis as any).window = {
      AudioContext: null,
      matchMedia: () => ({ matches: false }),
    };
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    assert.doesNotThrow(() => sm.playLevelUpSound());
    assert.doesNotThrow(() => sm.playSignupSound());
  });

  it("fails silently when AudioContext constructor throws", async () => {
    (globalThis as any).window = {
      AudioContext: class { constructor() { throw new Error("boom"); } },
      matchMedia: () => ({ matches: false }),
    };
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    assert.doesNotThrow(() => sm.playCompletionSound());
  });

  it("respects prefers-reduced-motion", async () => {
    (globalThis as any).window = {
      AudioContext: MockAudioContext,
      matchMedia: () => ({ matches: true }),
    };
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    sm.setMuted(false);
    const before = oscInstances.length;
    sm.playSignupSound();
    assert.equal(oscInstances.length, before, "no playback under reduced motion");
  });

  it("random signup picks a variant (creates oscillators)", async () => {
    const sm = await import("../lib/soundManager");
    sm.resetSoundManager();
    sm.setMuted(false);
    (globalThis as any).window.matchMedia = () => ({ matches: false });
    const before = oscInstances.length;
    sm.playSignupSound();
    assert.ok(oscInstances.length > before);
  });
});
