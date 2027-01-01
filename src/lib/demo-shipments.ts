import {
  ChargeBasis,
  CommodityType,
  CurrencyCode,
  PrismaClient,
  ShipmentStage,
} from "@prisma/client";

export interface SeedDemoResult {
  createdCodes: string[];
  skippedCodes: string[];
}

/**
 * Idempotently seeds 3 realistic charcoal export shipments (with suppliers,
 * loading locations, 17-row local charges matching docs/trash/Chi phí nội địa/image.png,
 * factory costs, packaging costs, container load items, and tracking events).
 * Never overwrites or duplicates existing shipments with the same code.
 */
export async function seedDemoShipments(
  prisma: PrismaClient,
): Promise<SeedDemoResult> {
  // 1. Ensure sample suppliers exist
  const [supTraVinh, supHauGiang, supBenTre] = await Promise.all([
    prisma.supplier.upsert({
      where: { id: "sup-tra-vinh" },
      update: {},
      create: {
        id: "sup-tra-vinh",
        name: "Lò than Trà Vinh",
        phone: "0918 456 789",
        address: "Huyện Duyên Hải, Trà Vinh",
      },
    }),
    prisma.supplier.upsert({
      where: { id: "sup-hau-giang" },
      update: {},
      create: {
        id: "sup-hau-giang",
        name: "Lò than Hậu Giang",
        phone: "0909 234 567",
        address: "Châu Thành, Hậu Giang",
      },
    }),
    prisma.supplier.upsert({
      where: { id: "sup-ben-tre" },
      update: {},
      create: {
        id: "sup-ben-tre",
        name: "Xưởng than Gáo Dừa Bến Tre",
        phone: "0938 876 543",
        address: "Mỏ Cày Nam, Bến Tre",
      },
    }),
  ]);

  // 2. Ensure sample loading locations exist
  const [locTraVinh, locCatLai] = await Promise.all([
    prisma.loadingLocation.upsert({
      where: { id: "loc-tra-vinh" },
      update: {},
      create: {
        id: "loc-tra-vinh",
        name: "Kho Trà Vinh",
        province: "Trà Vinh",
      },
    }),
    prisma.loadingLocation.upsert({
      where: { id: "loc-cat-lai" },
      update: {},
      create: {
        id: "loc-cat-lai",
        name: "Kho Cát Lái",
        province: "TP.HCM",
      },
    }),
  ]);

  // 3. Ensure shipping lines exist
  const [maersk, cmaCgm, hapag] = await Promise.all([
    prisma.shippingLine.upsert({
      where: { name: "Maersk Line" },
      update: {},
      create: {
        name: "Maersk Line",
        scacCode: "MAEU",
        trackingUrl: "https://www.maersk.com/tracking/{ref}",
      },
    }),
    prisma.shippingLine.upsert({
      where: { name: "CMA CGM" },
      update: {},
      create: {
        name: "CMA CGM",
        scacCode: "CMDU",
        trackingUrl:
          "https://www.cma-cgm.com/ebusiness/tracking/search?SearchBy=Container&Reference={ref}",
      },
    }),
    prisma.shippingLine.upsert({
      where: { name: "Hapag-Lloyd" },
      update: {},
      create: {
        name: "Hapag-Lloyd",
        scacCode: "HLCU",
        trackingUrl:
          "https://www.hapag-lloyd.com/en/online-business/track/track-by-booking-solution.html?booking={ref}",
      },
    }),
  ]);

  const createdCodes: string[] = [];
  const skippedCodes: string[] = [];

  // =========================================================================
  // DEMO 1: VA-2026-DEMO-01 — Khớp 100% ảnh Excel "Chi phí nội địa/image.png"
  // 1 × 40HC · HCM → KATTUPALI · FX dự toán 26,110 VNĐ/USD · Đã xuất (GĐ 2)
  // =========================================================================
  const demo1Code = "VA-2026-DEMO-01";
  const existing1 = await prisma.shipment.findUnique({
    where: { code: demo1Code },
    select: { id: true },
  });

  if (existing1) {
    skippedCodes.push(demo1Code);
  } else {
    await prisma.shipment.create({
      data: {
        code: demo1Code,
        buyerName: "Al-Noor Charcoal Trading (India)",
        stage: ShipmentStage.EXPORTED,
        commodityType: CommodityType.CHARCOAL,
        charcoalNylonWrap: true,
        containerCount: 1,
        containerType: "40HC",
        bookingNumber: "MAEU260198421",
        billOfLading: "MAEU260198421",
        shippingLineId: maersk.id,
        forwarderAgent: "VietTrans Logistics HCM",
        polPort: "HCM",
        podPort: "KATTUPALI",
        loadingLocationId: locTraVinh.id,
        plannedExportDate: new Date("2026-12-10T00:00:00.000Z"),
        actualExportDate: new Date("2026-12-12T00:00:00.000Z"),
        etd: new Date("2026-12-15T00:00:00.000Z"),
        eta: new Date("2026-12-27T00:00:00.000Z"),
        estimatedFxRate: 26110,
        estimatedFxAt: new Date("2026-11-20T00:00:00.000Z"),
        actualFxRate: 26110,
        actualFxAt: new Date("2026-12-12T00:00:00.000Z"),
        hasPackagingCost: false,
        sellingIncoterm: "CFR",
        sellingPriceUsd: 24800,
        containers: {
          create: [
            {
              seqNo: 1,
              containerNumber: "MSKU9048215",
              sealNumber: "VN883421",
              loadingDate: new Date("2026-12-11T00:00:00.000Z"),
              loadItems: {
                create: [
                  {
                    skuLabel: "Than đòn Đóng (Thùng 10kg)",
                    plannedQty: 1600,
                    actualQty: 1600,
                    unitNetWeightKg: 10,
                    totalNetWeightKg: 16000,
                  },
                  {
                    skuLabel: "Than đòn Xì ke (Thùng 15kg)",
                    plannedQty: 533,
                    actualQty: 533,
                    unitNetWeightKg: 15,
                    totalNetWeightKg: 7995,
                  },
                ],
              },
            },
          ],
        },
        factoryCosts: {
          create: [
            {
              supplierId: supTraVinh.id,
              productName: "Than đòn Đóng (Thùng 10kg)",
              category: "Than đòn",
              quantityKg: 16000,
              unitPrice: 18500,
              currency: CurrencyCode.VND,
              manualTax: 0,
            },
            {
              supplierId: supHauGiang.id,
              productName: "Than đòn Xì ke (Thùng 15kg)",
              category: "Than đòn",
              quantityKg: 7995,
              unitPrice: 17200,
              currency: CurrencyCode.VND,
              manualTax: 0,
            },
          ],
        },
        localCharges: {
          create: [
            { sortOrder: 1, chargeName: "O.F HCM-KATTUPALI", costGroup: "OCEAN_FREIGHT", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 2850, currency: CurrencyCode.USD, vatPct: 0 },
            { sortOrder: 2, chargeName: "THC", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 230, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 3, chargeName: "BILL", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 40, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 4, chargeName: "SEAL", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 10, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 5, chargeName: "TELEX", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 35, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 6, chargeName: "Trucking TRÀ VINH - CÁT LÁI", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 11300000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 7, chargeName: "BẠT", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 7700000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 8, chargeName: "Vanning", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 1500000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 9, chargeName: "Đi lại cho giám định", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_DAY, unitLabel: "Ngày", quantity: 1, rateAmount: 1000000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 10, chargeName: "TEM D-G", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 200000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 11, chargeName: "Nâng/Hạ", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 4800000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 12, chargeName: "Thông Quan", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 1200000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 13, chargeName: "C/O", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 600000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 14, chargeName: "Phyto", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 0 },
            { sortOrder: 15, chargeName: "Fumi", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 16, chargeName: "Insurance", costGroup: "INSURANCE_CIF", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Lô", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 17, chargeName: "DHL waybill", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 8 },
          ],
        },
        trackingEvents: {
          create: [
            {
              eventTime: new Date("2026-12-11T08:30:00.000Z"),
              location: "Kho Trà Vinh",
              statusCode: "STUFFED",
              description: "Hoàn tất đóng hàng 2,133 thùng than vào Cont MSKU9048215, bấm seal VN883421.",
              source: "MANUAL",
            },
            {
              eventTime: new Date("2026-12-12T14:00:00.000Z"),
              location: "Cảng Cát Lái, TP.HCM",
              statusCode: "GATE_IN",
              description: "Hạ bãi cảng Cát Lái & thông quan tờ khai xuất khẩu.",
              source: "MANUAL",
            },
            {
              eventTime: new Date("2026-12-15T06:00:00.000Z"),
              location: "Ho Chi Minh (VNSGN)",
              statusCode: "DEPARTED",
              description: "Tàu Maersk khởi hành tuyến HCM → Kattupali (India).",
              source: "MANUAL",
            },
          ],
        },
      },
    });
    createdCodes.push(demo1Code);
  }

  // =========================================================================
  // DEMO 2: VA-2026-DEMO-02 — Lô 2 Container (GĐ 1 · Dự toán + Có giá bao bì)
  // Thể hiện rõ cơ chế ×2 Cont vs Cố định lô (1 Set)
  // =========================================================================
  const demo2Code = "VA-2026-DEMO-02";
  const existing2 = await prisma.shipment.findUnique({
    where: { code: demo2Code },
    select: { id: true },
  });

  if (existing2) {
    skippedCodes.push(demo2Code);
  } else {
    await prisma.shipment.create({
      data: {
        code: demo2Code,
        buyerName: "Gulf BBQ Supplies LLC (Dubai)",
        stage: ShipmentStage.PLANNING,
        commodityType: CommodityType.CHARCOAL,
        charcoalNylonWrap: true,
        containerCount: 2,
        containerType: "40HC",
        bookingNumber: "CMAU260451209",
        shippingLineId: cmaCgm.id,
        forwarderAgent: "Saigon Freight Forwarding",
        polPort: "HCM",
        podPort: "JEBEL ALI",
        loadingLocationId: locTraVinh.id,
        plannedExportDate: new Date("2027-01-18T00:00:00.000Z"),
        etd: new Date("2027-01-22T00:00:00.000Z"),
        eta: new Date("2027-02-07T00:00:00.000Z"),
        estimatedFxRate: 26190,
        estimatedFxAt: new Date("2026-12-28T00:00:00.000Z"),
        hasPackagingCost: true,
        sellingIncoterm: "FOB",
        sellingPriceUsd: 42500,
        containers: {
          create: [
            {
              seqNo: 1,
              loadItems: {
                create: [
                  {
                    skuLabel: "Than đòn Đóng (Thùng 10kg)",
                    plannedQty: 2400,
                    actualQty: 0,
                    unitNetWeightKg: 10,
                    totalNetWeightKg: 24000,
                  },
                ],
              },
            },
            {
              seqNo: 2,
              loadItems: {
                create: [
                  {
                    skuLabel: "Than cục (Bao PP 10kg)",
                    plannedQty: 2400,
                    actualQty: 0,
                    unitNetWeightKg: 10,
                    totalNetWeightKg: 24000,
                  },
                ],
              },
            },
          ],
        },
        factoryCosts: {
          create: [
            {
              supplierId: supTraVinh.id,
              productName: "Than đòn Đóng (Thùng 10kg)",
              category: "Than đòn",
              quantityKg: 24000,
              unitPrice: 18200,
              currency: CurrencyCode.VND,
              manualTax: 0,
            },
            {
              supplierId: supBenTre.id,
              productName: "Than cục (Bao PP 10kg)",
              category: "Than cục",
              quantityKg: 24000,
              unitPrice: 16500,
              currency: CurrencyCode.VND,
              manualTax: 0,
            },
          ],
        },
        packagingCosts: {
          create: [
            {
              packagingType: "Thùng carton",
              quantity: 2400,
              unitPrice: 12500,
              currency: CurrencyCode.VND,
              manualTax: 8,
            },
            {
              packagingType: "Bao PP",
              quantity: 2400,
              unitPrice: 4200,
              currency: CurrencyCode.VND,
              manualTax: 8,
            },
          ],
        },
        localCharges: {
          create: [
            { sortOrder: 1, chargeName: "O.F HCM-JEBEL ALI", costGroup: "OCEAN_FREIGHT", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 1950, currency: CurrencyCode.USD, vatPct: 0 },
            { sortOrder: 2, chargeName: "THC", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 230, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 3, chargeName: "BILL", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 40, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 4, chargeName: "SEAL", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 10, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 5, chargeName: "TELEX", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 35, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 6, chargeName: "Trucking TRÀ VINH - CÁT LÁI", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 11300000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 7, chargeName: "BẠT", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 7700000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 8, chargeName: "Vanning", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 1500000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 9, chargeName: "Đi lại cho giám định", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_DAY, unitLabel: "Ngày", quantity: 2, rateAmount: 1000000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 10, chargeName: "TEM D-G", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 200000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 11, chargeName: "Nâng/Hạ", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 4800000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 12, chargeName: "Thông Quan", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 1200000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 13, chargeName: "C/O", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 600000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 14, chargeName: "Phyto", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 500000, currency: CurrencyCode.VND, vatPct: 0 },
            { sortOrder: 15, chargeName: "Fumi", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 2, rateAmount: 1800000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 16, chargeName: "Insurance", costGroup: "INSURANCE_CIF", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Lô", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 17, chargeName: "DHL waybill", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 1250000, currency: CurrencyCode.VND, vatPct: 8 },
          ],
        },
      },
    });
    createdCodes.push(demo2Code);
  }

  // =========================================================================
  // DEMO 3: VA-2026-DEMO-03 — Đang vận chuyển (IN_TRANSIT) · Bán CIF có Bảo hiểm + Lệch tỷ giá GĐ1/GĐ2
  // =========================================================================
  const demo3Code = "VA-2026-DEMO-03";
  const existing3 = await prisma.shipment.findUnique({
    where: { code: demo3Code },
    select: { id: true },
  });

  if (existing3) {
    skippedCodes.push(demo3Code);
  } else {
    await prisma.shipment.create({
      data: {
        code: demo3Code,
        buyerName: "Riyadh Shisha & Grill Co. (Saudi Arabia)",
        stage: ShipmentStage.IN_TRANSIT,
        commodityType: CommodityType.CHARCOAL,
        charcoalNylonWrap: true,
        containerCount: 1,
        containerType: "40HC",
        bookingNumber: "HLCU260319874",
        billOfLading: "HLCU260319874",
        shippingLineId: hapag.id,
        forwarderAgent: "Mekong Cargo Services",
        polPort: "HCM",
        podPort: "DAMMAM",
        loadingLocationId: locCatLai.id,
        plannedExportDate: new Date("2026-12-18T00:00:00.000Z"),
        actualExportDate: new Date("2026-12-20T00:00:00.000Z"),
        etd: new Date("2026-12-22T00:00:00.000Z"),
        eta: new Date("2027-01-11T00:00:00.000Z"),
        estimatedFxRate: 26100,
        estimatedFxAt: new Date("2026-11-25T00:00:00.000Z"),
        actualFxRate: 26240,
        actualFxAt: new Date("2026-12-20T00:00:00.000Z"),
        hasPackagingCost: false,
        sellingIncoterm: "CIF",
        sellingPriceUsd: 26500,
        containers: {
          create: [
            {
              seqNo: 1,
              containerNumber: "HLXU5412980",
              sealNumber: "VN992104",
              loadingDate: new Date("2026-12-19T00:00:00.000Z"),
              loadItems: {
                create: [
                  {
                    skuLabel: "Than gáo dừa Shisha (Thùng 10kg)",
                    plannedQty: 2200,
                    actualQty: 2180,
                    unitNetWeightKg: 10,
                    totalNetWeightKg: 21800,
                  },
                ],
              },
            },
          ],
        },
        factoryCosts: {
          create: [
            {
              supplierId: supBenTre.id,
              productName: "Than gáo dừa Shisha (Thùng 10kg)",
              category: "Than gáo dừa",
              quantityKg: 21800,
              unitPrice: 21500,
              currency: CurrencyCode.VND,
              manualTax: 0,
            },
          ],
        },
        localCharges: {
          create: [
            { sortOrder: 1, chargeName: "O.F HCM-DAMMAM", costGroup: "OCEAN_FREIGHT", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 2450, currency: CurrencyCode.USD, vatPct: 0 },
            { sortOrder: 2, chargeName: "THC", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 230, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 3, chargeName: "BILL", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 40, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 4, chargeName: "SEAL", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 10, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 5, chargeName: "TELEX", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 35, currency: CurrencyCode.USD, vatPct: 8 },
            { sortOrder: 6, chargeName: "Trucking KHO CÁT LÁI", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 4500000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 7, chargeName: "BẠT", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 7700000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 8, chargeName: "Vanning", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 1500000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 9, chargeName: "Đi lại cho giám định", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_DAY, unitLabel: "Ngày", quantity: 1, rateAmount: 1000000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 10, chargeName: "TEM D-G", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 200000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 11, chargeName: "Nâng/Hạ", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 4800000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 12, chargeName: "Thông Quan", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 1200000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 13, chargeName: "C/O", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 600000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 14, chargeName: "Phyto", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 0 },
            { sortOrder: 15, chargeName: "Fumi", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_CONTAINER, unitLabel: "Cont", quantity: 1, rateAmount: 0, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 16, chargeName: "Insurance", costGroup: "INSURANCE_CIF", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Lô", quantity: 1, rateAmount: 2500000, currency: CurrencyCode.VND, vatPct: 8 },
            { sortOrder: 17, chargeName: "DHL waybill", costGroup: "LOCAL_FOB", chargeBasis: ChargeBasis.PER_SHIPMENT, unitLabel: "Set", quantity: 1, rateAmount: 1150000, currency: CurrencyCode.VND, vatPct: 8 },
          ],
        },
        trackingEvents: {
          create: [
            {
              eventTime: new Date("2026-12-19T09:00:00.000Z"),
              location: "Kho Cát Lái, TP.HCM",
              statusCode: "STUFFED",
              description: "Đóng xong 2,180 thùng than gáo dừa Shisha, kẹp chì VN992104.",
              source: "MANUAL",
            },
            {
              eventTime: new Date("2026-12-22T17:30:00.000Z"),
              location: "Cảng Cát Lái (VNSGN)",
              statusCode: "DEPARTED",
              description: "Container HLXU5412980 đã xếp lên tàu rời cảng TP.HCM.",
              source: "MANUAL",
            },
            {
              eventTime: new Date("2026-12-26T11:15:00.000Z"),
              location: "Port of Singapore (SGSIN)",
              statusCode: "TRANSSHIPMENT",
              description: "Trung chuyển tại cảng Singapore, chờ nối tàu đi Dammam.",
              source: "MANUAL",
            },
          ],
        },
      },
    });
    createdCodes.push(demo3Code);
  }

  return { createdCodes, skippedCodes };
}
