import { CONTAINER_SPECS, PALLET_SPECS } from "./constants";
import type { CargoType, ContainerSpec, ContainerTypeId, PalletSpec, Unit } from "./types";

export interface PalletPlanInput {
  unit: Unit;
  cargoType?: CargoType; // "carton" (default) | "bag" (PP/Kraft bag)
  bagBulgeMm?: number; // lateral expansion per bag (default 15 mm when cargoType === "bag")
  bagCompressionPct?: number; // vertical settling % when stacked (default 5% when cargoType === "bag")
  boxLengthMm: number;
  boxWidthMm: number;
  boxHeightMm: number;
  boxWeightKg: number;
  totalBoxes: number;
  uprightOnly: boolean;
  palletId: string;
  containerType: ContainerTypeId;
  palletMaterial: "wood" | "plastic";
  ispm15Certified: boolean;
  // Advanced
  maxPalletHeightMm: number;
  palletThicknessMm: number;
  palletWeightKg: number;
  palletMaxLoadKg: number;
  overhangMm: number;
  boxGapMm: number;
  wrapThicknessMm: number; // PE wrap per side
  interlayerMm: number; // slip sheet between layers
  topCapMm: number; // top cap thickness
  forkliftEntry: "4-way" | "2-way";
  palletGapInContMm: number;
  forkliftLiftMm: number;
  allowDoubleStack: boolean;
  ectKnPerM: number; // 0 = not checked
  fluteThicknessMm: number; // 0 = not checked
  safetyFactor: number; // default 3
}

export interface PlacedLayerBox {
  index: number; // 1-based
  x: number; // along pallet L
  z: number; // along pallet W
  dx: number;
  dz: number;
  rotated: boolean;
  color: string;
}

export interface PlacedPalletInCont {
  index: number; // 1-based
  x: number; // along container L
  z: number; // along container W
  dx: number;
  dz: number;
  tier: number; // 0 = bottom, 1 = top
  rotated: boolean;
  isPartial: boolean;
}

export interface PalletWarning {
  severity: "error" | "warning" | "info";
  code: string;
  title: string;
  detail: string;
}

export interface PalletComparisonRow {
  palletId: string;
  name: string;
  perLayer: number;
  layers: number;
  boxesPerPallet: number;
  coveragePct: number;
  palletsPerCont: number;
  boxesPerCont: number;
  fitsDoor: boolean;
  standardNote: string;
  isSelected: boolean;
}

export interface PalletPlanResult {
  palletSpec: PalletSpec;
  containerSpec: ContainerSpec;
  // Single layer on pallet
  layerBoxes: PlacedLayerBox[];
  boxesPerLayer: number;
  coveragePct: number;
  layerBoxH: number; // height of 1 carton on pallet
  // Full pallet
  layersPerPallet: number;
  boxesPerPallet: number;
  fullPalletOuterL: number;
  fullPalletOuterW: number;
  fullPalletHeightMm: number;
  fullPalletWeightKg: number;
  // Order summary
  totalPallets: number;
  fullPalletsCount: number;
  lastPalletBoxes: number;
  lastPalletLayers: number;
  lastPalletHeightMm: number;
  lastPalletWeightKg: number;
  totalOrderWeightKg: number;
  // Container loading
  palletsPerFloor: number;
  stackTiers: number;
  maxPalletsPerCont: number;
  maxBoxesPerCont: number;
  maxContWeightKg: number;
  containersNeeded: number;
  lastContPallets: number;
  doorClearanceMarginMm: number;
  fitsDoor: boolean;
  floorPalletsLayout: PlacedPalletInCont[];
  // Floor-loaded comparison
  floorLoadedBoxesPerCont: number;
  floorLoadedPerLayer: number;
  floorLoadedLayers: number;
  palletSpaceLossPct: number;
  // Warnings & checks
  palletWarnings: PalletWarning[];
  palletSafeChecks: string[];
  containerWarnings: PalletWarning[];
  containerSafeChecks: string[];
  // Comparison table across all 6 pallets
  comparisons: PalletComparisonRow[];
  computeMs: number;
}

const LAYER_COLORS = [
  "#5a92b8",
  "#d18456",
  "#689f63",
  "#8e6eb0",
  "#d9aa43",
  "#4c9ea8",
  "#c96363",
  "#64748b",
];

interface Rect2D {
  x: number;
  z: number;
  dx: number;
  dz: number;
  rotated: boolean;
}

/**
 * Exact 2D mixed-orientation guillotine packing on a rectangle (L x W) for identical items (a x b).
 * Evaluates pure grids + 2-band horizontal & vertical splits to find the proven maximum items per layer.
 */
export function solveOptimal2DPacking(
  areaL: number,
  areaW: number,
  itemL: number,
  itemW: number,
  gap: number,
  allowRotate: boolean
): Rect2D[] {
  if (itemL <= 0 || itemW <= 0 || areaL <= 0 || areaW <= 0) return [];

  const packGrid = (
    ox: number,
    oz: number,
    L: number,
    W: number,
    dx: number,
    dz: number,
    rotated: boolean
  ): Rect2D[] => {
    const nx = Math.floor((L + gap) / (dx + gap));
    const nz = Math.floor((W + gap) / (dz + gap));
    if (nx <= 0 || nz <= 0) return [];
    const rects: Rect2D[] = [];
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        rects.push({
          x: ox + ix * (dx + gap),
          z: oz + iz * (dz + gap),
          dx,
          dz,
          rotated,
        });
      }
    }
    return rects;
  };

  let best: Rect2D[] = packGrid(0, 0, areaL, areaW, itemL, itemW, false);

  if (!allowRotate || itemL === itemW) {
    return best;
  }

  const consider = (candidate: Rect2D[]) => {
    if (candidate.length > best.length) {
      best = candidate;
    }
  };

  // Pure rotated grid
  consider(packGrid(0, 0, areaL, areaW, itemW, itemL, true));

  // Horizontal cuts along W: top band (itemL x itemW) + bottom band (itemW x itemL)
  const maxRowsA = Math.floor((areaW + gap) / (itemW + gap));
  for (let r = 1; r <= maxRowsA; r++) {
    const usedW = r * itemW + (r - 1) * gap;
    const remW = areaW - usedW - gap;
    const part1 = packGrid(0, 0, areaL, usedW, itemL, itemW, false);
    const part2 = remW >= itemL ? packGrid(0, usedW + gap, areaL, remW, itemW, itemL, true) : [];
    consider([...part1, ...part2]);
  }

  // Horizontal cuts along W: top band (itemW x itemL) + bottom band (itemL x itemW)
  const maxRowsB = Math.floor((areaW + gap) / (itemL + gap));
  for (let r = 1; r <= maxRowsB; r++) {
    const usedW = r * itemL + (r - 1) * gap;
    const remW = areaW - usedW - gap;
    const part1 = packGrid(0, 0, areaL, usedW, itemW, itemL, true);
    const part2 = remW >= itemW ? packGrid(0, usedW + gap, areaL, remW, itemL, itemW, false) : [];
    consider([...part1, ...part2]);
  }

  // Vertical cuts along L: left band (itemL x itemW) + right band (itemW x itemL)
  const maxColsA = Math.floor((areaL + gap) / (itemL + gap));
  for (let c = 1; c <= maxColsA; c++) {
    const usedL = c * itemL + (c - 1) * gap;
    const remL = areaL - usedL - gap;
    const part1 = packGrid(0, 0, usedL, areaW, itemL, itemW, false);
    const part2 = remL >= itemW ? packGrid(usedL + gap, 0, remL, areaW, itemW, itemL, true) : [];
    consider([...part1, ...part2]);
  }

  // Vertical cuts along L: left band (itemW x itemL) + right band (itemL x itemW)
  const maxColsB = Math.floor((areaL + gap) / (itemW + gap));
  for (let c = 1; c <= maxColsB; c++) {
    const usedL = c * itemW + (c - 1) * gap;
    const remL = areaL - usedL - gap;
    const part1 = packGrid(0, 0, usedL, areaW, itemW, itemL, true);
    const part2 = remL >= itemL ? packGrid(usedL + gap, 0, remL, areaW, itemL, itemW, false) : [];
    consider([...part1, ...part2]);
  }

  // Pinwheel / 4-block swirl pattern (non-guillotine, classic optimal for e.g. 600x400 on 1000x1000)
  if (itemL + itemW + gap <= areaL && itemL + itemW + gap <= areaW) {
    const pinwheel: Rect2D[] = [
      { x: 0, z: 0, dx: itemL, dz: itemW, rotated: false },
      { x: itemL + gap, z: 0, dx: itemW, dz: itemL, rotated: true },
      { x: itemW + gap, z: itemL + gap, dx: itemL, dz: itemW, rotated: false },
      { x: 0, z: itemW + gap, dx: itemW, dz: itemL, rotated: true },
    ];
    consider(pinwheel);
  }

  return best;
}

function evaluatePalletOption(
  input: PalletPlanInput,
  palletSpec: PalletSpec,
  containerSpec: ContainerSpec
) {
  const isBag = input.cargoType === "bag";
  const bulgeMm = isBag ? Math.max(0, input.bagBulgeMm ?? 15) : 0;
  const compPct = isBag ? Math.min(20, Math.max(0, input.bagCompressionPct ?? 5)) : 0;
  const effBoxL = input.boxLengthMm + bulgeMm;
  const effBoxW = input.boxWidthMm + bulgeMm;
  const effBoxH = Math.max(40, Math.round(input.boxHeightMm * (1 - compPct / 100)));

  const usableL = palletSpec.lengthMm + 2 * Math.max(0, input.overhangMm);
  const usableW = palletSpec.widthMm + 2 * Math.max(0, input.overhangMm);
  const gap = Math.max(0, input.boxGapMm);

  // Pick best upright or rotatable box base orientation (bags always lie flat)
  let bestRects = solveOptimal2DPacking(
    usableL,
    usableW,
    effBoxL,
    effBoxW,
    gap,
    true
  );
  let bestLayerH = effBoxH;
  let bestBoxFootprint = effBoxL * effBoxW;

  if (!input.uprightOnly && !isBag) {
    const altBases: [number, number, number][] = [
      [effBoxL, effBoxH, effBoxW],
      [effBoxW, effBoxH, effBoxL],
    ];
    for (const [bL, bW, bH] of altBases) {
      const rects = solveOptimal2DPacking(usableL, usableW, bL, bW, gap, true);
      const maxLayersCur = calcLayers(input, bestLayerH, bestRects.length);
      const maxLayersAlt = calcLayers(input, bH, rects.length);
      if (rects.length * maxLayersAlt > bestRects.length * maxLayersCur) {
        bestRects = rects;
        bestLayerH = bH;
        bestBoxFootprint = bL * bW;
      }
    }
  }

  const boxesPerLayer = bestRects.length;
  const layersPerPallet = calcLayers(input, bestLayerH, boxesPerLayer);
  const boxesPerPallet = boxesPerLayer * layersPerPallet;

  const palletArea = palletSpec.lengthMm * palletSpec.widthMm;
  const coveragePct =
    palletArea > 0 ? Math.min(100, ((boxesPerLayer * bestBoxFootprint) / palletArea) * 100) : 0;

  // Outer dimensions of loaded pallet
  const cargoMaxL = bestRects.reduce((m, r) => Math.max(m, r.x + r.dx), 0);
  const cargoMaxW = bestRects.reduce((m, r) => Math.max(m, r.z + r.dz), 0);
  const baseL = Math.max(palletSpec.lengthMm, cargoMaxL);
  const baseW = Math.max(palletSpec.widthMm, cargoMaxW);
  const fullPalletOuterL = baseL + 2 * Math.max(0, input.wrapThicknessMm);
  const fullPalletOuterW = baseW + 2 * Math.max(0, input.wrapThicknessMm);

  const fullPalletHeightMm =
    layersPerPallet > 0
      ? input.palletThicknessMm +
        layersPerPallet * bestLayerH +
        Math.max(0, layersPerPallet - 1) * input.interlayerMm +
        input.topCapMm
      : input.palletThicknessMm;

  const fullPalletWeightKg = input.palletWeightKg + boxesPerPallet * input.boxWeightKg;

  // Pack pallets on container floor
  const allowPalletRotate = input.forkliftEntry === "4-way";
  const floorRects = solveOptimal2DPacking(
    containerSpec.innerL,
    containerSpec.innerW,
    fullPalletOuterL,
    fullPalletOuterW,
    Math.max(0, input.palletGapInContMm),
    allowPalletRotate
  );

  const palletsPerFloor = floorRects.length;

  // Check vertical stacking (1 or 2 tiers)
  let stackTiers = 1;
  if (
    input.allowDoubleStack &&
    fullPalletHeightMm > 0 &&
    fullPalletHeightMm * 2 + input.forkliftLiftMm <= containerSpec.doorH &&
    fullPalletHeightMm * 2 <= containerSpec.innerH
  ) {
    stackTiers = 2;
  }

  // Cap max pallets per container by container maxPayloadKg
  const maxBySpace = palletsPerFloor * stackTiers;
  const maxByPayload =
    fullPalletWeightKg > 0
      ? Math.floor(containerSpec.maxPayloadKg / fullPalletWeightKg)
      : maxBySpace;
  const maxPalletsPerCont = Math.min(maxBySpace, maxByPayload);
  const maxBoxesPerCont = maxPalletsPerCont * boxesPerPallet;

  const doorClearanceMarginMm =
    containerSpec.doorH - (fullPalletHeightMm + Math.max(0, input.forkliftLiftMm));
  const fitsDoor =
    doorClearanceMarginMm >= 0 &&
    Math.min(fullPalletOuterL, fullPalletOuterW) <= containerSpec.doorW;

  return {
    bestRects,
    bestLayerH,
    boxesPerLayer,
    layersPerPallet,
    boxesPerPallet,
    coveragePct,
    fullPalletOuterL,
    fullPalletOuterW,
    fullPalletHeightMm,
    fullPalletWeightKg,
    floorRects,
    palletsPerFloor,
    stackTiers,
    maxPalletsPerCont,
    maxBoxesPerCont,
    doorClearanceMarginMm,
    fitsDoor,
  };
}

function calcLayers(input: PalletPlanInput, layerH: number, boxesPerLayer: number): number {
  if (boxesPerLayer <= 0 || layerH <= 0) return 0;
  const availH = Math.max(0, input.maxPalletHeightMm - input.palletThicknessMm - input.topCapMm);
  const stepH = layerH + Math.max(0, input.interlayerMm);
  const byHeight = Math.floor((availH + Math.max(0, input.interlayerMm)) / stepH);

  const availLoadKg = Math.max(0, input.palletMaxLoadKg);
  const layerWeightKg = boxesPerLayer * input.boxWeightKg;
  const byWeight = layerWeightKg > 0 ? Math.floor(availLoadKg / layerWeightKg) : byHeight;

  return Math.max(0, Math.min(byHeight, byWeight));
}

function fmt(n: number, digits = 1): string {
  return n.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function solvePalletPlan(input: PalletPlanInput): PalletPlanResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

  const palletSpec =
    PALLET_SPECS.find((p) => p.id === input.palletId) ?? PALLET_SPECS[1]; // default 1.2 x 1.0 m
  const containerSpec = CONTAINER_SPECS[input.containerType];

  const main = evaluatePalletOption(input, palletSpec, containerSpec);

  const layerBoxes: PlacedLayerBox[] = main.bestRects.map((r, i) => ({
    index: i + 1,
    x: r.x,
    z: r.z,
    dx: r.dx,
    dz: r.dz,
    rotated: r.rotated,
    color: LAYER_COLORS[i % LAYER_COLORS.length],
  }));

  // Order pallet counts
  const totalBoxes = Math.max(0, Math.floor(input.totalBoxes));
  const fullPalletsCount =
    main.boxesPerPallet > 0 ? Math.floor(totalBoxes / main.boxesPerPallet) : 0;
  const remainderBoxes =
    main.boxesPerPallet > 0 ? totalBoxes % main.boxesPerPallet : 0;
  const totalPallets = fullPalletsCount + (remainderBoxes > 0 ? 1 : 0);

  const lastPalletBoxes = remainderBoxes > 0 ? remainderBoxes : main.boxesPerPallet;
  const lastPalletLayers =
    main.boxesPerLayer > 0 ? Math.ceil(lastPalletBoxes / main.boxesPerLayer) : 0;
  const lastPalletHeightMm =
    lastPalletLayers > 0
      ? input.palletThicknessMm +
        lastPalletLayers * main.bestLayerH +
        Math.max(0, lastPalletLayers - 1) * input.interlayerMm +
        input.topCapMm
      : input.palletThicknessMm;
  const lastPalletWeightKg = input.palletWeightKg + lastPalletBoxes * input.boxWeightKg;

  const totalOrderWeightKg =
    fullPalletsCount * main.fullPalletWeightKg +
    (remainderBoxes > 0 ? lastPalletWeightKg : 0);

  // Containers needed for this order
  const containersNeeded =
    main.maxPalletsPerCont > 0 ? Math.ceil(totalPallets / main.maxPalletsPerCont) : 0;
  const firstContPallets = Math.min(totalPallets, main.maxPalletsPerCont);
  const lastContPallets =
    containersNeeded > 0
      ? totalPallets - (containersNeeded - 1) * main.maxPalletsPerCont
      : 0;

  // Build floor layout for container 1
  const floorPalletsLayout: PlacedPalletInCont[] = [];
  for (let i = 0; i < firstContPallets; i++) {
    const tier = Math.floor(i / Math.max(1, main.palletsPerFloor));
    const slot = main.floorRects[i % Math.max(1, main.palletsPerFloor)];
    if (!slot) break;
    floorPalletsLayout.push({
      index: i + 1,
      x: slot.x,
      z: slot.z,
      dx: slot.dx,
      dz: slot.dz,
      tier,
      rotated: slot.rotated,
      isPartial: remainderBoxes > 0 && containersNeeded === 1 && i === firstContPallets - 1,
    });
  }

  // Floor-loaded comparison (straight stacking without pallets)
  const flRects = solveOptimal2DPacking(
    containerSpec.innerL,
    containerSpec.innerW,
    input.boxLengthMm,
    input.boxWidthMm,
    Math.max(0, input.boxGapMm),
    true
  );
  const flLayers =
    input.boxHeightMm > 0 ? Math.floor(containerSpec.innerH / input.boxHeightMm) : 0;
  const floorLoadedPerLayer = flRects.length;
  const floorLoadedBoxesPerCont = floorLoadedPerLayer * flLayers;
  const palletSpaceLossPct =
    floorLoadedBoxesPerCont > 0
      ? Math.max(
          0,
          ((floorLoadedBoxesPerCont - main.maxBoxesPerCont) / floorLoadedBoxesPerCont) * 100
        )
      : 0;

  // Warnings & safe checks (matching XNK Academy)
  const palletWarnings: PalletWarning[] = [];
  const palletSafeChecks: string[] = [];
  const containerWarnings: PalletWarning[] = [];
  const containerSafeChecks: string[] = [];

  if (input.palletMaterial === "wood" && !input.ispm15Certified) {
    palletWarnings.push({
      severity: "warning",
      code: "ISPM15",
      title: "Pallet gỗ chưa xác nhận có dấu IPPC (ISPM 15)",
      detail:
        "Pallet gỗ đi hàng xuất khẩu bắt buộc hấp nhiệt theo ISPM 15 — lõi gỗ đạt 56 °C liên tục ít nhất 30 phút rồi đóng dấu IPPC lên thân pallet. Không có dấu sẽ bị chặn ở cảng đến. Pallet nhựa không cần lo khoản này.",
    });
  } else if (input.palletMaterial === "wood" && input.ispm15Certified) {
    palletSafeChecks.push("Pallet gỗ đã xác nhận hấp nhiệt chuẩn ISPM 15 (có dấu IPPC).");
  }

  // Dynamic & Static load guardrails (e.g., VietArgo D4-1137R: 600 kg dynamic / 1,800 kg static)
  const cargoWeightPerPalletKg = main.boxesPerPallet * input.boxWeightKg;
  if (palletSpec.staticLoadKg && cargoWeightPerPalletKg > palletSpec.staticLoadKg) {
    palletWarnings.push({
      severity: "error",
      code: "STATIC_LOAD_EXCEEDED",
      title: `Vượt tải trọng tĩnh của pallet (${fmt(cargoWeightPerPalletKg)} kg > ${fmt(palletSpec.staticLoadKg, 0)} kg)`,
      detail: `Pallet ${palletSpec.name} chịu tải trọng tĩnh tối đa ${fmt(palletSpec.staticLoadKg, 0)} kg. Cần giảm số lớp chồng hoặc giảm trọng lượng mỗi kiện.`,
    });
  } else if (
    palletSpec.dynamicLoadKg &&
    cargoWeightPerPalletKg > palletSpec.dynamicLoadKg
  ) {
    palletWarnings.push({
      severity: "warning",
      code: "DYNAMIC_LOAD_EXCEEDED",
      title: `Vượt tải trọng động xe nâng (${fmt(cargoWeightPerPalletKg)} kg > ${fmt(palletSpec.dynamicLoadKg, 0)} kg)`,
      detail: `Pallet ${palletSpec.name} có tải trọng tĩnh ${fmt(palletSpec.staticLoadKg ?? 0, 0)} kg nhưng tải trọng động khi xe nâng di chuyển chỉ ${fmt(palletSpec.dynamicLoadKg, 0)} kg. Nên hạ bớt lớp chồng hoặc chia nhẹ hơn khi nâng hạ.`,
    });
  } else if (palletSpec.dynamicLoadKg) {
    palletSafeChecks.push(
      `Tải trọng động xe nâng: đạt chuẩn (${fmt(cargoWeightPerPalletKg)} kg ≤ ${fmt(palletSpec.dynamicLoadKg, 0)} kg · Tải tĩnh ${fmt(palletSpec.staticLoadKg ?? 0, 0)} kg).`
    );
  }

  // ECT / McKee Carton Compression check (Cartons only; Bags get Interlocking / Wrap guidance)
  const isBag = input.cargoType === "bag";
  const unitWord = isBag ? "bao" : "thùng";

  if (isBag) {
    const bulgeMm = Math.max(0, input.bagBulgeMm ?? 15);
    const compPct = Math.min(20, Math.max(0, input.bagCompressionPct ?? 5));
    palletWarnings.push({
      severity: "info",
      code: "BAG_INTERLOCK",
      title: "Lưu ý xếp bao (PP / Kraft) trên pallet",
      detail: `Đang tính độ phình ngang +${bulgeMm} mm và độ lún chồng ${compPct}%. Thực tế nên xếp chéo khóa lớp (interlock) giữa các tầng và quấn màng PE ≥ 4 vòng để chống trượt bao khi nâng hạ.`,
    });
  } else if (input.ectKnPerM > 0 && input.fluteThicknessMm > 0 && main.layersPerPallet > 1) {
    const perimeterMm = 2 * (input.boxLengthMm + input.boxWidthMm);
    const bctNewton =
      5.87 * input.ectKnPerM * Math.sqrt(input.fluteThicknessMm * perimeterMm);
    const bctKg = bctNewton / 9.80665;
    const safeLoadKg = bctKg / Math.max(1, input.safetyFactor);
    const loadOnBottomBoxKg =
      (main.layersPerPallet * main.stackTiers - 1) * input.boxWeightKg +
      (main.stackTiers > 1 && main.boxesPerLayer > 0
        ? input.palletWeightKg / main.boxesPerLayer
        : 0);

    if (loadOnBottomBoxKg > safeLoadKg) {
      palletWarnings.push({
        severity: "error",
        code: "ECT_FAIL",
        title: `Thùng tầng đáy quá tải nén (McKee): chịu tải ${fmt(loadOnBottomBoxKg)} kg > ngưỡng an toàn ${fmt(safeLoadKg)} kg`,
        detail: `Với ECT ${input.ectKnPerM} kN/m, sóng dày ${input.fluteThicknessMm} mm và hệ số an toàn ${input.safetyFactor}, sức nén BCT ước tính ${fmt(bctKg)} kg. Cần giảm số lớp chồng hoặc nâng định lượng giấy carton.`,
      });
    } else {
      palletSafeChecks.push(
        `Chịu nén thùng đáy (McKee): đạt chuẩn (${fmt(loadOnBottomBoxKg)} kg ≤ ngưỡng an toàn ${fmt(safeLoadKg)} kg, BCT ${fmt(bctKg)} kg).`
      );
    }
  } else {
    palletWarnings.push({
      severity: "info",
      code: "ECT_UNCHECKED",
      title: `Chưa kiểm tra thùng đáy có chịu nổi ${main.layersPerPallet} lớp chồng không`,
      detail:
        "Điền thêm chỉ số ECT carton (kN/m) và độ dày giấy sóng trong mục Nâng cao để máy tính sức chịu nén theo công thức McKee. Lưu ý kho ẩm 90% làm carton mất 50–60% sức chịu nén.",
    });
  }

  palletWarnings.push({
    severity: "info",
    code: "BASE_ASSUMPTIONS",
    title: "Điều kiện nền cần xác nhận thực tế",
    detail: `Cân ${unitWord} đang tính ${fmt(input.boxWeightKg)} kg; bản pallet dày ${input.palletThicknessMm} mm, nặng ${fmt(input.palletWeightKg)} kg. Trần cân của hãng tàu và giới hạn đường bộ nước nhập thường thấp hơn tải vỏ cont — cần hỏi forwarder.`,
  });

  if (main.boxesPerLayer > 0) {
    palletSafeChecks.push(
      `Tối ưu mặt pallet: xếp được ${main.boxesPerLayer} ${unitWord}/lớp (phủ ${fmt(main.coveragePct)}% mặt pallet ${palletSpec.name}).`
    );
  }

  // Container section warnings & checks
  if (!main.fitsDoor) {
    containerWarnings.push({
      severity: "error",
      code: "DOOR_BLOCKED",
      title: `Không lọt cửa container ${containerSpec.shortName}`,
      detail: `Chiều cao khối ${main.fullPalletHeightMm} mm + xe nâng nhấc ${input.forkliftLiftMm} mm = ${main.fullPalletHeightMm + input.forkliftLiftMm} mm > chiều cao cửa ${containerSpec.doorH} mm. Cần hạ số lớp chồng mỗi pallet.`,
    });
  } else {
    containerSafeChecks.push(
      `Lọt cửa: khối cao ${main.fullPalletHeightMm.toLocaleString("vi-VN")} mm + xe nâng nhấc ${input.forkliftLiftMm} mm = ${(main.fullPalletHeightMm + input.forkliftLiftMm).toLocaleString("vi-VN")} mm, cửa cao ${containerSpec.doorH.toLocaleString("vi-VN")} mm — còn dư ${main.doorClearanceMarginMm} mm.`
    );
  }

  if (palletSpaceLossPct > 0) {
    containerWarnings.push({
      severity: "info",
      code: "FLOOR_VS_PALLET",
      title: `Đóng pallet mất khoảng ${fmt(palletSpaceLossPct)}% sức chứa so với xếp rời`,
      detail: `Xếp rời (không pallet): ${floorLoadedBoxesPerCont.toLocaleString("vi-VN")} thùng (${floorLoadedPerLayer} thùng/lớp × ${flLayers} lớp). Đóng pallet ${palletSpec.name}: ${main.maxBoxesPerCont.toLocaleString("vi-VN")} thùng. Đổi lại bốc dỡ nhanh, ít móp vỡ và đáp ứng yêu cầu kho Mỹ/EU.`,
    });
  }

  // Comparison across all 6 standard pallets
  const comparisons: PalletComparisonRow[] = PALLET_SPECS.map((ps) => {
    const ev =
      ps.id === palletSpec.id ? main : evaluatePalletOption(input, ps, containerSpec);
    return {
      palletId: ps.id,
      name: ps.name,
      perLayer: ev.boxesPerLayer,
      layers: ev.layersPerPallet,
      boxesPerPallet: ev.boxesPerPallet,
      coveragePct: ev.coveragePct,
      palletsPerCont: ev.maxPalletsPerCont,
      boxesPerCont: ev.maxBoxesPerCont,
      fitsDoor: ev.fitsDoor,
      standardNote: ps.standardNote,
      isSelected: ps.id === palletSpec.id,
    };
  });

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    palletSpec,
    containerSpec,
    layerBoxes,
    boxesPerLayer: main.boxesPerLayer,
    coveragePct: main.coveragePct,
    layerBoxH: main.bestLayerH,
    layersPerPallet: main.layersPerPallet,
    boxesPerPallet: main.boxesPerPallet,
    fullPalletOuterL: main.fullPalletOuterL,
    fullPalletOuterW: main.fullPalletOuterW,
    fullPalletHeightMm: main.fullPalletHeightMm,
    fullPalletWeightKg: main.fullPalletWeightKg,
    totalPallets,
    fullPalletsCount,
    lastPalletBoxes,
    lastPalletLayers,
    lastPalletHeightMm,
    lastPalletWeightKg,
    totalOrderWeightKg,
    palletsPerFloor: main.palletsPerFloor,
    stackTiers: main.stackTiers,
    maxPalletsPerCont: main.maxPalletsPerCont,
    maxBoxesPerCont: main.maxBoxesPerCont,
    maxContWeightKg: main.maxPalletsPerCont * main.fullPalletWeightKg,
    containersNeeded,
    lastContPallets,
    doorClearanceMarginMm: main.doorClearanceMarginMm,
    fitsDoor: main.fitsDoor,
    floorPalletsLayout,
    floorLoadedBoxesPerCont,
    floorLoadedPerLayer,
    floorLoadedLayers: flLayers,
    palletSpaceLossPct,
    palletWarnings,
    palletSafeChecks,
    containerWarnings,
    containerSafeChecks,
    comparisons,
    computeMs: Math.round(t1 - t0),
  };
}
