export type LandingMode = "depth" | "still";

interface PhoneHints extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
}

/** Decided once, before the first paint, so the layout never jumps. */
export function chooseMode(): { mode: LandingMode; forced: boolean } {
  const requested = new URLSearchParams(window.location.search).get("view");
  if (requested === "still") return { mode: "still", forced: true };

  const webgl2 = typeof WebGL2RenderingContext !== "undefined";
  if (requested === "3d" && webgl2) return { mode: "depth", forced: true };

  const device = navigator as PhoneHints;
  const weak =
    (device.deviceMemory ?? 4) <= 1 ||
    (device.hardwareConcurrency ?? 4) <= 2 ||
    device.connection?.saveData === true ||
    /2g$/.test(device.connection?.effectiveType ?? "");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return { mode: webgl2 && !weak && !reduced ? "depth" : "still", forced: false };
}
