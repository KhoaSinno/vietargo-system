import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logSecurityEvent } from "@/lib/audit";
import { customerSchema } from "@/lib/commercial/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Strictly protect Customer Directory: only SUPER_ADMIN & ADMIN can view/export
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");
  const q = (searchParams.get("q") || "").trim();
  const rawLimit = Number(searchParams.get("limit") || 200);
  const rawOffset = Number(searchParams.get("offset") || 0);
  const take = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.trunc(rawLimit)), 500) : 200;
  const skip = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;

  const customers = await prisma.customer.findMany({
    take,
    skip,
    where: {
      ...(scope === "EXPORT" || scope === "DOMESTIC" ? { customerScope: scope } : {}),
      ...(q
        ? {
            OR: [
              { companyName: { contains: q, mode: "insensitive" } },
              { representativeName: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
              { country: { contains: q, mode: "insensitive" } },
              { taxOrRegNumber: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }],
    include: {
      _count: { select: { documents: true } },
    },
  });

  return NextResponse.json({
    customers,
    canExportAll: auth.session.role === "SUPER_ADMIN" || auth.session.role === "ADMIN",
  });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const raw = await request.json().catch(() => null);
  const parsed = customerSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu khách hàng không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const created = await prisma.customer.create({
    data: {
      companyName: d.companyName,
      address: d.address,
      representativeName: d.representativeName,
      phone: d.phone,
      customerScope: d.customerScope,
      country: d.country || null,
      email: d.email || null,
      website: d.website || null,
      taxOrRegNumber: d.taxOrRegNumber || null,
      repTitle: d.repTitle || null,
      repIdCardNo: d.repIdCardNo || null,
      repIdCardDate: d.repIdCardDate || null,
      repIdCardPlace: d.repIdCardPlace || null,
      businessRegFirstDate: d.businessRegFirstDate || null,
      notes: d.notes || null,
    },
  });

  await logSecurityEvent({
    action: "CUSTOMER_CREATED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: "Customer",
    targetId: created.id,
    request,
    metadata: { companyName: created.companyName, scope: created.customerScope },
  });

  revalidatePath("/admin/catalog");
  revalidatePath("/admin/commercial");
  return NextResponse.json({ customer: created }, { status: 201 });
}
