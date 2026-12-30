import { CONTAINER_ORDER, CONTAINER_SPECS } from "./constants";
import { validateCtuPlan } from "./ctu-validator";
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

interface FreeSpace {
  x: number;
  y: number;
  z: number;
  l: number;
  h: number;
  w: number;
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

function getCharcoalDeductions(input: ContainerPlanInput): {
  mode: CargoMode;
  deductL: number;
  deductW: number;
  deductH: number;
} {
  const mode: CargoMode = input.cargoMode ?? "standard";
  if (mode !== "charcoal") {
    return { mode: "standard", deductL: 0, deductW: 0, deductH: 0 };
  }
  return {
    mode: "charcoal",
    deductL: Math.max(0, input.nylonDeductLMm ?? 0),
    deductW: Math.max(0, input.nylonDeductWMm ?? 0),
    deductH: Math.max(0, input.nylonDeductHMm ?? 200),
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
  const { mode, deductL, deductW, deductH } = getCharcoalDeductions(input);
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

function mergeAdjacentSpaces(spaces: FreeSpace[], gap: number): FreeSpace[] {
  const valid = spaces.filter((s) => s.l > 10 && s.h > 10 && s.w > 10);
  const tol = 2;
  let merged = true;
  let guard = 0;

  while (merged && guard < 100) {
    merged = false;
    guard++;
    for (let i = 0; i < valid.length; i++) {
      for (let j = i + 1; j < valid.length; j++) {
        const a = valid[i];
        const b = valid[j];

        // Merge along X if (y, h, z, w) match and X-intervals touch/overlap
        if (
          Math.abs(a.y - b.y) <= tol &&
          Math.abs(a.h - b.h) <= tol &&
          Math.abs(a.z - b.z) <= tol &&
          Math.abs(a.w - b.w) <= tol
        ) {
          const aEnd = a.x + a.l;
          const bEnd = b.x + b.l;
          if (a.x <= bEnd + gap + tol && b.x <= aEnd + gap + tol) {
            const newX = Math.min(a.x, b.x);
            const newEnd = Math.max(aEnd, bEnd);
            valid[i] = { ...a, x: newX, l: newEnd - newX };
            valid.splice(j, 1);
            merged = true;
            break;
          }
        }

        // Merge along Z if (x, l, y, h) match and Z-intervals touch/overlap
        if (
          Math.abs(a.x - b.x) <= tol &&
          Math.abs(a.l - b.l) <= tol &&
          Math.abs(a.y - b.y) <= tol &&
          Math.abs(a.h - b.h) <= tol
        ) {
          const aEnd = a.z + a.w;
          const bEnd = b.z + b.w;
          if (a.z <= bEnd + gap + tol && b.z <= aEnd + gap + tol) {
            const newZ = Math.min(a.z, b.z);
            const newEnd = Math.max(aEnd, bEnd);
            valid[i] = { ...a, z: newZ, w: newEnd - newZ };
            valid.splice(j, 1);
            merged = true;
            break;
          }
        }
      }
      if (merged) break;
    }
  }

  // Remove any space fully contained in another space
  return valid.filter((s, idx) => {
    for (let k = 0; k < valid.length; k++) {
      if (k === idx) continue;
      const o = valid[k];
      if (
        s.x >= o.x - tol &&
        s.y >= o.y - tol &&
        s.z >= o.z - tol &&
        s.x + s.l <= o.x + o.l + tol &&
        s.y + s.h <= o.y + o.h + tol &&
        s.z + s.w <= o.z + o.w + tol
      ) {
        return false;
      }
    }
    return true;
  });
}

function packPhaseIntoState(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput,
  allowedCargoType: CargoType | "any",
  preferFlatLayers: boolean
): void {
  const gap = Math.max(0, input.gapMm);
  const gapV = Math.max(0, input.gapVMm);
  const maxPayload = input.checkPayload ? state.spec.maxPayloadKg : Infinity;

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
      if (sb.weightKg !== sa.weightKg) return sb.weightKg - sa.weightKg;
      const volA = sa.lengthMm * sa.widthMm * sa.heightMm;
      const volB = sb.lengthMm * sb.widthMm * sb.heightMm;
      return volB - volA;
    });

  if (skuOrder.length === 0) return;

  let safetyGuard = 0;
  while (state.spaces.length > 0 && safetyGuard < 2000) {
    safetyGuard++;

    let anyRemaining = false;
    for (const id of skuOrder) {
      if ((remainingMap.get(id) || 0) > 0) {
        anyRemaining = true;
        break;
      }
    }
    if (!anyRemaining) break;

    state.spaces = mergeAdjacentSpaces(state.spaces, gap);

    state.spaces.sort((a, b) => {
      if (a.x !== b.x) return a.x - b.x;
      if (a.y !== b.y) return a.y - b.y;
      return a.z - b.z;
    });

    let placedInPass = false;

    for (let sIdx = 0; sIdx < state.spaces.length; sIdx++) {
      const space = state.spaces[sIdx];
      if (space.l <= 0 || space.h <= 0 || space.w <= 0) {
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

          const maxNx = Math.floor((space.l + gap) / (orient.dx + gap));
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
            // When reserving a side strip for rotated columns of this SKU, size nx using the
            // combined wall capacity so the main block stays compact (back-to-front) instead of
            // stretching thin down the entire container length.
            const effectiveWallCols = sideCols > 0 ? targetNz + sideCols : targetNz;
            const wallCap = maxNy * effectiveWallCols;

            if (nx * ny * effectiveWallCols > maxQty) {
              if (preferFlatLayers) {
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
            const wallDensity = effectiveWidthEfficiency * 0.72 + heightEfficiency * 0.28;
            // Weight combined footprint so reserving a rotated side strip is rewarded fairly
            const footprintMultiplier =
              sideBonusW > 0 ? Math.min(1.25, (spanW + sideBonusW) / Math.max(1, spanW)) : 1;
            const score = blockVol * footprintMultiplier * (0.3 + 0.7 * wallDensity * wallDensity);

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

      state.spaces.splice(sIdx, 1);

      const usedLWithGap = spanL + gap;
      const usedWWithGap = spanW + gap;
      const usedHWithGap = spanH + gapV;

      // 1. Space directly ON TOP of this block
      if (space.h - usedHWithGap > 10) {
        state.spaces.push({
          x: space.x,
          y: space.y + usedHWithGap,
          z: space.z,
          l: spanL,
          h: space.h - usedHWithGap,
          w: spanW,
        });
      }

      // 2. Space BESIDE this block along Z
      if (space.w - usedWWithGap > 10) {
        state.spaces.push({
          x: space.x,
          y: space.y,
          z: space.z + usedWWithGap,
          l: spanL,
          h: space.h,
          w: space.w - usedWWithGap,
        });
      }

      // 3. Space IN FRONT of this block along X (toward door)
      if (space.l - usedLWithGap > 10) {
        state.spaces.push({
          x: space.x + usedLWithGap,
          y: space.y,
          z: space.z,
          l: space.l - usedLWithGap,
          h: space.h,
          w: space.w,
        });
      }

      placedInPass = true;
      break;
    }

    if (!placedInPass) break;
  }
}

function packIntoContainerState(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput
): void {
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
    packPhaseIntoState(state, remainingMap, skuById, input, "carton", false);

    // Clean zone boundary before Phase 2:
    // Prevent soft PP bags from being wedged into narrow side slits beside cartons at the back wall.
    const gap = Math.max(0, input.gapMm);
    const cartonMaxX = state.boxes.reduce(
      (maxX, b) => (b.cargoType === "carton" ? Math.max(maxX, b.x + b.dx) : maxX),
      0
    );

    if (cartonMaxX > 0) {
      const cleanedSpaces: FreeSpace[] = [];
      for (const sp of state.spaces) {
        if (sp.y === 0 && sp.x < cartonMaxX - 5) {
          // Enforce clean "Thùng ở trong, Bao ở ngoài" boundary on the floor:
          // Never wedge soft bags into side strips inside the carton zone.
          if (sp.x + sp.l > cartonMaxX + gap + 50) {
            cleanedSpaces.push({
              ...sp,
              x: cartonMaxX + gap,
              l: sp.x + sp.l - (cartonMaxX + gap),
            });
          }
          continue;
        }
        cleanedSpaces.push(sp);
      }
      state.spaces = mergeAdjacentSpaces(cleanedSpaces, gap);
    }

    // Phase 2: Pack soft bags cleanly in the outer zone (toward door) & on wide flat decks.
    packPhaseIntoState(state, remainingMap, skuById, input, "bag", false);
  } else {
    const preferFlatLayers = initialRemainingVolMm3 < containerVolMm3 * 0.65;
    packPhaseIntoState(state, remainingMap, skuById, input, "any", preferFlatLayers);
  }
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
  input: ContainerPlanInput
): {
  states: PackSingleContainerState[];
  remainingMap: Map<string, number>;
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

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const state = createEmptyContainerState(spec, input);

    if (input.splitStrategy === "first-full-mix" && i === 0) {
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
      packIntoContainerState(state, sliceBatch, skuById, input);
      for (const [id, left] of sliceBatch.entries()) {
        if (left > 0) remainingMap.set(id, (remainingMap.get(id) || 0) + left);
      }
    } else {
      packIntoContainerState(state, remainingMap, skuById, input);
    }

    states.push(state);

    const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
    if (!anyLeft) break;
  }

  return { states, remainingMap };
}

function packSingleTypeUntilDone(
  typeId: ContainerTypeId,
  input: ContainerPlanInput,
  maxContainers = 20
): {
  states: PackSingleContainerState[];
  remainingMap: Map<string, number>;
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
  for (let i = 0; i < maxContainers; i++) {
    const anyLeft = Array.from(remainingMap.values()).some((v) => v > 0);
    if (!anyLeft) break;

    const state = createEmptyContainerState(spec, input);
    const beforeTotal = Array.from(remainingMap.values()).reduce((s, v) => s + v, 0);
    packIntoContainerState(state, remainingMap, skuById, input);
    const afterTotal = Array.from(remainingMap.values()).reduce((s, v) => s + v, 0);

    if (afterTotal === beforeTotal) break;
    states.push(state);
  }

  return { states, remainingMap };
}

function selectAutoContainers(input: ContainerPlanInput): {
  states: PackSingleContainerState[];
  remainingMap: Map<string, number>;
} {
  const allowed: ContainerTypeId[] =
    input.allowedTypes.length > 0 ? input.allowedTypes : ["40HC"];

  let best: {
    states: PackSingleContainerState[];
    remainingMap: Map<string, number>;
    unplacedCount: number;
    count: number;
    totalVol: number;
  } | null = null;

  const evaluateCandidate = (res: {
    states: PackSingleContainerState[];
    remainingMap: Map<string, number>;
  }) => {
    const unplacedCount = Array.from(res.remainingMap.values()).reduce((s, v) => s + v, 0);
    const count = res.states.length;
    const totalVol = res.states.reduce(
      (s, st) => s + (st.spec.innerL * st.spec.innerW * st.spec.innerH) / 1e9,
      0
    );

    if (
      !best ||
      unplacedCount < best.unplacedCount ||
      (unplacedCount === best.unplacedCount && count < best.count) ||
      (unplacedCount === best.unplacedCount && count === best.count && totalVol < best.totalVol)
    ) {
      best = { ...res, unplacedCount, count, totalVol };
    }
  };

  for (const typeId of allowed) {
    const res = packSingleTypeUntilDone(typeId, input);
    evaluateCandidate(res);

    if (res.states.length >= 2 && typeId !== "20DC" && allowed.includes("20DC")) {
      const mixedSpecs = [
        ...Array(res.states.length - 1).fill(CONTAINER_SPECS[typeId]),
        CONTAINER_SPECS["20DC"],
      ];
      evaluateCandidate(packSequence(mixedSpecs, input));
    }
  }

  return best ?? { states: [], remainingMap: new Map() };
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
      blocks: [],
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
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

  let states: PackSingleContainerState[];
  let remainingMap: Map<string, number>;

  if (input.mode === "manual") {
    const manualSpecs: ContainerSpec[] = [];
    for (const typeId of CONTAINER_ORDER) {
      const cnt = Math.max(0, Math.floor(input.manualCounts[typeId] || 0));
      for (let i = 0; i < cnt; i++) {
        manualSpecs.push(CONTAINER_SPECS[typeId]);
      }
    }
    const res = packSequence(manualSpecs, input);
    states = res.states;
    remainingMap = res.remainingMap;
  } else {
    const res = selectAutoContainers(input);
    states = res.states;
    remainingMap = res.remainingMap;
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
    const res = packSingleTypeUntilDone(typeId, input);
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

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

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
  };
}
