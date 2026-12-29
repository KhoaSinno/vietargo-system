import bcrypt from "bcryptjs";
import { PrismaClient, UserRole, CommodityType } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_SUPER_ADMIN_EMAIL || "admin@vietargo.com").toLowerCase();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD || "ChangeMe123!";
  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      fullName: "VietArgo Super Admin",
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
  });

  // Seed charcoal & future fruit categories
  const charcoalCat = await prisma.productCategory.upsert({
    where: { id: "cat-charcoal" },
    update: {},
    create: {
      id: "cat-charcoal",
      name: "Than xuất khẩu",
      commodityType: CommodityType.CHARCOAL,
    },
  });

  await prisma.productCategory.upsert({
    where: { id: "cat-fruit" },
    update: {},
    create: {
      id: "cat-fruit",
      name: "Trái cây xuất khẩu",
      commodityType: CommodityType.FRUIT,
    },
  });

  const thanDon = await prisma.product.upsert({
    where: { id: "prod-than-don" },
    update: {},
    create: {
      id: "prod-than-don",
      categoryId: charcoalCat.id,
      name: "Than đòn",
    },
  });

  const thanCuc = await prisma.product.upsert({
    where: { id: "prod-than-cuc" },
    update: {},
    create: {
      id: "prod-than-cuc",
      categoryId: charcoalCat.id,
      name: "Than cục",
    },
  });

  const variants = [
    {
      id: "var-don-dong-10",
      productId: thanDon.id,
      name: "Đóng (Thùng 10kg)",
      packagingType: "CARTON_10KG",
      lengthMm: 500,
      widthMm: 350,
      heightMm: 280,
      netWeightKg: 10,
      grossWeightKg: 10.6,
      isDeformable: false,
      bulgePct: 0,
    },
    {
      id: "var-don-sike-15",
      productId: thanDon.id,
      name: "Sì ke (Thùng 15kg)",
      packagingType: "CARTON_15KG",
      lengthMm: 600,
      widthMm: 400,
      heightMm: 300,
      netWeightKg: 15,
      grossWeightKg: 15.8,
      isDeformable: false,
      bulgePct: 0,
    },
    {
      id: "var-cuc-pp-10",
      productId: thanCuc.id,
      name: "Than cục (Bao PP 10kg)",
      packagingType: "PP_BAG_10KG",
      lengthMm: 550,
      widthMm: 380,
      heightMm: 200,
      netWeightKg: 10,
      grossWeightKg: 10.2,
      isDeformable: true,
      bulgePct: 3,
    },
    {
      id: "var-cuc-pha-20",
      productId: thanCuc.id,
      name: "Pha trộn (Bao PP 20kg)",
      packagingType: "PP_BAG_20KG",
      lengthMm: 680,
      widthMm: 450,
      heightMm: 250,
      netWeightKg: 20,
      grossWeightKg: 20.3,
      isDeformable: true,
      bulgePct: 3,
    },
  ];

  for (const v of variants) {
    await prisma.productVariant.upsert({
      where: { id: v.id },
      update: {},
      create: v,
    });
  }

  // Seed common shipping lines
  const lines = [
    { name: "MSC", scacCode: "MSCU" },
    { name: "Maersk", scacCode: "MAEU" },
    { name: "CMA CGM", scacCode: "CMDU" },
    { name: "COSCO", scacCode: "COSU" },
    { name: "ONE", scacCode: "ONEY" },
    { name: "Hapag-Lloyd", scacCode: "HLCU" },
    { name: "Evergreen", scacCode: "EGLV" },
  ];

  for (const l of lines) {
    await prisma.shippingLine.upsert({
      where: { name: l.name },
      update: {},
      create: l,
    });
  }

  // Seed default loading location
  await prisma.loadingLocation.upsert({
    where: { id: "loc-tra-vinh" },
    update: {},
    create: {
      id: "loc-tra-vinh",
      name: "Kho Trà Vinh",
      province: "Trà Vinh",
    },
  });

  console.log(`Seed completed. Super Admin: ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
