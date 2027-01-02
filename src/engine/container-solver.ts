import { CONTAINER_ORDER, CONTAINER_SPECS } from "./constants";
import { validateCtuPlan } from "./ctu-validator";
import {
  compactBoxesTowardBackWall,
  hasValidBlockSupport,
  pruneDominatedEms,
  relocateIntoInternalCavities,
  subtractCuboidFromEms,
  type Cuboid,
} from "./ems";
import { runPisingerWallBuilding } from "./pisinger-wall";
import type {
  CargoMode,
  CargoType,
  ContainerPlanInput,
  ContainerPlanResult,
  ContainerSpec,
  ContainerTypeId,
  ExtraFitItem,
  PackedContainer,
  PlacedBlock,
  PlacedBox,
  SingleTypeComparison,
  SkuInput,
  SkuPlacementBreakdown,
  VoidInfo,
} from "./types";

type FreeSpace = Cuboid;

interface MultiStartStrategy {
  id: string;
  label: string;
  skuSort: "weight-desc" | "volume-desc" | "footprint-desc" | "qty-desc" | "height-desc" | "tightest-width";
  spaceSort: "x-y-z" | "x-z-y" | "y-x-z";
  widthWeight: number;
  heightWeight: number;
  spaceMode: "pisinger" | "strict-wall" | "ems" | "wall";
  flushSideCap?: boolean;
  forceFlatLayers?: boolean;
}

const MULTI_START_STRATEGIES: MultiStartStrategy[] = [
  {
    id: "pisinger-weight",
    label: "Pisinger Knapsack · Nặng trước",
    skuSort: "weight-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.85,
    heightWeight: 0.15,
    spaceMode: "pisinger",
  },
  {
    id: "pisinger-volume",
    label: "Pisinger Knapsack · Thể tích lớn",
    skuSort: "volume-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.85,
    heightWeight: 0.15,
    spaceMode: "pisinger",
  },
  {
    id: "pisinger-qty",
    label: "Pisinger Knapsack · SL lớn",
    skuSort: "qty-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.85,
    heightWeight: 0.15,
    spaceMode: "pisinger",
  },
  {
    id: "strict-wall-weight",
    label: "Tường kín ngang · Nặng trước",
    skuSort: "weight-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.85,
    heightWeight: 0.15,
    spaceMode: "strict-wall",
  },
  {
    id: "strict-wall-volume",
    label: "Tường kín ngang · Thể tích lớn",
    skuSort: "volume-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.85,
    heightWeight: 0.15,
    spaceMode: "strict-wall",
  },
  {
    id: "ems-weight-wall",
    label: "EMS · Nặng trước · Sát vách",
    skuSort: "weight-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.72,
    heightWeight: 0.28,
    spaceMode: "ems",
    flushSideCap: true,
  },
  {
    id: "wall-weight",
    label: "Wall · Nặng trước · Sát vách",
    skuSort: "weight-desc",
    spaceSort: "x-y-z",
    widthWeight: 0.72,
    heightWeight: 0.28,
    spaceMode: "wall",
  },
  {
    id: "ems-tightest-width",
    label: "EMS · Khít bề ngang nhất",
    skuSort: "tightest-width",
    spaceSort: "x-y-z",
    widthWeight: 0.85,
    heightWeight: 0.15,
    spaceMode: "ems",
    flushSideCap: true,
  },
];

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

interface OrientationOption {
  dx: number;
  dy: number;
  dz: number;
  label: string;
}

function getEffectiveSkuDims(sku: SkuInput): { L: number; W: number; H: number } {
  const isBag = sku.cargoType === "bag";
  if (!isBag) {
    return { L: sku.lengthMm, W: sku.widthMm, H: sku.heightMm };
  }
  const comp = Math.min(30, Math.max(0, sku.compressionPct ?? 0));
  const bulge = Math.max(0, sku.bulgeMm ?? 0);
  return {
    L: Math.round(sku.lengthMm + bulge),
    W: Math.round(sku.widthMm + bulge),
    H: Math.max(20, Math.round(sku.heightMm * (1 - comp / 100))),
  };
}

function getOrientations(sku: SkuInput): OrientationOption[] {
  const { L, W, H } = getEffectiveSkuDims(sku);
  const { orientation } = sku;
  const raw: OrientationOption[] = [];

  if (orientation === "fixed") {
    raw.push({ dx: L, dy: H, dz: W, label: "cố định" });
  } else if (orientation === "upright") {
    raw.push({ dx: L, dy: H, dz: W, label: "đứng như thường" });
    if (L !== W) {
      raw.push({ dx: W, dy: H, dz: L, label: "đứng xoay ngang 90°" });
    }
  } else {
    raw.push({ dx: L, dy: H, dz: W, label: "đứng như thường" });
    raw.push({ dx: W, dy: H, dz: L, label: "đứng xoay ngang 90°" });
    raw.push({ dx: L, dy: W, dz: H, label: "nằm nghiêng (rộng lên)" });
    raw.push({ dx: H, dy: W, dz: L, label: "nằm nghiêng xoay 90°" });
    raw.push({ dx: H, dy: L, dz: W, label: "dựng đứng (dài lên)" });
    raw.push({ dx: W, dy: L, dz: H, label: "dựng đứng xoay 90°" });
  }

  const seen = new Set<string>();
  return raw.filter((o) => {
    const key = `${o.dx}x${o.dy}x${o.dz}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getCharcoalDeductions(
  input: ContainerPlanInput,
  spec?: ContainerSpec,
): {
  mode: CargoMode;
  deductL: number;
  deductW: number;
  deductH: number;
} {
  const mode: CargoMode = input.cargoMode ?? "standard";
  if (mode !== "charcoal") {
    return { mode: "standard", deductL: 0, deductW: 0, deductH: 0 };
  }
  const refH = spec?.innerH ?? 2698;
  const deductH =
    input.nylonDeductPct !== undefined
      ? Math.round((refH * Math.min(30, Math.max(0, input.nylonDeductPct))) / 100)
      : input.nylonDeductHMm !== undefined
        ? Math.max(0, input.nylonDeductHMm)
        : Math.round(refH * 0.05);
  return {
    mode: "charcoal",
    deductL: Math.max(0, input.nylonDeductLMm ?? 0),
    deductW: Math.max(0, input.nylonDeductWMm ?? 0),
    deductH,
  };
}

function passesDoorCheck(
  dx: number,
  dy: number,
  dz: number,
  spec: ContainerSpec,
  respectDoorFrame: boolean
): boolean {
  if (!respectDoorFrame) return true;
  const heightFits = dy <= spec.doorH;
  const widthFits = dz <= spec.doorW || dx <= spec.doorW;
  return heightFits && widthFits;
}

function hitsCornerCasting(
  x: number,
  y: number,
  z: number,
  spanL: number,
  spanH: number,
  spanW: number,
  spec: ContainerSpec,
  avoidCornerCastings: boolean
): boolean {
  if (!avoidCornerCastings) return false;
  const cc = spec.cornerCasting;
  const topY = y + spanH;
  if (topY <= spec.innerH - cc.h) return false;

  const nearLeft = z < cc.w;
  const nearRight = z + spanW > spec.innerW - cc.w;
  if (!nearLeft && !nearRight) return false;

  const nearBack = x < cc.l;
  const nearDoor = x + spanL > spec.innerL - cc.l;
  return nearBack || nearDoor;
}

interface PackSingleContainerState {
  spec: ContainerSpec;
  cargoMode: CargoMode;
  nylonDeductHMm: number;
  spaces: FreeSpace[];
  blocks: PlacedBlock[];
  boxes: PlacedBox[];
  weightKg: number;
  nextBlockId: number;
}

function createEmptyContainerState(
  spec: ContainerSpec,
  input: ContainerPlanInput
): PackSingleContainerState {
  const { mode, deductL, deductW, deductH } = getCharcoalDeductions(input, spec);
  const usableL = Math.max(0, spec.innerL - Math.max(0, input.doorClearanceMm) - deductL);
  const baseW = input.respectDoorFrame ? Math.min(spec.innerW, spec.doorW + 12) : spec.innerW;
  const usableW = Math.max(0, baseW - deductW);
  const usableH = Math.max(0, spec.innerH - deductH);

  return {
    spec,
    cargoMode: mode,
    nylonDeductHMm: deductH,
    spaces: [
      {
        x: 0,
        y: 0,
        z: 0,
        l: usableL,
        h: usableH,
        w: usableW,
      },
    ],
    blocks: [],
    boxes: [],
    weightKg: 0,
    nextBlockId: 1,
  };
}

function packPhaseIntoState(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput,
  allowedCargoType: CargoType | "any",
  preferFlatLayers: boolean,
  strategy: MultiStartStrategy = MULTI_START_STRATEGIES[0]
): void {
  const gap = Math.max(0, input.gapMm);
  const gapV = Math.max(0, input.gapVMm);
  const maxPayload = input.checkPayload ? state.spec.maxPayloadKg : Infinity;
  const useFlat = strategy.forceFlatLayers ?? preferFlatLayers;

  const skuOrder = Array.from(remainingMap.keys())
    .filter((id) => {
      const s = skuById.get(id);
      if (!s) return false;
      if (allowedCargoType === "any") return true;
      return (s.cargoType ?? "carton") === allowedCargoType;
    })
    .sort((a, b) => {
      const sa = skuById.get(a)!;
      const sb = skuById.get(b)!;
      const volA = sa.lengthMm * sa.widthMm * sa.heightMm;
      const volB = sb.lengthMm * sb.widthMm * sb.heightMm;
      const areaA = sa.lengthMm * sa.widthMm;
      const areaB = sb.lengthMm * sb.widthMm;
      const qtyA = remainingMap.get(a) || 0;
      const qtyB = remainingMap.get(b) || 0;

      if (strategy.skuSort === "volume-desc") {
        return volB - volA || sb.weightKg - sa.weightKg;
      }
      if (strategy.skuSort === "footprint-desc") {
        return areaB - areaA || sb.weightKg - sa.weightKg;
      }
      if (strategy.skuSort === "qty-desc") {
        return qtyB * volB - qtyA * volA;
      }
      if (strategy.skuSort === "height-desc") {
        return sb.heightMm - sa.heightMm || volB - volA;
      }
      // default: weight-desc
      if (sb.weightKg !== sa.weightKg) return sb.weightKg - sa.weightKg;
      return volB - volA;
    });

  if (skuOrder.length === 0) return;

  // Minimum SKU dimension for EMS pruning
  let minSkuDimMm = Infinity;
  for (const id of skuOrder) {
    const s = skuById.get(id)!;
    const { L, W, H } = getEffectiveSkuDims(s);
    minSkuDimMm = Math.min(minSkuDimMm, L, W, H);
  }
  const emsMinDim = Number.isFinite(minSkuDimMm) ? Math.max(20, Math.min(minSkuDimMm, 150)) : 20;

  let safetyGuard = 0;
  while (state.spaces.length > 0 && safetyGuard < 1500) {
    safetyGuard++;

    let anyRemaining = false;
    for (const id of skuOrder) {
      if ((remainingMap.get(id) || 0) > 0) {
        anyRemaining = true;
        break;
      }
    }
    if (!anyRemaining) break;

    state.spaces.sort((a, b) => {
      if (strategy.spaceSort === "x-z-y") {
        if (a.x !== b.x) return a.x - b.x;
        if (a.z !== b.z) return a.z - b.z;
        return a.y - b.y;
      }
      if (strategy.spaceSort === "y-x-z") {
        if (a.y !== b.y) return a.y - b.y;
        if (a.x !== b.x) return a.x - b.x;
        return a.z - b.z;
      }
      // default: x-y-z
      if (a.x !== b.x) return a.x - b.x;
      if (a.y !== b.y) return a.y - b.y;
      return a.z - b.z;
    });

    let placedInPass = false;

    for (let sIdx = 0; sIdx < state.spaces.length; sIdx++) {
      const space = state.spaces[sIdx];
      if (space.l < emsMinDim || space.h < emsMinDim || space.w < emsMinDim) {
        state.spaces.splice(sIdx, 1);
        sIdx--;
        continue;
      }

      let bestCandidate: {
        sku: SkuInput;
        orient: OrientationOption;
        nx: number;
        ny: number;
        nz: number;
        count: number;
        spanL: number;
        spanH: number;
        spanW: number;
        score: number;
      } | null = null;

      for (const skuId of skuOrder) {
        const rem = remainingMap.get(skuId) || 0;
        if (rem <= 0) continue;
        const sku = skuById.get(skuId)!;
        const cargoType: CargoType = sku.cargoType ?? "carton";

        const maxByWeight =
          sku.weightKg > 0
            ? Math.floor((maxPayload - state.weightKg + 1e-6) / sku.weightKg)
            : rem;
        if (maxByWeight <= 0) continue;

        const maxQty = Math.min(rem, maxByWeight);
        const orientations = getOrientations(sku);

        for (const orient of orientations) {
          if (!passesDoorCheck(orient.dx, orient.dy, orient.dz, state.spec, input.respectDoorFrame)) {
            continue;
          }

          const effectiveH =
            input.respectDoorFrame && space.x + orient.dx > state.spec.innerL - 300
              ? Math.min(space.h, Math.max(0, state.spec.doorH - space.y))
              : space.h;

          if (orient.dx > space.l || orient.dy > effectiveH || orient.dz > space.w) {
            continue;
          }

          const maxNxRaw = Math.floor((space.l + gap) / (orient.dx + gap));
          let maxNx = maxNxRaw;
          // Flush Side-Wall Cap for EMS: when filling a side strip (z > 0) beside an existing
          // wall on the floor, avoid protruding past that wall into the full-width front zone.
          if (strategy.flushSideCap && space.z > 1 && space.y <= 1 && state.blocks.length > 0) {
            let flushEndX = 0;
            for (let bi = 0; bi < state.blocks.length; bi++) {
              const pb = state.blocks[bi];
              if (pb.y <= 1 && pb.z < space.z && pb.x <= space.x + 10) {
                const pbEndX = pb.x + pb.nx * pb.dx + Math.max(0, pb.nx - 1) * gap;
                if (pbEndX > space.x + orient.dx && pbEndX > flushEndX) {
                  flushEndX = pbEndX;
                }
              }
            }
            if (flushEndX > space.x + orient.dx) {
              const flushL = flushEndX - space.x;
              const flushNx = Math.floor((flushL + gap) / (orient.dx + gap));
              if (flushNx > 0) {
                maxNx = Math.min(maxNxRaw, flushNx);
              }
            }
          }
          const maxNz = Math.floor((space.w + gap) / (orient.dz + gap));
          let maxNy = Math.floor((effectiveH + gapV) / (orient.dy + gapV));

          const stackLimit =
            sku.maxStack > 0 && input.globalMaxStack > 0
              ? Math.min(sku.maxStack, input.globalMaxStack)
              : sku.maxStack > 0
                ? sku.maxStack
                : input.globalMaxStack;

          if (stackLimit > 0) {
            const layersBelow = Math.round(space.y / Math.max(1, orient.dy + gapV));
            maxNy = Math.min(maxNy, Math.max(0, stackLimit - layersBelow));
          }

          if (maxNx <= 0 || maxNy <= 0 || maxNz <= 0) continue;

          // Evaluate full maxNz AND optional mixed-width nz (leaving exact room for 90°-rotated side column)
          const fullSpanW = maxNz * orient.dz + Math.max(0, maxNz - 1) * gap;
          const remFullW = space.w - fullSpanW - gap;
          const fullSideCols =
            sku.orientation !== "fixed" && orient.dx !== orient.dz && remFullW >= orient.dx
              ? Math.floor((remFullW + gap) / (orient.dx + gap))
              : 0;
          const fullSideW =
            fullSideCols > 0 ? fullSideCols * orient.dx + Math.max(0, fullSideCols - 1) * gap : 0;

          const nzOptions: { targetNz: number; sideCols: number; sideBonusW: number }[] = [
            {
              targetNz: maxNz,
              sideCols: fullSideCols,
              sideBonusW: fullSideW > 0 ? fullSideW + gap : 0,
            },
          ];

          const bestBaseW = fullSpanW + (fullSideW > 0 ? gap + fullSideW : 0);

          if (
            sku.orientation !== "fixed" &&
            orient.dx !== orient.dz &&
            space.w >= 1200 &&
            space.y <= 1 &&
            maxQty >= maxNy * (maxNz + 1)
          ) {
            for (let tryNz = maxNz - 1; tryNz >= Math.max(2, maxNz - 2); tryNz--) {
              const mainW = tryNz * orient.dz + Math.max(0, tryNz - 1) * gap;
              const remW = space.w - mainW - gap;
              if (remW >= orient.dx) {
                const sideCols = Math.floor((remW + gap) / (orient.dx + gap));
                const sideW = sideCols * orient.dx + Math.max(0, sideCols - 1) * gap;
                const combinedW = mainW + gap + sideW;
                if (combinedW > bestBaseW + 30) {
                  nzOptions.push({ targetNz: tryNz, sideCols, sideBonusW: sideW + gap });
                }
              }
            }
          }

          for (const { targetNz, sideCols, sideBonusW } of nzOptions) {
            let nx = maxNx;
            let ny = maxNy;
            let nz = targetNz;

            const layerCap = maxNx * targetNz;
            const effectiveWallCols = sideCols > 0 ? targetNz + sideCols : targetNz;
            const wallCap = maxNy * effectiveWallCols;

            if (nx * ny * effectiveWallCols > maxQty) {
              if (useFlat) {
                if (maxQty >= layerCap) {
                  ny = Math.floor(maxQty / layerCap);
                  nx = maxNx;
                  nz = targetNz;
                } else if (maxQty >= maxNx) {
                  ny = 1;
                  nx = maxNx;
                  nz = Math.floor(maxQty / maxNx);
                } else {
                  ny = 1;
                  nz = 1;
                  nx = maxQty;
                }
              } else {
                if (maxQty >= wallCap) {
                  nx = Math.min(maxNx, Math.floor(maxQty / wallCap));
                  ny = maxNy;
                  nz = targetNz;
                } else if (maxQty >= maxNy * targetNz) {
                  nx = Math.min(maxNx, Math.floor(maxQty / (maxNy * targetNz)));
                  ny = maxNy;
                  nz = targetNz;
                } else if (maxQty >= maxNy) {
                  nx = 1;
                  ny = maxNy;
                  nz = Math.floor(maxQty / maxNy);
                } else {
                  nx = 1;
                  nz = 1;
                  ny = maxQty;
                }
              }
            }

            let spanL = nx * orient.dx + Math.max(0, nx - 1) * gap;
            let spanH = ny * orient.dy + Math.max(0, ny - 1) * gapV;
            let spanW = nz * orient.dz + Math.max(0, nz - 1) * gap;

            // Gravity / Bottom-support guard for elevated EMS (y > 0):
            // Verify EVERY bottom-layer box is >= 85% supported and cartons never rest on bags.
            if (space.y > 1) {
              while (
                nx > 0 &&
                !hasValidBlockSupport(
                  space.x,
                  space.y,
                  space.z,
                  orient.dx,
                  orient.dz,
                  nx,
                  nz,
                  cargoType,
                  state.blocks,
                  gap,
                  gapV
                )
              ) {
                if (nx >= nz && nx > 1) {
                  nx--;
                  spanL = nx * orient.dx + Math.max(0, nx - 1) * gap;
                } else if (nz > 1) {
                  nz--;
                  spanW = nz * orient.dz + Math.max(0, nz - 1) * gap;
                } else {
                  nx = 0;
                  break;
                }
              }
              if (nx <= 0 || nz <= 0) continue;
            }

            while (
              ny > 0 &&
              hitsCornerCasting(
                space.x,
                space.y,
                space.z,
                spanL,
                spanH,
                spanW,
                state.spec,
                input.avoidCornerCastings
              )
            ) {
              ny--;
              spanH = ny * orient.dy + Math.max(0, ny - 1) * gapV;
            }

            if (ny <= 0) continue;

            const count = nx * ny * nz;
            if (count <= 0) continue;

            const blockVol = count * orient.dx * orient.dy * orient.dz;
            const effectiveWidthEfficiency = Math.min(1, (spanW + sideBonusW) / Math.max(1, space.w));
            const heightEfficiency = spanH / Math.max(1, space.h);
            const wallDensity =
              effectiveWidthEfficiency * strategy.widthWeight +
              heightEfficiency * strategy.heightWeight;
            const footprintMultiplier =
              sideBonusW > 0 ? Math.min(1.25, (spanW + sideBonusW) / Math.max(1, spanW)) : 1;
            const score =
              strategy.skuSort === "tightest-width"
                ? Math.pow(wallDensity, 3) * footprintMultiplier * (0.5 + 0.5 * (blockVol / (space.l * space.h * space.w)))
                : blockVol * footprintMultiplier * (0.3 + 0.7 * wallDensity * wallDensity);

            if (!bestCandidate || score > bestCandidate.score) {
              bestCandidate = {
                sku,
                orient,
                nx,
                ny,
                nz,
                count,
                spanL,
                spanH,
                spanW,
                score,
              };
            }
          }
        }
      }

      if (!bestCandidate) {
        if (allowedCargoType === "any") {
          state.spaces.splice(sIdx, 1);
          sIdx--;
        }
        continue;
      }

      const { sku, orient, nx, ny, nz, count, spanL, spanH, spanW } = bestCandidate;
      const blockId = state.nextBlockId++;
      const cargoType: CargoType = sku.cargoType ?? "carton";

      state.blocks.push({
        blockId,
        skuId: sku.id,
        skuName: sku.name,
        color: sku.color,
        cargoType,
        orientationLabel: orient.label,
        dx: orient.dx,
        dy: orient.dy,
        dz: orient.dz,
        x: space.x,
        y: space.y,
        z: space.z,
        nx,
        ny,
        nz,
        columns: nx * nz,
        totalBoxes: count,
        distFromBackWallMm: Math.round(space.x),
      });

      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          for (let iz = 0; iz < nz; iz++) {
            state.boxes.push({
              index: state.boxes.length,
              loadOrder: 0,
              skuId: sku.id,
              skuName: sku.name,
              color: sku.color,
              cargoType,
              x: space.x + ix * (orient.dx + gap),
              y: space.y + iy * (orient.dy + gapV),
              z: space.z + iz * (orient.dz + gap),
              dx: orient.dx,
              dy: orient.dy,
              dz: orient.dz,
              weightKg: sku.weightKg,
              orientationLabel: orient.label,
              blockId,
            });
          }
        }
      }

      state.weightKg += count * sku.weightKg;
      remainingMap.set(sku.id, (remainingMap.get(sku.id) || 0) - count);

      if (strategy.spaceMode === "ems") {
        // True EMS 6-plane subtraction + dominated-space pruning
        const placedCuboid: Cuboid = {
          x: space.x,
          y: space.y,
          z: space.z,
          l: spanL + gap,
          h: spanH + gapV,
          w: spanW + gap,
        };
        state.spaces = pruneDominatedEms(
          subtractCuboidFromEms(state.spaces, placedCuboid, emsMinDim),
          emsMinDim,
          120
        );
      } else {
        // Wall-Building guillotine split (keeps side strips flush with wall length)
        state.spaces.splice(sIdx, 1);
        const usedLWithGap = spanL + gap;
        const usedWWithGap = spanW + gap;
        const usedHWithGap = spanH + gapV;

        if (space.h - usedHWithGap >= emsMinDim) {
          state.spaces.push({
            x: space.x,
            y: space.y + usedHWithGap,
            z: space.z,
            l: spanL,
            h: space.h - usedHWithGap,
            w: spanW,
          });
        }
        if (space.w - usedWWithGap >= emsMinDim) {
          state.spaces.push({
            x: space.x,
            y: space.y,
            z: space.z + usedWWithGap,
            l: spanL,
            h: space.h,
            w: space.w - usedWWithGap,
          });
        }
        if (space.l - usedLWithGap >= emsMinDim) {
          state.spaces.push({
            x: space.x + usedLWithGap,
            y: space.y,
            z: space.z,
            l: space.l - usedLWithGap,
            h: space.h,
            w: space.w,
          });
        }
      }

      placedInPass = true;
      break;
    }

    if (!placedInPass) break;
  }
}

function syncBlocksAfterCompaction(state: PackSingleContainerState): void {
  const minXByBlock = new Map<number, number>();
  for (const b of state.boxes) {
    const cur = minXByBlock.get(b.blockId);
    if (cur === undefined || b.x < cur) {
      minXByBlock.set(b.blockId, b.x);
    }
  }
  for (const blk of state.blocks) {
    const newX = minXByBlock.get(blk.blockId);
    if (newX !== undefined) {
      blk.x = newX;
      blk.distFromBackWallMm = Math.round(newX);
    }
  }
}

function runCompactionAndTopUp(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput,
  allowedCargoType: CargoType | "any",
  strategy: MultiStartStrategy
): void {
  const gap = Math.max(0, input.gapMm);
  const moved1 = compactBoxesTowardBackWall(
    state.boxes,
    gap,
    state.spec.innerH,
    state.spec.innerW,
    state.spec.cornerCasting,
    input.avoidCornerCastings
  );
  if (!moved1) return;

  // Second pass in case cascading stacks can tighten further
  compactBoxesTowardBackWall(
    state.boxes,
    gap,
    state.spec.innerH,
    state.spec.innerW,
    state.spec.cornerCasting,
    input.avoidCornerCastings
  );
  syncBlocksAfterCompaction(state);

  // Rebuild clean front EMS from compacted boxes and top-up any remaining items
  const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
  if (!anyLeft) return;

  const { deductL, deductW, deductH } = getCharcoalDeductions(input);
  const usableL = Math.max(0, state.spec.innerL - Math.max(0, input.doorClearanceMm) - deductL);
  const baseW = input.respectDoorFrame
    ? Math.min(state.spec.innerW, state.spec.doorW + 12)
    : state.spec.innerW;
  const usableW = Math.max(0, baseW - deductW);
  const usableH = Math.max(0, state.spec.innerH - deductH);

  let maxUsedX = 0;
  for (const b of state.boxes) {
    if (b.x + b.dx > maxUsedX) maxUsedX = b.x + b.dx;
  }

  const frontStartX = maxUsedX + gap;
  if (usableL - frontStartX >= 100) {
    state.spaces = [
      {
        x: frontStartX,
        y: 0,
        z: 0,
        l: usableL - frontStartX,
        h: usableH,
        w: usableW,
      },
    ];
    packPhaseIntoState(state, remainingMap, skuById, input, allowedCargoType, false, strategy);

    // Final tightening pass after top-up
    if (
      compactBoxesTowardBackWall(
        state.boxes,
        gap,
        state.spec.innerH,
        state.spec.innerW,
        state.spec.cornerCasting,
        input.avoidCornerCastings
      )
    ) {
      syncBlocksAfterCompaction(state);
    }
  }
}

function placeBlockIntoState(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  sku: SkuInput,
  orient: OrientationOption,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  gap: number,
  gapV: number
): number {
  const count = nx * ny * nz;
  if (count <= 0) return 0;

  const blockId = state.nextBlockId++;
  const cargoType: CargoType = sku.cargoType ?? "carton";

  state.blocks.push({
    blockId,
    skuId: sku.id,
    skuName: sku.name,
    color: sku.color,
    cargoType,
    orientationLabel: orient.label,
    dx: orient.dx,
    dy: orient.dy,
    dz: orient.dz,
    x,
    y,
    z,
    nx,
    ny,
    nz,
    columns: nx * nz,
    totalBoxes: count,
    distFromBackWallMm: Math.round(x),
  });

  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        state.boxes.push({
          index: state.boxes.length,
          loadOrder: 0,
          skuId: sku.id,
          skuName: sku.name,
          color: sku.color,
          cargoType,
          x: x + ix * (orient.dx + gap),
          y: y + iy * (orient.dy + gapV),
          z: z + iz * (orient.dz + gap),
          dx: orient.dx,
          dy: orient.dy,
          dz: orient.dz,
          weightKg: sku.weightKg,
          orientationLabel: orient.label,
          blockId,
        });
      }
    }
  }

  state.weightKg += count * sku.weightKg;
  remainingMap.set(sku.id, (remainingMap.get(sku.id) || 0) - count);
  return count;
}

/**
 * George & Robinson (1980) Strict Full-Width Wall-Building Solver:
 * Advances a flat vertical wall cursor `wallX` from the back wall (x = 0) toward the door.
 * Every wall fills 90-99% of the container width (using pinwheel 90°-rotated side columns
 * when beneficial) and NEVER lets a narrow side corridor protrude ahead into the front zone.
 */
function packStrictWallByWall(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput,
  strategy: MultiStartStrategy
): void {
  const gap = Math.max(0, input.gapMm);
  const gapV = Math.max(0, input.gapVMm);
  const maxPayload = input.checkPayload ? state.spec.maxPayloadKg : Infinity;
  const { deductL, deductW, deductH } = getCharcoalDeductions(input);
  const usableL = Math.max(0, state.spec.innerL - Math.max(0, input.doorClearanceMm) - deductL);
  const baseW = input.respectDoorFrame
    ? Math.min(state.spec.innerW, state.spec.doorW + 12)
    : state.spec.innerW;
  const usableW = Math.max(0, baseW - deductW);
  const usableH = Math.max(0, state.spec.innerH - deductH);

  let wallX = 0;
  const topDecks: FreeSpace[] = [];

  const hasCartons = Array.from(remainingMap.entries()).some(
    ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
  );
  const hasBags = Array.from(remainingMap.entries()).some(
    ([id, q]) => q > 0 && skuById.get(id)?.cargoType === "bag"
  );

  const phases: (CargoType | "any")[] =
    hasCartons && hasBags ? ["carton", "bag"] : ["any"];

  const getStackLimit = (sku: SkuInput) =>
    sku.maxStack > 0 && input.globalMaxStack > 0
      ? Math.min(sku.maxStack, input.globalMaxStack)
      : sku.maxStack > 0
        ? sku.maxStack
        : input.globalMaxStack;

  const getMaxNyAt = (
    sku: SkuInput,
    orient: OrientationOption,
    x: number,
    y: number,
    z: number,
    spanL: number,
    spanW: number,
    availH: number
  ): number => {
    const effectiveH =
      input.respectDoorFrame && x + spanL > state.spec.innerL - 300
        ? Math.min(availH, Math.max(0, state.spec.doorH - y))
        : availH;
    let ny = Math.floor((effectiveH + gapV) / (orient.dy + gapV));
    const lim = getStackLimit(sku);
    if (lim > 0) {
      const below = Math.round(y / Math.max(1, orient.dy + gapV));
      ny = Math.min(ny, Math.max(0, lim - below));
    }
    while (
      ny > 0 &&
      hitsCornerCasting(
        x,
        y,
        z,
        spanL,
        ny * orient.dy + Math.max(0, ny - 1) * gapV,
        spanW,
        state.spec,
        input.avoidCornerCastings
      )
    ) {
      ny--;
    }
    return ny;
  };

  for (const phase of phases) {
    const phaseSkus = Array.from(remainingMap.keys())
      .filter((id) => {
        const s = skuById.get(id);
        if (!s) return false;
        if (phase === "any") return true;
        return (s.cargoType ?? "carton") === phase;
      })
      .sort((a, b) => {
        const sa = skuById.get(a)!;
        const sb = skuById.get(b)!;
        const volA = sa.lengthMm * sa.widthMm * sa.heightMm;
        const volB = sb.lengthMm * sb.widthMm * sb.heightMm;
        if (strategy.skuSort === "volume-desc") return volB - volA || sb.weightKg - sa.weightKg;
        if (strategy.skuSort === "qty-desc") {
          return (remainingMap.get(b) || 0) * volB - (remainingMap.get(a) || 0) * volA;
        }
        if (strategy.skuSort === "tightest-width") {
          // Sort by best single-SKU width utilization across usableW
          const eff = (s: SkuInput) => {
            const { L, W } = getEffectiveSkuDims(s);
            const e1 = (Math.floor((usableW + gap) / (W + gap)) * W) / usableW;
            const e2 = (Math.floor((usableW + gap) / (L + gap)) * L) / usableW;
            return Math.max(e1, e2);
          };
          return eff(sb) - eff(sa) || sb.weightKg - sa.weightKg;
        }
        return sb.weightKg - sa.weightKg || volB - volA;
      });

    let guard = 0;
    while (wallX < usableL - 20 && guard < 300) {
      guard++;
      const remL = usableL - wallX;

      // Pick the first SKU in phaseSkus that still has remaining qty and fits in remL
      let chosenSku: SkuInput | null = null;
      let bestCfg: {
        orient: OrientationOption;
        rotOrient: OrientationOption | null;
        nz1: number;
        nz2: number;
        ny: number;
        nx1: number;
        nx2: number;
        wallDepth: number;
        spanW1: number;
        spanW2: number;
        pairSide?: boolean;
        score: number;
      } | null = null;

      for (const skuId of phaseSkus) {
        const rem = remainingMap.get(skuId) || 0;
        if (rem <= 0) continue;
        const sku = skuById.get(skuId)!;
        const maxByWeight =
          sku.weightKg > 0 ? Math.floor((maxPayload - state.weightKg + 1e-6) / sku.weightKg) : rem;
        if (maxByWeight <= 0) continue;
        const maxQty = Math.min(rem, maxByWeight);

        const orientations = getOrientations(sku);
        for (const orient of orientations) {
          if (!passesDoorCheck(orient.dx, orient.dy, orient.dz, state.spec, input.respectDoorFrame)) {
            continue;
          }
          if (orient.dx > remL || orient.dz > usableW || orient.dy > usableH) continue;

          const maxNx = Math.floor((remL + gap) / (orient.dx + gap));
          const maxNz = Math.floor((usableW + gap) / (orient.dz + gap));
          if (maxNx <= 0 || maxNz <= 0) continue;

          // Build width options: pure maxNz + pinwheel (nz1 + rotated nz2)
          // + if single-SKU width < 88% and another SKU exists in this phase, test narrower nz1
          // so a 2nd SKU can pair side-by-side wall-to-wall!
          const widthOpts: { nz1: number; nz2: number; rot: OrientationOption | null; pairSide?: boolean }[] = [
            { nz1: maxNz, nz2: 0, rot: null },
          ];
          const rotOrient: OrientationOption | null =
            sku.orientation !== "fixed" && orient.dx !== orient.dz
              ? { dx: orient.dz, dy: orient.dy, dz: orient.dx, label: "xoay ngang 90° (ghép vách)" }
              : null;

          if (rotOrient) {
            for (let nz1 = maxNz; nz1 >= Math.max(1, maxNz - 2); nz1--) {
              const w1 = nz1 * orient.dz + Math.max(0, nz1 - 1) * gap;
              const remW = usableW - w1 - gap;
              if (remW >= rotOrient.dz) {
                const nz2 = Math.floor((remW + gap) / (rotOrient.dz + gap));
                if (nz2 > 0) {
                  widthOpts.push({ nz1, nz2, rot: rotOrient });
                }
              }
            }
          }

          // Check 2-SKU side-by-side pairing ONLY when even best single-SKU pinwheel leaves > 12% width gap
          let bestSingleOrPinwheelW = maxNz * orient.dz + Math.max(0, maxNz - 1) * gap;
          for (const opt of widthOpts) {
            const w1 = opt.nz1 * orient.dz + Math.max(0, opt.nz1 - 1) * gap;
            const w2 =
              opt.nz2 > 0 && opt.rot
                ? opt.nz2 * opt.rot.dz + Math.max(0, opt.nz2 - 1) * gap
                : 0;
            const totW = w1 + (w2 > 0 ? gap + w2 : 0);
            if (totW > bestSingleOrPinwheelW) bestSingleOrPinwheelW = totW;
          }

          const otherPhaseSkus = phaseSkus.filter(
            (id) => id !== skuId && (remainingMap.get(id) || 0) > 0
          );
          if (bestSingleOrPinwheelW / usableW < 0.88 && otherPhaseSkus.length > 0 && maxNz >= 2) {
            for (let nz1 = maxNz - 1; nz1 >= 1; nz1--) {
              const w1 = nz1 * orient.dz + Math.max(0, nz1 - 1) * gap;
              const remW = usableW - w1 - gap;
              let bestPairW = 0;
              for (const oid of otherPhaseSkus) {
                const oSku = skuById.get(oid)!;
                for (const oo of getOrientations(oSku)) {
                  if (oo.dz <= remW) {
                    const oCols = Math.floor((remW + gap) / (oo.dz + gap));
                    const oW = oCols * oo.dz + Math.max(0, oCols - 1) * gap;
                    if (oW > bestPairW) bestPairW = oW;
                  }
                }
              }
              if (
                bestPairW > 0 &&
                (w1 + gap + bestPairW) / usableW > Math.max(0.91, bestSingleOrPinwheelW / usableW + 0.05)
              ) {
                widthOpts.push({ nz1, nz2: 0, rot: null, pairSide: true });
              }
            }
          }

          for (const opt of widthOpts) {
            const spanW1 = opt.nz1 * orient.dz + Math.max(0, opt.nz1 - 1) * gap;
            const spanW2 =
              opt.nz2 > 0 && opt.rot
                ? opt.nz2 * opt.rot.dz + Math.max(0, opt.nz2 - 1) * gap
                : 0;
            const totalW = spanW1 + (spanW2 > 0 ? gap + spanW2 : 0);

            // Compute ny for 1 wall slice first to estimate capacity
            const ny = getMaxNyAt(sku, orient, wallX, 0, 0, orient.dx, totalW, usableH);
            if (ny <= 0) continue;

            // Estimate boxes per slice of depth orient.dx
            const boxesPerMainSlice = ny * opt.nz1;
            const sideRatio = opt.nz2 > 0 && opt.rot ? orient.dx / opt.rot.dx : 0;
            const approxPerSlice = boxesPerMainSlice + ny * opt.nz2 * sideRatio;

            let nx1 = Math.min(maxNx, Math.max(1, Math.floor(maxQty / Math.max(1, approxPerSlice))));
            // Ensure corner casting check holds across the full nx1 depth
            let wallDepth = nx1 * orient.dx + Math.max(0, nx1 - 1) * gap;
            const nyFull = getMaxNyAt(sku, orient, wallX, 0, 0, wallDepth, totalW, usableH);
            if (nyFull <= 0) continue;

            // Recompute exact nx1 if maxQty < nyFull * opt.nz1 (partial thin wall)
            let actualNz1 = opt.nz1;
            let actualNy = nyFull;
            let actualNz2 = opt.nz2;
            let nx2 = 0;

            if (maxQty < nyFull * opt.nz1) {
              nx1 = 1;
              actualNz2 = 0;
              wallDepth = orient.dx;
              if (maxQty >= nyFull) {
                actualNz1 = Math.floor(maxQty / nyFull);
              } else {
                actualNz1 = 1;
                actualNy = maxQty;
              }
            } else {
              // Ensure main block doesn't exceed maxQty
              while (nx1 > 1 && nx1 * actualNy * actualNz1 > maxQty) {
                nx1--;
              }
              wallDepth = nx1 * orient.dx + Math.max(0, nx1 - 1) * gap;

              // Fit rotated side columns STRICTLY inside [wallX, wallX + wallDepth]
              if (actualNz2 > 0 && opt.rot) {
                const remAfterMain = maxQty - nx1 * actualNy * actualNz1;
                const maxNx2ByDepth = Math.floor((wallDepth + gap) / (opt.rot.dx + gap));
                const maxNx2ByQty = Math.floor(remAfterMain / Math.max(1, actualNy * actualNz2));
                nx2 = Math.min(maxNx2ByDepth, maxNx2ByQty);
                if (nx2 <= 0) {
                  actualNz2 = 0;
                }
              }
            }

            const placedCount = nx1 * actualNy * actualNz1 + nx2 * actualNy * actualNz2;
            if (placedCount <= 0) continue;

            const effSpanW1 = actualNz1 * orient.dz + Math.max(0, actualNz1 - 1) * gap;
            const effSpanW2 =
              nx2 > 0 && opt.rot ? actualNz2 * opt.rot.dz + Math.max(0, actualNz2 - 1) * gap : 0;
            const usedW = effSpanW1 + (effSpanW2 > 0 ? gap + effSpanW2 : 0);
            const effectiveUsedW = opt.pairSide ? usableW * 0.94 : usedW;
            const widthEff = effectiveUsedW / usableW;
            const depthEff =
              nx2 > 0 && opt.rot
                ? (nx2 * opt.rot.dx + Math.max(0, nx2 - 1) * gap) / Math.max(1, wallDepth)
                : 1;
            const volDensity =
              (placedCount * orient.dx * orient.dy * orient.dz) /
              Math.max(1, wallDepth * (opt.pairSide ? effSpanW1 : usableW) * usableH);

            // Strongly prefer full-width tight walls with high volume density
            const score = volDensity * 100 + widthEff * 30 + depthEff * 5;

            if (!bestCfg || score > bestCfg.score) {
              chosenSku = sku;
              bestCfg = {
                orient,
                rotOrient: opt.rot,
                nz1: actualNz1,
                nz2: nx2 > 0 ? actualNz2 : 0,
                ny: actualNy,
                nx1,
                nx2,
                wallDepth,
                spanW1: effSpanW1,
                spanW2: effSpanW2,
                pairSide: opt.pairSide,
                score,
              };
            }
          }
        }

        // Strict wall order: finish current SKU before moving to next SKU
        if (chosenSku && bestCfg) break;
      }

      if (!chosenSku || !bestCfg) break;
      const activeSku: SkuInput = chosenSku;

      // 1. Place main block of this wall
      placeBlockIntoState(
        state,
        remainingMap,
        activeSku,
        bestCfg.orient,
        wallX,
        0,
        0,
        bestCfg.nx1,
        bestCfg.ny,
        bestCfg.nz1,
        gap,
        gapV
      );

      const usedH = bestCfg.ny * bestCfg.orient.dy + Math.max(0, bestCfg.ny - 1) * gapV;
      if (usableH - usedH - gapV >= 100) {
        topDecks.push({
          x: wallX,
          y: usedH + gapV,
          z: 0,
          l: bestCfg.wallDepth,
          h: usableH - usedH - gapV,
          w: bestCfg.spanW1,
        });
      }

      let curZ = bestCfg.spanW1 + gap;

      // 2. Place pinwheel rotated side columns strictly inside [wallX, wallX + wallDepth]
      if (bestCfg.nz2 > 0 && bestCfg.nx2 > 0 && bestCfg.rotOrient) {
        placeBlockIntoState(
          state,
          remainingMap,
          activeSku,
          bestCfg.rotOrient,
          wallX,
          0,
          curZ,
          bestCfg.nx2,
          bestCfg.ny,
          bestCfg.nz2,
          gap,
          gapV
        );
        const sideL = bestCfg.nx2 * bestCfg.rotOrient.dx + Math.max(0, bestCfg.nx2 - 1) * gap;
        if (usableH - usedH - gapV >= 100) {
          topDecks.push({
            x: wallX,
            y: usedH + gapV,
            z: curZ,
            l: sideL,
            h: usableH - usedH - gapV,
            w: bestCfg.spanW2,
          });
        }
        curZ += bestCfg.spanW2 + gap;
      }

      // 3. Fill remaining width beside this wall strictly inside [wallX, wallX + wallDepth]
      if (usableW - curZ >= 250) {
        const pocketState: FreeSpace[] = [
          {
            x: wallX,
            y: 0,
            z: curZ,
            l: bestCfg.wallDepth,
            h: usableH,
            w: usableW - curZ,
          },
        ];
        const prevSpaces = state.spaces;
        state.spaces = pocketState;
        const pausedQty = bestCfg.pairSide ? remainingMap.get(activeSku.id) || 0 : 0;
        if (bestCfg.pairSide && pausedQty > 0) {
          remainingMap.set(activeSku.id, 0);
        }
        packPhaseIntoState(
          state,
          remainingMap,
          skuById,
          input,
          phase,
          false,
          { ...strategy, spaceMode: "wall" }
        );
        if (bestCfg.pairSide && pausedQty > 0) {
          remainingMap.set(activeSku.id, (remainingMap.get(activeSku.id) || 0) + pausedQty);
        }
        state.spaces = prevSpaces;
      }

      // Recompute exact Z occupancy of this wall after Step 3 pocket fill
      let actualWallMaxZ = curZ;
      for (const b of state.boxes) {
        if (b.y <= 1 && b.x + b.dx > wallX + 1 && b.x < wallX + bestCfg.wallDepth - 1) {
          if (b.z + b.dz + gap > actualWallMaxZ) {
            actualWallMaxZ = b.z + b.dz + gap;
          }
        }
      }
      curZ = actualWallMaxZ;

      // If this was the final tiny carton stub (curZ < 55% width and 0 cartons left),
      // let Phase 2 (bags) start right beside this stub at `wallX` (z >= curZ) instead of
      // wasting a full wall-depth slice across the empty side!
      const cartonsDoneOnPartialStub =
        phase === "carton" &&
        hasBags &&
        curZ < usableW * 0.55 &&
        !phaseSkus.some((id) => (remainingMap.get(id) || 0) > 0);

      if (cartonsDoneOnPartialStub) {
        // Pack bags directly beside the stub (z = curZ..usableW) all the way to usableL
        // AND in front of the stub (x = wallX + bestCfg.wallDepth + gap .. usableL, z = 0..curZ)
        const bagStartSpaces: FreeSpace[] = [
          {
            x: wallX,
            y: 0,
            z: curZ,
            l: usableL - wallX,
            h: usableH,
            w: usableW - curZ,
          },
          {
            x: wallX + bestCfg.wallDepth + gap,
            y: 0,
            z: 0,
            l: Math.max(0, usableL - (wallX + bestCfg.wallDepth + gap)),
            h: usableH,
            w: curZ,
          },
        ];
        const prevSpaces = state.spaces;
        state.spaces = pruneDominatedEms(bagStartSpaces, 20, 120);
        packPhaseIntoState(
          state,
          remainingMap,
          skuById,
          input,
          "bag",
          false,
          { ...strategy, spaceMode: "ems", flushSideCap: true }
        );
        state.spaces = prevSpaces;
        let maxUsedX = 0;
        for (const b of state.boxes) {
          if (b.x + b.dx > maxUsedX) maxUsedX = b.x + b.dx;
        }
        wallX = maxUsedX + gap;
        break;
      }

      wallX += bestCfg.wallDepth + gap;
    }
  }

  // 4. Push-back compaction along -X so every column sits flush with zero internal air pockets
  if (
    compactBoxesTowardBackWall(
      state.boxes,
      gap,
      state.spec.innerH,
      state.spec.innerW,
      state.spec.cornerCasting,
      input.avoidCornerCastings
    )
  ) {
    syncBlocksAfterCompaction(state);
    let maxUsedX = 0;
    for (const b of state.boxes) {
      if (b.x + b.dx > maxUsedX) maxUsedX = b.x + b.dx;
    }
    wallX = maxUsedX + gap;
  }

  // 5. Fill any remaining front space + flat top decks (for leftover bags/small items)
  const finalSpaces: FreeSpace[] = [];
  if (usableL - wallX >= 100) {
    finalSpaces.push({
      x: wallX,
      y: 0,
      z: 0,
      l: usableL - wallX,
      h: usableH,
      w: usableW,
    });
  }
  for (const td of topDecks) {
    finalSpaces.push(td);
  }
  state.spaces = pruneDominatedEms(finalSpaces, 20, 120);

  const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
  if (anyLeft && state.spaces.length > 0) {
    const remainingPhase: CargoType | "any" =
      hasCartons && hasBags && !Array.from(remainingMap.entries()).some(
        ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
      )
        ? "bag"
        : "any";
    packPhaseIntoState(
      state,
      remainingMap,
      skuById,
      input,
      remainingPhase,
      false,
      { ...strategy, spaceMode: "wall" }
    );
  }
}

function packIntoContainerState(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput,
  strategy: MultiStartStrategy = MULTI_START_STRATEGIES[0]
): void {
  if (strategy.spaceMode === "pisinger") {
    const { deductL, deductW, deductH } = getCharcoalDeductions(input);
    const usableL = Math.max(0, state.spec.innerL - Math.max(0, input.doorClearanceMm) - deductL);
    const baseW = input.respectDoorFrame
      ? Math.min(state.spec.innerW, state.spec.doorW + 12)
      : state.spec.innerW;
    const usableW = Math.max(0, baseW - deductW);
    const usableH = Math.max(0, state.spec.innerH - deductH);

    const hasCartons = Array.from(remainingMap.entries()).some(
      ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
    );
    const hasBags = Array.from(remainingMap.entries()).some(
      ([id, q]) => q > 0 && skuById.get(id)?.cargoType === "bag"
    );

    const skuOrderMode =
      strategy.skuSort === "volume-desc" ||
      strategy.skuSort === "qty-desc" ||
      strategy.skuSort === "tightest-width"
        ? strategy.skuSort
        : "weight-desc";

    const { finalWallX, topDecks } = runPisingerWallBuilding({
      state,
      remainingMap,
      skuById,
      input,
      usableL,
      usableW,
      usableH,
      getOrientations,
      passesDoorCheck: (dx, dy, dz) =>
        passesDoorCheck(dx, dy, dz, state.spec, input.respectDoorFrame),
      hitsCornerCasting: (x, y, z, spanL, spanH, spanW) =>
        hitsCornerCasting(
          x,
          y,
          z,
          spanL,
          spanH,
          spanW,
          state.spec,
          input.avoidCornerCastings
        ),
      skuOrderMode,
    });

    // Populate remaining clean front space + flat top decks
    const finalSpaces: FreeSpace[] = [];
    if (usableL - finalWallX >= 100) {
      finalSpaces.push({
        x: finalWallX,
        y: 0,
        z: 0,
        l: usableL - finalWallX,
        h: usableH,
        w: usableW,
      });
    }
    for (const td of topDecks) {
      finalSpaces.push({
        x: td.x,
        y: td.y,
        z: td.z,
        l: td.l,
        h: td.h,
        w: td.w,
      });
    }
    state.spaces = pruneDominatedEms(finalSpaces, 20, 120);

    const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
    if (anyLeft && state.spaces.length > 0) {
      const remainingPhase: CargoType | "any" =
        hasCartons &&
        hasBags &&
        !Array.from(remainingMap.entries()).some(
          ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
        )
          ? "bag"
          : "any";
      packPhaseIntoState(state, remainingMap, skuById, input, remainingPhase, false, {
        ...strategy,
        spaceMode: "wall",
      });
    }
    return;
  }

  if (strategy.spaceMode === "strict-wall") {
    packStrictWallByWall(state, remainingMap, skuById, input, strategy);
    return;
  }

  const hasCartons = Array.from(remainingMap.entries()).some(
    ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
  );
  const hasBags = Array.from(remainingMap.entries()).some(
    ([id, q]) => q > 0 && skuById.get(id)?.cargoType === "bag"
  );

  const containerVolMm3 = state.spec.innerL * state.spec.innerW * state.spec.innerH;
  const initialRemainingVolMm3 = Array.from(remainingMap.entries()).reduce((acc, [id, q]) => {
    const s = skuById.get(id);
    return acc + (s ? q * s.lengthMm * s.widthMm * s.heightMm : 0);
  }, 0);

  if (hasCartons && hasBags) {
    // Mixed Load Rule ("Thùng ở trong, Bao ở ngoài"):
    // Phase 1: Pack rigid cartons tightly wall-to-wall from back wall (x = 0).
    packPhaseIntoState(state, remainingMap, skuById, input, "carton", false, strategy);

    // Clean zone boundary before Phase 2:
    // Drop narrow side-wall slits beside cartons (< 700mm wide), while allowing bags
    // to sit flush right against the carton front face (including wide shelves beside a partial last column).
    const gap = Math.max(0, input.gapMm);
    const cartonMaxX = state.boxes.reduce(
      (maxX, b) => (b.cargoType === "carton" ? Math.max(maxX, b.x + b.dx) : maxX),
      0
    );

    if (cartonMaxX > 0) {
      const cleanedSpaces: FreeSpace[] = [];
      for (const sp of state.spaces) {
        if (sp.y === 0 && sp.x < cartonMaxX - 5) {
          if (sp.w < 700) {
            if (sp.x + sp.l > cartonMaxX + gap + 50) {
              cleanedSpaces.push({
                ...sp,
                x: cartonMaxX + gap,
                l: sp.x + sp.l - (cartonMaxX + gap),
              });
            }
            continue;
          }
        }
        cleanedSpaces.push(sp);
      }
      state.spaces = pruneDominatedEms(cleanedSpaces, 20, 120);
    }

    // Phase 2: Pack soft bags cleanly in the outer zone (toward door) & on supported carton decks.
    packPhaseIntoState(state, remainingMap, skuById, input, "bag", false, strategy);

    // Push-back compaction along -X to eliminate any internal air gaps between blocks/walls
    runCompactionAndTopUp(state, remainingMap, skuById, input, "bag", strategy);
  } else {
    const preferFlatLayers = initialRemainingVolMm3 < containerVolMm3 * 0.65;
    packPhaseIntoState(state, remainingMap, skuById, input, "any", preferFlatLayers, strategy);
    runCompactionAndTopUp(state, remainingMap, skuById, input, "any", strategy);
  }
}

function scoreContainerState(state: PackSingleContainerState): number {
  let volMm3 = 0;
  let sumWX = 0;
  let sumWZ = 0;
  let totalW = 0;

  // Track floor SKU bounding boxes to penalize skinny long corridors (e.g. 9m strip along 1 wall)
  const floorSkuBounds = new Map<
    string,
    { minX: number; maxX: number; minZ: number; maxZ: number }
  >();
  const floorBoxes: PlacedBox[] = [];

  for (let i = 0; i < state.boxes.length; i++) {
    const b = state.boxes[i];
    volMm3 += b.dx * b.dy * b.dz;
    const w = b.weightKg > 0 ? b.weightKg : 1;
    totalW += w;
    sumWX += w * (b.x + b.dx / 2);
    sumWZ += w * (b.z + b.dz / 2);

    if (b.y <= 1) {
      floorBoxes.push(b);
      const cur = floorSkuBounds.get(b.skuId);
      if (cur) {
        if (b.x < cur.minX) cur.minX = b.x;
        if (b.x + b.dx > cur.maxX) cur.maxX = b.x + b.dx;
        if (b.z < cur.minZ) cur.minZ = b.z;
        if (b.z + b.dz > cur.maxZ) cur.maxZ = b.z + b.dz;
      } else {
        floorSkuBounds.set(b.skuId, {
          minX: b.x,
          maxX: b.x + b.dx,
          minZ: b.z,
          maxZ: b.z + b.dz,
        });
      }
    }
  }

  const containerVolMm3 = state.spec.innerL * state.spec.innerW * state.spec.innerH;
  const fillRatio = containerVolMm3 > 0 ? volMm3 / containerVolMm3 : 0;

  let cogPenalty = 0;
  if (totalW > 0) {
    const cogXPct = (sumWX / totalW / state.spec.innerL) * 100;
    const cogZPct = (sumWZ / totalW / state.spec.innerW) * 100;
    cogPenalty = Math.abs(cogXPct - 50) * 0.0005 + Math.abs(cogZPct - 50) * 0.001;
  }

  // Internal air-gap penalty: penalize floor boxes that have a large empty gap (> 80mm) behind them
  let internalGapPenalty = 0;
  for (let i = 0; i < floorBoxes.length; i++) {
    const b = floorBoxes[i];
    if (b.x <= 20) continue;
    let blockerX = 0;
    for (let j = 0; j < floorBoxes.length; j++) {
      if (i === j) continue;
      const o = floorBoxes[j];
      if (o.x + o.dx <= b.x + 1 && b.z < o.z + o.dz - 1 && b.z + b.dz > o.z + 1) {
        if (o.x + o.dx > blockerX) blockerX = o.x + o.dx;
      }
    }
    const gapBehind = b.x - blockerX;
    if (gapBehind > 80) {
      internalGapPenalty += (gapBehind / state.spec.innerL) * 12;
    }
  }

  // Skinny corridor penalty: discourage stretching a single SKU > 60% of container length
  // in a narrow strip (< 50% of container width) when a clean full-width wall exists
  let corridorPenalty = 0;
  if (floorSkuBounds.size >= 2) {
    for (const bnd of floorSkuBounds.values()) {
      const spanXRatio = (bnd.maxX - bnd.minX) / state.spec.innerL;
      const spanZRatio = (bnd.maxZ - bnd.minZ) / state.spec.innerW;
      if (spanXRatio > 0.6 && spanZRatio < 0.5) {
        corridorPenalty += (spanXRatio - 0.5) * 25;
      }
    }
  }

  // Primary: fillRatio (1000x), minus internal gaps & skinny corridors, minus excessive block fragmentation
  const blockPenalty = state.blocks.length * 0.15;
  return (
    fillRatio * 1000 +
    state.boxes.length * 0.002 -
    cogPenalty -
    internalGapPenalty -
    corridorPenalty -
    blockPenalty
  );
}

function packIntoContainerOptimal(
  spec: ContainerSpec,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput,
  useMultiStart: boolean,
  budgetMs = 200
): {
  state: PackSingleContainerState;
  remainingMap: Map<string, number>;
  strategiesTried: number;
  winningStrategy: string;
} {
  if (!useMultiStart) {
    const state = createEmptyContainerState(spec, input);
    const remClone = new Map(remainingMap);
    packIntoContainerState(state, remClone, skuById, input, MULTI_START_STRATEGIES[0]);
    return {
      state,
      remainingMap: remClone,
      strategiesTried: 1,
      winningStrategy: MULTI_START_STRATEGIES[0].id,
    };
  }

  const startMs = nowMs();
  let bestState: PackSingleContainerState | null = null;
  let bestRem: Map<string, number> | null = null;
  let bestScore = -Infinity;
  let winningStrategy = MULTI_START_STRATEGIES[0].id;
  let strategiesTried = 0;

  for (let i = 0; i < MULTI_START_STRATEGIES.length; i++) {
    if (i > 0 && nowMs() - startMs >= budgetMs) break;

    const strat = MULTI_START_STRATEGIES[i];
    const candidateState = createEmptyContainerState(spec, input);
    const candidateRem = new Map(remainingMap);
    packIntoContainerState(candidateState, candidateRem, skuById, input, strat);
    strategiesTried++;

    const structuralBonus =
      strat.spaceMode === "pisinger" ? 5 : strat.spaceMode === "strict-wall" ? 3 : 0;
    const score = scoreContainerState(candidateState) + structuralBonus;
    if (!bestState || score > bestScore) {
      bestScore = score;
      bestState = candidateState;
      bestRem = candidateRem;
      winningStrategy = strat.id;
    }
  }

  const finalState = bestState ?? createEmptyContainerState(spec, input);
  const finalRem = bestRem ?? new Map(remainingMap);

  // Run fast Local Search Cavity Relocation ONCE on the winning container state,
  // then top-up any newly freed front space near the door!
  const { deductL, deductW, deductH } = getCharcoalDeductions(input);
  const usableL = Math.max(0, spec.innerL - Math.max(0, input.doorClearanceMm) - deductL);
  const baseW = input.respectDoorFrame
    ? Math.min(spec.innerW, spec.doorW + 12)
    : spec.innerW;
  const usableW = Math.max(0, baseW - deductW);
  const usableH = Math.max(0, spec.innerH - deductH);
  const gap = Math.max(0, input.gapMm);

  const movedIntoCavities = relocateIntoInternalCavities({
    boxes: finalState.boxes,
    blocks: finalState.blocks,
    usableH,
    usableW,
    innerH: spec.innerH,
    innerW: spec.innerW,
    innerL: spec.innerL,
    gap,
    gapV: Math.max(0, input.gapVMm),
    cornerCasting: spec.cornerCasting,
    avoidCornerCastings: input.avoidCornerCastings,
    getOrientationsBySkuId: (skuId) => {
      const s = skuById.get(skuId);
      return s ? getOrientations(s) : [];
    },
    maxRelocations: 35,
  });

  if (movedIntoCavities > 0) {
    compactBoxesTowardBackWall(
      finalState.boxes,
      gap,
      spec.innerH,
      spec.innerW,
      spec.cornerCasting,
      input.avoidCornerCastings
    );
    syncBlocksAfterCompaction(finalState);

    // Top-up any remaining items into the newly freed front space near the door
    const anyLeft = Array.from(finalRem.values()).some((v) => v > 0);
    if (anyLeft) {
      let maxUsedX = 0;
      for (const b of finalState.boxes) {
        if (b.x + b.dx > maxUsedX) maxUsedX = b.x + b.dx;
      }
      const frontStartX = maxUsedX + gap;
      if (usableL - frontStartX >= 100) {
        finalState.spaces = [
          {
            x: frontStartX,
            y: 0,
            z: 0,
            l: usableL - frontStartX,
            h: usableH,
            w: usableW,
          },
        ];
        const hasCartonsLeft = Array.from(finalRem.entries()).some(
          ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
        );
        const hasBagsPresent = finalState.boxes.some((b) => b.cargoType === "bag");
        const topUpPhase: CargoType | "any" =
          !hasCartonsLeft && hasBagsPresent ? "bag" : "any";
        packPhaseIntoState(
          finalState,
          finalRem,
          skuById,
          input,
          topUpPhase,
          false,
          MULTI_START_STRATEGIES[MULTI_START_STRATEGIES.length - 1]
        );
      }
    }
  }

  return {
    state: finalState,
    remainingMap: finalRem,
    strategiesTried,
    winningStrategy,
  };
}

function finalizeContainer(
  state: PackSingleContainerState,
  containerIndex: number
): PackedContainer {
  const { spec, boxes, blocks } = state;

  const sortedForOrder = [...boxes].sort((a, b) => {
    const wallA = Math.floor(a.x / 100);
    const wallB = Math.floor(b.x / 100);
    if (wallA !== wallB) return wallA - wallB;
    if (a.x !== b.x) return a.x - b.x;
    if (a.y !== b.y) return a.y - b.y;
    return a.z - b.z;
  });
  sortedForOrder.forEach((b, i) => {
    b.loadOrder = i + 1;
  });

  let totalWeightKg = 0;
  let cargoVolMm3 = 0;
  let sumWX = 0;
  let sumWY = 0;
  let sumWZ = 0;
  let maxUsedL = 0;
  let maxUsedW = 0;
  let maxUsedH = 0;

  const skuCountMap = new Map<
    string,
    { skuId: string; skuName: string; color: string; cargoType: CargoType; count: number; dimsLabel: string }
  >();

  for (const b of boxes) {
    const w = b.weightKg > 0 ? b.weightKg : 1;
    totalWeightKg += b.weightKg;
    cargoVolMm3 += b.dx * b.dy * b.dz;
    sumWX += w * (b.x + b.dx / 2);
    sumWY += w * (b.y + b.dy / 2);
    sumWZ += w * (b.z + b.dz / 2);
    if (b.x + b.dx > maxUsedL) maxUsedL = b.x + b.dx;
    if (b.z + b.dz > maxUsedW) maxUsedW = b.z + b.dz;
    if (b.y + b.dy > maxUsedH) maxUsedH = b.y + b.dy;

    const existing = skuCountMap.get(b.skuId);
    if (existing) {
      existing.count++;
    } else {
      skuCountMap.set(b.skuId, {
        skuId: b.skuId,
        skuName: b.skuName,
        color: b.color,
        cargoType: b.cargoType,
        count: 1,
        dimsLabel: `${b.dx}×${b.dz}×${b.dy}`,
      });
    }
  }

  const totalWForCog = boxes.reduce((s, b) => s + (b.weightKg > 0 ? b.weightKg : 1), 0);
  const cogPct =
    totalWForCog > 0
      ? {
          x: (sumWX / totalWForCog / spec.innerL) * 100,
          y: (sumWY / totalWForCog / spec.innerH) * 100,
          z: (sumWZ / totalWForCog / spec.innerW) * 100,
        }
      : { x: 50, y: 0, z: 50 };

  const containerVolumeM3 = (spec.innerL * spec.innerW * spec.innerH) / 1e9;
  const cargoVolumeM3 = cargoVolMm3 / 1e9;
  const fillPct = containerVolumeM3 > 0 ? (cargoVolumeM3 / containerVolumeM3) * 100 : 0;
  const emptyVolumeM3 = Math.max(0, containerVolumeM3 - cargoVolumeM3);
  const doorGapMm = Math.max(0, spec.innerL - maxUsedL);

  const voids: VoidInfo[] = [];
  if (boxes.length > 0) {
    const heightBands = [0.25, 0.5, 0.75, 0.9].map((f) => Math.round(maxUsedH * f));
    const seenBand = new Set<string>();
    for (const h of heightBands) {
      let maxZAtH = 0;
      let maxXAtH = 0;
      for (const b of boxes) {
        if (b.y <= h && b.y + b.dy >= h) {
          if (b.z + b.dz > maxZAtH) maxZAtH = b.z + b.dz;
          if (b.x + b.dx > maxXAtH) maxXAtH = b.x + b.dx;
        }
      }
      if (maxZAtH > 0) {
        const wGap = spec.innerW - maxZAtH;
        const wKey = `w-${Math.round(wGap / 50)}`;
        if (wGap > 150 && !seenBand.has(wKey)) {
          seenBand.add(wKey);
          voids.push({ axis: "w", gapMm: wGap, atHeightMm: h, occupiedMm: maxZAtH });
        }
      }
      if (maxXAtH > 0) {
        const lGap = spec.innerL - maxXAtH;
        const lKey = `l-${Math.round(lGap / 200)}`;
        if (lGap > 150 && !seenBand.has(lKey)) {
          seenBand.add(lKey);
          voids.push({ axis: "l", gapMm: lGap, atHeightMm: h, occupiedMm: maxXAtH });
        }
      }
    }
  }

  return {
    index: containerIndex,
    spec,
    cargoMode: state.cargoMode,
    nylonDeductHMm: state.nylonDeductHMm,
    boxes,
    blocks,
    totalBoxes: boxes.length,
    totalWeightKg,
    cargoVolumeM3,
    containerVolumeM3,
    fillPct,
    emptyVolumeM3,
    cogPct,
    doorGapMm,
    maxUsedL,
    maxUsedW,
    maxUsedH,
    skuSummary: Array.from(skuCountMap.values()),
    voids,
  };
}

function packSequence(
  specs: ContainerSpec[],
  input: ContainerPlanInput,
  useMultiStart = true
): {
  states: PackSingleContainerState[];
  remainingMap: Map<string, number>;
  strategiesTried: number;
  winningStrategy: string;
} {
  const skuById = new Map<string, SkuInput>();
  const remainingMap = new Map<string, number>();
  for (const item of input.items) {
    if (item.quantity > 0 && item.lengthMm > 0 && item.widthMm > 0 && item.heightMm > 0) {
      skuById.set(item.id, item);
      remainingMap.set(item.id, Math.floor(item.quantity));
    }
  }

  const states: PackSingleContainerState[] = [];
  let totalStrategiesTried = 0;
  let lastWinningStrategy = MULTI_START_STRATEGIES[0].id;
  const perContBudgetMs = Math.max(80, Math.floor(220 / Math.max(1, specs.length)));

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];

    if (input.splitStrategy === "first-full-mix" && i === 0) {
      const state = createEmptyContainerState(spec, input);
      const firstBatch = new Map<string, number>();
      for (const item of input.items) {
        const rem = remainingMap.get(item.id) || 0;
        const req =
          item.firstContainerQty && item.firstContainerQty > 0
            ? Math.min(rem, item.firstContainerQty)
            : 0;
        if (req > 0) {
          firstBatch.set(item.id, req);
          remainingMap.set(item.id, rem - req);
        }
      }
      if (firstBatch.size > 0) {
        packIntoContainerState(state, firstBatch, skuById, input);
        for (const [id, left] of firstBatch.entries()) {
          if (left > 0) remainingMap.set(id, (remainingMap.get(id) || 0) + left);
        }
      }
      packIntoContainerState(state, remainingMap, skuById, input);
      states.push(state);
      totalStrategiesTried += 1;
    } else if (input.splitStrategy === "all-balanced" && specs.length > 1) {
      const remainingContainers = specs.length - i;
      const sliceBatch = new Map<string, number>();
      for (const [id, rem] of remainingMap.entries()) {
        if (rem > 0) {
          const share = Math.ceil(rem / remainingContainers);
          sliceBatch.set(id, share);
          remainingMap.set(id, rem - share);
        }
      }
      const opt = packIntoContainerOptimal(
        spec,
        sliceBatch,
        skuById,
        input,
        useMultiStart,
        perContBudgetMs
      );
      for (const [id, left] of opt.remainingMap.entries()) {
        if (left > 0) remainingMap.set(id, (remainingMap.get(id) || 0) + left);
      }
      states.push(opt.state);
      totalStrategiesTried += opt.strategiesTried;
      lastWinningStrategy = opt.winningStrategy;
    } else {
      const opt = packIntoContainerOptimal(
        spec,
        remainingMap,
        skuById,
        input,
        useMultiStart,
        perContBudgetMs
      );
      states.push(opt.state);
      remainingMap.clear();
      for (const [id, left] of opt.remainingMap.entries()) {
        remainingMap.set(id, left);
      }
      totalStrategiesTried += opt.strategiesTried;
      lastWinningStrategy = opt.winningStrategy;
    }

    const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
    if (!anyLeft) break;
  }

  return {
    states,
    remainingMap,
    strategiesTried: totalStrategiesTried,
    winningStrategy: lastWinningStrategy,
  };
}

function packSingleTypeUntilDone(
  typeId: ContainerTypeId,
  input: ContainerPlanInput,
  maxContainers = 20,
  useMultiStart = false
): {
  states: PackSingleContainerState[];
  remainingMap: Map<string, number>;
  strategiesTried: number;
  winningStrategy: string;
} {
  const spec = CONTAINER_SPECS[typeId];
  const skuById = new Map<string, SkuInput>();
  const remainingMap = new Map<string, number>();
  for (const item of input.items) {
    if (item.quantity > 0 && item.lengthMm > 0 && item.widthMm > 0 && item.heightMm > 0) {
      skuById.set(item.id, item);
      remainingMap.set(item.id, Math.floor(item.quantity));
    }
  }

  const states: PackSingleContainerState[] = [];
  let totalStrategiesTried = 0;
  let lastWinningStrategy = MULTI_START_STRATEGIES[0].id;

  for (let i = 0; i < maxContainers; i++) {
    const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
    if (!anyLeft) break;

    const beforeTotal = Array.from(remainingMap.values()).reduce((s, v) => s + v, 0);
    const opt = packIntoContainerOptimal(
      spec,
      remainingMap,
      skuById,
      input,
      useMultiStart,
      120
    );
    const afterTotal = Array.from(opt.remainingMap.values()).reduce((s, v) => s + v, 0);

    if (afterTotal === beforeTotal) break;
    states.push(opt.state);
    remainingMap.clear();
    for (const [id, left] of opt.remainingMap.entries()) {
      remainingMap.set(id, left);
    }
    totalStrategiesTried += opt.strategiesTried;
    lastWinningStrategy = opt.winningStrategy;
  }

  return {
    states,
    remainingMap,
    strategiesTried: totalStrategiesTried,
    winningStrategy: lastWinningStrategy,
  };
}

function selectAutoContainers(
  input: ContainerPlanInput,
  singleTypeCache: Map<
    ContainerTypeId,
    {
      states: PackSingleContainerState[];
      remainingMap: Map<string, number>;
      strategiesTried: number;
      winningStrategy: string;
    }
  >
): {
  states: PackSingleContainerState[];
  remainingMap: Map<string, number>;
  strategiesTried: number;
  winningStrategy: string;
} {
  const allowed: ContainerTypeId[] =
    input.allowedTypes.length > 0 ? input.allowedTypes : ["40HC"];

  type CandidateRes = {
    states: PackSingleContainerState[];
    remainingMap: Map<string, number>;
    strategiesTried: number;
    winningStrategy: string;
    unplacedCount: number;
    count: number;
    totalVol: number;
    specs: ContainerSpec[];
    typeId?: ContainerTypeId;
  };

  let best: CandidateRes | null = null;

  const isBetter = (a: CandidateRes, b: CandidateRes | null) => {
    if (!b) return true;
    return (
      a.unplacedCount < b.unplacedCount ||
      (a.unplacedCount === b.unplacedCount && a.count < b.count) ||
      (a.unplacedCount === b.unplacedCount && a.count === b.count && a.totalVol < b.totalVol)
    );
  };

  const toCandidate = (
    res: {
      states: PackSingleContainerState[];
      remainingMap: Map<string, number>;
      strategiesTried: number;
      winningStrategy: string;
    },
    typeId?: ContainerTypeId
  ): CandidateRes => {
    const unplacedCount = Array.from(res.remainingMap.values()).reduce((s, v) => s + v, 0);
    const count = res.states.length;
    const totalVol = res.states.reduce(
      (s, st) => s + (st.spec.innerL * st.spec.innerW * st.spec.innerH) / 1e9,
      0
    );
    return {
      ...res,
      unplacedCount,
      count,
      totalVol,
      specs: res.states.map((st) => st.spec),
      typeId,
    };
  };

  // Phase A: Fast screening across allowed types (populates singleTypeCache so comparisons avoid duplicate work)
  for (const typeId of allowed) {
    const fastRes = packSingleTypeUntilDone(typeId, input, 20, false);
    singleTypeCache.set(typeId, fastRes);
    const cand = toCandidate(fastRes, typeId);
    if (isBetter(cand, best)) best = cand;

    if (fastRes.states.length >= 2 && typeId !== "20DC" && allowed.includes("20DC")) {
      const mixedSpecs = [
        ...Array(fastRes.states.length - 1).fill(CONTAINER_SPECS[typeId]),
        CONTAINER_SPECS["20DC"],
      ];
      const mixedFast = packSequence(mixedSpecs, input, false);
      const mixedCand = toCandidate(mixedFast);
      if (isBetter(mixedCand, best)) best = mixedCand;
    }
  }

  if (!best || best.specs.length === 0) {
    return {
      states: [],
      remainingMap: new Map(),
      strategiesTried: 0,
      winningStrategy: MULTI_START_STRATEGIES[0].id,
    };
  }

  // Phase B: Run full Multi-Start optimization ONLY on the winning container sequence
  // (plus check if the next-smaller single container type can fit all with multi-start)
  const refined = packSequence(best.specs, input, true);
  const refinedCand = toCandidate(refined, best.typeId);
  if (isBetter(refinedCand, best) || refinedCand.unplacedCount <= best.unplacedCount) {
    best = refinedCand;
    if (best.typeId) {
      singleTypeCache.set(best.typeId, refined);
    }
  }

  return best;
}

function computeExtraFit(
  lastState: PackSingleContainerState | undefined,
  input: ContainerPlanInput
): ExtraFitItem[] {
  if (!lastState) return [];
  const results: ExtraFitItem[] = [];

  for (const sku of input.items) {
    if (sku.lengthMm <= 0 || sku.widthMm <= 0 || sku.heightMm <= 0) continue;

    const cloneState: PackSingleContainerState = {
      spec: lastState.spec,
      cargoMode: lastState.cargoMode,
      nylonDeductHMm: lastState.nylonDeductHMm,
      spaces: lastState.spaces.map((s) => ({ ...s })),
      blocks: lastState.blocks.map((b) => ({ ...b })),
      boxes: [],
      weightKg: lastState.weightKg,
      nextBlockId: 10000,
    };

    const testRem = new Map<string, number>([[sku.id, 5000]]);
    const skuMap = new Map<string, SkuInput>([[sku.id, sku]]);
    packPhaseIntoState(cloneState, testRem, skuMap, input, "any", false);

    const extraBoxes = cloneState.boxes.length;
    const { L, W, H } = getEffectiveSkuDims(sku);
    const extraVolumeM3 = (extraBoxes * L * W * H) / 1e9;
    results.push({
      skuId: sku.id,
      skuName: sku.name,
      color: sku.color,
      extraBoxes,
      extraVolumeM3,
    });
  }

  return results.sort((a, b) => b.extraVolumeM3 - a.extraVolumeM3);
}

function diagnoseUnplacedReason(
  sku: SkuInput,
  containers: PackedContainer[],
  input: ContainerPlanInput
): string {
  const last = containers[containers.length - 1];
  if (!last) return "Chưa chọn container";
  const { L, W, H } = getEffectiveSkuDims(sku);
  if (input.respectDoorFrame && (H > last.spec.doorH || Math.min(L, W) > last.spec.doorW)) {
    return "Không lọt khung cửa container";
  }
  if (input.checkPayload && last.totalWeightKg + sku.weightKg > last.spec.maxPayloadKg) {
    return "Chạm giới hạn tải trọng (Payload)";
  }
  return "Hết thể tích lòng container";
}

export function solveContainerPlan(input: ContainerPlanInput): ContainerPlanResult {
  const t0 = nowMs();

  let states: PackSingleContainerState[];
  let strategiesTried = 1;
  let winningStrategy = MULTI_START_STRATEGIES[0].id;

  const singleTypeCache = new Map<
    ContainerTypeId,
    {
      states: PackSingleContainerState[];
      remainingMap: Map<string, number>;
      strategiesTried: number;
      winningStrategy: string;
    }
  >();

  if (input.mode === "manual") {
    const manualSpecs: ContainerSpec[] = [];
    for (const typeId of CONTAINER_ORDER) {
      const cnt = Math.max(0, Math.floor(input.manualCounts[typeId] || 0));
      for (let i = 0; i < cnt; i++) {
        manualSpecs.push(CONTAINER_SPECS[typeId]);
      }
    }
    const res = packSequence(manualSpecs, input, true);
    states = res.states;
    strategiesTried = res.strategiesTried;
    winningStrategy = res.winningStrategy;
  } else {
    const res = selectAutoContainers(input, singleTypeCache);
    states = res.states;
    strategiesTried = res.strategiesTried;
    winningStrategy = res.winningStrategy;
  }

  const containers = states.map((st, idx) => finalizeContainer(st, idx + 1));

  // Build per-SKU packed vs unplaced breakdown
  const packedBySku = new Map<string, number>();
  for (const c of containers) {
    for (const s of c.skuSummary) {
      packedBySku.set(s.skuId, (packedBySku.get(s.skuId) || 0) + s.count);
    }
  }

  const unplaced: { skuId: string; skuName: string; remaining: number; reason?: string }[] = [];
  const skuBreakdown: SkuPlacementBreakdown[] = input.items.map((sku) => {
    const requestedQty = Math.max(0, Math.floor(sku.quantity || 0));
    const packedQty = packedBySku.get(sku.id) || 0;
    const unplacedQty = Math.max(0, requestedQty - packedQty);
    const { L, W, H } = getEffectiveSkuDims(sku);
    const reason = unplacedQty > 0 ? diagnoseUnplacedReason(sku, containers, input) : undefined;

    if (unplacedQty > 0) {
      unplaced.push({
        skuId: sku.id,
        skuName: sku.name,
        remaining: unplacedQty,
        reason,
      });
    }

    return {
      skuId: sku.id,
      skuName: sku.name,
      color: sku.color,
      cargoType: sku.cargoType ?? "carton",
      dimsLabel:
        sku.cargoType === "bag" && ((sku.compressionPct ?? 0) > 0 || (sku.bulgeMm ?? 0) > 0)
          ? `${sku.lengthMm}×${sku.widthMm}×${sku.heightMm} → hiệu dụng ${L}×${W}×${H} mm`
          : `${sku.lengthMm}×${sku.widthMm}×${sku.heightMm} mm`,
      requestedQty,
      packedQty,
      unplacedQty,
      unplacedReason: reason,
    };
  });

  const totalRequestedBoxes = skuBreakdown.reduce((s, x) => s + x.requestedQty, 0);
  const totalPlacedBoxes = containers.reduce((s, c) => s + c.totalBoxes, 0);
  const totalWeightKg = containers.reduce((s, c) => s + c.totalWeightKg, 0);
  const totalCargoVolumeM3 = containers.reduce((s, c) => s + c.cargoVolumeM3, 0);
  const totalContainerVolumeM3 = containers.reduce((s, c) => s + c.containerVolumeM3, 0);
  const overallFillPct =
    totalContainerVolumeM3 > 0 ? (totalCargoVolumeM3 / totalContainerVolumeM3) * 100 : 0;
  const totalEmptyVolumeM3 = Math.max(0, totalContainerVolumeM3 - totalCargoVolumeM3);

  const singleTypeComparisons: SingleTypeComparison[] = CONTAINER_ORDER.map((typeId) => {
    const res =
      singleTypeCache.get(typeId) ?? packSingleTypeUntilDone(typeId, input, 20, false);
    const unp = Array.from(res.remainingMap.values()).reduce((s, v) => s + v, 0);
    const cVol = res.states.reduce(
      (s, st) => s + (st.spec.innerL * st.spec.innerW * st.spec.innerH) / 1e9,
      0
    );
    const cargoVol = res.states.reduce(
      (s, st) => s + st.boxes.reduce((bs, b) => bs + b.dx * b.dy * b.dz, 0) / 1e9,
      0
    );
    return {
      typeId,
      label: CONTAINER_SPECS[typeId].shortName,
      count: res.states.length,
      fillPct: cVol > 0 ? (cargoVol / cVol) * 100 : 0,
      fitsAll: unp === 0 && res.states.length > 0,
      unplacedCount: unp,
    };
  });

  const extraFitInLastContainer = computeExtraFit(states[states.length - 1], input);

  const { warnings, safeChecks } = validateCtuPlan(
    input,
    containers,
    unplaced,
    singleTypeComparisons
  );

  // Add Charcoal mode safe check note
  const { mode, deductH } = getCharcoalDeductions(input);
  if (mode === "charcoal" && deductH > 0) {
    safeChecks.unshift(
      `Chế độ Hàng than: đã trừ hao ${deductH} mm (${deductH / 10} cm) chiều cao trần cho lớp bọc nilon trùm xung quanh.`
    );
  }

  const t1 = nowMs();

  return {
    containers,
    unplaced,
    skuBreakdown,
    allPlaced: unplaced.length === 0 && totalPlacedBoxes > 0,
    totalRequestedBoxes,
    totalPlacedBoxes,
    totalWeightKg,
    totalCargoVolumeM3,
    totalContainerVolumeM3,
    overallFillPct,
    totalEmptyVolumeM3,
    warnings,
    safeChecks,
    extraFitInLastContainer,
    singleTypeComparisons,
    computeMs: Math.round(t1 - t0),
    solverMeta: {
      strategiesTried,
      winningStrategy,
    },
  };
}
