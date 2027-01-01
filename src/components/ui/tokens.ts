// src/components/ui/tokens.ts
/**
 * OneDay design tokens. See docs/DESIGN.md.
 * Raw color values live here and in src/components/index.css only.
 */

export const colors = {
  // 60% background, 30% structure, 10% action. See docs/DESIGN.md.
  bg: "#08090B",
  ink: "#08090B",
  surface: "rgba(245, 243, 239, 0.06)",
  text: "#F5F3EF",
  secondary: "rgba(245, 243, 239, 0.64)",
  accent: "#FFC900",
  line: "rgba(245, 243, 239, 0.12)",
  hover: "rgba(245, 243, 239, 0.08)",
  error: "#FF453A",
} as const;

// Fixed brand mark colors: black tile, white rim and white bar. The first-run
// logo is the only mark that sits on its own, so the white rim keeps it
// visible on the dark page.
export const iconColors = {
  tile: "#08090B",
  rim: "#F5F3EF",
  bar: "#F5F3EF",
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
