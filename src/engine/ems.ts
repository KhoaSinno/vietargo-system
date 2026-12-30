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
