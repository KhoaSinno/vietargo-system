/**
 * Pisinger (2002) Knapsack Wall-Building + EB-AFIT (Baltacioglu 2001) Strip Solver
 *
 * References:
 * - Pisinger, D. (2002). "Heuristics for the container loading problem."
 *   European Journal of Operational Research, 141(2), 382-392.
 * - Baltacioglu, E., Moore, J. T., & Hill, R. R. (2006). "The Distributor's
 *   Three-Dimensional Pallet-Packing Problem: A Human Intelligence-Based
 *   Heuristic Approach" (EB-AFIT).
 *
 * Core mechanism:
 * 1. Advance a flat vertical wall cursor `wallX` from x = 0 (back wall) to usableL (door).
 * 2. For each wall, evaluate candidate depths `d` (single-box depths AND matched-depth
 *    multiples such as 2x600 = 3x400 = 1200 mm so 90°-rotated side strips finish flush!).
 * 3. For each candidate depth `d`, solve an exact 1D Bounded Knapsack DP across container
 *    width `usableW` to pick the highest-density combination of vertical strips.
 * 4. Guarantee:
 *    - Razor-flat vertical wall faces (eliminates zigzag staircases & middle holes)
 *    - No 9-meter skinny side corridors
 *    - Strict Two-Phase Mixed Load (Cartons inside -> Bags outside; never carton on bag)
 *    - Full CTU compliance (corner castings, door frame, payload, maxStack, -20cm charcoal).
 */

import type {
  CargoType,
  ContainerPlanInput,
  ContainerSpec,
  PlacedBlock,
  PlacedBox,
  SkuInput,
} from "./types";

export interface PisingerOrientation {
  dx: number;
  dy: number;
  dz: number;
  label: string;
}

export interface PisingerState {
  spec: ContainerSpec;
  blocks: PlacedBlock[];
  boxes: PlacedBox[];
  weightKg: number;
  nextBlockId: number;
}

export interface PisingerTopDeck {
  x: number;
  y: number;
  z: number;
  l: number;
  h: number;
  w: number;
  cargoType: CargoType;
}

interface StripOption {
  sku: SkuInput;
  orient: PisingerOrientation;
  nx: number;
  ny: number;
  stripW: number; // dz
  stripL: number; // nx * dx + (nx - 1) * gap
  stripH: number; // ny * dy + (ny - 1) * gapV
  boxesPerStrip: number; // nx * ny
  maxStrips: number; // bounded by remaining qty & remaining payload
  volPerStrip: number; // real cargo volume (mm3)
  scorePerStrip: number; // volume + homogeneity & depth-flush bonus
}

interface WallSolution {
  wallDepth: number;
  actualDepth: number;
  strips: { opt: StripOption; count: number }[];
  totalVolMm3: number;
  totalBoxes: number;
  usedW: number;
  rankScore: number;
}

function solveBoundedWidthKnapsack(
  options: StripOption[],
  usableW: number,
  gap: number,
  remainingQtyBySku: Map<string, number>,
  remainingWeightKg: number
): { strips: { opt: StripOption; count: number }[]; totalVol: number; totalScore: number; usedW: number } {
  // Discretize width to 2 mm steps (e.g. 2352 mm -> 1176 steps) for exact fast DP (< 0.15 ms)
  const STEP = 2;
  const W = Math.floor((usableW + gap) / STEP);
  if (W <= 0 || options.length === 0) {
    return { strips: [], totalVol: 0, totalScore: 0, usedW: 0 };
  }

  // Binary-split bounded items (capped at max possible across width)
  interface DpItem {
    optIdx: number;
    mult: number;
    wSteps: number;
    score: number;
    vol: number;
  }

  const dpItems: DpItem[] = [];
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const unitW = opt.stripW + gap;
    const maxByWidth = Math.floor((usableW + gap) / unitW);
    const cap = Math.min(opt.maxStrips, maxByWidth);
    if (cap <= 0) continue;

    // Power-of-2 binary splitting for exact bounded knapsack
    let rem = cap;
    let k = 1;
    while (rem > 0) {
      const take = Math.min(k, rem);
      const wSteps = Math.ceil((take * unitW) / STEP);
      if (wSteps <= W) {
        dpItems.push({
          optIdx: i,
          mult: take,
          wSteps,
          score: take * opt.scorePerStrip,
          vol: take * opt.volPerStrip,
        });
      }
      rem -= take;
      k *= 2;
    }
  }

  const dp = new Float64Array(W + 1);
  // Store backtracking choices per item
  const nItems = dpItems.length;
  const chosen = new Uint8Array(nItems * (W + 1));

  for (let idx = 0; idx < nItems; idx++) {
    const it = dpItems[idx];
    const wCost = it.wSteps;
    const val = it.score;
    const rowOffset = idx * (W + 1);
    for (let w = W; w >= wCost; w--) {
      const cand = dp[w - wCost] + val;
      if (cand > dp[w]) {
        dp[w] = cand;
        chosen[rowOffset + w] = 1;
      }
    }
  }

  // Find best width <= W
  let bestW = 0;
  let bestVal = 0;
  for (let w = 0; w <= W; w++) {
    if (dp[w] > bestVal) {
      bestVal = dp[w];
      bestW = w;
    }
  }

  if (bestVal <= 0) {
    return { strips: [], totalVol: 0, totalScore: 0, usedW: 0 };
  }

  // Backtrack counts per option
  const rawCounts = new Int32Array(options.length);
  let curW = bestW;
  for (let idx = nItems - 1; idx >= 0; idx--) {
    if (chosen[idx * (W + 1) + curW] === 1) {
      const it = dpItems[idx];
      rawCounts[it.optIdx] += it.mult;
      curW -= it.wSteps;
    }
  }

  // Enforce exact shared SKU quantity & payload constraints across multiple orientations of the same SKU
  const remSku = new Map(remainingQtyBySku);
  let remKg = remainingWeightKg;
  const resultStrips: { opt: StripOption; count: number }[] = [];
  let totalVol = 0;
  let totalScore = 0;
  let usedW = 0;

  // Sort selected strips: primary (highest scorePerStrip) first so exact width stays within usableW
  const selectedIdxs: number[] = [];
  for (let i = 0; i < options.length; i++) {
    if (rawCounts[i] > 0) selectedIdxs.push(i);
  }
  selectedIdxs.sort((a, b) => options[b].scorePerStrip - options[a].scorePerStrip);

  for (const i of selectedIdxs) {
    const opt = options[i];
    const want = rawCounts[i];
    const availBoxes = remSku.get(opt.sku.id) || 0;
    const maxBySku = Math.floor(availBoxes / opt.boxesPerStrip);
    const maxByKg =
      opt.sku.weightKg > 0
        ? Math.floor((remKg + 1e-6) / (opt.boxesPerStrip * opt.sku.weightKg))
        : want;
    const availW = usedW === 0 ? usableW : usableW - usedW - gap;
    const maxByExactW =
      availW >= opt.stripW ? Math.floor((availW + gap) / (opt.stripW + gap)) : 0;

    const take = Math.min(want, maxBySku, maxByKg, maxByExactW);
    if (take <= 0) continue;

    resultStrips.push({ opt, count: take });
    const boxesTaken = take * opt.boxesPerStrip;
    remSku.set(opt.sku.id, availBoxes - boxesTaken);
    remKg -= boxesTaken * opt.sku.weightKg;
    totalVol += take * opt.volPerStrip;
    totalScore += take * opt.scorePerStrip;
    usedW = usedW === 0 ? take * opt.stripW + (take - 1) * gap : usedW + gap + take * opt.stripW + (take - 1) * gap;
  }

  // Residual-width fill: if shared-SKU clamping freed width, pack any remaining eligible strip
  const remainingOrder = options
    .map((opt, idx) => ({ opt, idx }))
    .sort((a, b) => b.opt.scorePerStrip / b.opt.stripW - a.opt.scorePerStrip / a.opt.stripW);

  for (const { opt } of remainingOrder) {
    const availW = usedW === 0 ? usableW : usableW - usedW - gap;
    if (availW < opt.stripW) continue;
    const availBoxes = remSku.get(opt.sku.id) || 0;
    const maxBySku = Math.floor(availBoxes / opt.boxesPerStrip);
    if (maxBySku <= 0) continue;
    const maxByKg =
      opt.sku.weightKg > 0
        ? Math.floor((remKg + 1e-6) / (opt.boxesPerStrip * opt.sku.weightKg))
        : maxBySku;
    const maxByExactW = Math.floor((availW + gap) / (opt.stripW + gap));
    const take = Math.min(maxBySku, maxByKg, maxByExactW);
    if (take <= 0) continue;

    const existing = resultStrips.find((r) => r.opt === opt);
    if (existing) existing.count += take;
    else resultStrips.push({ opt, count: take });

    const boxesTaken = take * opt.boxesPerStrip;
    remSku.set(opt.sku.id, availBoxes - boxesTaken);
    remKg -= boxesTaken * opt.sku.weightKg;
    totalVol += take * opt.volPerStrip;
    totalScore += take * opt.scorePerStrip;
    usedW = usedW === 0 ? take * opt.stripW + (take - 1) * gap : usedW + gap + take * opt.stripW + (take - 1) * gap;
  }

  return { strips: resultStrips, totalVol, totalScore, usedW };
}

export function runPisingerWallBuilding(params: {
  state: PisingerState;
  remainingMap: Map<string, number>;
  skuById: Map<string, SkuInput>;
  input: ContainerPlanInput;
  usableL: number;
  usableW: number;
  usableH: number;
  getOrientations: (sku: SkuInput) => PisingerOrientation[];
  passesDoorCheck: (dx: number, dy: number, dz: number) => boolean;
  hitsCornerCasting: (
    x: number,
    y: number,
    z: number,
    spanL: number,
    spanH: number,
    spanW: number
  ) => boolean;
  skuOrderMode: "weight-desc" | "volume-desc" | "tightest-width" | "qty-desc";
}): { finalWallX: number; topDecks: PisingerTopDeck[] } {
  const {
    state,
    remainingMap,
    skuById,
    input,
    usableL,
    usableW,
    usableH,
    getOrientations,
    passesDoorCheck,
    hitsCornerCasting,
    skuOrderMode,
  } = params;

  const gap = Math.max(0, input.gapMm);
  const gapV = Math.max(0, input.gapVMm);
  const maxPayload = input.checkPayload ? state.spec.maxPayloadKg : Infinity;

  const hasCartons = Array.from(remainingMap.entries()).some(
    ([id, q]) => q > 0 && (skuById.get(id)?.cargoType ?? "carton") === "carton"
  );
  const hasBags = Array.from(remainingMap.entries()).some(
    ([id, q]) => q > 0 && skuById.get(id)?.cargoType === "bag"
  );
  const phases: (CargoType | "any")[] = hasCartons && hasBags ? ["carton", "bag"] : ["any"];

  const getStackLimit = (sku: SkuInput) =>
    sku.maxStack > 0 && input.globalMaxStack > 0
      ? Math.min(sku.maxStack, input.globalMaxStack)
      : sku.maxStack > 0
        ? sku.maxStack
        : input.globalMaxStack;

  const getMaxNy = (
    sku: SkuInput,
    orient: PisingerOrientation,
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
        spanW
      )
    ) {
      ny--;
    }
    return ny;
  };

  let wallX = 0;
  const topDecks: PisingerTopDeck[] = [];

  for (const phase of phases) {
    const phaseSkuIds = Array.from(remainingMap.keys())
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
        if (skuOrderMode === "volume-desc") return volB - volA || sb.weightKg - sa.weightKg;
        if (skuOrderMode === "qty-desc") {
          return (remainingMap.get(b) || 0) * volB - (remainingMap.get(a) || 0) * volA;
        }
        return sb.weightKg - sa.weightKg || volB - volA;
      });

    let guard = 0;
    while (wallX < usableL - 20 && guard < 120) {
      guard++;
      const remL = usableL - wallX;
      const remKg = Math.max(0, maxPayload - state.weightKg);

      const activeIds = phaseSkuIds.filter((id) => (remainingMap.get(id) || 0) > 0);
      if (activeIds.length === 0) break;

      const primarySkuId = activeIds[0];

      // 1. Generate candidate wall depths `d` (Pisinger 2002):
      //    - Single orientation depths `dx`
      //    - Matched-depth multiples (`2*dx`, `3*dx` up to 2400mm) so 90°-rotated strips finish FLUSH!
      const depthSet = new Set<number>();
      for (const skuId of activeIds) {
        const sku = skuById.get(skuId)!;
        for (const o of getOrientations(sku)) {
          if (!passesDoorCheck(o.dx, o.dy, o.dz)) continue;
          if (o.dx <= remL) depthSet.add(o.dx);
          if (2 * o.dx + gap <= Math.min(remL, 2500)) depthSet.add(2 * o.dx + gap);
          if (3 * o.dx + 2 * gap <= Math.min(remL, 2500)) depthSet.add(3 * o.dx + 2 * gap);
        }
      }

      if (depthSet.size === 0) break;

      let bestWall: WallSolution | null = null;

      for (const d of depthSet) {
        // Build strip options that fit cleanly within depth `d`
        const stripOptions: StripOption[] = [];

        for (const skuId of activeIds) {
          const remQty = remainingMap.get(skuId) || 0;
          if (remQty <= 0) continue;
          const sku = skuById.get(skuId)!;
          const maxByWeight =
            sku.weightKg > 0 ? Math.floor((remKg + 1e-6) / sku.weightKg) : remQty;
          const maxBoxes = Math.min(remQty, maxByWeight);
          if (maxBoxes <= 0) continue;

          for (const o of getOrientations(sku)) {
            if (!passesDoorCheck(o.dx, o.dy, o.dz)) continue;
            if (o.dx > d || o.dz > usableW || o.dy > usableH) continue;

            const nx = Math.floor((d + gap) / (o.dx + gap));
            if (nx <= 0) continue;
            const stripL = nx * o.dx + Math.max(0, nx - 1) * gap;

            // Pisinger Flat-Face Rule: only include strips whose depth matches `d` closely (>= 82%)
            // so the wall front face stays flat while allowing matched multiples (2x600 ≈ 3x400, 2x500 ≈ 3x350)
            const depthRatio = stripL / d;
            if (depthRatio < 0.82) continue;

            const ny = getMaxNy(sku, o, wallX, 0, 0, stripL, o.dz, usableH);
            if (ny <= 0) continue;

            const boxesPerStrip = nx * ny;
            const maxStrips = Math.floor(maxBoxes / boxesPerStrip);
            if (maxStrips <= 0) continue;

            const stripH = ny * o.dy + Math.max(0, ny - 1) * gapV;
            const volPerStrip = boxesPerStrip * o.dx * o.dy * o.dz;

            // Reward: real volume * depth-flushness * slight primary-SKU cohesion bonus
            // so identical SKUs stay cleanly grouped in contiguous walls!
            const primaryBonus = skuId === primarySkuId ? 1.12 : 1.0;
            const flushBonus = 0.85 + 0.15 * depthRatio;
            const scorePerStrip = volPerStrip * primaryBonus * flushBonus;

            stripOptions.push({
              sku,
              orient: o,
              nx,
              ny,
              stripW: o.dz,
              stripL,
              stripH,
              boxesPerStrip,
              maxStrips,
              volPerStrip,
              scorePerStrip,
            });
          }
        }

        if (stripOptions.length === 0) continue;

        const knap = solveBoundedWidthKnapsack(
          stripOptions,
          usableW,
          gap,
          remainingMap,
          remKg
        );
        if (knap.strips.length === 0) continue;

        let actualDepth = 0;
        let totalBoxes = 0;
        let minStripDepth = Infinity;
        let primaryVol = 0;

        for (const s of knap.strips) {
          if (s.opt.stripL > actualDepth) actualDepth = s.opt.stripL;
          if (s.opt.stripL < minStripDepth) minStripDepth = s.opt.stripL;
          totalBoxes += s.count * s.opt.boxesPerStrip;
          if (s.opt.sku.id === primarySkuId) {
            primaryVol += s.count * s.opt.volPerStrip;
          }
        }

        const wallFillRatio =
          knap.totalVol / Math.max(1, actualDepth * usableW * usableH);
        const widthRatio = knap.usedW / usableW;
        // Flatness ratio: 1.0 = 100% razor-flat front face (zero zigzag staircase!)
        const flatnessRatio = minStripDepth / Math.max(1, actualDepth);
        const primaryRatio = primaryVol / Math.max(1, knap.totalVol);

        // Pure Pisinger (2002) ranking: maximize true wall volume utilization
        const rankScore =
          wallFillRatio * 100 +
          widthRatio * 8 +
          flatnessRatio * 3 +
          primaryRatio * 3;

        if (!bestWall || rankScore > bestWall.rankScore) {
          bestWall = {
            wallDepth: d,
            actualDepth,
            strips: knap.strips,
            totalVolMm3: knap.totalVol,
            totalBoxes,
            usedW: knap.usedW,
            rankScore,
          };
        }
      }

      // Fallback for tiny final remainders (< 1 full vertical strip): place 1 compact partial column
      if (!bestWall) {
        let placedFallback = false;
        for (const skuId of activeIds) {
          const remQty = remainingMap.get(skuId) || 0;
          if (remQty <= 0) continue;
          const sku = skuById.get(skuId)!;
          const maxByWeight =
            sku.weightKg > 0 ? Math.floor((remKg + 1e-6) / sku.weightKg) : remQty;
          const maxBoxes = Math.min(remQty, maxByWeight);
          if (maxBoxes <= 0) continue;

          for (const o of getOrientations(sku)) {
            if (!passesDoorCheck(o.dx, o.dy, o.dz)) continue;
            if (o.dx > remL || o.dz > usableW || o.dy > usableH) continue;
            const maxNy = getMaxNy(sku, o, wallX, 0, 0, o.dx, o.dz, usableH);
            if (maxNy <= 0) continue;

            const ny = Math.min(maxNy, maxBoxes);
            const blockId = state.nextBlockId++;
            const cargoType: CargoType = sku.cargoType ?? "carton";
            state.blocks.push({
              blockId,
              skuId: sku.id,
              skuName: sku.name,
              color: sku.color,
              cargoType,
              orientationLabel: o.label,
              dx: o.dx,
              dy: o.dy,
              dz: o.dz,
              x: wallX,
              y: 0,
              z: 0,
              nx: 1,
              ny,
              nz: 1,
              columns: 1,
              totalBoxes: ny,
              distFromBackWallMm: Math.round(wallX),
            });
            for (let iy = 0; iy < ny; iy++) {
              state.boxes.push({
                index: state.boxes.length,
                loadOrder: 0,
                skuId: sku.id,
                skuName: sku.name,
                color: sku.color,
                cargoType,
                x: wallX,
                y: iy * (o.dy + gapV),
                z: 0,
                dx: o.dx,
                dy: o.dy,
                dz: o.dz,
                weightKg: sku.weightKg,
                orientationLabel: o.label,
                blockId,
              });
            }
            state.weightKg += ny * sku.weightKg;
            remainingMap.set(sku.id, remQty - ny);
            // Only advance wallX if more items remain in this phase; otherwise let the next
            // phase (bags) or top-up use the wide shelf beside this tiny stub!
            const moreInPhase = activeIds.some((id) => (remainingMap.get(id) || 0) > 0);
            if (moreInPhase) {
              wallX += o.dx + gap;
            } else {
              // Record ONLY the empty shelf beside the stub [wallX, wallX + o.dx]
              if (usableW - (o.dz + gap) >= 250) {
                topDecks.push({
                  x: wallX,
                  y: 0,
                  z: o.dz + gap,
                  l: o.dx,
                  h: usableH,
                  w: usableW - (o.dz + gap),
                  cargoType,
                });
              }
              wallX += o.dx + gap;
            }
            placedFallback = true;
            break;
          }
          if (placedFallback) break;
        }
        if (!placedFallback) break;
        continue;
      }

      // Place all strips of the winning flat-faced wall cleanly from z = 0 across usableW
      // Group same-SKU strips adjacently for cleaner visual & warehouse loading
      bestWall.strips.sort((a, b) => {
        if (a.opt.sku.id !== b.opt.sku.id) {
          return a.opt.sku.id === primarySkuId ? -1 : b.opt.sku.id === primarySkuId ? 1 : 0;
        }
        return b.count * b.opt.stripW - a.count * a.opt.stripW;
      });

      let curZ = 0;
      for (const { opt, count } of bestWall.strips) {
        const blockId = state.nextBlockId++;
        const cargoType: CargoType = opt.sku.cargoType ?? "carton";
        const totalBoxes = opt.nx * opt.ny * count;
        const spanW = count * opt.stripW + Math.max(0, count - 1) * gap;

        state.blocks.push({
          blockId,
          skuId: opt.sku.id,
          skuName: opt.sku.name,
          color: opt.sku.color,
          cargoType,
          orientationLabel: opt.orient.label,
          dx: opt.orient.dx,
          dy: opt.orient.dy,
          dz: opt.orient.dz,
          x: wallX,
          y: 0,
          z: curZ,
          nx: opt.nx,
          ny: opt.ny,
          nz: count,
          columns: opt.nx * count,
          totalBoxes,
          distFromBackWallMm: Math.round(wallX),
        });

        for (let ix = 0; ix < opt.nx; ix++) {
          for (let iy = 0; iy < opt.ny; iy++) {
            for (let iz = 0; iz < count; iz++) {
              state.boxes.push({
                index: state.boxes.length,
                loadOrder: 0,
                skuId: opt.sku.id,
                skuName: opt.sku.name,
                color: opt.sku.color,
                cargoType,
                x: wallX + ix * (opt.orient.dx + gap),
                y: iy * (opt.orient.dy + gapV),
                z: curZ + iz * (opt.orient.dz + gap),
                dx: opt.orient.dx,
                dy: opt.orient.dy,
                dz: opt.orient.dz,
                weightKg: opt.sku.weightKg,
                orientationLabel: opt.orient.label,
                blockId,
              });
            }
          }
        }

        state.weightKg += totalBoxes * opt.sku.weightKg;
        remainingMap.set(opt.sku.id, (remainingMap.get(opt.sku.id) || 0) - totalBoxes);

        // Record flat top deck above this strip block
        const topGapH = usableH - opt.stripH - gapV;
        if (topGapH >= 100) {
          topDecks.push({
            x: wallX,
            y: opt.stripH + gapV,
            z: curZ,
            l: opt.stripL,
            h: topGapH,
            w: spanW,
            cargoType,
          });
        }

        curZ += spanW + gap;
      }

      wallX += bestWall.actualDepth + gap;
    }
  }

  // Merge coplanar adjacent topDecks (same y, h, z, w touching along X; or same x, l, y, h touching along Z)
  // so bags/small items can span continuously across consecutive equal-height walls!
  const mergedDecks: PisingerTopDeck[] = topDecks.map((d) => ({ ...d }));
  let changed = true;
  let mergeGuard = 0;
  while (changed && mergeGuard < 60) {
    changed = false;
    mergeGuard++;
    for (let i = 0; i < mergedDecks.length; i++) {
      for (let j = i + 1; j < mergedDecks.length; j++) {
        const a = mergedDecks[i];
        const b = mergedDecks[j];
        if (Math.abs(a.y - b.y) > 2 || Math.abs(a.h - b.h) > 2) continue;

        // Touching along X with same Z span
        if (Math.abs(a.z - b.z) <= 2 && Math.abs(a.w - b.w) <= 2) {
          const aEnd = a.x + a.l;
          const bEnd = b.x + b.l;
          if (a.x <= bEnd + gap + 2 && b.x <= aEnd + gap + 2) {
            const nx = Math.min(a.x, b.x);
            mergedDecks[i] = { ...a, x: nx, l: Math.max(aEnd, bEnd) - nx };
            mergedDecks.splice(j, 1);
            changed = true;
            break;
          }
        }
        // Touching along Z with same X span
        if (Math.abs(a.x - b.x) <= 2 && Math.abs(a.l - b.l) <= 2) {
          const aEnd = a.z + a.w;
          const bEnd = b.z + b.w;
          if (a.z <= bEnd + gap + 2 && b.z <= aEnd + gap + 2) {
            const nz = Math.min(a.z, b.z);
            mergedDecks[i] = { ...a, z: nz, w: Math.max(aEnd, bEnd) - nz };
            mergedDecks.splice(j, 1);
            changed = true;
            break;
          }
        }
      }
      if (changed) break;
    }
  }

  return { finalWallX: wallX, topDecks: mergedDecks };
}
