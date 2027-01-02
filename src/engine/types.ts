export type Unit = "mm" | "cm";

export type OrientationMode = "upright" | "rotatable" | "fixed";

export type SplitStrategy = "fill" | "first-full-mix" | "all-balanced";

export type ContainerTypeId = "20DC" | "40DC" | "40HC" | "45HC";

export type CargoMode = "charcoal" | "standard";

export type ShipmentLoadMode = "fcl" | "lcl";

export type PalletMaterial = "plastic" | "wood";

export type CargoType = "carton" | "bag";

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
  firstContainerQty?: number;
  // Charcoal export fields
  cargoType?: CargoType; // default 'carton'
  compressionPct?: number; // vertical settling % for soft bags (e.g. 5%)
  bulgeMm?: number; // lateral bulge mm for soft bags (e.g. 15 mm)
}

export interface ContainerPlanInput {
  unit: Unit;
  items: SkuInput[];
  mode: "auto" | "manual";
  allowedTypes: ContainerTypeId[];
  manualCounts: Record<ContainerTypeId, number>;
  splitStrategy: SplitStrategy;
  // Charcoal nylon wrap deduction (default 5% ceiling when cargoMode === 'charcoal')
  cargoMode?: CargoMode;
  nylonDeductPct?: number;
  nylonDeductLMm?: number;
  nylonDeductWMm?: number;
  nylonDeductHMm?: number;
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
  loadOrder: number;
  skuId: string;
  skuName: string;
  color: string;
  cargoType: CargoType;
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
  cargoType: CargoType;
  orientationLabel: string;
  dx: number;
  dy: number;
  dz: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  columns: number;
  totalBoxes: number;
  distFromBackWallMm: number;
}

export interface VoidInfo {
  axis: "w" | "l";
  gapMm: number;
  atHeightMm: number;
  occupiedMm: number;
}

export interface PackedContainer {
  index: number;
  spec: ContainerSpec;
  cargoMode: CargoMode;
  nylonDeductHMm: number;
  boxes: PlacedBox[];
  blocks: PlacedBlock[];
  totalBoxes: number;
  totalWeightKg: number;
  cargoVolumeM3: number;
  containerVolumeM3: number;
  fillPct: number;
  emptyVolumeM3: number;
  cogPct: {
    x: number;
    y: number;
    z: number;
  };
  doorGapMm: number;
  maxUsedL: number;
  maxUsedW: number;
  maxUsedH: number;
  skuSummary: {
    skuId: string;
    skuName: string;
    color: string;
    cargoType: CargoType;
    count: number;
    dimsLabel: string;
  }[];
  voids: VoidInfo[];
}

export interface SkuPlacementBreakdown {
  skuId: string;
  skuName: string;
  color: string;
  cargoType: CargoType;
  dimsLabel: string;
  requestedQty: number;
  packedQty: number;
  unplacedQty: number;
  unplacedReason?: string;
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
  skuBreakdown: SkuPlacementBreakdown[];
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
  solverMeta?: {
    strategiesTried: number;
    winningStrategy: string;
  };
}

export interface PalletSpec {
  id: string;
  name: string;
  material?: PalletMaterial;
  lengthMm: number;
  widthMm: number;
  heightMm?: number;
  tareWeightKg?: number;
  staticLoadKg?: number;
  dynamicLoadKg?: number;
  entryWays?: 2 | 4;
  antiSlipStuds?: number;
  maxPer20Ft?: number;
  maxPer40Ft?: number;
  standardNote: string;
  specBadges?: string[];
  isVietArgoPreset?: boolean;
}
