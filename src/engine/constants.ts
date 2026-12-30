import type { ContainerSpec, ContainerTypeId, PalletSpec, SkuInput } from "./types";

export const CONTAINER_SPECS: Record<ContainerTypeId, ContainerSpec> = {
  "20DC": {
    id: "20DC",
    name: "20' thường",
    shortName: "20' DC",
    innerL: 5898,
    innerW: 2352,
    innerH: 2393,
    doorW: 2340,
    doorH: 2280,
    maxPayloadKg: 28200,
    cornerCasting: { l: 178, w: 162, h: 162 },
  },
  "40DC": {
    id: "40DC",
    name: "40' thường",
    shortName: "40' DC",
    innerL: 12032,
    innerW: 2352,
    innerH: 2393,
    doorW: 2340,
    doorH: 2280,
    maxPayloadKg: 28800,
    cornerCasting: { l: 178, w: 162, h: 162 },
  },
  "40HC": {
    id: "40HC",
    name: "40' cao (HC)",
    shortName: "40' HC",
    innerL: 12032,
    innerW: 2352,
    innerH: 2698,
    doorW: 2340,
    doorH: 2585,
    maxPayloadKg: 28600,
    cornerCasting: { l: 178, w: 162, h: 162 },
  },
  "45HC": {
    id: "45HC",
    name: "45' cao (HC)",
    shortName: "45' HC",
    innerL: 13556,
    innerW: 2352,
    innerH: 2698,
    doorW: 2340,
    doorH: 2585,
    maxPayloadKg: 27600,
    cornerCasting: { l: 178, w: 162, h: 162 },
  },
};

export const CONTAINER_ORDER: ContainerTypeId[] = ["20DC", "40DC", "40HC", "45HC"];

export const PALLET_SPECS: PalletSpec[] = [
  {
    id: "va-plastic-d4-1137r",
    name: "Pallet Nhựa D4-1137R (1,1 × 1,1 m)",
    material: "plastic",
    lengthMm: 1100,
    widthMm: 1100,
    heightMm: 125,
    tareWeightKg: 7,
    staticLoadKg: 1800,
    dynamicLoadKg: 600,
    entryWays: 4,
    antiSlipStuds: 20,
    maxPer20Ft: 10,
    maxPer40Ft: 20,
    isVietArgoPreset: true,
    standardNote: "VietArgo · PP tái sinh · Đen · 7 kg",
    specBadges: [
      "110 × 110 × 12,5 cm (±1%)",
      "Nặng 7 kg · PP tái sinh (Đen)",
      "Tĩnh 1.800 kg · Động 600 kg",
      "4 đường nâng · 1 mặt · 20 nút chống trượt",
      "Cont 20': 10 cái · Cont 40': 20 cái",
    ],
  },
  {
    id: "va-wood-90x110",
    name: "Pallet Gỗ VietArgo (0,9 × 1,1 m)",
    material: "wood",
    lengthMm: 900,
    widthMm: 1100,
    heightMm: 150,
    tareWeightKg: 12,
    entryWays: 2,
    maxPer20Ft: 12,
    maxPer40Ft: 26,
    isVietArgoPreset: true,
    standardNote: "VietArgo · Pallet gỗ · 12 kg",
    specBadges: [
      "90 × 110 × 15 cm",
      "Nặng 12 kg · Pallet gỗ xuất khẩu",
      "Cont 20': 12 cái · Cont 40': 26 cái",
    ],
  },
  {
    id: "1211",
    name: "1,2 × 1,1 m",
    lengthMm: 1200,
    widthMm: 1100,
    standardNote: "cỡ hay dùng, không theo chuẩn ISO",
  },
  {
    id: "1210",
    name: "1,2 × 1,0 m",
    lengthMm: 1200,
    widthMm: 1000,
    standardNote: "ISO 6780 · EPAL-2",
  },
  {
    id: "1111",
    name: "1,1 × 1,1 m",
    lengthMm: 1100,
    widthMm: 1100,
    standardNote: "ISO 6780 · Nhật / Hàn",
  },
  {
    id: "1208",
    name: "1,2 × 0,8 m",
    lengthMm: 1200,
    widthMm: 800,
    standardNote: "ISO 6780 · EUR / EPAL-1",
  },
  {
    id: "4840",
    name: '48″ × 40″',
    lengthMm: 1219,
    widthMm: 1016,
    standardNote: "ISO 6780 · GMA (Mỹ)",
  },
  {
    id: "1010",
    name: "1,0 × 1,0 m",
    lengthMm: 1000,
    widthMm: 1000,
    standardNote: "thông dụng, CHƯA có chuẩn",
  },
];

export const SKU_COLORS = [
  "#2563eb", // cobalt blue
  "#ea580c", // vivid orange
  "#16a34a", // emerald green
  "#dc2626", // crimson red
  "#7c3aed", // royal purple
  "#0891b2", // deep cyan
  "#db2777", // magenta rose
  "#ca8a04", // ochre gold
  "#0d9488", // teal
  "#4f46e5", // indigo
  "#65a30d", // lime olive
  "#9333ea", // amethyst
];

export function pickDistinctSkuColor(usedColors: string[]): string {
  const usedSet = new Set(usedColors.map((c) => c.toLowerCase()));
  for (const c of SKU_COLORS) {
    if (!usedSet.has(c.toLowerCase())) {
      return c;
    }
  }
  // Fallback: deterministic well-spaced hue if > 12 SKUs
  const hue = (usedColors.length * 137.508) % 360;
  return `hsl(${Math.round(hue)}, 68%, 45%)`;
}

export const DEFAULT_SKUS: SkuInput[] = [
  {
    id: "sku-1",
    name: "Loại 1",
    color: SKU_COLORS[0],
    lengthMm: 600,
    widthMm: 400,
    heightMm: 300,
    quantity: 400,
    weightKg: 12,
    orientation: "rotatable",
    maxStack: 0,
    cargoType: "carton",
    compressionPct: 0,
    bulgeMm: 0,
  },
  {
    id: "sku-2",
    name: "Loại 2",
    color: SKU_COLORS[1],
    lengthMm: 500,
    widthMm: 400,
    heightMm: 300,
    quantity: 300,
    weightKg: 10,
    orientation: "rotatable",
    maxStack: 0,
    cargoType: "carton",
    compressionPct: 0,
    bulgeMm: 0,
  },
];

export interface CharcoalPreset {
  label: string;
  name: string;
  cargoType: "carton" | "bag";
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  weightKg: number;
  defaultQty: number;
  compressionPct: number;
  bulgeMm: number;
}

export const VIETARGO_CHARCOAL_PRESETS: CharcoalPreset[] = [
  {
    label: "Thùng 10kg",
    name: "Thùng than 10kg",
    cargoType: "carton",
    lengthMm: 500,
    widthMm: 350,
    heightMm: 280,
    weightKg: 10.6,
    defaultQty: 300,
    compressionPct: 0,
    bulgeMm: 0,
  },
  {
    label: "Thùng 15kg",
    name: "Thùng than 15kg",
    cargoType: "carton",
    lengthMm: 600,
    widthMm: 400,
    heightMm: 300,
    weightKg: 15.8,
    defaultQty: 250,
    compressionPct: 0,
    bulgeMm: 0,
  },
  {
    label: "Bao PP 5kg",
    name: "Bao PP than 5kg",
    cargoType: "bag",
    lengthMm: 450,
    widthMm: 300,
    heightMm: 160,
    weightKg: 5.1,
    defaultQty: 400,
    compressionPct: 6,
    bulgeMm: 10,
  },
  {
    label: "Bao PP 10kg",
    name: "Bao PP than 10kg",
    cargoType: "bag",
    lengthMm: 550,
    widthMm: 380,
    heightMm: 200,
    weightKg: 10.2,
    defaultQty: 350,
    compressionPct: 8,
    bulgeMm: 15,
  },
  {
    label: "Bao PP 20kg",
    name: "Bao PP than 20kg",
    cargoType: "bag",
    lengthMm: 680,
    widthMm: 450,
    heightMm: 250,
    weightKg: 20.3,
    defaultQty: 200,
    compressionPct: 10,
    bulgeMm: 20,
  },
];
