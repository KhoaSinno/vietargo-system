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
  "#3b82b6", // steel blue (Loại 1)
  "#d97a42", // warm terracotta (Loại 2)
  "#2e8b6e", // forest teal
  "#c84b4b", // brick red
  "#7c5cbf", // muted violet
  "#2f8fa8", // ocean cyan
  "#c95b84", // dusty rose
  "#4c63b6", // indigo
];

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
    orientation: "upright",
    maxStack: 0,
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
    orientation: "upright",
    maxStack: 0,
  },
];
