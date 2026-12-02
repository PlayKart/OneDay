import { toCanvas } from "html-to-image";
import { getShareFormatSpec } from "./shareCard";
import type { ShareFormatId } from "./shareCard";

export interface ImageDiagnosticResult {
  blobType: string;
  fileType: string;
  filename: string;
  sizeBytes: number;
  sizeMB: string;
  width: number;
  height: number;
  aspectRatio: string;
  magicBytesHex: string;
  detectedFormat: "JPEG" | "PNG" | "UNKNOWN";
  isMagicBytesValid: boolean;
  canShareFiles: boolean;
  decodable: boolean;
  expectedWidth?: number;
  expectedHeight?: number;
  error?: string;
}

/** The card is laid out at 1080px wide and exported at 3× (3240px wide). */
export const EXPORT_PIXEL_RATIO = 3;

export interface ExportDimensions {
  width: number;
  height: number;
}

/** Exact exported pixel size for a card format, e.g. post → 3240 × 4050. */
export function getExportDimensions(
  format: ShareFormatId,
  pixelRatio: number = EXPORT_PIXEL_RATIO
): ExportDimensions {
  const spec = getShareFormatSpec(format);
  return { width: spec.width * pixelRatio, height: spec.height * pixelRatio };
}

export interface RenderedShareCard {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Reads first 4 bytes of a blob to check image magic bytes
 */
export async function detectMagicBytes(blob: Blob): Promise<{ hex: string; format: "JPEG" | "PNG" | "UNKNOWN" }> {
  try {
    const buffer = await blob.slice(0, 4).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
      .join(" ");

    let format: "JPEG" | "PNG" | "UNKNOWN" = "UNKNOWN";
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      format = "JPEG";
    } else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      format = "PNG";
    }

    return { hex, format };
  } catch {
    return { hex: "READ_ERROR", format: "UNKNOWN" };
  }
}

/**
 * Diagnostic validation for exported files (magic bytes, real pixel dimensions,
 * decodability and Web Share support).
 */
export async function diagnoseExportFile(
  file: File,
  expectedWidth: number,
  expectedHeight: number
): Promise<ImageDiagnosticResult> {
  const magic = await detectMagicBytes(file);
  const isMagicBytesValid =
    (file.type === "image/jpeg" && magic.format === "JPEG") ||
    (file.type === "image/png" && magic.format === "PNG");

  let width = 0;
  let height = 0;
  let decodable = false;
  let errorMsg: string | undefined;

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = new Image();
    img.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Image element failed to load blob URL."));
    });

    width = img.naturalWidth;
    height = img.naturalHeight;

    if ("decode" in img) {
      await img.decode();
    }
    decodable = true;
  } catch (e: any) {
    decodable = false;
    errorMsg = e?.message || String(e);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  let canShareFiles = false;
  if (typeof navigator !== "undefined" && navigator.canShare) {
    try {
      canShareFiles = navigator.canShare({ files: [file] });
    } catch {
      canShareFiles = false;
    }
  }

  const aspectRatio = height > 0 ? (width / height).toFixed(2) : "0";

  return {
    blobType: file.type,
    fileType: file.type,
    filename: file.name,
    sizeBytes: file.size,
    sizeMB: (file.size / (1024 * 1024)).toFixed(2) + " MB",
    width,
    height,
    aspectRatio,
    magicBytesHex: magic.hex,
    detectedFormat: magic.format,
    isMagicBytesValid,
    canShareFiles,
    decodable,
    expectedWidth,
    expectedHeight,
    error: errorMsg,
  };
}

/**
 * Renders the unscaled card node at native 1080px layout to a 3× PNG/JPEG blob.
 * `format` selects the canvas size (1080×1350 post or 1080×1920 story).
 */
export async function renderShareCardBlob(
  node: HTMLElement,
  format: ShareFormatId,
  mime: "image/png" | "image/jpeg",
  quality: number = 0.95
): Promise<RenderedShareCard> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch (err) {
      console.warn("[imageExport] Font readiness check failed:", err);
    }
  }

  // Let the offscreen node settle before rasterising.
  await new Promise((r) => setTimeout(r, 100));

  const target = getExportDimensions(format);

  const canvas = await toCanvas(node, {
    pixelRatio: EXPORT_PIXEL_RATIO,
    cacheBust: true,
    style: {
      transform: "none",
      margin: "0",
    },
  });

  // Guarantee the exported file is exactly the requested size.
  let finalCanvas = canvas;
  if (canvas.width !== target.width || canvas.height !== target.height) {
    const resized = document.createElement("canvas");
    resized.width = target.width;
    resized.height = target.height;
    const ctx = resized.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, 0, 0, target.width, target.height);
      finalCanvas = resized;
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    finalCanvas.toBlob(
      (b) => {
        if (b && b.size > 0) resolve(b);
        else reject(new Error("Canvas toBlob returned an empty blob."));
      },
      mime,
      quality
    );
  });

  return { blob, width: target.width, height: target.height };
}
