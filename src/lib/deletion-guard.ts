import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { SessionPayload } from "./auth";
import { logSecurityEvent } from "./audit";
import { prisma } from "./prisma";
import { hasPermission } from "./rbac";

export type DeletionTargetType =
  | "SHIPMENT"
  | "COMMERCIAL_DOCUMENT"
  | "VAULT_DOCUMENT"
  | "PACKAGING_SKU"
  | "CUSTOMER";

/**
 * Enforces Phase 10 4-Tier RBAC Deletion Guard:
 * - SUPER_ADMIN / ADMIN (`record:delete_direct`): executes `onDirectDelete()` immediately.
 * - ACCOUNTANT (no `record:delete_direct`): intercepts deletion, creates a PENDING
 *   `DeletionRequest` for Admin/Super Admin approval, and returns HTTP 202 Accepted.
 */
export async function executeOrRequestDeletion(params: {
  session: SessionPayload;
  request: Request;
  targetType: DeletionTargetType;
  targetId: string;
  targetLabel: string;
  reason?: string | null;
  onDirectDelete: () => Promise<NextResponse>;
}): Promise<NextResponse> {
  if (hasPermission(params.session.role, "record:delete_direct")) {
    return params.onDirectDelete();
  }

  if (params.session.role === "ACCOUNTANT") {
    const existingPending = await prisma.deletionRequest.findFirst({
      where: {
        targetType: params.targetType,
        targetId: params.targetId,
        status: "PENDING",
      },
    });
    if (existingPending) {
      return NextResponse.json(
        {
          pendingApproval: true,
          requestId: existingPending.id,
          message: "Yêu cầu duyệt xóa cho mục này đang chờ Admin phê duyệt.",
        },
        { status: 202 }
      );
    }

    const req = await prisma.deletionRequest.create({
      data: {
        targetType: params.targetType,
        targetId: params.targetId,
        targetLabel: params.targetLabel,
        reason:
          params.reason?.trim() ||
          `Kế toán (${params.session.fullName}) đề nghị xóa ${params.targetLabel}`,
        requestedById: params.session.userId,
        requestedByName: params.session.fullName,
      },
    });

    await logSecurityEvent({
      action: "DELETION_REQUESTED",
      actorId: params.session.userId,
      actorEmail: params.session.email,
      actorRole: params.session.role,
      targetType: params.targetType,
      targetId: params.targetId,
      request: params.request,
      metadata: { requestId: req.id, targetLabel: params.targetLabel },
    });

    revalidatePath("/admin/approvals");
    return NextResponse.json(
      {
        pendingApproval: true,
        requestId: req.id,
        message: "Đã gửi yêu cầu duyệt xóa cho Admin / Super Admin.",
      },
      { status: 202 }
    );
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
