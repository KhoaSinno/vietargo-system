# Phase 3 — Admin CONT 2-Stage Lifecycle, Cost of Goods, Local Charges Excel Engine & Dual-Snapshot FX

> **Module Scope:** `/admin/shipments/*`, Cost of Goods (`"Giá vốn tiền hàng"`), Local Charges & Ocean Freight (`"Chi phí nội địa"` + `O.F`), Dual-Snapshot USD/VND Exchange Rate Service, FOB & CFR/CIF Calculator.  
> **Depends On:** Phase 1 (Prisma 6 Schema, 3-Tier RBAC, R2 Storage) & Phase 2 (3D Packing Snapshot).

---

## 1. Module Goal & Business Workflow

VietArgo's export cycle spans **1 to 2 months** per shipment. A major operational pain point is that costs and exchange rates estimated when booking a container differ from actual figures when loading and exporting 2 months later.

Phase 3 implements the complete **2-Stage CONT Lifecycle & Financial Engine**:
- **Stage 1 (`PLANNING` — 1–2 Months Before Export):** Admin/Staff initializes a `Shipment` (CONT), links the 3D Packing Plan, selects product variants & multiple suppliers (`"Giá xưởng"`), toggles optional packaging cost (`"Giá bao bì"` — default **Free / hidden**), fills Local Charges + Ocean Freight (`O.F`), and locks `estimatedFxRate` (USD→VND from live FX API).
- **Stage 2 (`EXPORTED` — Actual Loading & Dispatch):** Staff/Admin re-opens the exact same CONT to enter actual `containerNumber`, `sealNumber`, actual loaded quantities/net weights per SKU per container, uploads the **6 loading photos**, locks `actualFxRate` (FX Gain/Loss computed automatically), and finalizes reports.

```mermaid
sequenceDiagram
    participant Staff as Staff / Admin
    participant API as Next.js Admin API
    participant FX as FX API (VCB / ExchangeRate)
    participant DB as PostgreSQL (Prisma 6)

    Note over Staff,DB: Stage 1: Planning (Month 0)
    Staff->>API: POST /api/admin/shipments (Init CONT + 3D Plan)
    API->>FX: Fetch live USD/VND rate
    FX-->>API: e.g. 26,110 VND
    API->>DB: Save Shipment + estimatedFxRate + 17 default local charge rows

    Note over Staff,DB: Stage 2: Actual Export (Month +2)
    Staff->>API: PATCH /api/admin/shipments/:id/actuals (Cont#, Seal#, Actual Qty, 6 Photos)
    Staff->>API: PATCH /api/admin/shipments/:id/costs (Lock actualFxRate)
    API->>DB: Update actualFxRate (estimatedFxRate stays immutable!)
    API-->>Staff: Return FOB, CFR/CIF & FX Variance (Estimated vs Actual)
```

---

## 2. Exact Directory & File Map

```text
src/
├── lib/
│   ├── fx-service.ts                  # Fetches live USD/VND (Vietcombank XML / open.er-api.com fallback) with 1h cache
│   └── costing.ts                     # Pure financial calculator: Factory + Packaging + Local Charges + OF -> FOB & CFR/CIF
├── app/
│   ├── api/admin/
│   │   ├── fx/latest/route.ts         # GET live USD/VND rate suggestion
│   │   ├── products/route.ts          # CRUD ProductCategory / Product / ProductVariant
│   │   ├── suppliers/route.ts         # CRUD Suppliers
│   │   ├── shipments/route.ts         # GET list + POST create Stage 1 shipment (auto-seeds 17 local charge rows)
│   │   └── shipments/[id]/
│   │       ├── route.ts               # GET/PATCH shipment header & Stage 2 actuals
│   │       ├── costs/route.ts         # GET/PUT factoryCosts, packagingCosts, localCharges (ADMIN/SUPER_ADMIN only)
│   │       └── containers/[contId]/photos/route.ts  # Save uploaded 6-photo storageKeys
│   └── admin/
│       ├── shipments/page.tsx         # Shipment list with stage badges (PLANNING -> LOADING -> EXPORTED -> IN_TRANSIT)
│       ├── shipments/new/page.tsx     # Stage 1 CONT initialization wizard
│       └── shipments/[id]/page.tsx    # Tabbed Workspace: [Tổng quan & 3D] [Giá vốn tiền hàng] [Chi phí nội địa & OF] [Đóng hàng & 6 Ảnh]
```

---

## 3. Exact Financial Rules & Default 17-Row Local Charge Template

### 3.1 Tab 1 — `"Giá vốn tiền hàng"`
1. **Sub-tab `"Giá xưởng"`:**
   - Supports hierarchical charcoal variants (`"Than đòn"` → `"Đóng"`, `"Sì ke"`; `"Than cục"` → `"Cục"`, `"Pha trộn"`).
   - Multi-supplier rows: each row picks a `Supplier` (`Tên NCC`), `ProductVariant` (`Tên hàng`), `Danh mục sản phẩm`, `Số lượng (kg)`, `Đơn giá`, `Thuế nhập tay` (`manualTax`).
2. **Sub-tab `"Giá bao bì"` (Optional — Default Free/Hidden):**
   - Controlled by `shipment.hasPackagingCost` checkbox (default `false` = Free).
   - When toggled `true`, reveals editable table: `Loại` (`Thùng carton`, `Bao PP`, `Bao OPP`), `Số lượng`, `Đơn giá`, `Thành tiền` (auto `SL × Đơn giá`), `Thuế nhập tay`.

### 3.2 Tab 2 — `"Chi phí nội địa"` & Ocean Freight (`O.F`) — Exact Excel Rules
When a new Shipment is initialized, auto-seed these **17 standard rows** (matching VietArgo's Excel template + `add_rows.md`):

| # | Charge Name | Basis (`chargeBasis`) | Excel Highlight | Unit | Currency | Default VAT | Included in FOB? |
| --- | --- | --- | --- | --- | --- | --- | :---: |
| 1 | `O.F [POL-POD]` | `PER_CONTAINER` | Blue (Shipping Line + Agent) | `Cont` | `USD` | **0%** | **No** (in CFR/CIF) |
| 2 | `THC` | `PER_CONTAINER` | White | `Cont` | `USD` | 8% | Yes |
| 3 | `BILL` | **`PER_SHIPMENT`** | **Green (Fixed qty = 1)** | `Set` | `USD` | 8% | Yes |
| 4 | `SEAL` | `PER_CONTAINER` | White | `Cont` | `USD` | 8% | Yes |
| 5 | `TELEX` | **`PER_SHIPMENT`** | **Green (Fixed qty = 1)** | `Set` | `USD` | 8% | Yes |
| 6 | `Trucking [Kho - Cảng]` | `PER_CONTAINER` | White (linked to LoadingLocation) | `Cont` | `VNĐ` | 8% | Yes |
| 7 | `BẠT` (Nylon/Tarpaulin) | `PER_CONTAINER` | White | `Cont` | `VNĐ` | 8% | Yes |
| 8 | `Vanning` | `PER_CONTAINER` | White | `Cont` | `VNĐ` | 8% | Yes |
| 9 | `Đi lại cho giám định` | `PER_DAY` | White | `Ngày` | `VNĐ` | 8% | Yes |
| 10 | `TEM D-G` | `PER_CONTAINER` | White | `Cont` | `VNĐ` | 8% | Yes |
| 11 | `Nâng/Hạ` | `PER_CONTAINER` | White | `Cont` | `VNĐ` | 8% | Yes |
| 12 | `Thông Quan` | `PER_CONTAINER` | White | `Cont` | `VNĐ` | 8% | Yes |
| 13 | `C/O` | **`PER_SHIPMENT`** | **Green (Fixed qty = 1)** | `Set` | `VNĐ` | 8% | Yes |
| 14 | `Phyto` | **`PER_SHIPMENT`** | **Green (Fixed qty = 1)** | `Set` | `VNĐ` | 8% | Yes |
| 15 | `Fumi` | `PER_CONTAINER` | White | `Cont` | `VNĐ` | 8% | Yes |
| 16 | `Insurance` | `PER_SHIPMENT` | White | `Lô` | `VNĐ` | 8% | No (in CIF) |
| 17 | `DHL waybill` | **`PER_SHIPMENT`** | **Green (Fixed qty = 1)** | `Set` | `VNĐ` | 8% | Yes |

### 3.3 Exact Calculation Formulas (`src/lib/costing.ts`)
- For each charge row using active `fxRate` (`actualFxRate ?? estimatedFxRate`):
  - `effectiveQty = (chargeBasis === "PER_SHIPMENT") ? 1 : (chargeBasis === "PER_CONTAINER" ? shipment.containerCount : row.quantity)`
  - `netVnd = (row.currency === "USD") ? Math.round(effectiveQty * row.rateAmount * fxRate) : Math.round(effectiveQty * row.rateAmount)`
  - `vatVnd = Math.round(netVnd * (row.vatPct / 100))`
  - `totalVnd = netVnd + vatVnd`
- **Summary Totals:**
  - `factoryTotalVnd` = sum of all `"Giá xưởng"` rows (`quantityKg * unitPrice` converted to VND + `manualTax` as fixed VND or `%`)
  - `packagingTotalVnd` = `hasPackagingCost ? sum(packaging rows + manualTax) : 0`
  - `localChargesTotalVnd` = sum of `totalVnd` for all rows with `costGroup === "LOCAL_FOB"`
  - `oceanFreightTotalVnd` = sum of `totalVnd` for rows with `costGroup === "OCEAN_FREIGHT"`
  - `insuranceTotalVnd` = sum of `totalVnd` for rows with `costGroup === "INSURANCE_CIF"`
  - **`Giá FOB (VND & USD)`** = `factoryTotalVnd + packagingTotalVnd + localChargesTotalVnd`
  - **`Giá CFR (VND & USD)`** = `Giá FOB + oceanFreightTotalVnd`
  - **`Giá CIF (VND & USD)`** = `Giá CFR + insuranceTotalVnd`
  - **Unit Pricing for International Quotes (Critical for Charcoal Export):**
    - `totalNetWeightMt = sum(ContainerLoadItem.totalNetWeightKg) / 1000` (falls back to planned 3D weight in Stage 1)
    - **`FOB USD / Tấn (USD/MT)`** = `(Giá FOB VND / fxRate) / totalNetWeightMt`
    - **`CFR USD / Tấn (USD/MT)`** & **`CIF USD / Tấn (USD/MT)`**
  - **Profit & FX Variance (for Boss Report):**
    - When `sellingPriceUsd` is entered, compute **Estimated Gross Profit** (Stage 1 FX) vs **Actual Gross Profit** (Stage 2 FX) and **FX Gain/Loss** (`Actual Cost VND - Estimated Cost VND`).

---

## 4. Step-by-Step Implementation Flow

1. **Build `src/lib/fx-service.ts`:** Fetch live USD/VND sell rate from Vietcombank official XML endpoint (`https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx`) with automatic fallback to `https://open.er-api.com/v6/latest/USD` and in-memory 1-hour TTL cache.
2. **Build `src/lib/costing.ts` + Vitest unit tests:** Verify exact match against the Excel screenshot (`O.F 2850 USD @ 26,110 = 74,413,500 VND`, `0% VAT`, `THC 230 USD = 6,005,300 + 480,424 VAT = 6,485,724 VND`, total `113,860,122 VND`) and verify that changing `containerCount` from `1` to `3` triples `PER_CONTAINER` rows while keeping Green `PER_SHIPMENT` rows (`BILL`, `TELEX`, `C/O`, `Phyto`, `DHL waybill`) at `qty = 1`.
3. **Build Admin Shipment APIs & Stage 1/2 UI:** Implement the 4-tab shipment detail page with green badge indicators on `PER_SHIPMENT` rows, blue highlight on `O.F`, and a clean 6-slot drag-and-drop photo uploader (`ContainerPhoto` slots 1–6) per container.

---

## 5. Security Rules & Common Pitfalls

- **Strict RBAC on Financial Tabs:** `STAFF` receives `403` on `/api/admin/shipments/[id]/costs`; UI hides cost tabs for `STAFF` and shows only `[Tổng quan & 3D]` and `[Đóng hàng & 6 Ảnh]`.
- **Immutability of `estimatedFxRate`:** Once Stage 1 is created, `estimatedFxRate` cannot be overwritten by Stage 2 updates — Stage 2 only writes `actualFxRate` and `actualFxAt`.
- **Zero-error rounding:** Perform all intermediate math with integer VND rounding (`Math.round`) per row so the sum of displayed rows always equals the `TOTAL` row to the exact `1 VNĐ`.

---

## 6. Local & Production Verification Checklist

- [ ] Vitest verifies VietArgo's exact Excel test case (`110,938,150` Net + `2,921,972` VAT = `113,860,122 VNĐ`).
- [ ] Changing `containerCount` from `1` → `3` keeps `BILL`, `TELEX`, `C/O`, `Phyto`, `DHL waybill` at `qty = 1` and updates `THC`, `SEAL`, `Trucking`, `BẠT`, `Vanning`, `TEM D-G`, `Nâng/Hạ`, `Thông Quan`, `O.F` to `qty = 3`.
- [ ] Toggling `"Giá bao bì"` off resets `packagingTotalVnd = 0` without deleting draft inputs until saved.
- [ ] Entering Stage 2 `actualFxRate` displays clear FX gain/loss comparison without altering Stage 1 snapshot.
