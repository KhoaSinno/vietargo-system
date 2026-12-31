import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { companyProfileSchema } from "@/lib/commercial/schemas";
import {
  DEFAULT_VIETARGO_PROFILE,
  ensureVietArgoCompanyDefaults,
} from "@/lib/commercial/bootstrap";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const profile = await ensureVietArgoCompanyDefaults();
  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const raw = await request.json().catch(() => null);
  const parsed = companyProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Thông tin công ty không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const profile = await prisma.companyProfile.upsert({
    where: { id: DEFAULT_VIETARGO_PROFILE.id },
    update: {
      nameEn: d.nameEn,
      nameVn: d.nameVn,
      addressEn: d.addressEn,
      addressVn: d.addressVn,
      taxId: d.taxId,
      phone: d.phone,
      email: d.email,
      website: d.website,
      attnName: d.attnName,
      representativeNameVn: d.representativeNameVn,
      representativeNameEn: d.representativeNameEn,
      representativeTitleEn: d.representativeTitleEn,
      representativeTitleVn: d.representativeTitleVn,
      repIdCardNo: d.repIdCardNo || null,
      repIdCardDate: d.repIdCardDate || null,
      repIdCardPlace: d.repIdCardPlace || null,
    },
    create: {
      id: DEFAULT_VIETARGO_PROFILE.id,
      nameEn: d.nameEn,
      nameVn: d.nameVn,
      addressEn: d.addressEn,
      addressVn: d.addressVn,
      taxId: d.taxId,
      phone: d.phone,
      email: d.email,
      website: d.website,
      attnName: d.attnName,
      representativeNameVn: d.representativeNameVn,
      representativeNameEn: d.representativeNameEn,
      representativeTitleEn: d.representativeTitleEn,
      representativeTitleVn: d.representativeTitleVn,
      repIdCardNo: d.repIdCardNo || null,
      repIdCardDate: d.repIdCardDate || null,
      repIdCardPlace: d.repIdCardPlace || null,
    },
  });

  revalidatePath("/admin/commercial");
  return NextResponse.json({ profile });
}
