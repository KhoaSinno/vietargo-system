import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { ensureStandardProductCatalog } from "@/lib/catalog-bootstrap";
import { noStoreJson } from "@/lib/http-cache";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const createCatalogSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("supplier"),
    name: z.string().trim().min(2).max(160),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(240).optional(),
    warehouseMapUrl: z.string().trim().max(500).optional().nullable(),
    weighbridgeMapUrl: z.string().trim().max(500).optional().nullable(),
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
    warehouseMapUrl: z.string().trim().max(500).optional().nullable(),
    weighbridgeMapUrl: z.string().trim().max(500).optional().nullable(),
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
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  await ensureStandardProductCatalog();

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
    prisma.shippingLine.findMany({
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    }),
    prisma.loadingLocation.findMany({ orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { isActive: true, role: { not: "SUPER_ADMIN" } },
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
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  await ensureStandardProductCatalog();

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
        data: {
          name: d.name,
          phone: d.phone || null,
          address: d.address || null,
          warehouseMapUrl: d.warehouseMapUrl || null,
          weighbridgeMapUrl: d.weighbridgeMapUrl || null,
        },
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
        data: {
          name: d.name,
          province: d.province || null,
          address: d.address || null,
          warehouseMapUrl: d.warehouseMapUrl || null,
          weighbridgeMapUrl: d.weighbridgeMapUrl || null,
        },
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
    revalidatePath("/admin");
    revalidatePath("/admin/catalog");
    return noStoreJson({ item: variant }, 201);
  } catch (err) {
    console.error("[POST /api/admin/catalog]", err);
    return NextResponse.json({ error: "Không thể lưu danh mục" }, { status: 500 });
  }
}

const updateCatalogSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("supplier"),
    id: z.string().min(1),
    name: z.string().trim().min(2).max(160),
    phone: z.string().trim().max(40).nullable().optional(),
    address: z.string().trim().max(240).nullable().optional(),
    warehouseMapUrl: z.string().trim().max(500).nullable().optional(),
    weighbridgeMapUrl: z.string().trim().max(500).nullable().optional(),
  }),
  z.object({
    entity: z.literal("shippingLine"),
    id: z.string().min(1),
    name: z.string().trim().min(2).max(120),
    scacCode: z.string().trim().max(16).nullable().optional(),
    trackingUrl: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({
    entity: z.literal("location"),
    id: z.string().min(1),
    name: z.string().trim().min(2).max(160),
    province: z.string().trim().max(80).nullable().optional(),
    address: z.string().trim().max(240).nullable().optional(),
    warehouseMapUrl: z.string().trim().max(500).nullable().optional(),
    weighbridgeMapUrl: z.string().trim().max(500).nullable().optional(),
  }),
  z.object({
    entity: z.literal("productVariant"),
    id: z.string().min(1),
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

const deleteCatalogSchema = z.object({
  entity: z.enum(["supplier", "shippingLine", "location", "productVariant"]),
  id: z.string().min(1),
});

export async function PATCH(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  await ensureStandardProductCatalog();

  try {
    const body = await request.json();
    const parsed = updateCatalogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    let item: unknown;
    if (d.entity === "supplier") {
      item = await prisma.supplier.update({
        where: { id: d.id },
        data: {
          name: d.name,
          phone: d.phone || null,
          address: d.address || null,
          warehouseMapUrl: d.warehouseMapUrl || null,
          weighbridgeMapUrl: d.weighbridgeMapUrl || null,
        },
      });
    } else if (d.entity === "shippingLine") {
      item = await prisma.shippingLine.update({
        where: { id: d.id },
        data: {
          name: d.name,
          scacCode: d.scacCode || null,
          trackingUrl: d.trackingUrl || null,
        },
      });
    } else if (d.entity === "location") {
      item = await prisma.loadingLocation.update({
        where: { id: d.id },
        data: {
          name: d.name,
          province: d.province || null,
          address: d.address || null,
          warehouseMapUrl: d.warehouseMapUrl || null,
          weighbridgeMapUrl: d.weighbridgeMapUrl || null,
        },
      });
    } else {
      item = await prisma.productVariant.update({
        where: { id: d.id },
        data: {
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
    }

    revalidatePath("/admin");
    revalidatePath("/admin/catalog");
    return noStoreJson({ item });
  } catch (err) {
    console.error("[PATCH /api/admin/catalog]", err);
    return NextResponse.json({ error: "Không thể cập nhật mục danh mục" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  await ensureStandardProductCatalog();

  try {
    const body = await request.json();
    const parsed = deleteCatalogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Yêu cầu xóa không hợp lệ" }, { status: 400 });
    }

    const { entity, id } = parsed.data;
    if (entity === "supplier") {
      const refCount = await prisma.shipmentCostItem.count({ where: { supplierId: id } });
      if (refCount > 0) {
        return NextResponse.json(
          { error: `Nhà cung cấp này đang được gắn với ${refCount} dòng giá vốn. Hãy gỡ liên kết trước khi xóa.` },
          { status: 409 },
        );
      }
      await prisma.supplier.delete({ where: { id } });
    } else if (entity === "shippingLine") {
      const refCount = await prisma.shipment.count({ where: { shippingLineId: id } });
      if (refCount > 0) {
        return NextResponse.json(
          { error: `Hãng tàu này đang được sử dụng trong ${refCount} hồ sơ CONT.` },
          { status: 409 },
        );
      }
      await prisma.shippingLine.delete({ where: { id } });
    } else if (entity === "location") {
      const refCount = await prisma.shipment.count({ where: { loadingLocationId: id } });
      if (refCount > 0) {
        return NextResponse.json(
          { error: `Kho đóng hàng này đang được gắn với ${refCount} hồ sơ CONT.` },
          { status: 409 },
        );
      }
      await prisma.loadingLocation.delete({ where: { id } });
    } else {
      await prisma.productVariant.delete({ where: { id } });
    }

    revalidatePath("/admin");
    revalidatePath("/admin/catalog");
    return noStoreJson({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/catalog]", err);
    return NextResponse.json({ error: "Không thể xóa mục danh mục" }, { status: 500 });
  }
}
