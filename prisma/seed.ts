import bcrypt from "bcryptjs";
import { PrismaClient, UserRole, CommodityType } from "@prisma/client";
import { seedDemoShipments } from "../src/lib/demo-shipments";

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
      name: "Xì ke (Thùng 15kg)",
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

  // Seed all 19 major shipping lines operating in Vietnam
  const lines = [
    { name: "Maersk Line", scacCode: "MAEU", trackingUrl: "https://www.maersk.com/tracking/{ref}" },
    { name: "CMA CGM", scacCode: "CMDU", trackingUrl: "https://www.cma-cgm.com/ebusiness/tracking/search?SearchBy=Container&Reference={ref}" },
    { name: "MSC (Mediterranean Shipping Company)", scacCode: "MSCU", trackingUrl: "https://www.msc.com/en/track-a-shipment" },
    { name: "Hapag-Lloyd", scacCode: "HLCU", trackingUrl: "https://www.hapag-lloyd.com/en/online-business/track/track-by-booking-solution.html?booking={ref}" },
    { name: "ONE (Ocean Network Express)", scacCode: "ONEY", trackingUrl: "https://ecomm.one-line.com/one-ecom/manage-shipment/cargo-tracking" },
    { name: "Evergreen Line", scacCode: "EGLV", trackingUrl: "https://ct.shipmentlink.com/servlet/TDB1_CargoTracking.do" },
    { name: "COSCO Shipping Lines", scacCode: "COSU", trackingUrl: "https://elines.coscoshipping.com/ebusiness/cargoTracking" },
    { name: "Yang Ming Marine Transport", scacCode: "YMLU", trackingUrl: "https://www.yangming.com/e-service/Track_Trace/track_trace_cargo_tracking.aspx" },
    { name: "HMM (Hyundai Merchant Marine)", scacCode: "HDMU", trackingUrl: "https://www.hmm21.com/cms/business/ebiz/trackTrace/trackTrace/index.jsp" },
    { name: "ZIM Integrated Shipping Services", scacCode: "ZIMU", trackingUrl: "https://www.zim.com/tools/track-a-shipment" },
    { name: "PIL (Pacific International Lines)", scacCode: "PCIU", trackingUrl: "https://www.pilship.com/en-our-track-and-trace-pil-pacific-international-lines/120.html" },
    { name: "APL (American President Lines)", scacCode: "APLU", trackingUrl: "https://www.apl.com/ebusiness/tracking" },
    { name: "Wan Hai Lines", scacCode: "WHLC", trackingUrl: "https://www.wanhai.com/views/cargoTrack/CargoTrack.xhtml" },
    { name: "SITC Container Lines", scacCode: "SITU", trackingUrl: "https://ebusiness.sitcline.com/" },
    { name: "OOCL (Orient Overseas Container Line)", scacCode: "OOLU", trackingUrl: "https://www.oocl.com/eng/ourservices/eservices/cargotracking/Pages/cargotracking.aspx" },
    { name: "KMTC Line", scacCode: "KMTC", trackingUrl: "https://www.ekmtc.com/index.html#/cargo-tracking" },
    { name: "RCL (Regional Container Lines)", scacCode: "REGU", trackingUrl: "https://www.rclgroup.com/CargoTracking" },
    { name: "Sinotrans Container Lines", scacCode: "SINO", trackingUrl: "https://ebusiness.sinolines.com.cn/" },
    { name: "Sinokor", scacCode: "SKLU", trackingUrl: "http://ebiz.sinokor.co.kr/Tracking" },
  ];

  for (const l of lines) {
    await prisma.shippingLine.upsert({
      where: { name: l.name },
      update: { scacCode: l.scacCode, trackingUrl: l.trackingUrl },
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

  // Seed 3 realistic demo shipments (including exact Excel local charges from image.png)
  const demoRes = await seedDemoShipments(prisma);

  console.log(
    `Seed completed. Super Admin: ${email}. Demo shipments created: ${demoRes.createdCodes.join(", ") || "none"} (skipped: ${demoRes.skippedCodes.join(", ") || "none"}).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
