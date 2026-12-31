import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { deleteVaultObject } from "@/lib/storage";

export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reviewNote: z.string().trim().max(500).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // ONLY SUPER_ADMIN & ADMIN can approve/reject deletion requests
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const raw = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Hành động duyệt không hợp lệ." }, { status: 400 });
  }

  const reqRow = await prisma.deletionRequest.findUnique({ where: { id } });
  if (!reqRow) {
    return NextResponse.json({ error: "Không tìm thấy yêu cầu duyệt xóa." }, { status: 404 });
  }
  if (reqRow.status !== "PENDING") {
    return NextResponse.json({ error: "Yêu cầu này đã được xử lý trước đó." }, { status: 409 });
  }

  const { action, reviewNote } = parsed.data;
  let vaultStorageKeyToDelete: string | null = null;

  if (action === "REJECT") {
    const updated = await prisma.deletionRequest.update({
      where: { id },
      data: {
        status: "REJECTED",
        reviewedById: auth.session.userId,
        reviewedByName: auth.session.fullName,
        reviewNote: reviewNote || null,
        reviewedAt: new Date(),
      },
    });
    await logSecurityEvent({
      action: "DELETION_REJECTED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: reqRow.targetType,
      targetId: reqRow.targetId,
      request,
      metadata: { requestId: id, targetLabel: reqRow.targetLabel, reviewNote },
    });
    revalidatePath("/admin/approvals");
    return NextResponse.json({ request: updated });
  }

  // APPROVE: execute target deletion + mark APPROVED atomically
  const updated = await prisma.$transaction(async (tx) => {
    switch (reqRow.targetType) {
      case "SHIPMENT":
        await tx.shipment.deleteMany({ where: { id: reqRow.targetId } });
        break;
      case "COMMERCIAL_DOCUMENT":
        await tx.commercialDocument.deleteMany({ where: { id: reqRow.targetId } });
        break;
      case "VAULT_DOCUMENT": {
        const vd = await tx.vaultDocument.findUnique({
          where: { id: reqRow.targetId },
          select: { storageKey: true },
        });
        if (vd) {
          vaultStorageKeyToDelete = vd.storageKey;
          await tx.vaultDocument.delete({ where: { id: reqRow.targetId } });
        }
        break;
      }
      case "PACKAGING_SKU":
        await tx.packagingSku.deleteMany({ where: { id: reqRow.targetId } });
        break;
      case "CUSTOMER":
        await tx.customer.deleteMany({ where: { id: reqRow.targetId } });
        break;
      default:
        throw new Error(`Unsupported targetType: ${reqRow.targetType}`);
    }

    return tx.deletionRequest.update({
      where: { id },
      data: {
        status: "APPROVED",
        reviewedById: auth.session.userId,
        reviewedByName: auth.session.fullName,
        reviewNote: reviewNote || null,
        reviewedAt: new Date(),
      },
    });
  });

  if (vaultStorageKeyToDelete) {
    await deleteVaultObject(vaultStorageKeyToDelete);
  }

  await logSecurityEvent({
    action: "DELETION_APPROVED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: reqRow.targetType,
    targetId: reqRow.targetId,
    request,
    metadata: { requestId: id, targetLabel: reqRow.targetLabel, reviewNote },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/approvals");
  revalidatePath("/admin/shipments");
  revalidatePath("/admin/commercial");
  revalidatePath("/admin/documents");
  revalidatePath("/admin/packaging");
  revalidatePath("/admin/catalog");
  return NextResponse.json({ request: updated });
}
