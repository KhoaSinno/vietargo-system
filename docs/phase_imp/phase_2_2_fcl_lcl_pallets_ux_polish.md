# Phase 2.2 — FCL / LCL Mode, VietArgo Plastic & Wooden Pallet Presets, Sticky Footer & Photo Lightbox Preview

> **Module Goal:** Extend the 3D Container & Pallet Packing engines and shared UI with real-world VietArgo customer workflows: **FCL vs. LCL** shipment mode separation, **VietArgo Plastic (`D4-1137R`) & Wooden Pallet** specifications with dynamic-load & container-capacity guardrails, **sticky bottom footer** on short pages, **photo lightbox preview** for container loading photos, and **WordPress `Tool` header sync**.  
> **Status:** Done (Verified with `tsc --noEmit`, Vitest, and `next build`).

---

## 1. Module Goal & Architecture Flow

### Business Requirements Captured
1. **3D Container Tool (`/xep-container`) — Cargo Mode & FCL / LCL Logic:**
   - **`"Hàng Than"` (`charcoal`):** **Strictly `FCL` (Full Container Load)**. Charcoal shipments always book full containers (never consolidated LCL due to IMDG DG Class 4.2 / self-heating regulations and nylon-wrap moisture protection). When `"Hàng Than"` is selected, `shipmentMode` is locked to `FCL` with a clear badge (`"FCL bắt buộc · Hàng DG / bọc nilon -20 cm"`).
   - **`"Hàng thường"` (`standard`):** Supports toggling between:
     - **`FCL` (`"FCL · Đi nguyên cont"`):** Full 3D multi-container bin packing (`20'DC`, `40'DC`, `40'HC`, `45'HC`).
     - **`LCL` (`"LCL · Hàng lẻ / Ghép cont"`):** Consolidated cargo estimator that computes total **CBM (`m³`)**, **Gross Weight (`kg` / `MT`)**, **Revenue Ton / W/M** (`max(CBM, Gross Weight in MT)` — standard ocean LCL billing basis), stackable footprint, and an automatic **FCL Breakeven Advisor** (when `CBM >= 14 m³` or `Gross Weight >= 14 MT`, suggests switching to `20' DC FCL` because FCL is typically cheaper and safer than LCL above that threshold).
2. **3D Pallet Tool (`/xep-pallet`) — 2 Real-World VietArgo Pallet Types:**
   - **Type 1 — `"Pallet Nhựa D4-1137R"` (Plastic, Black Recycled PP):**
     - Dimensions: **`110 × 110 × 12.5 cm`** (`1100 × 1100 × 125 mm`, tolerance `±1%`)
     - Tare weight: **`7 kg`**
     - Entry: **4-way forklift entry** (`4 đường nâng`) · Single-faced (`1 mặt sử dụng`) · **20 anti-slip studs** (`20 nút chống trượt`) · Material: `PP tái sinh` · Color: `Đen` (`#1f2937`)
     - Load ratings: **Static load `1,800 kg`** (`Tải trọng tĩnh`) · **Dynamic load `600 kg`** (`Tải trọng động` — active forklift warning threshold!)
     - Verified Container Capacity: **`20' DC` = `10` pallets** (`2 × 5`) · **`40' DC / 40' HC` = `20` pallets** (`2 × 10`)
   - **Type 2 — `"Pallet Gỗ VietArgo"` (Wooden Pallet — Ogatan Charcoal Export):**
     - Tare weight: **`12 kg`**
     - Verified Container Capacity: **`20' DC` = `12` pallets** (`2 × 6`) · **`40' DC / 40' HC` = `26` pallets** (`2 × 13`)
     - **Dimension Math Verification (Important Domain Check):**
       - Customer message noted `"90x10x20"`. A `10 cm` width is physically impossible; `10` is a missing-digit typo for **`110 cm`**, because:
         - Width check: `2 × 110 cm = 220 cm <= 235 cm` (fits 2 rows across container width)
         - `40'`: `floor(1203 / 90) = 13` columns × 2 rows = **`26` pallets** (exact match!)
         - `20'`: `floor(590 / 90) = 6` columns × 2 rows = **`12` pallets** (exact match!)
       - Confirmed footprint: **`90 × 110 cm`** (`900 × 1100 mm`).
       - **Open confirmation needed before coding:** Confirm wooden pallet height (`12 cm`, `15 cm`, or `20 cm` — default candidate `150 mm` / `15 cm` unless customer explicitly uses `20 cm` tall blocks).
3. **UI / UX Polish:**
   - **Sticky Bottom Footer:** Fix `src/app/layout.tsx` (`body` as `flex min-h-screen flex-col`, `main` as `flex-1 w-full`) so the footer always stays pinned at the bottom of the viewport even on short pages (e.g., `/admin/catalog`, `/admin/users`, `/login`).
   - **Photo Lightbox Preview:** Clicking any uploaded container photo in **Tab 4 (`Đóng hàng thực tế & 6 Ảnh`)** or **Báo cáo Sếp (`/print-boss`)** opens a clean full-resolution lightbox modal with Prev/Next navigation, zoomable view, and slot caption (without breaking the `"Bấm để đổi ảnh"` action).
   - **Header WordPress Parity:** Preserve the user's `"Tool"` link in `WORDPRESS_NAV_LINKS` inside `SiteHeader.tsx` and highlight it as active when on `app.vietargo.com`.

```mermaid
flowchart TD
    A["/xep-container"] --> B{"Cargo Mode?"}
    B -->|"Hàng Than (charcoal)"| C["Lock FCL Mode<br/>-20 cm Ceiling Wrap"]
    B -->|"Hàng thường (standard)"| D{"Shipment Mode?"}
    D -->|"FCL (Nguyên cont)"| E["3D Multi-Container EMS Solver"]
    D -->|"LCL (Hàng lẻ / Ghép)"| F["LCL CBM & W/M Calculator<br/>+ FCL 20' Breakeven Advisor"]

    G["/xep-pallet"] --> H{"Pallet Material?"}
    H -->|"Pallet Nhựa D4-1137R"| I["1100×1100×125 mm · 7 kg<br/>Dynamic <= 600 kg · Static <= 1800 kg<br/>20' = 10 · 40' = 20"]
    H -->|"Pallet Gỗ VietArgo"| J["900×1100×H mm · 12 kg<br/>20' = 12 · 40' = 26"]
    I --> K["3D Pallet Visualizer + Load Guardrail"]
    J --> K
```

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `src/engine/types.ts` | Edit | Add `ShipmentLoadMode = "fcl" \| "lcl"`, `LclSummary`, and rich `PalletSpec` metadata (`material`, `heightMm`, `tareWeightKg`, `staticLoadKg`, `dynamicLoadKg`, `entryWays`, `antiSlipStuds`, `maxPer20Ft`, `maxPer40Ft`, `colorHex`). |
| `src/engine/constants.ts` | Edit | Register VietArgo `"Pallet Nhựa D4-1137R"` and `"Pallet Gỗ VietArgo"` as primary presets in `PALLET_SPECS` (ahead of generic ISO sizes). |
| `src/engine/lcl-calculator.ts` | Create | Pure TypeScript LCL calculation engine: total boxes, total CBM, total gross weight, chargeable W/M (`max(CBM, MT)`), and `shouldUpgradeToFcl20` advisory logic. |
| `src/engine/lcl-calculator.test.ts` | Create | Vitest unit tests covering LCL CBM, W/M billing basis, charcoal FCL lock invariant, and 20' FCL breakeven threshold. |
| `src/engine/pallet-solver.ts` | Edit | Incorporate pallet `heightMm` (deducted from max stack height), `tareWeightKg` (included in gross pallet weight), `dynamicLoadKg` / `staticLoadKg` warnings, and exact `maxPer20Ft` / `maxPer40Ft` container counts. |
| `src/engine/pallet-solver.test.ts` | Edit | Add tests verifying `D4-1137R` (`20' = 10`, `40' = 20`, `600 kg` dynamic load warning) and Wooden Pallet (`20' = 12`, `40' = 26`). |
| `src/components/container/ContainerCalculator.tsx` | Edit | Add FCL / LCL selector (auto-locked to FCL when `cargoMode === "charcoal"`), and render the LCL Summary & Breakeven panel when `shipmentMode === "lcl"`. |
| `src/components/pallet/PalletCalculator.tsx` | Edit | Add Material filter/cards (`Pallet Nhựa` vs `Pallet Gỗ`), display full VietArgo technical spec sheet (`D4-1137R` / `Pallet Gỗ`), live `600 kg` dynamic load warning badge, and exact `20' / 40'` pallet count summary. |
| `src/components/pallet/PalletScene3D.tsx` | Edit | Render Plastic Pallet (`#1f2937` black perforated deck) vs. Wooden Pallet (`#c89b63` natural wood slats) visually in Three.js based on `pallet.material`. |
| `src/app/layout.tsx` | Edit | Make `<body>` `flex min-h-screen flex-col` and `<main>` `flex-1 w-full` so the footer is always pinned to the bottom of the viewport. |
| `src/components/SiteHeader.tsx` | Edit | Highlight `"Tool"` in the WordPress top bar as active when on `app.vietargo.com`. |
| `src/components/ui/ImageLightbox.tsx` | Create | Reusable accessible image preview lightbox modal (ESC to close, Prev/Next arrows, caption, download/open-original link). |
| `src/components/admin/ShipmentWorkspace.tsx` | Edit | Add `"Xem ảnh"` preview trigger on each uploaded photo card in Tab 4 alongside `"Đổi ảnh"`, opening `ImageLightbox`. |
| `src/app/admin/shipments/[id]/print-boss/page.tsx` | Edit | Wire clickable photo preview (screen-only; zero impact on A4 print) via a lightweight client gallery wrapper. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Extended `PalletSpec` (`src/engine/types.ts`)
```ts
export type PalletMaterial = "plastic" | "wood";
export type ShipmentLoadMode = "fcl" | "lcl";

export interface PalletSpec {
  id: string;
  name: string;
  material: PalletMaterial;
  lengthMm: number;
  widthMm: number;
  heightMm: number;       // e.g. 125 mm for D4-1137R, 150 mm (or confirmed H) for Wood
  tareWeightKg: number;   // 7 kg (D4-1137R) | 12 kg (Wood)
  staticLoadKg?: number;  // 1800 kg (D4-1137R)
  dynamicLoadKg?: number; // 600 kg (D4-1137R) — forklift moving limit
  entryWays?: 2 | 4;
  antiSlipStuds?: number; // 20 (D4-1137R)
  maxPer20Ft?: number;    // 10 (D4-1137R) | 12 (Wood)
  maxPer40Ft?: number;    // 20 (D4-1137R) | 26 (Wood)
  standardNote: string;
  specBadges?: string[];  // e.g. ["PP tái sinh · Đen", "4 đường nâng", "20 nút chống trượt"]
}
```

### 3.2 VietArgo Pallet Presets (`src/engine/constants.ts`)
```ts
export const VIETARGO_PALLET_PRESETS: PalletSpec[] = [
  {
    id: "va-plastic-d4-1137r",
    name: "Pallet Nhựa D4-1137R (110 × 110 × 12,5 cm)",
    material: "plastic",
    lengthMm: 1100,
    widthMm: 1100,
    heightMm: 125,
    tareWeightKg: 7,
    staticLoadKg: 1800,
    dynamicLoadKg: 600,
    entryWays: 4,
    antiSlipStuds: 20,
    maxPer20Ft: 10,
    maxPer40Ft: 20,
    standardNote: "VietArgo · PP tái sinh · Đen · 1 mặt",
    specBadges: [
      "110 × 110 × 12,5 cm (±1%)",
      "Nặng 7 kg",
      "Tĩnh 1.800 kg · Động 600 kg",
      "4 đường nâng · 20 nút chống trượt",
      "Cont 20': 10 cái · Cont 40': 20 cái",
    ],
  },
  {
    id: "va-wood-90x110",
    name: "Pallet Gỗ VietArgo (90 × 110 × 15 cm)", // Height pending customer confirmation
    material: "wood",
    lengthMm: 900,
    widthMm: 1100,
    heightMm: 150,
    tareWeightKg: 12,
    entryWays: 2,
    maxPer20Ft: 12,
    maxPer40Ft: 26,
    standardNote: "VietArgo · Pallet gỗ xuất khẩu",
    specBadges: [
      "90 × 110 cm",
      "Nặng 12 kg",
      "Cont 20': 12 cái · Cont 40': 26 cái",
    ],
  },
];
```

### 3.3 LCL Summary Contract (`src/engine/lcl-calculator.ts`)
```ts
export interface LclSummary {
  totalPackages: number;
  totalVolumeCbm: number;      // Sum of (L*W*H / 1e9) * qty
  totalGrossWeightKg: number;
  totalGrossWeightMt: number;
  chargeableWm: number;        // Math.max(totalVolumeCbm, totalGrossWeightMt)
  billingBasis: "CBM" | "TON"; // Which metric drives LCL ocean freight
  estimated20FtFillPct: number;
  recommendSwitchToFcl20: boolean; // True when totalVolumeCbm >= 14 || totalGrossWeightMt >= 14
  advisoryMessage: string;
}
```

### 3.4 Invariants
1. **Charcoal FCL Lock:** Whenever `cargoMode === "charcoal"`, `shipmentMode` MUST be `"fcl"`. Switching from `standard (LCL)` back to `charcoal` automatically resets `shipmentMode` to `"fcl"`.
2. **Dynamic Load Safety:** On `Pallet Nhựa D4-1137R`, whenever `cargoWeightPerPalletKg > 600` (dynamic load), display an amber warning (`"Vượt tải trọng động 600 kg khi nâng hạ xe nâng"`). Whenever `cargoWeightPerPalletKg > 1800` (static load), display a red error.
3. **Pure Engine:** `src/engine/lcl-calculator.ts` and `src/engine/pallet-solver.ts` MUST remain 100% pure TypeScript (zero React/DOM/Prisma imports).

---

## 4. Step-by-Step Implementation Flow

1. **Step 1 — Sticky Footer & Header Active State:**
   - Update `src/app/layout.tsx` (`<body className="flex min-h-screen flex-col antialiased">` and `<main className="w-full flex-1 ...">`).
   - Highlight `"Tool"` in `src/components/SiteHeader.tsx` (`text-amber-200 underline underline-offset-4` when on app routes).
2. **Step 2 — Photo Lightbox Preview (`ImageLightbox.tsx`):**
   - Build `src/components/ui/ImageLightbox.tsx` with keyboard navigation (`Escape`, `ArrowLeft`, `ArrowRight`), image counter (`1 / 6`), caption bar, and `"Mở ảnh gốc"` link.
   - Update Tab 4 photo cards in `ShipmentWorkspace.tsx`: clicking the image opens the lightbox; clicking the `"Đổi ảnh"` button triggers the hidden `<input type="file">`.
3. **Step 3 — FCL / LCL Mode in 3D Container Tool:**
   - Create `src/engine/lcl-calculator.ts` + unit tests `src/engine/lcl-calculator.test.ts`.
   - Update `ContainerCalculator.tsx` with a crisp `FCL / LCL` pill toggle (locked to `FCL` with explanation badge when `cargoMode === "charcoal"`, freely switchable when `cargoMode === "standard"`).
   - When `LCL` is active, show the **LCL Consolidation Card** (Total Packages, Total CBM, Gross Weight, Chargeable W/M, and FCL 20' Breakeven Advisor) while keeping the 3D preview functional for visual reference.
4. **Step 4 — VietArgo Plastic (`D4-1137R`) & Wooden Pallet Presets in `/xep-pallet`:**
   - Update `src/engine/types.ts`, `src/engine/constants.ts`, `src/engine/pallet-solver.ts`, and `src/engine/pallet-solver.test.ts`.
   - Update `PalletCalculator.tsx` with 2-tab/card selector (`Pallet Nhựa D4-1137R` vs `Pallet Gỗ VietArgo` + `"Khác (Chuẩn ISO)"`), full spec chips, live `600 kg` dynamic-load warning, tare-weight inclusion (`+7 kg` / `+12 kg`), and exact `20' / 40'` container capacity display (`10 / 20` vs `12 / 26`).
   - Update `PalletScene3D.tsx` to render black PP plastic geometry vs. natural wood plank geometry.

---

## 5. Security Rules & Common Pitfalls

- **CSP & Lightbox Images:** Lightbox renders URLs from `https://media.vietargo.com` (already whitelisted in `next.config.ts` CSP `img-src`). Never pass untrusted external URLs or `javascript:` URIs into `<img src>`.
- **No Unintended Data Loss on Tab 4:** Keep `"Đổi ảnh"` as an explicit button separated from `"Xem trước"` (stop event propagation) so users clicking to preview a photo never accidentally trigger the file picker.
- **Pallet Height Deduction:** Remember that total stacked pallet height = `pallet.heightMm + cargoStackHeightMm`. Always subtract `pallet.heightMm` (`125 mm` for `D4-1137R`, `150 mm` for wood) from the container door height (`2280 mm` for `20'/40'DC`, `2585 mm` for `40'HC`) when computing max layers!

---

## 6. Local & Production Verification Checklist

1. **Automated Checks:**
   - `.\node_modules\.bin\tsc --noEmit` → exit code `0`.
   - `.\node_modules\.bin\vitest run` → all existing + new LCL & Pallet tests pass (`0` failures).
   - `.\node_modules\.bin\next build` → exit code `0`.
2. **Manual UI / Domain Verification:**
   - Open `/admin/catalog` on a 1080p desktop → verify footer stays pinned at the bottom of the screen (zero floating gap below footer).
   - Open `/admin/shipments/[id]` Tab 4 → click any uploaded photo → verify full-screen lightbox preview opens, Prev/Next cycles through all uploaded slots, and `"Đổi ảnh"` still uploads WebP cleanly.
   - Open `/xep-container`:
     - Select `"Hàng Than"` → verify `FCL` is locked and `-20 cm` ceiling wrap is active.
     - Select `"Hàng thường"` → switch to `LCL` → verify CBM, Gross Weight, W/M, and FCL 20' breakeven advisor calculate accurately.
   - Open `/xep-pallet`:
     - Select `"Pallet Nhựa D4-1137R"` → verify `110×110×12.5 cm`, `7 kg`, `20' = 10`, `40' = 20`, black 3D pallet mesh, and dynamic load warning triggers when cargo exceeds `600 kg/pallet`.
     - Select `"Pallet Gỗ VietArgo"` → verify `90×110 cm`, `12 kg`, `20' = 12`, `40' = 26`, and wooden 3D pallet mesh.
