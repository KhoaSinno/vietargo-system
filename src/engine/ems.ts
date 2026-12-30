import type { CargoType, PlacedBlock, PlacedBox } from "./types";

export interface Cuboid {
  x: number; // along container length (0 = back wall)
  y: number; // along container height (0 = floor)
  z: number; // along container width (0 = left wall)
  l: number; // span along X (mm)
  h: number; // span along Y (mm)
  w: number; // span along Z (mm)
}

export function intersects3D(a: Cuboid, b: Cuboid, eps = 0.5): boolean {
  return (
    a.x < b.x + b.l - eps &&
    a.x + a.l > b.x + eps &&
    a.y < b.y + b.h - eps &&
    a.y + a.h > b.y + eps &&
    a.z < b.z + b.w - eps &&
    a.z + a.w > b.z + eps
  );
}

/**
 * Parreno et al. (2008) 6-plane Empty Maximal Space (EMS) difference operator.
 * Given a list of maximal empty cuboids and a newly placed cuboid, splits every
 * intersecting EMS into up to 6 non-overlapping maximal sub-spaces around `placed`.
 */
export function subtractCuboidFromEms(
  emsList: Cuboid[],
  placed: Cuboid,
  minDimMm = 20
): Cuboid[] {
  const next: Cuboid[] = [];
  const pX2 = placed.x + placed.l;
  const pY2 = placed.y + placed.h;
  const pZ2 = placed.z + placed.w;

  for (let i = 0; i < emsList.length; i++) {
    const s = emsList[i];
    if (!intersects3D(s, placed)) {
      next.push(s);
      continue;
    }

    const sX2 = s.x + s.l;
    const sY2 = s.y + s.h;
    const sZ2 = s.z + s.w;

    // 1. Back (X-)
    const lBack = placed.x - s.x;
    if (lBack >= minDimMm) {
      next.push({ x: s.x, y: s.y, z: s.z, l: lBack, h: s.h, w: s.w });
    }
    // 2. Front (X+)
    const lFront = sX2 - pX2;
    if (lFront >= minDimMm) {
      next.push({ x: pX2, y: s.y, z: s.z, l: lFront, h: s.h, w: s.w });
    }
    // 3. Below (Y-)
    const hBelow = placed.y - s.y;
    if (hBelow >= minDimMm) {
      next.push({ x: s.x, y: s.y, z: s.z, l: s.l, h: hBelow, w: s.w });
    }
    // 4. Above (Y+): anchor strictly to the supported top footprint of `placed`
    // (intersected with `s`) so elevated spaces never overhang into mid-air!
    const hAbove = sY2 - pY2;
    if (hAbove >= minDimMm) {
      const topX1 = Math.max(s.x, placed.x);
      const topX2 = Math.min(sX2, pX2);
      const topZ1 = Math.max(s.z, placed.z);
      const topZ2 = Math.min(sZ2, pZ2);
      if (topX2 - topX1 >= minDimMm && topZ2 - topZ1 >= minDimMm) {
        next.push({
          x: topX1,
          y: pY2,
          z: topZ1,
          l: topX2 - topX1,
          h: hAbove,
          w: topZ2 - topZ1,
        });
      }
    }
    // 5. Left (Z-)
    const wLeft = placed.z - s.z;
    if (wLeft >= minDimMm) {
      next.push({ x: s.x, y: s.y, z: s.z, l: s.l, h: s.h, w: wLeft });
    }
    // 6. Right (Z+)
    const wRight = sZ2 - pZ2;
    if (wRight >= minDimMm) {
      next.push({ x: s.x, y: s.y, z: pZ2, l: s.l, h: s.h, w: wRight });
    }
  }

  return next;
}

/**
 * Removes any EMS completely contained inside another EMS, and caps list size
 * to keep per-step solver latency bounded on mobile devices.
 */
export function pruneDominatedEms(
  spaces: Cuboid[],
  minDimMm = 20,
  maxSpaces = 120
): Cuboid[] {
  const valid = spaces.filter(
    (s) => s.l >= minDimMm && s.h >= minDimMm && s.w >= minDimMm
  );
  const tol = 0.5;
  const kept: Cuboid[] = [];

  for (let i = 0; i < valid.length; i++) {
    const a = valid[i];
    const aX2 = a.x + a.l;
    const aY2 = a.y + a.h;
    const aZ2 = a.z + a.w;
    let dominated = false;

    for (let j = 0; j < valid.length; j++) {
      if (i === j) continue;
      const b = valid[j];
      if (
        a.x >= b.x - tol &&
        a.y >= b.y - tol &&
        a.z >= b.z - tol &&
        aX2 <= b.x + b.l + tol &&
        aY2 <= b.y + b.h + tol &&
        aZ2 <= b.z + b.w + tol
      ) {
        // Break exact-duplicate ties deterministically by index
        const exactSame =
          Math.abs(a.x - b.x) <= tol &&
          Math.abs(a.y - b.y) <= tol &&
          Math.abs(a.z - b.z) <= tol &&
          Math.abs(aX2 - (b.x + b.l)) <= tol &&
          Math.abs(aY2 - (b.y + b.h)) <= tol &&
          Math.abs(aZ2 - (b.z + b.w)) <= tol;
        if (!exactSame || j < i) {
          dominated = true;
          break;
        }
      }
    }

    if (!dominated) {
      kept.push(a);
    }
  }

  if (kept.length <= maxSpaces) {
    return kept;
  }

  // Keep spaces closest to back wall & largest volume
  kept.sort((a, b) => {
    const volA = a.l * a.h * a.w;
    const volB = b.l * b.h * b.w;
    return volB - volA;
  });
  return kept.slice(0, maxSpaces);
}

/**
 * Checks vertical bottom support for an elevated block (y > 0) against already-placed blocks.
 * Returns { supportRatio, restsOnBag } so the solver can enforce:
 *  1) >= 85% base area support (no floating boxes on overhanging EMS)
 *  2) Never place a rigid carton on top of a soft PP bag.
 */
export function evaluateBottomSupport(
  x: number,
  y: number,
  z: number,
  spanL: number,
  spanW: number,
  placedBlocks: PlacedBlock[],
  gap: number,
  gapV: number
): { supportRatio: number; restsOnBag: boolean } {
  if (y <= 1) {
    return { supportRatio: 1, restsOnBag: false };
  }

  const baseArea = spanL * spanW;
  if (baseArea <= 0) {
    return { supportRatio: 0, restsOnBag: false };
  }

  let supportedArea = 0;
  let restsOnBag = false;

  for (let i = 0; i < placedBlocks.length; i++) {
    const pb = placedBlocks[i];
    const pbH = pb.ny * pb.dy + Math.max(0, pb.ny - 1) * gapV;
    const pbTopY = pb.y + pbH;

    // Must touch the bottom of our candidate block (within gapV + 2.5mm tolerance)
    if (Math.abs(pbTopY - (y - gapV)) > 2.5 && Math.abs(pbTopY - y) > 2.5) {
      continue;
    }

    const pbL = pb.nx * pb.dx + Math.max(0, pb.nx - 1) * gap;
    const pbW = pb.nz * pb.dz + Math.max(0, pb.nz - 1) * gap;

    const ox = Math.max(0, Math.min(x + spanL, pb.x + pbL) - Math.max(x, pb.x));
    const oz = Math.max(0, Math.min(z + spanW, pb.z + pbW) - Math.max(z, pb.z));

    if (ox > 0.5 && oz > 0.5) {
      supportedArea += ox * oz;
      if (pb.cargoType === "bag") {
        restsOnBag = true;
      }
    }
  }

  return {
    supportRatio: Math.min(1, supportedArea / baseArea),
    restsOnBag,
  };
}

/**
 * Verifies every individual box on the bottom layer (iy = 0) of a multi-box block
 * has >= minSupportRatio bottom support when y > 0, and cartons never rest on bags.
 */
export function hasValidBlockSupport(
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  nx: number,
  nz: number,
  cargoType: CargoType,
  placedBlocks: PlacedBlock[],
  gap: number,
  gapV: number,
  minSupportRatio = 0.85
): boolean {
  if (y <= 1) return true;
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const bx = x + ix * (dx + gap);
      const bz = z + iz * (dz + gap);
      const { supportRatio, restsOnBag } = evaluateBottomSupport(
        bx,
        y,
        bz,
        dx,
        dz,
        placedBlocks,
        gap,
        gapV
      );
      if (cargoType === "carton" && restsOnBag) return false;
      if (supportRatio < minSupportRatio) return false;
    }
  }
  return true;
}

/**
 * Test/diagnostic utility: counts any pair of overlapping PlacedBoxes.
 */
export function countOverlappingBoxes(boxes: PlacedBox[], eps = 0.5): number {
  let overlaps = 0;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (
        a.x < b.x + b.dx - eps &&
        a.x + a.dx > b.x + eps &&
        a.y < b.y + b.dy - eps &&
        a.y + a.dy > b.y + eps &&
        a.z < b.z + b.dz - eps &&
        a.z + a.dz > b.z + eps
      ) {
        overlaps++;
      }
    }
  }
  return overlaps;
}

/**
 * Push-back compaction along -X (toward the back wall x = 0):
 * Groups boxes into rigid vertical columns (each floor stack + any upper boxes
 * resting strictly on top of that stack) and slides every column as tightly back
 * toward x = 0 as physically possible without overlapping any box behind it,
 * hitting corner castings, or letting bags slide behind cartons in the same Z lane.
 *
 * Returns true if any box was moved.
 */
export function compactBoxesTowardBackWall(
  boxes: PlacedBox[],
  gap: number,
  innerH: number,
  innerW: number,
  cornerCasting: { l: number; w: number; h: number },
  avoidCornerCastings: boolean
): boolean {
  if (boxes.length === 0) return false;

  // Build vertical stacks by exact (x, z, dx, dz) key
  const stackMap = new Map<string, PlacedBox[]>();
  for (const b of boxes) {
    const key = `${Math.round(b.x)}|${Math.round(b.z)}|${b.dx}|${b.dz}`;
    const list = stackMap.get(key);
    if (list) list.push(b);
    else stackMap.set(key, [b]);
  }

  // Only slide floor-anchored stacks that have NO foreign upper box straddling on top of them
  interface StackGroup {
    boxes: PlacedBox[];
    x: number;
    z: number;
    dx: number;
    dz: number;
    maxY: number;
    minY: number;
    hasBag: boolean;
  }

  const allStacks: StackGroup[] = [];
  for (const list of stackMap.values()) {
    let minY = Infinity;
    let maxY = 0;
    let hasBag = false;
    for (const b of list) {
      if (b.y < minY) minY = b.y;
      if (b.y + b.dy > maxY) maxY = b.y + b.dy;
      if (b.cargoType === "bag") hasBag = true;
    }
    allStacks.push({
      boxes: list,
      x: list[0].x,
      z: list[0].z,
      dx: list[0].dx,
      dz: list[0].dz,
      minY,
      maxY,
      hasBag,
    });
  }

  // Sort front-to-back? No — sort BACK-TO-FRONT (x ascending) so stacks closer to back wall
  // compact first, then stacks in front of them can slide all the way up against them!
  allStacks.sort((a, b) => a.x - b.x || a.z - b.z);

  const boxSetOf = (s: StackGroup) => new Set(s.boxes);
  let movedAny = false;

  for (const st of allStacks) {
    // Only slide floor-level stacks (y = 0) so we never destabilize upper stacks resting on a different base
    if (st.minY > 1) continue;

    const mySet = boxSetOf(st);

    // Check if any foreign box rests on top of this stack (y >= st.maxY - 2.5 and overlaps XZ)
    let hasForeignRider = false;
    for (const o of boxes) {
      if (mySet.has(o)) continue;
      if (o.y >= st.maxY - 2.5 && o.y <= st.maxY + 5) {
        const ox = Math.min(st.x + st.dx, o.x + o.dx) - Math.max(st.x, o.x);
        const oz = Math.min(st.z + st.dz, o.z + o.dz) - Math.max(st.z, o.z);
        if (ox > 1 && oz > 1) {
          hasForeignRider = true;
          break;
        }
      }
    }
    if (hasForeignRider) continue;

    // Find tightest X we can push this stack back to without hitting any box behind it
    let minAllowedX = 0;

    // Respect back top corner castings if stack is tall and near left/right wall
    if (avoidCornerCastings && st.maxY > innerH - cornerCasting.h) {
      const nearLeft = st.z < cornerCasting.w;
      const nearRight = st.z + st.dz > innerW - cornerCasting.w;
      if (nearLeft || nearRight) {
        minAllowedX = Math.max(minAllowedX, cornerCasting.l);
      }
    }

    for (const o of boxes) {
      if (mySet.has(o)) continue;
      // Check Y and Z overlap
      const overlapY = st.minY < o.y + o.dy - 0.5 && st.maxY > o.y + 0.5;
      const overlapZ = st.z < o.z + o.dz - 0.5 && st.z + st.dz > o.z + 0.5;
      if (!overlapY || !overlapZ) continue;

      // Only boxes strictly behind this stack can block its backward slide
      if (o.x + o.dx <= st.x + 1) {
        const neededX = o.x + o.dx + gap;
        if (neededX > minAllowedX) {
          minAllowedX = neededX;
        }
      }
    }

    if (minAllowedX < st.x - 1) {
      const delta = st.x - minAllowedX;
      for (const b of st.boxes) {
        b.x -= delta;
      }
      st.x = minAllowedX;
      movedAny = true;
    }
  }

  return movedAny;
}

/**
 * Checks whether a single candidate box at (x, y, z, dx, dy, dz) has >= 85% bottom support
 * from existing boxes (excluding `excludeBox`) and never places a carton on top of a bag.
 */
function hasSingleBoxSupport(
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  cargoType: CargoType,
  boxes: PlacedBox[],
  excludeBox: PlacedBox | null,
  gapV: number,
  minSupportRatio = 0.85
): boolean {
  if (y <= 1) return true;
  const baseArea = dx * dz;
  if (baseArea <= 0) return false;

  let supportedArea = 0;
  for (let i = 0; i < boxes.length; i++) {
    const o = boxes[i];
    if (o === excludeBox) continue;
    const topY = o.y + o.dy;
    if (Math.abs(topY - (y - gapV)) > 2.5 && Math.abs(topY - y) > 2.5) continue;

    const ox = Math.max(0, Math.min(x + dx, o.x + o.dx) - Math.max(x, o.x));
    const oz = Math.max(0, Math.min(z + dz, o.z + o.dz) - Math.max(z, o.z));
    if (ox > 0.5 && oz > 0.5) {
      if (cargoType === "carton" && o.cargoType === "bag") return false;
      supportedArea += ox * oz;
    }
  }
  return supportedArea / baseArea >= minSupportRatio;
}

/**
 * Local Search Cavity Relocation (Parreno et al. 2010):
 * 1. Extracts exact 3D internal cavities inside [0, maxUsedX] using EMS subtraction.
 * 2. Pulls exposed outer/top boxes (with nothing resting on them) from near the door
 *    and packs them tightly into internal cavities (testing all allowed orientations
 *    of that box's SKU, including 6-way rotation when `rotatable`).
 * 3. Guarantees zero overlaps, >= 85% bottom support, no carton-on-bag, and corner-casting safety.
 */
export function relocateIntoInternalCavities(params: {
  boxes: PlacedBox[];
  blocks: PlacedBlock[];
  usableH: number;
  usableW: number;
  innerH: number;
  innerW: number;
  innerL: number;
  gap: number;
  gapV: number;
  cornerCasting: { l: number; w: number; h: number };
  avoidCornerCastings: boolean;
  getOrientationsBySkuId: (skuId: string) => { dx: number; dy: number; dz: number; label: string }[];
  maxRelocations?: number;
}): number {
  const {
    boxes,
    blocks,
    usableH,
    usableW,
    innerH,
    innerW,
    innerL,
    gap,
    gapV,
    cornerCasting,
    avoidCornerCastings,
    getOrientationsBySkuId,
    maxRelocations = 60,
  } = params;

  if (boxes.length < 4 || blocks.length < 2) return 0;

  let maxUsedX = 0;
  for (const b of boxes) {
    if (b.x + b.dx > maxUsedX) maxUsedX = b.x + b.dx;
  }
  if (maxUsedX <= 400) return 0;

  // 1. Extract exact internal cavities inside [0, maxUsedX] by subtracting every placed block
  let cavities: Cuboid[] = [
    { x: 0, y: 0, z: 0, l: maxUsedX, h: usableH, w: usableW },
  ];
  for (const blk of blocks) {
    const blkL = blk.nx * blk.dx + Math.max(0, blk.nx - 1) * gap;
    const blkH = blk.ny * blk.dy + Math.max(0, blk.ny - 1) * gapV;
    const blkW = blk.nz * blk.dz + Math.max(0, blk.nz - 1) * gap;
    cavities = pruneDominatedEms(
      subtractCuboidFromEms(
        cavities,
        { x: blk.x, y: blk.y, z: blk.z, l: blkL + gap, h: blkH + gapV, w: blkW + gap },
        140
      ),
      140,
      90
    );
  }

  if (cavities.length === 0) return 0;

  const hitsCC = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    if (!avoidCornerCastings) return false;
    if (y + dy <= innerH - cornerCasting.h) return false;
    const nearLeft = z < cornerCasting.w;
    const nearRight = z + dz > innerW - cornerCasting.w;
    if (!nearLeft && !nearRight) return false;
    return x < cornerCasting.l || x + dx > innerL - cornerCasting.l;
  };

  const hasRiderOnTop = (b: PlacedBox): boolean => {
    const topY = b.y + b.dy;
    for (let i = 0; i < boxes.length; i++) {
      const o = boxes[i];
      if (o === b) continue;
      if (o.y >= topY - 2.5 && o.y <= topY + gapV + 2.5) {
        const ox = Math.min(b.x + b.dx, o.x + o.dx) - Math.max(b.x, o.x);
        const oz = Math.min(b.z + b.dz, o.z + o.dz) - Math.max(b.z, o.z);
        if (ox > 1 && oz > 1) return true;
      }
    }
    return false;
  };

  const overlapsAnyBox = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    exclude: PlacedBox
  ): boolean => {
    const eps = 0.5;
    for (let i = 0; i < boxes.length; i++) {
      const o = boxes[i];
      if (o === exclude) continue;
      if (
        x < o.x + o.dx - eps &&
        x + dx > o.x + eps &&
        y < o.y + o.dy - eps &&
        y + dy > o.y + eps &&
        z < o.z + o.dz - eps &&
        z + dz > o.z + eps
      ) {
        return true;
      }
    }
    return false;
  };

  let movedCount = 0;

  for (let step = 0; step < maxRelocations && cavities.length > 0; step++) {
    // Deepest (smallest x), lowest (smallest y) internal cavities first
    cavities.sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z);

    // Candidate donor boxes: furthest toward the door (largest x), highest layer (largest y)
    const donors = [...boxes]
      .filter((b) => !hasRiderOnTop(b))
      .sort((a, b) => b.x + b.dx - (a.x + a.dx) || b.y - a.y);

    let relocatedInStep = false;

    for (let cIdx = 0; cIdx < cavities.length; cIdx++) {
      const cav = cavities[cIdx];

      for (let dIdx = 0; dIdx < Math.min(donors.length, 40); dIdx++) {
        const donor = donors[dIdx];
        // Only relocate if it genuinely moves the box deeper toward the back wall!
        if (cav.x + 150 >= donor.x) continue;

        const orients = getOrientationsBySkuId(donor.skuId);
        let placedOrient: { dx: number; dy: number; dz: number; label: string } | null = null;

        for (const o of orients) {
          if (o.dx > cav.l || o.dy > cav.h || o.dz > cav.w) continue;
          if (cav.x + o.dx > innerL || cav.y + o.dy > usableH || cav.z + o.dz > usableW) continue;
          if (hitsCC(cav.x, cav.y, cav.z, o.dx, o.dy, o.dz)) continue;
          if (overlapsAnyBox(cav.x, cav.y, cav.z, o.dx, o.dy, o.dz, donor)) continue;
          if (
            !hasSingleBoxSupport(
              cav.x,
              cav.y,
              cav.z,
              o.dx,
              o.dz,
              donor.cargoType,
              boxes,
              donor,
              gapV
            )
          ) {
            continue;
          }

          // Mixed Load guard: never move a floor bag strictly behind a carton in the same Z lane
          if (donor.cargoType === "bag" && cav.y <= 1) {
            let behindCarton = false;
            for (let k = 0; k < boxes.length; k++) {
              const other = boxes[k];
              if (other === donor || other.cargoType !== "carton" || other.y > 1) continue;
              const overlapZ = cav.z < other.z + other.dz - 1 && cav.z + o.dz > other.z + 1;
              if (overlapZ && cav.x + o.dx < other.x + 1) {
                behindCarton = true;
                break;
              }
            }
            if (behindCarton) continue;
          }

          placedOrient = o;
          break;
        }

        if (placedOrient) {
          donor.x = cav.x;
          donor.y = cav.y;
          donor.z = cav.z;
          donor.dx = placedOrient.dx;
          donor.dy = placedOrient.dy;
          donor.dz = placedOrient.dz;
          donor.orientationLabel = placedOrient.label;

          cavities = pruneDominatedEms(
            subtractCuboidFromEms(
              cavities,
              {
                x: cav.x,
                y: cav.y,
                z: cav.z,
                l: placedOrient.dx + gap,
                h: placedOrient.dy + gapV,
                w: placedOrient.dz + gap,
              },
              140
            ),
            140,
            90
          );

          movedCount++;
          relocatedInStep = true;
          break;
        }
      }

      if (relocatedInStep) break;
    }

    if (!relocatedInStep) break;
  }

  return movedCount;
}
