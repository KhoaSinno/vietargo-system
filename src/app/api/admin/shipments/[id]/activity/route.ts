import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ logs: [] });
  }

  const { id } = await context.params;
  const logs = await prisma.securityAuditLog.findMany({
    where: {
      targetType: "Shipment",
      targetId: id,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      action: true,
      actorEmail: true,
      actorRole: true,
      metadata: true,
      createdAt: true,
      actor: { select: { fullName: true } },
    },
  });

  return NextResponse.json({
    logs: logs.map((l) => ({
      id: l.id,
      action: l.action,
      actorName: l.actor?.fullName || l.actorEmail || "Hệ thống",
      actorRole: l.actorRole,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}
