import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const isReviewer = auth.session.role === "SUPER_ADMIN" || auth.session.role === "ADMIN";
  const requests = await prisma.deletionRequest.findMany({
    where: isReviewer ? {} : { requestedById: auth.session.userId },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;
  return NextResponse.json({ requests, pendingCount, isReviewer });
}
