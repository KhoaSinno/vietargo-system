export type Unit = "mm" | "cm";

export type OrientationMode = "upright" | "rotatable" | "fixed";

export type SplitStrategy = "fill" | "first-full-mix" | "all-balanced";

export type ContainerTypeId = "20DC" | "40DC" | "40HC" | "45HC";

export interface ContainerSpec {
  id: ContainerTypeId;
  name: string;
  shortName: string;
  innerL: number; // mm
  innerW: number; // mm
  innerH: number; // mm
  doorW: number; // mm
  doorH: number; // mm
  maxPayloadKg: number;
  cornerCasting: {
    l: number;
    w: number;
    h: number;
  };
}

export interface SkuInput {
  id: string;
  name: string;
  color: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  quantity: number;
  weightKg: number;
  orientation: OrientationMode;
  maxStack: number; // 0 = unlimited
  firstContainerQty?: number; // used when splitStrategy === 'first-full-mix'
  // Extensible fields for future Vietargo coal bag support
  cargoType?: "carton" | "bag";
  compressionPct?: number;
  bulgeMm?: number;
}

export interface ContainerPlanInput {
  unit: Unit;
  items: SkuInput[];
  mode: "auto" | "manual";
  allowedTypes: ContainerTypeId[];
  manualCounts: Record<ContainerTypeId, number>;
  splitStrategy: SplitStrategy;
  gapMm: number;
  gapVMm: number;
  doorClearanceMm: number;
  globalMaxStack: number;
  safeFillPct: number;
  checkPayload: boolean;
  avoidCornerCastings: boolean;
  respectDoorFrame: boolean;
}

export interface PlacedBox {
  index: number;
  loadOrder: number; // 1-based loading sequence (back wall -> door, bottom -> top)
  skuId: string;
  skuName: string;
  color: string;
  x: number; // along container length (0 = back wall)
  y: number; // along container height (0 = floor)
  z: number; // along container width (0 = left wall)
  dx: number;
  dy: number;
  dz: number;
  weightKg: number;
  orientationLabel: string;
  blockId: number;
}

export interface PlacedBlock {
  blockId: number;
  skuId: string;
  skuName: string;
  color: string;
  orientationLabel: string;
  dx: number;
  dy: number;
  dz: number;
  x: number;
  y: number;
  z: number;
  nx: number; // along length
  ny: number; // boxes per column
  nz: number; // along width
  columns: number; // nx * nz
  totalBoxes: number; // nx * ny * nz
  distFromBackWallMm: number;
}

export interface VoidInfo {
  axis: "w" | "l";
  gapMm: number;
  atHeightMm: number;
  occupiedMm: number;
}

export interface PackedContainer {
  index: number; // 1-based
  spec: ContainerSpec;
  boxes: PlacedBox[];
  blocks: PlacedBlock[];
  totalBoxes: number;
  totalWeightKg: number;
  cargoVolumeM3: number;
  containerVolumeM3: number;
  fillPct: number;
  emptyVolumeM3: number;
  cogPct: {
    x: number; // % of innerL (50% = center)
    y: number; // % of innerH
    z: number; // % of innerW (50% = center)
  };
  doorGapMm: number;
  maxUsedL: number;
  maxUsedW: number;
  maxUsedH: number;
  skuSummary: {
    skuId: string;
    skuName: string;
    color: string;
    count: number;
    dimsLabel: string;
  }[];
  voids: VoidInfo[];
}

export interface CtuWarning {
  severity: "error" | "warning" | "info";
  code: string;
  title: string;
  detail: string;
  containerIndex?: number;
}

export interface ExtraFitItem {
  skuId: string;
  skuName: string;
  color: string;
  extraBoxes: number;
  extraVolumeM3: number;
}

export interface SingleTypeComparison {
  typeId: ContainerTypeId;
  label: string;
  count: number;
  fillPct: number;
  fitsAll: boolean;
  unplacedCount: number;
}

export interface ContainerPlanResult {
  containers: PackedContainer[];
  unplaced: {
    skuId: string;
    skuName: string;
    remaining: number;
    reason?: string;
  }[];
  allPlaced: boolean;
  totalRequestedBoxes: number;
  totalPlacedBoxes: number;
  totalWeightKg: number;
  totalCargoVolumeM3: number;
  totalContainerVolumeM3: number;
  overallFillPct: number;
  totalEmptyVolumeM3: number;
  warnings: CtuWarning[];
  safeChecks: string[];
  extraFitInLastContainer: ExtraFitItem[];
  singleTypeComparisons: SingleTypeComparison[];
  computeMs: number;
}

export interface PalletSpec {
  id: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  standardNote: string;
}
