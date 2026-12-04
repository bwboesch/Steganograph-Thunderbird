// imaging.ts — the only place pixels cross between encoded files and the
// engine's ImageData. Uses OffscreenCanvas, so it works in popups, the
// background event page and plain browser pages alike.
//
// Settings are copied from the PWA (src/ui.ts in Steganograph) on purpose:
// JPEG quality 0.92 is what the robust modes were measured against
// (tools/*/FINDINGS.md). Do not change it without re-running those harnesses.

/** Refuse to decode absurdly large images (decompression bombs, RAM). */
export const MAX_PIXELS = 50_000_000;

export const JPEG_QUALITY = 0.92;

export type ImageMime = "image/png" | "image/jpeg";

export class ImagingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImagingError";
  }
}

export interface DecodeOptions {
  /** Downscale so the longest side is at most this many pixels (keeps aspect). */
  maxSide?: number;
}

/** Target size for an optional downscale; never upscales. */
export function fitWithin(width: number, height: number, maxSide?: number): { width: number; height: number } {
  if (!maxSide || Math.max(width, height) <= maxSide) return { width, height };
  const s = maxSide / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

/**
 * Decode an image file into opaque, natural-orientation ImageData.
 * EXIF orientation is applied (and thereby dropped) by createImageBitmap.
 */
export async function fileToImageData(file: Blob, opts: DecodeOptions = {}): Promise<ImageData> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImagingError("not a readable image");
  }
  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS) {
      throw new ImagingError(`image too large (${bitmap.width}×${bitmap.height}, max ${MAX_PIXELS / 1e6} MP)`);
    }
    const { width, height } = fitWithin(bitmap.width, bitmap.height, opts.maxSide);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new ImagingError("2D canvas unavailable");
    ctx.drawImage(bitmap, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}

/** Encode ImageData as PNG (lossless mode) or JPEG (robust / resize-robust modes). */
export async function imageDataToBlob(image: ImageData, type: ImageMime): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImagingError("2D canvas unavailable");
  ctx.putImageData(image, 0, 0);
  return canvas.convertToBlob(type === "image/jpeg" ? { type, quality: JPEG_QUALITY } : { type });
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;

/** Heuristic for attachments that have a name but no MIME type (compose side). */
export function looksLikeImage(name: string, mime?: string): boolean {
  if (mime) return mime.startsWith("image/");
  return IMAGE_EXT.test(name);
}

/** Swap a file name's extension to match the output format, keeping the base name. */
export function renameForType(name: string, type: ImageMime): string {
  const ext = type === "image/png" ? ".png" : ".jpg";
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  return base + ext;
}
