import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

function getS3Client(): S3Client {
  if (!isStorageConfigured()) {
    throw new Error("Cloudflare R2 / S3 storage environment variables are not configured.");
  }
  return new S3Client({
    region: "auto",
    endpoint: process.env.R2_ENDPOINT!,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export function resolveMediaUrl(storageKey: string): string {
  const base = (process.env.MEDIA_CDN_BASE_URL || "").replace(/\/+$/, "");
  const cleanKey = storageKey.replace(/^\/+/, "");
  return base ? `${base}/${cleanKey}` : `/${cleanKey}`;
}

function extFromMime(contentType: string): string {
  if (contentType === "image/png") return "png";
  if (contentType === "image/webp") return "webp";
  return "jpg";
}

export async function createPresignedPhotoUpload(params: {
  shipmentId: string;
  containerSeqNo: number;
  slotIndex: number;
  contentType: string;
  contentLength: number;
}): Promise<{ uploadUrl: string; storageKey: string; publicUrl: string }> {
  if (!ALLOWED_IMAGE_MIMES.has(params.contentType)) {
    throw new Error("Unsupported image MIME type. Allowed: JPEG, PNG, WEBP.");
  }
  if (params.contentLength <= 0 || params.contentLength > MAX_UPLOAD_BYTES) {
    throw new Error("File size exceeds 10 MB limit.");
  }

  const ext = extFromMime(params.contentType);
  const safeShipment = params.shipmentId.replace(/[^a-zA-Z0-9_-]/g, "");
  const storageKey = `shipments/${safeShipment}/cont-${params.containerSeqNo}/slot-${params.slotIndex}-${Date.now()}.${ext}`;

  const client = getS3Client();
  const cmd = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME!,
    Key: storageKey,
    ContentType: params.contentType,
    ContentLength: params.contentLength,
  });

  const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 300 });
  return {
    uploadUrl,
    storageKey,
    publicUrl: resolveMediaUrl(storageKey),
  };
}

export async function uploadSanitizedPhotoBuffer(params: {
  shipmentId: string;
  containerSeqNo: number;
  slotIndex: number;
  buffer: Buffer;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
}): Promise<{ storageKey: string; publicUrl: string }> {
  const safeShipment = params.shipmentId.replace(/[^a-zA-Z0-9_-]/g, "");
  const storageKey = `shipments/${safeShipment}/cont-${params.containerSeqNo}/slot-${params.slotIndex}-${Date.now()}.${params.ext}`;

  const client = getS3Client();
  const cmd = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME!,
    Key: storageKey,
    Body: params.buffer,
    ContentType: params.contentType,
    ContentLength: params.buffer.length,
    CacheControl: "public, max-age=31536000, immutable",
  });

  await client.send(cmd);
  return {
    storageKey,
    publicUrl: resolveMediaUrl(storageKey),
  };
}
