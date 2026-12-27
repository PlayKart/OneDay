// src/components/onboarding-light/OnboardingLight.tsx
//
// Light first-run theme.
//
// The rest of the app keeps the dark system from docs/DESIGN.md. The light
// palette is scoped by the `ol-light` wrapper class, which overrides the
// color CSS variables for everything inside it. No screen outside this
// theme is affected.
//
// The wrapper also owns the browser theme-color while it is on screen, and
// the visual-viewport height so the primary button stays above the keyboard.

import React, { useEffect, useState } from "react";
import { cn } from "../../lib/utils";
import { lightColors } from "../ui/tokens";

const THEME_COLOR_SELECTOR = 'meta[name="theme-color"]';

function setThemeColor(value: string) {
  const meta = document.querySelector<HTMLMetaElement>(THEME_COLOR_SELECTOR);
  if (meta) meta.content = value;
}

/** Sets the browser theme-color to the light page color while enabled. */
export function useLightThemeColor(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const meta = document.querySelector<HTMLMetaElement>(THEME_COLOR_SELECTOR);
    const previous = meta?.content;
    setThemeColor(lightColors.bg);
    return () => {
      // Only restore when this hook is still the owner of the value, so
      // nested light screens do not reset the color of each other.
      const current = document.querySelector<HTMLMetaElement>(THEME_COLOR_SELECTOR);
      if (current && current.content === lightColors.bg) {
        setThemeColor(previous || lightColors.dark);
      }
    };
  }, [enabled]);
}

/** Live visual viewport height. Follows the on-screen keyboard on phones. */
export function useVisualViewportHeight(): number | undefined {
  const [height, setHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const viewport = typeof window !== "undefined" ? window.visualViewport : null;
    if (!viewport) return;

    const update = () => setHeight(viewport.height);
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return height;
}

export interface OnboardingLightProps {
  children: React.ReactNode;
  className?: string;
  /** Set false while the light surface is closed (for example an auth dialog). */
  active?: boolean;
}

/**
 * Scope wrapper for every first-run screen: login dialog, onboarding steps,
 * transition and finish, and the child-side parental screens.
 */
export function OnboardingLight({ children, className, active = true }: OnboardingLightProps) {
  useLightThemeColor(active);
  const viewportHeight = useVisualViewportHeight();

  return (
    <div
      className={cn("ol-light", className)}
      style={viewportHeight ? ({ "--ol-vv": `${viewportHeight}px` } as React.CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}
