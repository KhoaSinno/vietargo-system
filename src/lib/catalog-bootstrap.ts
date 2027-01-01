import { CommodityType } from "@prisma/client";
import { prisma } from "./prisma";

export interface StandardPackagingPreset {
  id: string;
  productId: string;
  label: string;
  packagingType: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  netWeightKg: number;
  grossWeightKg: number;
  isDeformable: boolean;
  bulgePct: number;
}

/**
 * Standard VietArgo Bao & Thùng presets by weight (kg) so warehouse staff NEVER
 * have to type product names manually (zero typos / zero duplicate columns).
 */
export const STANDARD_BAO_THUNG_PRESETS: readonly StandardPackagingPreset[] = [
  // --- BAO (PP / Kraft) ---
  {
    id: "std-bao-5kg",
    productId: "prod-std-bao",
    label: "Bao 5kg",
    packagingType: "PP_BAG_5KG",
    lengthMm: 450,
    widthMm: 300,
    heightMm: 160,
    netWeightKg: 5,
    grossWeightKg: 5.15,
    isDeformable: true,
    bulgePct: 3,
  },
  {
    id: "std-bao-10kg",
    productId: "prod-std-bao",
    label: "Bao 10kg",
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
    id: "std-bao-15kg",
    productId: "prod-std-bao",
    label: "Bao 15kg",
    packagingType: "PP_BAG_15KG",
    lengthMm: 620,
    widthMm: 420,
    heightMm: 220,
    netWeightKg: 15,
    grossWeightKg: 15.25,
    isDeformable: true,
    bulgePct: 3,
  },
  {
    id: "std-bao-20kg",
    productId: "prod-std-bao",
    label: "Bao 20kg",
    packagingType: "PP_BAG_20KG",
    lengthMm: 680,
    widthMm: 450,
    heightMm: 250,
    netWeightKg: 20,
    grossWeightKg: 20.3,
    isDeformable: true,
    bulgePct: 3,
  },
  {
    id: "std-bao-25kg",
    productId: "prod-std-bao",
    label: "Bao 25kg",
    packagingType: "PP_BAG_25KG",
    lengthMm: 720,
    widthMm: 480,
    heightMm: 270,
    netWeightKg: 25,
    grossWeightKg: 25.35,
    isDeformable: true,
    bulgePct: 3,
  },
  // --- THÙNG (Carton) ---
  {
    id: "std-thung-5kg",
    productId: "prod-std-thung",
    label: "Thùng 5kg",
    packagingType: "CARTON_5KG",
    lengthMm: 400,
    widthMm: 300,
    heightMm: 220,
    netWeightKg: 5,
    grossWeightKg: 5.4,
    isDeformable: false,
    bulgePct: 0,
  },
  {
    id: "std-thung-10kg",
    productId: "prod-std-thung",
    label: "Thùng 10kg",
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
    id: "std-thung-15kg",
    productId: "prod-std-thung",
    label: "Thùng 15kg",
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
    id: "std-thung-20kg",
    productId: "prod-std-thung",
    label: "Thùng 20kg",
    packagingType: "CARTON_20KG",
    lengthMm: 640,
    widthMm: 420,
    heightMm: 340,
    netWeightKg: 20,
    grossWeightKg: 20.9,
    isDeformable: false,
    bulgePct: 0,
  },
];

let catalogBootstrapped = false;

/**
 * Idempotently seeds standard Bao & Thùng (by kg) variants in PostgreSQL on
 * first catalog read so production Dokploy instances always have clean presets.
 */
export async function ensureStandardProductCatalog(): Promise<void> {
  if (catalogBootstrapped) return;
  try {
    await prisma.productCategory.upsert({
      where: { id: "cat-charcoal" },
      update: {},
      create: {
        id: "cat-charcoal",
        name: "Than xuất khẩu",
        commodityType: CommodityType.CHARCOAL,
      },
    });

    await prisma.product.upsert({
      where: { id: "prod-std-bao" },
      update: {},
      create: {
        id: "prod-std-bao",
        categoryId: "cat-charcoal",
        name: "Quy cách Bao (chuẩn)",
      },
    });

    await prisma.product.upsert({
      where: { id: "prod-std-thung" },
      update: {},
      create: {
        id: "prod-std-thung",
        categoryId: "cat-charcoal",
        name: "Quy cách Thùng (chuẩn)",
      },
    });

    for (const p of STANDARD_BAO_THUNG_PRESETS) {
      await prisma.productVariant.upsert({
        where: { id: p.id },
        update: {},
        create: {
          id: p.id,
          productId: p.productId,
          name: p.label,
          packagingType: p.packagingType,
          lengthMm: p.lengthMm,
          widthMm: p.widthMm,
          heightMm: p.heightMm,
          netWeightKg: p.netWeightKg,
          grossWeightKg: p.grossWeightKg,
          isDeformable: p.isDeformable,
          bulgePct: p.bulgePct,
        },
      });
    }
    catalogBootstrapped = true;
  } catch (err) {
    console.error("[ensureStandardProductCatalog]", err instanceof Error ? err.message : "error");
  }
}
