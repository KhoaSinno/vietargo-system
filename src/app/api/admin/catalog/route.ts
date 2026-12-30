import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { noStoreJson } from "@/lib/http-cache";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const createCatalogSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("supplier"),
    name: z.string().trim().min(2).max(160),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(240).optional(),
  }),
  z.object({
    entity: z.literal("shippingLine"),
    name: z.string().trim().min(2).max(120),
    scacCode: z.string().trim().max(16).optional(),
    trackingUrl: z.string().trim().max(300).optional(),
  }),
  z.object({
    entity: z.literal("location"),
    name: z.string().trim().min(2).max(160),
    province: z.string().trim().max(80).optional(),
    address: z.string().trim().max(240).optional(),
  }),
  z.object({
    entity: z.literal("productVariant"),
    categoryId: z.string().min(1),
    productName: z.string().trim().min(2).max(120),
    variantName: z.string().trim().min(1).max(120),
    packagingType: z.string().trim().min(2).max(40),
    lengthMm: z.number().int().min(50).max(5000),
    widthMm: z.number().int().min(50).max(5000),
    heightMm: z.number().int().min(50).max(5000),
    netWeightKg: z.number().positive(),
    grossWeightKg: z.number().positive(),
    isDeformable: z.boolean().default(false),
    bulgePct: z.number().min(0).max(30).default(0),
  }),
]);

export async function GET() {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  const [categories, suppliers, shippingLines, locations, staffUsers] = await Promise.all([
    prisma.productCategory.findMany({
      include: {
        products: {
          include: { variants: { orderBy: { createdAt: "asc" } } },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.supplier.findMany({ orderBy: { name: "asc" } }),
    prisma.shippingLine.findMany({ orderBy: { name: "asc" } }),
    prisma.loadingLocation.findMany({ orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, fullName: true, email: true, role: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  return noStoreJson({
    categories,
    suppliers,
    shippingLines,
    locations,
    staffUsers,
  });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createCatalogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu danh mục không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.entity === "supplier") {
      const created = await prisma.supplier.create({
        data: { name: d.name, phone: d.phone || null, address: d.address || null },
      });
      revalidatePath("/admin");
      revalidatePath("/admin/catalog");
      return noStoreJson({ item: created }, 201);
    }

    if (d.entity === "shippingLine") {
      const created = await prisma.shippingLine.upsert({
        where: { name: d.name },
        update: { scacCode: d.scacCode || null, trackingUrl: d.trackingUrl || null },
        create: { name: d.name, scacCode: d.scacCode || null, trackingUrl: d.trackingUrl || null },
      });
      revalidatePath("/admin");
      revalidatePath("/admin/catalog");
      return noStoreJson({ item: created }, 201);
    }

    if (d.entity === "location") {
      const created = await prisma.loadingLocation.create({
        data: { name: d.name, province: d.province || null, address: d.address || null },
      });
      revalidatePath("/admin");
      revalidatePath("/admin/catalog");
      return noStoreJson({ item: created }, 201);
    }

    // productVariant
    let product = await prisma.product.findFirst({
      where: { categoryId: d.categoryId, name: d.productName },
    });
    if (!product) {
      product = await prisma.product.create({
        data: { categoryId: d.categoryId, name: d.productName },
      });
    }
    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        name: d.variantName,
        packagingType: d.packagingType,
        lengthMm: d.lengthMm,
        widthMm: d.widthMm,
        heightMm: d.heightMm,
        netWeightKg: d.netWeightKg,
        grossWeightKg: d.grossWeightKg,
        isDeformable: d.isDeformable,
        bulgePct: d.bulgePct,
      },
    });
    return NextResponse.json({ item: variant }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/catalog]", err);
    return NextResponse.json({ error: "Không thể lưu danh mục" }, { status: 500 });
  }
}
