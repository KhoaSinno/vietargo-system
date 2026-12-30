import sharp from "sharp";

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_INPUT_PIXELS = 4096 * 4096; // Prevent decompression bomb / pixel flood

export type ValidImageMime = "image/jpeg" | "image/png" | "image/webp";

export interface SanitizedImageResult {
  buffer: Buffer;
  mime: ValidImageMime;
  ext: "jpg" | "png" | "webp";
  width: number;
  height: number;
}

/**
 * Inspects file magic bytes instead of trusting client-reported MIME or extension.
 */
export function detectImageMagicBytes(buf: Buffer): ValidImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Full server-side image validation & sanitization:
 * 1. Enforces hard byte cap (10 MB).
 * 2. Validates magic bytes (rejects spoofed extensions / MIME).
 * 3. Fully decodes with sharp (limitInputPixels guards against pixel floods)
 *    and re-encodes, which drops trailing polyglot payloads and strips all
 *    EXIF GPS/device metadata while preserving visual orientation.
 */
export async function validateAndSanitizeImage(raw: Buffer): Promise<SanitizedImageResult> {
  if (raw.length === 0 || raw.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Dung lượng ảnh không hợp lệ (tối đa 10 MB).");
  }

  const detectedMime = detectImageMagicBytes(raw);
  if (!detectedMime) {
    throw new Error("Định dạng ảnh không hợp lệ. Chỉ chấp nhận JPEG, PNG, WEBP.");
  }

  const pipeline = sharp(raw, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  let output: Buffer;
  let ext: "jpg" | "png" | "webp";

  if (detectedMime === "image/png") {
    output = await pipeline.png({ compressionLevel: 8 }).toBuffer();
    ext = "png";
  } else if (detectedMime === "image/webp") {
    output = await pipeline.webp({ quality: 84 }).toBuffer();
    ext = "webp";
  } else {
    output = await pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    ext = "jpg";
  }

  const meta = await sharp(output).metadata();
  return {
    buffer: output,
    mime: detectedMime,
    ext,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
  };
}
