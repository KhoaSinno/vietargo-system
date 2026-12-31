import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { getVaultObjectBytes } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const doc = await prisma.vaultDocument.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Không tìm thấy tệp chứng từ." }, { status: 404 });
  }
  if (doc.isSensitive && auth.session.role === "STAFF") {
    return NextResponse.json({ error: "Bạn không có quyền truy cập chứng từ nhạy cảm này." }, { status: 403 });
  }

  try {
    const { bytes, contentType } = await getVaultObjectBytes(doc.storageKey);
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";
    const safeName = doc.originalFileName.replace(/[^a-zA-Z0-9._-]/g, "_");

    await logSecurityEvent({
      action: "VAULT_DOWNLOADED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "VaultDocument",
      targetId: id,
      request,
      metadata: { title: doc.title, download },
    });

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType || doc.mimeType || "application/octet-stream",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[GET /api/admin/vault/:id/file]", err);
    return NextResponse.json({ error: "Không thể tải tệp từ Private R2." }, { status: 502 });
  }
}
