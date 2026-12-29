# Phase 2 — Upgraded 3D Container & Pallet Packing Engine (Charcoal Rules, Mixed Carton+Bag & Corner Castings)

> **Module Scope:** `src/engine/` (Pure TypeScript Web Worker Solver) + `src/components/viewer3d/` + `src/components/diagrams2d/` + `/xep-container` & `/xep-pallet`  
> **Builds On:** Existing baseline `/xep-container` and `/xep-pallet` already implemented and verified against XNK Academy.  
> **Target Stack:** Pure TypeScript (zero DOM/Prisma imports), Web Worker, Three.js (`InstancedMesh`, procedural textures), SVG 2D, Vitest.

---

## 1. Module Goal & Domain Upgrades

The baseline 3D packing engine already supports standard rigid cartons and 6 ISO pallet types with CTU Code safety checks. Phase 2 upgrades it with **VietArgo's real-world charcoal export rules** gathered from warehouse operations:

1. **Cargo Mode Switch: `"Hàng than (-20 cm bọc nilon)"` vs `"Hàng thường"`:**
   - Charcoal shipments require a full protective nylon/tarpaulin liner (`"bọc nilon trùm xung quanh"`) inside the container, reducing usable interior clearance by **200 mm (20 cm)** (configurable per axis; default `-200 mm` headroom/liner deduction when Charcoal mode is active; `0 mm` for Standard cargo).
2. **Mixed Cargo Packing Law (`"Thùng ở trong, Bao ở ngoài"`):**
   - Charcoal containers frequently mix rigid cartons (`10kg`, `15kg`) with soft PP/Kraft bags (`5kg`, `10kg`, `20kg`).
   - **Strict zoning rule:** Rigid cartons MUST be packed first against the inner back wall (`x = 0` inward); soft bags MUST be packed in the outer zone toward the container door (`+x`) or on top of flat carton decks — **never place rigid cartons on top of soft bags**.
3. **Deformable Bag Tolerance (`compressionPct` & `bulgePct`):**
   - PP/Kraft charcoal bags settle vertically (`5%–15%`) under multi-layer stacking and bulge horizontally (`+3%` volume / `10–30 mm` lateral spread).
   - The solver computes **effective dimensions** for bags and displays a **Safe vs Tight range** (`"Phương án chắc ăn"` vs `"Phương án ép khít"`).
4. **Top Interior Corner Castings (`"Cục gù nóc bên trong container"`):**
   - Accurately subtract the top corner casting blocks (`178 × 162 × 162 mm` at top corners) from usable space and highlight them visually in both 3D and Front 2D SVG views.
5. **Detailed Packed vs. Unplaced Breakdown Panel:**
   - Explicitly display for every SKU: **color swatch, dimensions, requested qty, packed qty, and unplaced/remaining qty** with exact reason (`"Vượt thể tích"`, `"Vượt tải trọng"`, `"Không lọt cửa"`).
6. **Admin CONT Integration:**
   - Logged-in users (`STAFF` / `ADMIN` / `SUPER_ADMIN`) see a **"Lưu vào hồ sơ CONT"** button that persists `packingPlanJson` directly to a Stage 1 `Shipment` record in PostgreSQL.

```mermaid
flowchart LR
    UI["/xep-container UI<br/>(Mode: Than -20cm | Thường)"] -->|"postMessage"| Worker["Web Worker<br/>src/engine/worker.ts"]
    Worker --> Pre["1. Apply Nylon Liner (-200mm)<br/>& Bag Compression/Bulge"]
    Pre --> Z1["2. Zone 1 (Back Wall):<br/>Pack Rigid Cartons"]
    Z1 --> Z2["3. Zone 2 (Outer / Door):<br/>Pack Soft PP/Kraft Bags"]
    Z2 --> CC["4. Deduct Top Corner Castings<br/>& Run CTU Code Checks"]
    CC --> Out["Output: PlacedBlocks, 3D Boxes,<br/>Packed vs Unplaced Table"]
    Out -->|"Optional (Logged-in)"| DB["POST /api/admin/shipments/:id/packing"]
```

---

## 2. Exact Directory & File Map

```text
src/
├── engine/
│   ├── types.ts                       # Extend ContainerPlanInput with cargoMode: 'charcoal' | 'standard', nylonDeductionMm, SkuInput.cargoType: 'carton' | 'bag'
│   ├── constants.ts                   # Add VietArgo Charcoal SKU Presets (Thùng 10kg/15kg, Bao PP 5kg/10kg/20kg)
│   ├── container-solver.ts            # Two-phase zoning (Cartons inner -> Bags outer), -200mm charcoal liner deduction, unplaced reason tracking
│   ├── container-solver.test.ts       # Add Vitest cases for Charcoal -20cm, Mixed Carton+Bag zoning, and Unplaced breakdown
│   └── pallet-solver.ts               # Add optional bag overhang/compression support for palletized charcoal
├── components/
│   ├── ContainerCalculator.tsx        # Add Cargo Mode toggle (Than -20cm vs Thường), SKU preset quick-picker, Packed vs Unplaced table, Save-to-CONT button
│   └── viewer3d/
│       └── Container3DViewer.tsx      # Render translucent nylon liner overlay when Charcoal mode active + rounded pillowed bag mesh for 'bag' SKUs
└── app/
    └── api/admin/shipments/[id]/packing/route.ts  # PATCH saves packingPlanJson snapshot to Shipment
```

---

## 3. Data Models & Solver Contracts

### 3.1 Extended `ContainerPlanInput` & `SkuInput` (`src/engine/types.ts`)

```ts
export type CargoMode = "charcoal" | "standard";

export interface CharcoalModeConfig {
  cargoMode: CargoMode;
  // Configurable per-axis nylon/tarpaulin liner deduction (mm) so warehouse ops can tune exact clearance
  nylonDeductLMm: number; // default 0 (or 200 if wrapping door end)
  nylonDeductWMm: number; // default 0
  nylonDeductHMm: number; // default 200 when cargoMode === "charcoal", 0 when "standard"
}

export interface SkuPlacementBreakdown {
  skuId: string;
  skuName: string;
  color: string;
  cargoType: "carton" | "bag";
  dimsLabel: string; // e.g., "600×400×300 mm"
  requestedQty: number;
  packedQty: number;
  unplacedQty: number;
  unplacedReason?: "VOLUME_FULL" | "PAYLOAD_LIMIT" | "DOOR_TOO_SMALL" | "STACK_LIMIT";
}
```

### 3.2 Two-Phase Zoning Invariant (`src/engine/container-solver.ts`)
1. When `cargoMode === "charcoal"`, reduce effective container dimensions before packing:
   - `usableH = spec.innerH - nylonLinerDeductionMm` (default `-200 mm`)
   - `usableL = spec.innerL - doorClearanceMm`
2. Partition `input.items` into `cartonItems` (`cargoType !== "bag"`) and `bagItems` (`cargoType === "bag"`).
3. Run `packIntoContainerState` for `cartonItems` first starting at `x = 0` (back wall).
4. Compute `cartonEndX` (max `x + dx` of placed cartons) and restrict `bagItems` spaces to either `x >= cartonEndX` (outer zone toward door) or top spaces directly above flat carton slabs — guaranteeing **no carton is ever placed on top of a soft bag**.
5. For `bagItems`, apply effective dimensions:
   - `effH = heightMm * (1 - (compressionPct ?? 0) / 100)`
   - `effL = lengthMm + (bulgeMm ?? 0)`
   - `effW = widthMm + (bulgeMm ?? 0)`

---

## 4. Step-by-Step Implementation Flow

1. **Extend Engine Types & Presets:** Add `cargoMode`, `nylonLinerDeductionMm`, `SkuPlacementBreakdown`, and VietArgo quick-fill presets (`Thùng 10kg`, `Thùng 15kg`, `Bao PP 5kg`, `Bao PP 10kg`, `Bao PP 20kg`) in `src/engine/constants.ts`.
2. **Implement Two-Phase Zoning in `container-solver.ts`:** Sort cartons before bags, enforce the back-wall-to-door zoning invariant, and populate `skuBreakdown: SkuPlacementBreakdown[]` on `ContainerPlanResult`.
3. **Enhance 3D Viewer (`Container3DViewer.tsx`):**
   - Show a subtle translucent white/blue nylon liner frame inside the container when `cargoMode === "charcoal"` with a visual badge `"-20 cm bọc nilon (Hàng than)"`.
   - Use slightly beveled/pillowed geometry or distinct bag texture for `cargoType === "bag"` so cartons vs. PP bags are visually unmistakable.
4. **Add "Đã xếp / Chưa xếp" Summary Table (`ContainerCalculator.tsx`):**
   - Render a clean table right under the verdict banner listing every SKU with color swatch, size, `Đã xếp`, `Chưa xếp` (highlighted red if `> 0`), and reason.
5. **Wire "Lưu vào hồ sơ CONT" API:** Authenticated users can attach the current 3D packing result directly to a Stage 1 `Shipment`.

---

## 5. Security Rules & Common Pitfalls

- **Never put DOM or Prisma imports in `src/engine/`:** Keep it pure TypeScript so both Web Worker and Vitest execute cleanly.
- **Prevent floating boxes in mixed loads:** When allowing bags on top of cartons, only emit top free spaces strictly bounded by the underlying carton block's `(x, z, spanL, spanW)` footprint.
- **Public vs. Authenticated UI:** Public visitors on `app.vietargo.com/xep-container` can calculate freely without logging in; the `"Lưu vào hồ sơ CONT"` button is only enabled for authenticated sessions.

---

## 6. Local & Production Verification Checklist

- [ ] `vitest run` passes all existing tests plus new tests for:
  - Charcoal mode `-200 mm` reduces max layers compared to Standard mode.
  - Mixed Carton + Bag load places 100% of cartons at lower `x` than bags (or below bags), with zero cartons above bags.
  - `skuBreakdown` totals `packedQty + unplacedQty === requestedQty` for every SKU.
- [ ] `tsc --noEmit` and `next build` exit `0`.
- [ ] Chrome DevTools visual check confirms `-20 cm` mode toggle, distinct carton/bag colors, and `Đã xếp / Chưa xếp` table render cleanly on desktop and tablet.
