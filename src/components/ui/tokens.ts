// src/components/ui/tokens.ts
/**
 * OneDay design tokens. See docs/DESIGN.md.
 * Raw color values live here and in src/components/index.css only.
 */

export const colors = {
  bg: "#000000",
  surface: "#1D1D1F",
  text: "#F5F5F7",
  secondary: "#AAAAAA",
  accent: "#007AFF",
  line: "rgba(245, 245, 247, 0.10)",
  hover: "rgba(245, 245, 247, 0.06)",
  error: "#FF453A",
} as const;

// Light palette for the first-run screens only. Scoped by the `ol-light`
// wrapper class, so the rest of the app keeps the dark palette above.
export const lightColors = {
  bg: "#F5F5F7",
  surface: "#FFFFFF",
  text: "#1D1D1F",
  secondary: "#6E6E73",
  placeholder: "#AAAAAA",
  accent: "#007AFF",
  line: "rgba(29, 29, 31, 0.08)",
  hover: "rgba(29, 29, 31, 0.04)",
  dark: "#000000",
} as const;

// Fixed brand mark colors: black tile, white rim and white bar.
export const iconColors = {
  tile: "#000000",
  rim: "#FFFFFF",
  bar: "#FFFFFF",
} as const;

export const radii = {
  control: "10px",
  card: "16px",
  sheet: "24px",
  full: "9999px",
} as const;

export const typography = {
  fontFamily: {
    sans: 'var(--font-sans, "Geist", ui-sans-serif, system-ui, sans-serif)',
    display: 'var(--font-display, "Geist", ui-sans-serif, system-ui, sans-serif)',
    mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  sizes: {
    13: "13px",
    15: "15px",
    17: "17px",
    22: "22px",
    28: "28px",
    40: "40px",
  },
  weights: {
    regular: "400",
    medium: "500",
    semibold: "600",
  },
} as const;

export const spacing = {
  "0": "0px",
  "1": "8px",
  "2": "16px",
  "3": "24px",
  "4": "32px",
  "5": "40px",
  "6": "48px",
  "8": "64px",
} as const;

export const motionTokens = {
  fast: {
    duration: 0.15,
    ease: "easeOut",
  },
  normal: {
    duration: 0.2,
    ease: "easeOut",
  },
} as const;

export const touchTargets = {
  min: "44px",
  cta: "48px",
} as const;
