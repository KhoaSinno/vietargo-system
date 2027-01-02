/**
 * Pure TypeScript 3D Row-by-Row Actual Container Loading Geometry Builder
 *
 * Distinct from the pre-sale auto-packing solver (`/container-packing`):
 * Builds deterministic 3D blocks strictly from warehouse staff's actual row-by-row
 * tally (`Hàng 1 -> Hàng N`, Front Wall x=0 -> Door End x=L), where each row spans
 * Left-to-Right (Z: 0 -> W) and stacks Floor-to-Ceiling (Y: 0 -> H).
 *
 * Supports mixed SKUs inside a single row:
 * - "BASE": main cargo stacked from floor upward across the row width
 * - "TOP_FILL": small bags/cartons tucked into remaining ceiling headroom above BASE
 * - "LEFT" / "RIGHT": side-by-side split inside the same row
 */

export type RowPlacementMode = "BASE" | "TOP_FILL" | "LEFT" | "RIGHT";

export interface ActualRowSkuEntry {
  skuLabel: string;
  colorHex: string;
  qty: number;
  unitNetWeightKg: number;
  placement: RowPlacementMode;
}

export interface ActualLoadingRowInput {
  rowIndex: number; // 1..N (1 = Đầu cont / Front Wall, N = Cửa cont / Door End)
  positionNote?: string | null;
  entries: ActualRowSkuEntry[];
}

export interface RowBlock3D {
  id: string;
  rowIndex: number;
  skuLabel: string;
  colorHex: string;
  qty: number;
  netKg: number;
  placement: RowPlacementMode;
  // Center coordinates & dimensions in mm (Three.js coordinate space: X=Length, Y=Height, Z=Width)
  x: number;
  y: number;
  z: number;
  lengthMm: number;
  heightMm: number;
  widthMm: number;
}

export interface ContainerDimsMm {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export const CONTAINER_INNER_DIMS_MM: Record<string, ContainerDimsMm> = {
  "20DC": { lengthMm: 5898, widthMm: 2352, heightMm: 2393 },
  "40DC": { lengthMm: 12032, widthMm: 2352, heightMm: 2393 },
  "40HC": { lengthMm: 12032, widthMm: 2352, heightMm: 2698 },
  "45HC": { lengthMm: 13556, widthMm: 2352, heightMm: 2698 },
};

export const ACTUAL_ROW_PALETTE = [
  "#217d3d", // VietArgo Green
  "#f26b1d", // Action Orange
  "#2563eb", // Royal Blue
  "#d97706", // Amber Gold
  "#7c3aed", // Violet
  "#0891b2", // Cyan
  "#dc2626", // Crimson
  "#4f46e5", // Indigo
] as const;

export function pickSkuColor(index: number): string {
  return ACTUAL_ROW_PALETTE[Math.abs(index) % ACTUAL_ROW_PALETTE.length];
}

export interface BuiltActualContainer3D {
  containerDims: ContainerDimsMm;
  usableHeightMm: number;
  blocks: RowBlock3D[];
  totalRows: number;
  totalQty: number;
  totalNetWeightKg: number;
}

export function buildActualRowBlocks3D(params: {
  containerType: string;
  charcoalNylonWrap?: boolean;
  rows: ActualLoadingRowInput[];
}): BuiltActualContainer3D {
  const containerDims =
    CONTAINER_INNER_DIMS_MM[params.containerType] || CONTAINER_INNER_DIMS_MM["40HC"];
  const usableHeightMm = params.charcoalNylonWrap
    ? Math.max(1200, Math.round(containerDims.heightMm * 0.95))
    : containerDims.heightMm;

  const activeRows = [...params.rows]
    .filter((r) => r.entries.some((e) => e.qty > 0))
    .sort((a, b) => a.rowIndex - b.rowIndex);

  if (activeRows.length === 0) {
    return {
      containerDims,
      usableHeightMm,
      blocks: [],
      totalRows: 0,
      totalQty: 0,
      totalNetWeightKg: 0,
    };
  }

  const gapX = 28; // Subtle visual gap between rows so staff/boss can clearly count Row 1..N
  const gapY = 18;
  const gapZ = 24;
  const innerMargin = 40;
  const availLength = containerDims.lengthMm - innerMargin * 2;
  const availWidth = containerDims.widthMm - innerMargin * 2;
  const availHeight = usableHeightMm - 40;

  // Determine per-row depth along X (clamped so rows look realistic even when only 3-4 rows are entered)
  const rawSlice = (availLength - gapX * (activeRows.length - 1)) / activeRows.length;
  const maxRowDepth = Math.min(950, availLength / Math.max(activeRows.length, 4));
  const rowDepthMm = Math.max(180, Math.min(rawSlice, maxRowDepth));

  const blocks: RowBlock3D[] = [];
  let totalQty = 0;
  let totalNetWeightKg = 0;

  activeRows.forEach((row, idx) => {
    const xStart = innerMargin + idx * (rowDepthMm + gapX);
    const xCenter = xStart + rowDepthMm / 2;

    const validEntries = row.entries.filter((e) => e.qty > 0);
    const baseEntries = validEntries.filter((e) => e.placement === "BASE");
    const topEntries = validEntries.filter((e) => e.placement === "TOP_FILL");
    const leftEntries = validEntries.filter((e) => e.placement === "LEFT");
    const rightEntries = validEntries.filter((e) => e.placement === "RIGHT");

    for (const e of validEntries) {
      totalQty += e.qty;
      totalNetWeightKg += e.qty * (e.unitNetWeightKg || 0);
    }

    const hasTop = topEntries.length > 0;
    const baseWeight =
      baseEntries.reduce((s, e) => s + e.qty * Math.max(1, e.unitNetWeightKg), 0) +
      leftEntries.reduce((s, e) => s + e.qty * Math.max(1, e.unitNetWeightKg), 0) +
      rightEntries.reduce((s, e) => s + e.qty * Math.max(1, e.unitNetWeightKg), 0);
    const topWeight = topEntries.reduce(
      (s, e) => s + e.qty * Math.max(1, e.unitNetWeightKg),
      0
    );

    // Compute floor stack height vs ceiling top-fill height
    const topRatio =
      hasTop && baseWeight + topWeight > 0
        ? Math.min(0.42, Math.max(0.18, topWeight / (baseWeight + topWeight)))
        : 0;
    const topHeightMm = hasTop ? Math.round((availHeight - gapY) * topRatio) : 0;
    const mainHeightMm = hasTop ? availHeight - topHeightMm - gapY : availHeight;

    // 1. Place LEFT / RIGHT split if present, else distribute BASE horizontally (Left -> Right along Z)
    if (leftEntries.length > 0 || rightEntries.length > 0) {
      const halfW = (availWidth - gapZ) / 2;
      const placeVerticalStack = (
        list: ActualRowSkuEntry[],
        zCenter: number,
        widthMm: number,
        sideTag: string
      ) => {
        const sumQ = list.reduce((s, e) => s + e.qty, 0) || 1;
        let curY = 20;
        list.forEach((e, i) => {
          const h = Math.max(120, Math.round(((mainHeightMm - gapY * (list.length - 1)) * e.qty) / sumQ));
          blocks.push({
            id: `r${row.rowIndex}-${sideTag}-${i}`,
            rowIndex: row.rowIndex,
            skuLabel: e.skuLabel,
            colorHex: e.colorHex,
            qty: e.qty,
            netKg: e.qty * e.unitNetWeightKg,
            placement: e.placement,
            x: xCenter,
            y: curY + h / 2,
            z: zCenter,
            lengthMm: rowDepthMm,
            heightMm: h,
            widthMm,
          });
          curY += h + gapY;
        });
      };

      if (leftEntries.length > 0) {
        placeVerticalStack(leftEntries, innerMargin + halfW / 2, halfW, "L");
      }
      if (rightEntries.length > 0) {
        placeVerticalStack(rightEntries, innerMargin + halfW + gapZ + halfW / 2, halfW, "R");
      }
      if (baseEntries.length > 0 && leftEntries.length === 0) {
        placeVerticalStack(baseEntries, innerMargin + halfW / 2, halfW, "B");
      } else if (baseEntries.length > 0 && rightEntries.length === 0) {
        placeVerticalStack(baseEntries, innerMargin + halfW + gapZ + halfW / 2, halfW, "B");
      }
    } else if (baseEntries.length > 0) {
      // Distribute BASE SKUs left-to-right across container width
      const sumQ = baseEntries.reduce((s, e) => s + e.qty, 0) || 1;
      const usableW = availWidth - gapZ * (baseEntries.length - 1);
      let curZ = innerMargin;
      baseEntries.forEach((e, i) => {
        const w = Math.max(180, Math.round((usableW * e.qty) / sumQ));
        blocks.push({
          id: `r${row.rowIndex}-B-${i}`,
          rowIndex: row.rowIndex,
          skuLabel: e.skuLabel,
          colorHex: e.colorHex,
          qty: e.qty,
          netKg: e.qty * e.unitNetWeightKg,
          placement: "BASE",
          x: xCenter,
          y: 20 + mainHeightMm / 2,
          z: curZ + w / 2,
          lengthMm: rowDepthMm,
          heightMm: mainHeightMm,
          widthMm: w,
        });
        curZ += w + gapZ;
      });
    }

    // 2. Place TOP_FILL small bags tucked cleanly on top of the main stack
    if (topEntries.length > 0) {
      const sumTopQ = topEntries.reduce((s, e) => s + e.qty, 0) || 1;
      const usableW = availWidth - gapZ * (topEntries.length - 1);
      const yTopCenter = 20 + mainHeightMm + gapY + topHeightMm / 2;
      let curZ = innerMargin;
      topEntries.forEach((e, i) => {
        const w = Math.max(180, Math.round((usableW * e.qty) / sumTopQ));
        blocks.push({
          id: `r${row.rowIndex}-T-${i}`,
          rowIndex: row.rowIndex,
          skuLabel: e.skuLabel,
          colorHex: e.colorHex,
          qty: e.qty,
          netKg: e.qty * e.unitNetWeightKg,
          placement: "TOP_FILL",
          x: xCenter,
          y: yTopCenter,
          z: curZ + w / 2,
          lengthMm: rowDepthMm,
          heightMm: topHeightMm,
          widthMm: w,
        });
        curZ += w + gapZ;
      });
    }
  });

  return {
    containerDims,
    usableHeightMm,
    blocks,
    totalRows: activeRows.length,
    totalQty,
    totalNetWeightKg,
  };
}
