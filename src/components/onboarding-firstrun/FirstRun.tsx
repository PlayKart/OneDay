// src/components/onboarding-firstrun/FirstRun.tsx
//
// Shared layout helper for the first-run screens: the login dialog, the
// onboarding steps, the transition and finish moments, and the child-side
// parental screens.
//
// These screens use the app's dark system like every other screen. One detail
// in them is not dark: the black logo tile with its white rim.
//
// The only thing they share here is the visual viewport height, so the primary
// button stays above the on-screen keyboard.

import { useEffect, useState } from "react";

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
