// Connects scroll, touch and the scene. Loaded after the text and the start
// button are on screen. It draws only when something changes.

import { colors } from "../ui/tokens";
import { createScene, type Frame } from "./scene";
import { CHAPTERS, clamp01, daysAt, sample, textOpacity } from "./timeline";

const FLAT = 1.52;
/** Past this lean a lone plate cannot recover. Thickness over height. */
const TIPPING_POINT = 0.023;

export interface StageOptions {
  canvas: HTMLCanvasElement;
  /** The still logo bar. The first 3D frame lands exactly on top of it. */
  bar: Element;
  sections: HTMLElement[];
  texts: HTMLElement[];
  counter: HTMLElement;
  /** Keep 3D even when frames are slow. Used for review on slow machines. */
  keepWhenSlow: boolean;
  onReady(): void;
  onTooWeak(): void;
}

export interface Stage {
  press(): void;
  release(): void;
  dispose(): void;
}

export function createStage(options: StageOptions): Stage | null {
  const { canvas, bar, sections, texts, counter } = options;
  const scene = createScene(canvas, colors);
  if (!scene) return null;

  let width = 0;
  let height = 0;
  let margin = 0;
  let floor = 0;
  let barHeight = 0;
  let tops: number[] = [];
  let holds: number[] = [];

  const ratios = [Math.min(window.devicePixelRatio || 1, 2), 1.25, 1, 0.75].filter(
    (ratio, i, all) => i === 0 || ratio < all[0],
  );
  let quality = 0;
  let slowWindow: number[] = [];

  let target = 0;
  let position = -1;
  let days = 1;
  let airborne = 1;
  let lastScroll = 0;
  let pending = 0;
  let previous = 0;
  let disposed = false;

  let held = false;
  let heldSince = 0;
  let lean = 0;
  let leanSpeed = 0;
  let landedAt = 0;
  let press = 0;

  function readPosition(): number {
    const y = window.scrollY;
    let index = 0;
    while (index < tops.length - 1 && y >= tops[index + 1]) index++;
    const inside = Math.max(0, y - tops[index]);
    if (inside <= holds[index]) return index + 0.5 * (inside / Math.max(1, holds[index]));
    return Math.min(index + 0.5 + 0.5 * clamp01((inside - holds[index]) / height), CHAPTERS.length - 0.5);
  }

  function measure() {
    const canvasBox = canvas.getBoundingClientRect();
    const barBox = bar.getBoundingClientRect();
    width = canvasBox.width;
    height = canvasBox.height;
    margin = barBox.left - canvasBox.left;
    floor = barBox.bottom - canvasBox.top;
    barHeight = barBox.height;
    tops = sections.map((section) => section.getBoundingClientRect().top + window.scrollY);
    holds = sections.map((section) => section.offsetHeight - height);
    scene!.resize(width, height, ratios[quality]);
    target = readPosition();
  }

  function pushAlone(now: number, dt: number): boolean {
    if (held && lean < FLAT) leanSpeed += 7 * dt;
    if (lean > 0 || leanSpeed > 0) {
      if (landedAt && !held && now - landedAt > 650) {
        lean += (0 - lean) * (1 - Math.exp(-dt * 5));
        leanSpeed = 0;
        if (lean < 0.002) {
          lean = 0;
          landedAt = 0;
        }
        return true;
      }
      if (!landedAt) leanSpeed += (lean > TIPPING_POINT ? 8 * Math.sin(lean) : -4) * dt;
      lean += leanSpeed * dt;
      if (lean >= FLAT) {
        if (!landedAt) navigator.vibrate?.(12);
        lean = FLAT;
        leanSpeed = leanSpeed > 0.6 ? -leanSpeed * 0.16 : 0;
        landedAt ||= now;
      }
      if (lean < 0) {
        lean = 0;
        leanSpeed = 0;
      }
      return true;
    }
    return held;
  }

  function pushTogether(now: number, dt: number): boolean {
    const goal = held || now - heldSince < 160 ? 1 : 0;
    press += (goal - press) * (1 - Math.exp(-dt * (goal ? 16 : 3.5)));
    if (goal === 0 && press < 0.002) press = 0;
    return press > 0 || goal > 0;
  }

  function watchSpeed(dt: number) {
    slowWindow.push(dt);
    if (slowWindow.length < 45) return;
    const typical = slowWindow.sort((a, b) => a - b)[22];
    slowWindow = [];
    if (typical > 0.05 && quality === ratios.length - 1 && !options.keepWhenSlow) {
      options.onTooWeak();
    } else if (typical > 0.026 && quality < ratios.length - 1) {
      quality++;
      scene!.resize(width, height, ratios[quality]);
    }
  }

  function tick(now: number) {
    pending = 0;
    if (disposed) return;
    const consecutive = previous > 0;
    const elapsed = consecutive ? (now - previous) / 1000 : 1 / 60;
    const dt = Math.min(elapsed, 0.05);
    previous = now;
    if (consecutive && elapsed < 0.5) watchSpeed(elapsed);
    if (disposed) return;

    // A long row answers the finger a little later than a single day does.
    const follow = days > 50 ? 8 : 13;
    position += (target - position) * (1 - Math.exp(-dt * follow));
    if (Math.abs(target - position) < 0.0004) position = target;

    // A day cannot be half done: when scrolling stops, the plate lands.
    const scrolled = daysAt(position);
    const resting = now - lastScroll > 140;
    const goal = resting ? Math.round(scrolled) : scrolled;
    days += (goal - days) * (resting ? 1 - Math.exp(-dt * 12) : 1);
    if (Math.abs(goal - days) < 0.001) days = goal;

    // Head on, days come down one at a time. During the turn they come down
    // together, and if the visitor stops there, all of them land.
    const together = clamp01((position - 2.5) / 0.12);
    const inTheAir = resting && together > 0 ? 0 : 1;
    airborne += (inTheAir - airborne) * (1 - Math.exp(-dt * 9));
    if (Math.abs(inTheAir - airborne) < 0.002) airborne = inTheAir;

    const moving = days < 1.5 ? pushAlone(now, dt) : pushTogether(now, dt);
    if (days >= 1.5) lean = leanSpeed = landedAt = 0;
    else press = 0;

    const yaw = sample("yaw", position) + sample("spread", position) * clamp01((width / height - 0.6) / 0.8);
    const size = sample("size", position);
    const frame: Frame = {
      yaw,
      lens: sample("lens", position),
      eye: sample("eye", position),
      age: sample("age", position),
      plateHeight: barHeight * size,
      anchorX: margin + (width - margin) * sample("across", position),
      // The near corner swings down as the camera turns. Keep it off the words.
      anchorY: floor - barHeight * (0.045 * clamp01(yaw * 2) + 0.08 * Math.max(0, size - 1)),
      days,
      arriving: 1 + 7 * together,
      airborne,
      lean: Math.max(lean, sample("lean", position) * FLAT),
      press: Math.max(press, sample("press", position)),
      gold: sample("gold", position),
      reflection: 0.09,
    };
    scene!.draw(frame);

    texts.forEach((text, i) => {
      text.style.opacity = String(textOpacity(i, position));
    });
    counter.textContent = `Day ${Math.max(1, Math.floor(days + 0.02))}`;

    if (position !== target || days !== goal || airborne !== inTheAir || !resting || moving) request();
    else {
      previous = 0;
      slowWindow = [];
    }
  }

  function request() {
    if (!pending && !disposed) pending = requestAnimationFrame(tick);
  }

  function onScroll() {
    lastScroll = performance.now();
    target = readPosition();
    request();
  }

  function onLost(event: Event) {
    event.preventDefault();
    options.onTooWeak();
  }

  const observer = new ResizeObserver(() => {
    measure();
    request();
  });

  measure();
  position = target;
  days = Math.round(daysAt(position));
  tick(performance.now());
  options.onReady();

  observer.observe(canvas);
  window.addEventListener("scroll", onScroll, { passive: true });
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    press() {
      if (held) return;
      held = true;
      heldSince = performance.now();
      if (days < 1.5) {
        if (!landedAt) leanSpeed = Math.max(leanSpeed, 0.9);
      } else {
        navigator.vibrate?.(28);
      }
      request();
    },
    release() {
      held = false;
      request();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(pending);
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      canvas.removeEventListener("webglcontextlost", onLost);
      scene.dispose();
      texts.forEach((text) => text.style.removeProperty("opacity"));
    },
  };
}
