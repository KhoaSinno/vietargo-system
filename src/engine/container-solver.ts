import { CONTAINER_ORDER, CONTAINER_SPECS } from "./constants";
import { validateCtuPlan } from "./ctu-validator";
import type {
  ContainerPlanInput,
  ContainerPlanResult,
  ContainerSpec,
  ContainerTypeId,
  ExtraFitItem,
  OrientationMode,
  PackedContainer,
  PlacedBlock,
  PlacedBox,
  SingleTypeComparison,
  SkuInput,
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

function getOrientations(sku: SkuInput): OrientationOption[] {
  const { lengthMm: L, widthMm: W, heightMm: H, orientation } = sku;
  const raw: OrientationOption[] = [];

  if (orientation === "fixed") {
    raw.push({ dx: L, dy: H, dz: W, label: "cố định" });
  } else if (orientation === "upright") {
    raw.push({ dx: L, dy: H, dz: W, label: "đứng như thường" });
    if (L !== W) {
      raw.push({ dx: W, dy: H, dz: L, label: "đứng xoay ngang 90°" });
    }
  } else {
    // rotatable: 6 orientations
    raw.push({ dx: L, dy: H, dz: W, label: "đứng như thường" });
    raw.push({ dx: W, dy: H, dz: L, label: "đứng xoay ngang 90°" });
    raw.push({ dx: L, dy: W, dz: H, label: "nằm nghiêng (rộng lên)" });
    raw.push({ dx: H, dy: W, dz: L, label: "nằm nghiêng xoay 90°" });
    raw.push({ dx: H, dy: L, dz: W, label: "dựng đứng (dài lên)" });
    raw.push({ dx: W, dy: L, dz: H, label: "dựng đứng xoay 90°" });
  }

  // Deduplicate identical (dx, dy, dz)
  const seen = new Set<string>();
  return raw.filter((o) => {
    const key = `${o.dx}x${o.dy}x${o.dz}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function passesDoorCheck(
  dx: number,
  dy: number,
  dz: number,
  spec: ContainerSpec,
  respectDoorFrame: boolean
): boolean {
  if (!respectDoorFrame) return true;
  // A carton passes through the door if its cross-section (dz x dy) fits doorW x doorH
  // (or rotated horizontally when carried in, as long as height <= doorH and min(dx,dz) <= doorW)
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
  const usableL = Math.max(0, spec.innerL - Math.max(0, input.doorClearanceMm));
  const usableW = input.respectDoorFrame ? Math.min(spec.innerW, spec.doorW + 12) : spec.innerW;
  const usableH = spec.innerH;

  return {
    spec,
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

function packIntoContainerState(
  state: PackSingleContainerState,
  remainingMap: Map<string, number>,
  skuById: Map<string, SkuInput>,
  input: ContainerPlanInput
): void {
  const gap = Math.max(0, input.gapMm);
  const gapV = Math.max(0, input.gapVMm);
  const maxPayload = input.checkPayload ? state.spec.maxPayloadKg : Infinity;

  // Sort SKUs: heavier boxes first (for lower CoG per CTU Code), then larger volume
  const skuOrder = Array.from(remainingMap.keys()).sort((a, b) => {
    const sa = skuById.get(a)!;
    const sb = skuById.get(b)!;
    if (sb.weightKg !== sa.weightKg) return sb.weightKg - sa.weightKg;
    const volA = sa.lengthMm * sa.widthMm * sa.heightMm;
    const volB = sb.lengthMm * sb.widthMm * sb.heightMm;
    return volB - volA;
  });

  const containerVolMm3 = state.spec.innerL * state.spec.innerW * state.spec.innerH;
  const initialRemainingVolMm3 = Array.from(remainingMap.entries()).reduce((acc, [id, q]) => {
    const s = skuById.get(id);
    return acc + (s ? q * s.lengthMm * s.widthMm * s.heightMm : 0);
  }, 0);
  const preferFlatLayers = initialRemainingVolMm3 < containerVolMm3 * 0.65;

  // Iteratively fill free spaces from back wall (x asc), bottom (y asc), left (z asc)
  let safetyGuard = 0;
  while (state.spaces.length > 0 && safetyGuard < 2000) {
    safetyGuard++;

    // Stop immediately when all requested SKUs are packed so remaining free spaces are preserved
    let anyRemaining = false;
    for (const v of remainingMap.values()) {
      if (v > 0) {
        anyRemaining = true;
        break;
      }
    }
    if (!anyRemaining) break;

    // Sort spaces: back wall first (x), then bottom (y), then left (z)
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

      // Find best (sku, orientation, nx, ny, nz) block for this space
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

        // Payload check for at least 1 box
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

          // Door frame height cap near the door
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

          // Apply stack limits (per-SKU and global)
          const stackLimit =
            sku.maxStack > 0 && input.globalMaxStack > 0
              ? Math.min(sku.maxStack, input.globalMaxStack)
              : sku.maxStack > 0
                ? sku.maxStack
                : input.globalMaxStack;

          if (stackLimit > 0) {
            // Estimate existing layers below space.y
            const layersBelow = Math.round(space.y / Math.max(1, orient.dy + gapV));
            maxNy = Math.min(maxNy, Math.max(0, stackLimit - layersBelow));
          }

          if (maxNx <= 0 || maxNy <= 0 || maxNz <= 0) continue;

          // Hybrid Layer-First / Wall-Building strategy:
          // When total remaining cargo fits comfortably in this container, prefer flat full-floor
          // layers (lower CoG, heavier cargo on bottom). When cargo is larger than 1 container,
          // prefer vertical wall-building from the back wall to preserve full-height length.
          let nx = maxNx;
          let ny = maxNy;
          let nz = maxNz;

          const layerCap = maxNx * maxNz;
          const wallCap = maxNy * maxNz;

          if (nx * ny * nz > maxQty) {
            if (preferFlatLayers) {
              if (maxQty >= layerCap) {
                ny = Math.floor(maxQty / layerCap);
                nx = maxNx;
                nz = maxNz;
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
                nx = Math.floor(maxQty / wallCap);
                ny = maxNy;
                nz = maxNz;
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

          // Check corner casting collision; if hit, reduce ny by 1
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
          const widthEfficiency = spanW / Math.max(1, space.w);
          const heightEfficiency = spanH / Math.max(1, space.h);
          // Score favors larger volume packed, higher width fill (reduces lateral voids), and lower y
          const score = blockVol * (0.65 + 0.25 * widthEfficiency + 0.1 * heightEfficiency);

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

      if (!bestCandidate) {
        // Nothing fits in this space
        state.spaces.splice(sIdx, 1);
        sIdx--;
        continue;
      }

      // Place the winning block!
      const { sku, orient, nx, ny, nz, count, spanL, spanH, spanW } = bestCandidate;
      const blockId = state.nextBlockId++;

      state.blocks.push({
        blockId,
        skuId: sku.id,
        skuName: sku.name,
        color: sku.color,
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
              loadOrder: 0, // assigned after all blocks placed
              skuId: sku.id,
              skuName: sku.name,
              color: sku.color,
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

      // Remove used space and split remaining orthogonal subspaces (guillotine split)
      state.spaces.splice(sIdx, 1);

      const usedLWithGap = spanL + gap;
      const usedWWithGap = spanW + gap;
      const usedHWithGap = spanH + gapV;

      // 1. Space directly ON TOP of this block (strictly supported by block footprint)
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

      // 2. Space BESIDE this block along Z (same x..x+spanL, full remaining height)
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

      // 3. Space IN FRONT of this block along X (towards door)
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

function finalizeContainer(
  state: PackSingleContainerState,
  containerIndex: number
): PackedContainer {
  const { spec, boxes, blocks } = state;

  // Sort boxes by realistic warehouse loading order:
  // wall-by-wall from back (x) -> bottom-to-top (y) -> left-to-right (z)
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
    { skuId: string; skuName: string; color: string; count: number; dimsLabel: string }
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

  // Detect major horizontal voids at distinct height bands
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
      // Pack requested firstContainerQty first, then fill with remaining
      const firstBatch = new Map<string, number>();
      for (const item of input.items) {
        const rem = remainingMap.get(item.id) || 0;
        const req = item.firstContainerQty && item.firstContainerQty > 0 ? Math.min(rem, item.firstContainerQty) : 0;
        if (req > 0) {
          firstBatch.set(item.id, req);
          remainingMap.set(item.id, rem - req);
        }
      }
      if (firstBatch.size > 0) {
        packIntoContainerState(state, firstBatch, skuById, input);
        // Return any unplaced from firstBatch back to remainingMap
        for (const [id, left] of firstBatch.entries()) {
          if (left > 0) remainingMap.set(id, (remainingMap.get(id) || 0) + left);
        }
      }
      // Fill any remaining space in first container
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

    if (afterTotal === beforeTotal) {
      // No progress possible (box too big or payload 0)
      break;
    }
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

  // Evaluate each single allowed type, plus mixed (e.g. N * largest + 1 * smaller)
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

    // If multiple containers needed and 20DC is allowed, test replacing last container with 20DC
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

    // Clone remaining spaces & weight of lastState
    const cloneState: PackSingleContainerState = {
      spec: lastState.spec,
      spaces: lastState.spaces.map((s) => ({ ...s })),
      blocks: [],
      boxes: [],
      weightKg: lastState.weightKg,
      nextBlockId: 10000,
    };

    const testRem = new Map<string, number>([[sku.id, 5000]]);
    const skuMap = new Map<string, SkuInput>([[sku.id, sku]]);
    packIntoContainerState(cloneState, testRem, skuMap, input);

    const extraBoxes = cloneState.boxes.length;
    const extraVolumeM3 = (extraBoxes * sku.lengthMm * sku.widthMm * sku.heightMm) / 1e9;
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

  const skuById = new Map(input.items.map((i) => [i.id, i]));
  const unplaced: { skuId: string; skuName: string; remaining: number; reason?: string }[] = [];
  for (const [id, rem] of remainingMap.entries()) {
    if (rem > 0) {
      const sku = skuById.get(id);
      unplaced.push({
        skuId: id,
        skuName: sku?.name || id,
        remaining: rem,
      });
    }
  }

  const totalRequestedBoxes = input.items.reduce(
    (s, i) => s + Math.max(0, Math.floor(i.quantity || 0)),
    0
  );
  const totalPlacedBoxes = containers.reduce((s, c) => s + c.totalBoxes, 0);
  const totalWeightKg = containers.reduce((s, c) => s + c.totalWeightKg, 0);
  const totalCargoVolumeM3 = containers.reduce((s, c) => s + c.cargoVolumeM3, 0);
  const totalContainerVolumeM3 = containers.reduce((s, c) => s + c.containerVolumeM3, 0);
  const overallFillPct =
    totalContainerVolumeM3 > 0 ? (totalCargoVolumeM3 / totalContainerVolumeM3) * 100 : 0;
  const totalEmptyVolumeM3 = Math.max(0, totalContainerVolumeM3 - totalCargoVolumeM3);

  // Compute "If using only 1 container type" comparison table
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

  // Compute extra fit in last container
  const extraFitInLastContainer = computeExtraFit(states[states.length - 1], input);

  // CTU Code validation
  const { warnings, safeChecks } = validateCtuPlan(
    input,
    containers,
    unplaced,
    singleTypeComparisons
  );

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    containers,
    unplaced,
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
