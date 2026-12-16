// src/utils/tourPlacement.ts

export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

export interface TourViewport {
  width: number;
  height: number;
}

export interface TourPlacement {
  placement: "top" | "bottom" | "sheet";
  top: number;
  left: number;
  width: number;
  height?: number;
}

export function isSmallPhone(viewportWidth: number): boolean {
  return viewportWidth < 640;
}

export function computeTourPlacement(
  rect: TourRect,
  viewport: TourViewport,
  tooltipWidth: number,
  tooltipHeight: number,
  margin = 12
): TourPlacement {
  const small = isSmallPhone(viewport.width);

  if (small) {
    const sheetHeight = Math.min(tooltipHeight, Math.floor(viewport.height * 0.25));
    return {
      placement: "sheet",
      top: viewport.height - sheetHeight,
      left: 0,
      width: viewport.width,
      height: sheetHeight,
    };
  }

  const spaceBelow = viewport.height - rect.bottom;
  const spaceAbove = rect.top;

  let placement: "top" | "bottom" = "bottom";
  if (spaceBelow < tooltipHeight + margin && spaceAbove >= tooltipHeight + margin) {
    placement = "top";
  }

  let top: number;
  if (placement === "bottom") {
    top = rect.bottom + margin;
  } else {
    top = rect.top - tooltipHeight - margin;
  }
  top = Math.max(margin, Math.min(top, viewport.height - tooltipHeight - margin));

  const centerTarget = rect.left + rect.width / 2;
  let left = centerTarget - tooltipWidth / 2;
  left = Math.max(margin, Math.min(left, viewport.width - tooltipWidth - margin));

  return { placement, top, left, width: tooltipWidth };
}

// Returns true if the tooltip rect overlaps the spotlight rect.
export function rectsOverlap(
  a: { top: number; left: number; width: number; height: number },
  b: { top: number; left: number; width: number; height: number }
): boolean {
  return !(
    a.left + a.width <= b.left ||
    b.left + b.width <= a.left ||
    a.top + a.height <= b.top ||
    b.top + b.height <= a.top
  );
}
