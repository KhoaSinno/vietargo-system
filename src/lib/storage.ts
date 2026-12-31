import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB for CONT photos
export const MAX_VAULT_BYTES = 25 * 1024 * 1024; // 25 MB for scanned contracts/PDFs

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

function getVaultBucketName(): string {
  return (process.env.VAULT_BUCKET_NAME || process.env.R2_BUCKET_NAME || "").trim();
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

/**
 * Uploads a validated document (PDF, WebP scan, DOCX, XLSX) to the Private
 * Cloudflare R2 Vault bucket (`VAULT_BUCKET_NAME`, or `R2_BUCKET_NAME` fallback
 * with unguessable `private-vault/` prefix).
 */
export async function uploadVaultFileBuffer(params: {
  buffer: Buffer;
  contentType: string;
  ext: string;
}): Promise<{ storageKey: string }> {
  const year = new Date().getFullYear();
  const randomHex = crypto.randomBytes(12).toString("hex");
  const cleanExt = params.ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const storageKey = `private-vault/${year}/${Date.now()}-${randomHex}.${cleanExt}`;

  const client = getS3Client();
  const bucket = getVaultBucketName();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: params.buffer,
      ContentType: params.contentType,
      ContentLength: params.buffer.length,
      CacheControl: "private, no-store",
    })
  );

  return { storageKey };
}

/** Reads a private vault object from Cloudflare R2 for authenticated same-origin streaming. */
export async function getVaultObjectBytes(storageKey: string): Promise<{
  bytes: Uint8Array;
  contentType: string | undefined;
}> {
  const client = getS3Client();
  const bucket = getVaultBucketName();
  const res = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: storageKey,
    })
  );
  if (!res.Body) {
    throw new Error("Vault object body is empty.");
  }
  const bytes = await res.Body.transformToByteArray();
  return { bytes, contentType: res.ContentType };
}

export async function deleteVaultObject(storageKey: string): Promise<void> {
  if (!isStorageConfigured()) return;
  try {
    const client = getS3Client();
    const bucket = getVaultBucketName();
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      })
    );
  } catch (err) {
    console.error("[deleteVaultObject]", err instanceof Error ? err.message : "error");
  }
}
