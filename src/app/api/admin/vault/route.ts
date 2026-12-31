import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { requireRole } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import {
  isStorageConfigured,
  MAX_VAULT_BYTES,
  uploadVaultFileBuffer,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

function detectVaultFileType(
  buf: Buffer,
  fileName: string
): { kind: "image" | "pdf" | "office"; mime: string; ext: string } | null {
  if (buf.length < 4) return null;
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { kind: "pdf", mime: "application/pdf", ext: "pdf" };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: "image", mime: "image/jpeg", ext: "jpg" };
  }
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { kind: "image", mime: "image/png", ext: "png" };
  }
  // WEBP
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { kind: "image", mime: "image/webp", ext: "webp" };
  }
  // ZIP-based Office (.docx / .xlsx)
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) {
    const lower = fileName.toLowerCase();
    if (lower.endsWith(".docx")) {
      return {
        kind: "office",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ext: "docx",
      };
    }
    if (lower.endsWith(".xlsx")) {
      return {
        kind: "office",
        mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ext: "xlsx",
      };
    }
  }
  return null;
}

export async function GET(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  const canSeeSensitive = auth.session.role !== "STAFF";
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const docCategory = searchParams.get("docCategory") || "";
  const scope = searchParams.get("scope") || "";
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";

  const documents = await prisma.vaultDocument.findMany({
    where: {
      ...(canSeeSensitive ? {} : { isSensitive: false }),
      ...(docCategory ? { docCategory } : {}),
      ...(scope === "EXPORT" || scope === "DOMESTIC" ? { scope } : {}),
      ...(dateFrom || dateTo
        ? {
            docDate: {
              ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
              ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { counterpartyName: { contains: q, mode: "insensitive" } },
              { title: { contains: q, mode: "insensitive" } },
              { docNumber: { contains: q, mode: "insensitive" } },
              { originalFileName: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ docDate: "desc" }, { createdAt: "desc" }],
    take: 200,
  });

  return NextResponse.json({
    documents,
    canWrite: auth.session.role !== "STAFF",
    canSeeSensitive,
  });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 chưa được cấu hình trên máy chủ." },
      { status: 503 }
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Vui lòng chọn tệp chứng từ cần tải lên." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_VAULT_BYTES) {
      return NextResponse.json({ error: "Tệp vượt quá giới hạn 25 MB." }, { status: 400 });
    }

    const title = String(form.get("title") || "").trim();
    const counterpartyName = String(form.get("counterpartyName") || "").trim();
    const docCategory = String(form.get("docCategory") || "CONTRACT").trim();
    const scopeRaw = String(form.get("scope") || "EXPORT").trim();
    const scope = scopeRaw === "DOMESTIC" ? "DOMESTIC" : "EXPORT";
    const docNumber = String(form.get("docNumber") || "").trim() || null;
    const docDateRaw = String(form.get("docDate") || "").trim();
    const expiryDateRaw = String(form.get("expiryDate") || "").trim();
    const isSensitive = String(form.get("isSensitive") || "false") === "true";
    const notes = String(form.get("notes") || "").trim() || null;

    if (!title || !counterpartyName) {
      return NextResponse.json(
        { error: "Vui lòng nhập Tiêu đề chứng từ và Tên Khách hàng / Nhà cung cấp." },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const detected = detectVaultFileType(rawBuffer, file.name);
    if (!detected) {
      return NextResponse.json(
        { error: "Định dạng tệp không hợp lệ. Chỉ chấp nhận PDF, ảnh scan (JPG/PNG/WebP), DOCX, XLSX." },
        { status: 400 }
      );
    }

    let uploadBuffer = rawBuffer;
    let finalMime = detected.mime;
    let finalExt = detected.ext;

    // Auto-optimize scanned images to WebP (strip EXIF metadata)
    if (detected.kind === "image") {
      uploadBuffer = await sharp(rawBuffer)
        .rotate()
        .resize({ width: 2000, height: 2600, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer();
      finalMime = "image/webp";
      finalExt = "webp";
    }

    const { storageKey } = await uploadVaultFileBuffer({
      buffer: uploadBuffer,
      contentType: finalMime,
      ext: finalExt,
    });

    const created = await prisma.vaultDocument.create({
      data: {
        title,
        docNumber,
        scope,
        docCategory,
        counterpartyName,
        docDate: docDateRaw ? new Date(docDateRaw) : new Date(),
        expiryDate: expiryDateRaw ? new Date(expiryDateRaw) : null,
        isSensitive,
        storageKey,
        originalFileName: file.name,
        mimeType: finalMime,
        fileSizeBytes: uploadBuffer.length,
        notes,
        uploadedById: auth.session.userId,
      },
    });

    await logSecurityEvent({
      action: "VAULT_UPLOADED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "VaultDocument",
      targetId: created.id,
      request,
      metadata: { title, docCategory, counterpartyName, mimeType: finalMime },
    });

    revalidatePath("/admin/documents");
    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/vault]", err);
    return NextResponse.json({ error: "Không thể tải chứng từ lên Kho R2." }, { status: 500 });
  }
}
