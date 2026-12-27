// src/components/onboarding-light/LogoProgressTile.tsx
//
// The OneDay app icon as SVG: black rounded square, white rim, soft shadow,
// and a centred white vertical bar with the small clipped top-right corner.
//
// The same bar is the onboarding progress bar. It starts as a faint outline
// and fills from the bottom in white, one step at a time.

import React, { useId } from "react";
import { iconColors } from "../ui/tokens";

export interface LogoProgressTileProps {
  /** Rendered size in pixels. The icon art is 1:1. */
  size?: number;
  /** 0 to 1. Zero shows only the faint outline of the bar. */
  progress?: number;
  className?: string;
  /** Accessible label. Omit for decorative use. */
  label?: string;
}

// Bar geometry inside the 100 x 100 art box.
const BAR_X = 42.5;
const BAR_Y = 27;
const BAR_WIDTH = 15;
const BAR_HEIGHT = 52;
const BAR_CUT = 6;

export function LogoProgressTile({
  size = 96,
  progress = 0,
  className = "",
  label,
}: LogoProgressTileProps) {
  const clipId = `ol-bar-${useId().replace(/:/g, "")}`;
  const filled = Math.min(1, Math.max(0, progress));
  const fillHeight = BAR_HEIGHT * filled;

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
      className={`block shrink-0 select-none ${className}`}
      style={{ filter: "drop-shadow(0 6px 12px rgba(0, 0, 0, 0.18))" }}
    >
      <defs>
        <clipPath id={clipId}>
          <path
            d={`M ${BAR_X} ${BAR_Y}
                H ${BAR_X + BAR_WIDTH - BAR_CUT}
                L ${BAR_X + BAR_WIDTH} ${BAR_Y + BAR_CUT}
                V ${BAR_Y + BAR_HEIGHT}
                H ${BAR_X}
                Z`}
          />
        </clipPath>
      </defs>

      {/* White rim */}
      <rect x="0" y="0" width="100" height="100" rx="23" fill={iconColors.rim} />
      {/* Black rounded square */}
      <rect x="4" y="4" width="92" height="92" rx="20" fill={iconColors.tile} />

      {/* Faint outline of the full bar */}
      <rect
        x={BAR_X}
        y={BAR_Y}
        width={BAR_WIDTH}
        height={BAR_HEIGHT}
        fill={iconColors.bar}
        fillOpacity="0.16"
        clipPath={`url(#${clipId})`}
      />

      {/* White fill from the bottom */}
      <rect
        x={BAR_X}
        y={BAR_Y + BAR_HEIGHT - fillHeight}
        width={BAR_WIDTH}
        height={fillHeight}
        fill={iconColors.bar}
        clipPath={`url(#${clipId})`}
      />
    </svg>
  );
}

export default LogoProgressTile;
