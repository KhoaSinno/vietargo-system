# Phase 11 — Electronic Loading Log, 2-Page A4 Loading Report, Pallet Upsell, VI/EN & Live Tracking

> **Status:** Planned  
> **Depends On:** Phase 2.2, Phase 4, Phase 8.1, Phase 10  
> **Source Specifications:** `docs/session/ss_31_12/ss.md` + user notes (`Hàng 1 → Hàng cuối`, `cm` default, Phaata vessel schedules, multi-carrier Tracking API)

---

## 1. Module Goal & Architecture Diagram

Complete the warehouse-floor operations, buyer-facing reports, public 3D tool conversion UX, and ocean tracking upgrades discussed in the 31/12 client review:

1. **Tab 4 Electronic Loading Log (`Nhật ký điện tử đóng CONT` — `STAFF` permission) & Row-by-Row Actual 3D Visualizer:**
   - Replace paper tally books: record actual loaded cartons/bags **row-by-row from container front wall to doors (`Hàng 1 → Hàng cuối`)** with progressive **Save** per row so warehouse supervisors reconcile every single row with the loading crew leader as proof against foreign buyer shortage claims.
   - **Row-by-Row Actual 3D Model (Distinct from `/container-packing` Planning Tool):**
     - Unlike `/container-packing` (auto-solver for pre-sale estimation), Tab 4 renders a **live interactive 3D Container directly from the staff's actual row-by-row entries (`Hàng 1 → Hàng cuối`)**!
     - Each row represents a cross-sectional slice from **Left to Right** (`trái → phải`) stacked floor-to-ceiling. Within any single row, `STAFF` can enter **1 SKU or multiple SKUs** and choose placement mode:
       - `BASE` (main stack from floor up, left-to-right),
       - `TOP_FILL` (**small bags / cartons tucked into remaining ceiling headroom above the main stack** — e.g. 10 main bags stacked up + small bags tucked on top),
       - `LEFT` / `RIGHT` (side-by-side split within the same row).
     - On the **Internal/Boss 2-Page A4 Container Loading Report (`/print-loading`)**, the 3D container model **automatically renders and snapshots itself into a crisp high-DPI `<img>` at the top of Page 1** directly from saved `loadingRows` (zero manual capture button, zero stale screenshots). The **Buyer English Report (`/print-loading-en`)** intentionally omits the 3D diagram per client policy.
   - Add trip fields per container: **`Biển số xe đầu kéo`**, **`Tên tài xế`**, **`SĐT tài xế`**, and **`Nhân viên phụ trách`** (with `STAFF` allowed to edit actual row counts, adjust row 3D placement & upload photos, zero access to Tab 2/3 pricing, and no delete permission).
2. **2-Stage Vertical `9:16` Photo Workflow:**
   - **Stage A — Trước khi đóng cont (4–6 photos, vertical `9:16` phone format):** Empty container, container floor, container number, tarpaulin/bạt installation, seal & pickup slip.
   - **Stage B — Sau khi đóng cont (6 photos, vertical `9:16`)** + **Cargo Photos (`1..N`)**.
3. **Separate 2-Page A4 Container Loading Report (`Báo cáo Đóng CONT` — VN & EN):**
   - Strictly separate **Container Loading Report** from **Export Costing Report (`Báo cáo Chi phí Sếp`)** so internal FOB/CFR/CIF prices NEVER appear on operational or buyer loading reports.
   - **Page 1:** Trip header (Date/Time, Staff in charge, Location, Cont Type, Cont#/Seal#, Truck Plate, Driver) + **Actual Row-by-Row 3D Container Snapshot at the top** + Row-by-Row table (`Hàng 1 → Hàng N`) with color-coded SKU columns, Net Weight totals, and `Đầu cont` / `Cửa cont` notes.
   - **Page 2:** Vertical `9:16` Before-Loading + After-Loading photo grids.
   - **English Buyer Version (`/print-loading-en`):** 100% English labels, zero cost/price leakage, ready to email directly to foreign buyers.
4. **3D Tools Upgrades (`/container-packing` & `/pallet-packing`):**
   - Change default dimension unit to **`cm`** on both `/container-packing` and `/pallet-packing`.
   - Add **Full-Pallet Upsell Advisor** on `/pallet-packing` for dried fruit / LCL orders (e.g., ordered `40 cartons`, `50 cartons/pallet` → highlights **`"Còn thiếu 10 thùng để đủ 1 pallet chẵn"`** / **`"Add 10 more cartons to complete 1 full pallet"`**).
   - Add **VI / EN Bilingual Toggle** across public tools (`/container-packing`, `/pallet-packing`, `/tracking`) while keeping `/admin/*` in Vietnamese.
5. **Shipping Lines Priority, Phaata Schedule Bridge & Multi-Carrier Tracking API:**
   - Pin VietArgo's top 3 shipping lines (**Maersk, MSC, Hapag-Lloyd**) to the top of all shipping-line dropdowns (both Admin & `/tracking`).
   - Integrate **Phaata (`phaata.com`)** vessel schedule lookup bridge inside `/tracking`.
   - Productionize 3rd-party multi-carrier Container/B/L Live Tracking API (**JSONCargo** ~\$20–30/month, covering Maersk, MSC, Hapag-Lloyd, ONE, COSCO, CMA CGM, Evergreen, OOCL, HMM...) with PostgreSQL response caching to stay well inside monthly API quotas.

```mermaid
flowchart TB
    subgraph Warehouse["Warehouse Floor (Mobile-First · STAFF Role)"]
        TRIP["Container Trip Header<br/>Truck Plate · Driver Name/Phone · Staff"]
        TALLY["Row-by-Row Electronic Tally<br/>Hàng 1 -> Hàng N (Progressive Save)"]
        PHOTOS["2-Stage Vertical 9:16 Photos<br/>Before (4-6) + After (6) + Cargo (1..N)"]
    end

    subgraph Reports["Strictly Separated A4 Reports"]
        R_LOAD_VN["2-Page A4 Loading Report (VN)<br/>Page 1: Rows 1..N | Page 2: 9:16 Photos + 3D<br/>(ZERO Pricing)"]
        R_LOAD_EN["2-Page A4 Loading Report (EN)<br/>Buyer-Safe English Packing Proof<br/>(ZERO Pricing)"]
        R_COST["Boss Costing Report (ADMIN)<br/>FOB / CFR / CIF & Margin Only"]
    end

    subgraph PublicTools["Public SEO Tools (VI / EN · Default 'cm')"]
        CONT3D["/container-packing<br/>Default cm · VI/EN"]
        PAL3D["/pallet-packing<br/>Default cm · Full-Pallet Upsell Advisor"]
        TRK["/tracking<br/>Top-3 Lines (Maersk/MSC/Hapag)<br/>JSONCargo Live API + Phaata Schedules"]
    end

    Warehouse --> R_LOAD_VN
    Warehouse --> R_LOAD_EN
```

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `prisma/schema.prisma` | Edit | Add `truckPlate`, `driverName`, `driverPhone`, `supervisorName`, `loadingStartedAt`, `loadingFinishedAt`, `loading3dSnapshotKey` to `ShipmentContainer`; add `ContainerLoadingRow` model (`rowIndex 1..N`, `skuQuantitiesJson`, `note`, `savedAt`); add `displayOrder` to `ShippingLine`; add `TrackingCache` model (TTL cache for 3rd-party Tracking API responses). |
| `prisma/seed.ts` | Edit | Set `displayOrder` on `ShippingLine` (`1 = Maersk`, `2 = MSC`, `3 = Hapag-Lloyd`, others `>= 10`). |
| `src/engine/actual-row-builder.ts` | Create | Pure TypeScript 3D geometry builder converting staff's actual `Hàng 1 → Hàng N` entries (with `BASE` / `TOP_FILL` / `LEFT` / `RIGHT` placement per SKU) into exact 3D blocks inside the container (Front Wall -> Door End, Left -> Right, Floor -> Ceiling) for Three.js rendering. |
| `src/engine/__tests__/actual-row-builder.test.ts` | Create | Unit tests verifying row depth partitioning, `TOP_FILL` stacking above `BASE` bags, bounds safety inside container dimensions, and color parity. |
| `src/components/admin/ActualRowLoading3D.tsx` | Create | Interactive Three.js 3D viewer mounted inside Tab 4 (`Tab4LoadingLog.tsx`) that live-renders `Hàng 1 → Hàng N` with `Đầu cont`/`Cửa cont` markers and SKU color legend, plus an `autoPrintSnapshot` mode that automatically renders a print-safe `<img>` on `/print-loading` (Boss/Internal report only — zero manual capture button). |
| `src/engine/pallet-upsell.ts` | Create | Pure TypeScript calculator computing `cartonsPerFullPallet`, `fullPallets`, `remainderCartons`, `cartonsNeededForFullPallet`, `fillPctLastPallet`, and `recommendedTotalQty` for the Full-Pallet Upsell Advisor. |
| `src/engine/__tests__/pallet-upsell.test.ts` | Create | Unit tests for exact-pallet, partial-pallet (`40/50 -> missing 10`), multi-pallet (`110/50 -> 2 full + 10 -> missing 40`), and edge cases (`0` qty). |
| `src/lib/i18n/public-dict.ts` | Create | Lightweight, zero-dependency **VI / EN** dictionary for public navigation, `/container-packing`, `/pallet-packing`, and `/tracking` (persisted via cookie `va_lang` / localStorage). |
| `src/components/PublicLangProvider.tsx` | Create | Client context + `VI | EN` pill toggle mounted in `SiteHeader.tsx` for public routes only (never alters `/admin/*` Vietnamese UI). |
| `src/components/ContainerApp.tsx` | Edit | Change default unit from `"mm"` to **`"cm"`**; wire `usePublicLang()` VI/EN labels; add 1-click **"Lưu ảnh 3D vào Báo cáo Đóng Cont"** canvas capture helper. |
| `src/components/PalletApp.tsx` | Edit | Change default unit from `"mm"` to **`"cm"`**; display prominent **Full-Pallet Upsell Advisor** banner (*"Còn thiếu X thùng để đủ 1 pallet chẵn"* / *"Add X cartons to fill 1 full pallet"*) with 1-click **"Chốt tròn X thùng"** button; wire `usePublicLang()`. |
| `src/app/api/admin/shipments/[id]/containers/[containerId]/loading-log/route.ts` | Create | `GET`, `PUT` (`STAFF` + `ACCOUNTANT` + `ADMIN` + `SUPER_ADMIN`): save trip header (`truckPlate`, `driverName`, `driverPhone`, `supervisorName`) and progressive row-by-row tally (`Hàng 1..N`), auto-recomputing `ContainerLoadItem.actualQty` & `totalNetWeightKg` from the sum of all saved rows! |
| `src/components/admin/Tab4LoadingLog.tsx` | Create | Mobile-optimized Electronic Loading Log component mounted inside Tab 4 of `ShipmentWorkspace.tsx`: Trip Header form, progressive `Hàng 1 → Hàng N` table with per-row **Lưu** button + `Đầu cont` / `Cửa cont` quick tags + color-coded SKU headers, and 3-section `9:16` photo uploader (`Trước đóng 4–6 ảnh`, `Sau đóng 6 ảnh`, `Ảnh hàng hóa 1..N`). |
| `src/app/admin/shipments/[id]/print-loading/page.tsx` | Create | **Separate 2-Page A4 Container Loading Report (Vietnamese)** — Page 1: Trip header + Row `1..N` color-coded table + totals; Page 2: Vertical `9:16` Before + After photos + 3D visual. Zero pricing/costing fields. |
| `src/app/admin/shipments/[id]/print-loading-en/page.tsx` | Create | **Separate 2-Page A4 Container Loading Report (English — Buyer-Safe)** — identical 2-page layout in clean English (`Container Loading Report`, `Row 1..N`, `Front Wall` / `Door End`, Before/After `9:16` photos). Zero pricing/costing fields. |
| `src/app/admin/shipments/[id]/print-boss/page.tsx` | Edit | Keep focused as **Báo cáo Chi phí Xuất khẩu (Sếp)** (FOB / CFR / CIF & Margin) and add quick link button to open the separate 2-Page **Báo cáo Đóng CONT**. |
| `src/lib/carrier-tracking.ts` | Edit | Upgrade existing live tracking adapter (`fetchFromJsonCargo` + `fetchFromMaerskDcsa`) with PostgreSQL `TrackingCache` (2-hour TTL to protect monthly quota) and optional carrier hint parameter (`shippingLineScac`) for faster JSONCargo resolution. |
| `src/app/api/tracking/route.ts` | Edit | Query `TrackingCache` -> live `JSONCargo` API -> internal `Shipment` milestones; return unified timeline directly on `app.vietargo.com/tracking` without forcing users off-site. |
| `src/components/TrackingPortal.tsx` | Edit | Prioritize **Maersk, MSC, Hapag-Lloyd** at the top of carrier selector; display live multi-carrier tracking timeline inline; add **Tra cứu Lịch tàu (Phaata)** tab/panel with pre-filled route launcher (`https://phaata.com`) and VI/EN labels. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Prisma `6.19.3` Schema Extensions

```prisma
// --- Additions to ShipmentContainer ---
// truckPlate           String?
// driverName           String?
// driverPhone          String?
// supervisorName       String?
// loadingStartedAt     DateTime?
// loadingFinishedAt    DateTime?
// loading3dSnapshotKey String?               // Optional 3D canvas screenshot stored in Cloudflare R2
// loadingRows          ContainerLoadingRow[]

model ContainerLoadingRow {
  id                String            @id @default(cuid())
  containerId       String
  container         ShipmentContainer @relation(fields: [containerId], references: [id], onDelete: Cascade)
  rowIndex          Int               // 1 = Đầu cont (Front Wall) ... N = Cửa cont (Door End)
  // JSON array of { loadItemId, skuLabel, colorHex, qty, netKg, placement: "BASE" | "TOP_FILL" | "LEFT" | "RIGHT" }
  skuBreakdownJson  Json
  positionNote      String?           // e.g. "Đầu cont", "Giữa cont", "Cửa cont"
  savedByUserId     String?
  savedAt           DateTime          @default(now())

  @@unique([containerId, rowIndex])
  @@index([containerId, rowIndex])
}

// --- Addition to ShippingLine ---
// displayOrder Int @default(100) // 1 = Maersk, 2 = MSC, 3 = Hapag-Lloyd

model TrackingCache {
  id           String   @id @default(cuid())
  queryKey     String   @unique // Normalized "<TYPE>:<NUMBER>:<SCAC>"
  provider     String   // JSONCARGO | MAERSK_DIRECT
  payloadJson  Json
  fetchedAt    DateTime @default(now())
  expiresAt    DateTime

  @@index([expiresAt])
}
```

### 3.2 Photo Slot Index Convention (Zero Migration Needed on `ContainerPhoto`)

| Slot Index Range | Stage | Orientation | Required / Count | Labels |
| --- | --- | :---: | :---: | --- |
| `11..16` | **Trước khi đóng cont** (Before Loading) | `9:16` Vertical | 4–6 photos | `11: Cont trống`, `12: Sàn cont`, `13: Số cont`, `14: Lót / treo bạt`, `15: Seal & Phiếu nhận cont`, `16: Góc kiểm tra khác` |
| `1..6` | **Sau khi đóng cont** (After Loading — preserves all Phase 1–8 existing photos!) | `9:16` Vertical | 6 photos | `1: Lót bạt / lớp đầu`, `2: Xếp 1/3 cont`, `3: Xếp 2/3 cont`, `4: Đầy cửa cont`, `5: Đóng cửa & Seal`, `6: Biển số xe & Số cont` |
| `101..120` | **Ảnh hàng hóa** (Cargo Close-ups) | Any / `9:16` | 1..20 photos | `Ảnh hàng hóa #1 .. #N` |

> **Backwards Compatibility:** Existing slots `1..6` and `101..120` remain 100% intact; new Before-Loading slots cleanly occupy `11..16` with zero destructive DB migration!

### 3.3 Full-Pallet Upsell Advisor Contract (`src/engine/pallet-upsell.ts`)

```ts
export interface PalletUpsellAdvice {
  cartonsPerFullPallet: number;
  orderedCartons: number;
  fullPallets: number;
  remainderCartons: number;
  cartonsNeededForFullPallet: number; // 0 when already an exact multiple
  fillPctLastPallet: number;          // 0..100
  recommendedTotalCartons: number;    // orderedCartons + cartonsNeededForFullPallet
  shouldSuggestUpsell: boolean;       // true when remainderCartons > 0
}
```
- **Example (`ss.md`):** `orderedCartons = 40`, `cartonsPerFullPallet = 50` → `fullPallets = 0`, `remainderCartons = 40`, `cartonsNeededForFullPallet = 10`, `fillPctLastPallet = 80%`, `recommendedTotalCartons = 50`, `shouldSuggestUpsell = true`.

---

## 4. Step-by-Step Implementation Flow

1. **Schema & Shipping Line Priority Seed:**
   - Add `ContainerLoadingRow`, `TrackingCache`, `ShipmentContainer` trip fields, and `ShippingLine.displayOrder` in `prisma/schema.prisma`.
   - Run `npx prisma db push && npx prisma generate`.
   - Update `prisma/seed.ts` and all `prisma.shippingLine.findMany` queries to order by `[{ displayOrder: "asc" }, { name: "asc" }]` so **Maersk (1), MSC (2), Hapag-Lloyd (3)** always appear first.
2. **Build Tab 4 Electronic Loading Log (`STAFF` Mobile-First UX):**
   - Implement `/api/admin/shipments/[id]/containers/[containerId]/loading-log`:
     - Accepts single-row progressive save OR full table save.
     - Automatically sums `ContainerLoadingRow.skuBreakdownJson` per SKU across all saved rows and updates `ContainerLoadItem.actualQty` + `totalNetWeightKg` inside one Prisma transaction (so Packing List, CI, and Boss Costing always stay synchronized with the tally!).
     - Enforces `STAFF` can add/edit rows and upload photos, **cannot** delete saved rows once locked (only `ADMIN`/`SUPER_ADMIN` can delete rows).
   - Build `Tab4LoadingLog.tsx`:
     - Sticky mobile bottom **"Lưu hàng hiện tại"** button for 1-thumb warehouse entry.
     - Color-coded SKU column headers matching the 3D container palette.
     - 3-section `9:16` portrait photo cards (`aspect-[9/16]`) with lightbox preview and WebP compression via `/api/media/upload`.
3. **Build Separate 2-Page A4 Container Loading Reports (VN & EN):**
   - Create `/admin/shipments/[id]/print-loading` (VN) and `/admin/shipments/[id]/print-loading-en` (EN):
     - **Page 1 (`break-after-page`):** VietArgo letterhead logo + Trip Header (`Ngày giờ`, `Nhân viên phụ trách`, `Địa điểm`, `Loại Cont`, `Số Cont / Seal`, `Biển số xe`, `Tài xế`) + Row-by-Row table (`Hàng 1 → Hàng N`) with color-coded SKU headers, `Đầu cont` / `Cửa cont` notes, and bold grand total row (`Tổng thùng/bao` & `Tổng Net Weight kg / MT`).
     - **Page 2:** Compact vertical `9:16` photo grid (**Trước đóng cont** + **Sau đóng cont**) + optional 3D color-coded visual snapshot.
     - Explicitly exclude ALL `factoryCosts`, `packagingCosts`, `localCharges`, `estimatedFxRate`, `actualFxRate`, and `sellingPriceUsd` from Prisma `select` on these two pages (defense-in-depth against accidental cost leakage!).
4. **Upgrade `/container-packing` & `/pallet-packing` (`cm` Default + Pallet Upsell + VI/EN):**
   - Switch initial unit state from `"mm"` to **`"cm"`** (keeping `mm / cm / inch` selector intact; internal 3D engine math stays in `mm` for exact precision).
   - Implement `src/engine/pallet-upsell.ts` + Vitest tests and render the interactive **Full-Pallet Upsell Card** inside `PalletApp.tsx` with a 1-click **"Tăng lên X thùng (chẵn Y pallet)"** button.
   - Add `PublicLangProvider.tsx` (`VI | EN`) in `SiteHeader.tsx` for public routes (`/container-packing`, `/pallet-packing`, `/tracking`).
5. **Upgrade `/tracking` (JSONCargo Live API + Phaata Vessel Schedules):**
   - Upgrade existing `src/lib/carrier-tracking.ts` (do NOT create a duplicate tracking client):
     - Primary provider: **JSONCargo API** (`https://api.jsoncargo.com/api/v1/containers/{number}` & `/bol/{number}`, header `x-api-key: $JSONCARGO_API_KEY`) — budget ~\$20–30/month, covers Maersk, MSC, Hapag-Lloyd, CMA CGM, COSCO, ONE, Evergreen, OOCL, HMM.
     - Cache responses in PostgreSQL `TrackingCache` for `2 hours` (configurable `TRACKING_CACHE_TTL_MIN=120`) so repeated buyer refreshes cost `$0` quota.
     - Gracefully fall back to internal `TrackingEvent` milestones + direct carrier portal link if API key is not configured or rate-limited.
   - Add **Tra cứu Lịch tàu (Phaata)** panel in `TrackingPortal.tsx` with VietArgo's common Vietnam POLs (`Cát Lái / Hồ Chí Minh`, `Hải Phòng`, `Cái Mép`) and direct link/launcher to `https://phaata.com`.

---

## 5. Security Rules & Common Pitfalls

- **Strict Costing Isolation on Loading Reports & `STAFF` Role:** Both `/print-loading` and `/print-loading-en` MUST use explicit Prisma `select` projections that **never fetch** `factoryCosts`, `packagingCosts`, `localCharges`, `estimatedFxRate`, `actualFxRate`, or `sellingPriceUsd`.
- **No Unchecked 3rd-Party API Quota Burn:** Protect `/api/tracking` with existing sliding-window rate limiting (`src/lib/rate-limit.ts`) AND PostgreSQL `TrackingCache` (2-hour TTL per tracking number) so bots or impatient users clicking Refresh cannot exhaust the paid JSONCargo monthly quota.
- **No API Keys in Client Bundle:** Keep `JSONCARGO_API_KEY` and `MAERSK_CONSUMER_KEY` strictly server-side inside `/api/tracking` (never prefix with `NEXT_PUBLIC_`).
- **Pitfall — `cm` vs `mm` Engine Unit Mismatch:** Changing the UI default to `cm` must ONLY change the display unit and default sample values (e.g., `60 × 40 × 30 cm` instead of `600 × 400 × 300 mm`). Keep `src/engine/` internal math strictly in `mm` so all 47+ existing unit tests continue to pass untouched!
- **Pitfall — `9:16` Portrait Photos Overflowing A4 Page 2:** Portrait `9:16` images are tall; on A4 print (`297mm` height minus `24mm` margins = `273mm` usable), render **4 columns × 3 rows** (or **6 columns × 2 rows** with `h-[80mm]` max height) so Before (6) + After (6) photos fit cleanly onto Page 2 without spilling onto a blank Page 3.

---

## 6. Local & Production Verification Checklist

```powershell
npx prisma db push
npx prisma generate
.\node_modules\.bin\next typegen
pnpm typecheck
pnpm test
pnpm build
```

- [ ] Logging in as `STAFF` grants access to Tab 4 Electronic Loading Log (trip header, `Hàng 1 → Hàng N` progressive save, Before/After/Cargo `9:16` photos) while blocking Tab 2, Tab 3, and Boss Costing Report (`403` / hidden).
- [ ] Saving `Hàng 1`, `Hàng 2`, `Hàng 3` in Tab 4 persists each row immediately and auto-updates `ContainerLoadItem.actualQty` & `totalNetWeightKg` without manual re-entry.
- [ ] Both `/print-loading` (VN) and `/print-loading-en` (EN) print cleanly in **exact 2 A4 pages** (Page 1: Trip header + color-coded `Hàng 1..N` table; Page 2: `9:16` Before + After photos + 3D visual) with **zero pricing/FX/cost data** in HTML or network payload.
- [ ] `/container-packing` and `/pallet-packing` default to **`cm`** on initial load and switch smoothly between **VI** and **EN** via the header toggle.
- [ ] Entering `40 cartons` for a `50 cartons/pallet` setup on `/pallet-packing` displays **"Còn thiếu 10 thùng để đủ 1 pallet chẵn"** and clicking the quick-fill button updates order quantity to `50`.
- [ ] Shipping line dropdowns across Admin & `/tracking` list **Maersk, MSC, Hapag-Lloyd** as items #1, #2, #3.
- [ ] `/tracking` shows live multi-carrier timeline inline (cached in `TrackingCache` for 2 hours when `JSONCARGO_API_KEY` is configured) and exposes the **Phaata (`phaata.com`)** vessel schedule lookup section.
