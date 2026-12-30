# Phase 4 — Export Reporting (Boss Excel/PDF + 6 Photos & Buyer Report), White-Label Tracking & WordPress SEO

> **Module Scope:** Boss Report Generator (Multi-Cont Net Weight Table + 6-Photo Pages), Buyer Packing List Report, White-Label Shipment Tracking Portal (`/tracking`), and WordPress `vietargo.com` Subdomain & SEO Integration.  
> **Depends On:** Phase 1–3 (Prisma 6, R2 Photos, Costing Engine, Stage 2 Actuals).

---

## 1. Module Goal & Architectural Decisions

Phase 4 delivers the **client-facing and executive outputs** that turn operational data into professional deliverables and inbound SEO traffic:

1. **Executive Report for Boss (`"Báo cáo cho Sếp"` — Excel `.xlsx` & Print-ready PDF):**
   - **Page 1:** VietArgo Logo, Report Title, Loading Date (`"Ngày đóng"`), Loading Location (`"Địa điểm"`), Financial Summary (FOB, CFR/CIF, FX Variance), and the **Multi-Container Actual Yield Table** (`Hàng 1..6 + TỔNG` × dynamic columns `Loại 1`, `Loại 2`, `Loại 3`, `Net Weight 1`, `Net Weight 2`, `Net Weight 3`).
   - **Page 2+:** Repeating header + clean 2×3 grid displaying the **6 actual loading photos** per container (nylon liner, layer 1, mid-load, full door, seal close-up, truck/container number & stamp).
2. **Buyer Report (`"Báo cáo cho Khách hàng"` — PDF & Excel):**
   - Strictly excludes all internal supplier costs, margins, and VND local charges.
   - Displays VietArgo Logo (and optional Buyer Logo), Shipment/Booking/Cont/Seal numbers, and per-SKU Packing List (`Tên hàng`, `Kích thước`, `Số lượng`, `Net Weight`, `Gross Weight`).
3. **White-Label Shipment Tracking Portal (`/tracking`):**
   - Buyers enter their **Booking Number** (e.g., Maersk `283064008`), **Bill of Lading (B/L)**, or **Container Number** directly on `app.vietargo.com/tracking` — keeping buyers inside VietArgo's brand instead of sending them to third-party carrier sites.
   - **Hybrid Adapter Pattern:** Supports automated sync from carrier/aggregator APIs (Maersk API, DCSA carrier APIs, ShipsGo / JSONCargo / SeaRates) **AND** manual milestone updates by VietArgo Admin/Staff (`TrackingEvent` timeline: `LOADED` → `DEPARTED` → `TRANSSHIPMENT` → `ARRIVED` → `DELIVERED`), plus direct carrier lookup links for all **19 shipping lines operating in Vietnam** (Maersk Line, CMA CGM, MSC, Hapag-Lloyd, ONE, Evergreen Line, COSCO, Yang Ming, HMM, ZIM, PIL, APL, Wan Hai, SITC, OOCL, KMTC, RCL, Sinotrans, Sinokor).
4. **Point-to-Point Vessel Schedule Finder (`/tracking` Tab 2 — `"Lịch tàu chạy theo Cảng đi → Cảng đến"`):**
   - Visitors and staff select **Port of Loading (`Cảng đi`, POL)** and **Port of Discharge (`Cảng đến`, POD)** (plus optional carrier filter across the 19 shipping lines) to list upcoming sailings per carrier: **Shipping Line, Vessel / Voyage, ETD, ETA, Transit Time (days), Direct vs Transshipment, and Cut-off Date**.
   - **Hybrid Schedule Engine:** Powered by the `VesselSchedule` table (curated/imported weekly by VietArgo Admin/Forwarders for $0 API cost across all 19 carriers) with pluggable live sync adapters for DCSA-compliant carrier APIs (Maersk, Hapag-Lloyd, CMA CGM, MSC) or paid aggregators (SeaRates / Linescape).
5. **WordPress `vietargo.com` Subdomain & SEO Bridge:**
   - Clean subdomain routing (`app.vietargo.com`), dynamic OpenGraph/JSON-LD structured metadata on `/xep-container`, `/xep-pallet`, and `/tracking`, plus canonical backlinks and header/footer links pointing back to `https://vietargo.com/` product pages.

```mermaid
flowchart LR
    DB["PostgreSQL + R2 Photos"] --> Boss["Boss Report Builder<br/>(ExcelJS .xlsx + Print PDF)<br/>Table + 6 Photos/Cont"]
    DB --> Buyer["Buyer Report Builder<br/>(Sanitized Packing List PDF)<br/>Zero Internal Cost Leaks"]
    DB --> Track["Public /tracking Portal<br/>(Search by B/L or Cont#)"]
    CarrierAPI["Optional Carrier API<br/>(ShipsGo / JSONCargo)"] -.->|"Cron / Manual Sync"| DB
    WP["vietargo.com (WordPress)"] <-->|"Subdomain Links + SEO JSON-LD"| Track
```

---

## 2. Exact Directory & File Map

```text
src/
├── lib/
│   ├── report-excel.ts                # ExcelJS generator for Boss Report (Financial sheet + Multi-Cont Net Weight sheet + embedded images) & Buyer Packing List
│   └── tracking-adapter.ts            # Hybrid Tracking interface (Manual DB events + pluggable ShipsGo/JSONCargo API sync)
└── app/
    ├── tracking/
    │   └── page.tsx                   # Public White-Label Portal with 2 Tabs: [Tra cứu Booking/Bill/Cont] & [Lịch tàu chạy POL -> POD]
    ├── api/
    │   ├── tracking/route.ts          # Public GET ?q=<BOOKING_OR_BL_OR_CONT> (strictly sanitized DTO: zero costs, zero buyerName)
    │   ├── schedules/route.ts         # Public GET ?pol=<POL>&pod=<POD>&lineId=<OPTIONAL> (Point-to-point vessel schedules across 19 lines)
    │   └── admin/
    │       ├── schedules/route.ts     # Admin CRUD & bulk import for VesselSchedule
    │       └── shipments/[id]/
    │       ├── report/boss/route.ts   # GET ?format=xlsx|json (ADMIN/SUPER_ADMIN only)
    │       ├── report/buyer/route.ts  # GET ?format=xlsx|json (STAFF/ADMIN/SUPER_ADMIN)
    │       └── tracking/route.ts      # POST add manual milestone / POST trigger carrier API sync
    └── admin/shipments/[id]/
        ├── print-boss/page.tsx        # Print-optimized A4 Boss Report (Page 1: Net Weight Table, Page 2+: 6 Photos per Cont)
        └── print-buyer/page.tsx       # Print-optimized A4 Buyer Packing List Report
```

---

## 3. Data Contracts & Report Layouts

### 3.1 Boss Report Table Contract (Matching `bảng báo cáo cho sếp.png`)

```ts
export interface BossReportContainerRow {
  seqNo: number; // 1..6+
  containerNumber: string | null;
  sealNumber: string | null;
  quantitiesBySku: Record<string, number>; // e.g., { "Loại 1": 20, "Loại 2": 33, "Loại 3": 22 }
  netWeightBySkuKg: Record<string, number>; // e.g., { "Loại 1": 200, ... }
  photos: { slotIndex: number; caption: string; url: string }[]; // 1..6
}

export interface BossReportDTO {
  companyLogoUrl: string;
  reportTitle: string;
  shipmentCode: string;
  loadingDate: string;
  loadingLocation: string;
  skuColumns: string[]; // Dynamic: ["Loại 1", "Loại 2", "Loại 3", ...]
  rows: BossReportContainerRow[];
  totals: {
    quantitiesBySku: Record<string, number>;
    netWeightBySkuKg: Record<string, number>;
  };
  financialSummary: {
    estimatedFxRate: number;
    actualFxRate: number | null;
    fobVnd: number;
    cfrVnd: number;
    cifVnd: number;
  };
}
```

### 3.2 Public Tracking Response DTO (`GET /api/tracking?q=...`)

> **Privacy Rule:** Lookup accepts `bookingNumber` (e.g., `283064008`), `billOfLading`, or `containerNumber` (never sequential internal `shipmentCode`) and **omits `buyerName`** so competitors cannot enumerate VietArgo's customer list.

```ts
export interface PublicTrackingDTO {
  trackingRef: string; // Matched Booking #, B/L #, or Container #
  shippingLineName: string | null;
  carrierTrackingUrl: string | null; // e.g., "https://www.maersk.com/tracking/283064008"
  bookingNumber: string | null;
  billOfLading: string | null;
  polPort: string | null;
  podPort: string | null;
  etd: string | null;
  eta: string | null;
  stage: string;
  containers: { containerNumber: string | null; sealNumber: string | null }[];
  timeline: {
    eventTime: string;
    location: string;
    statusCode: string;
    description: string;
  }[];
}

export interface VesselScheduleDTO {
  id: string;
  shippingLineName: string;
  scacCode: string | null;
  polPort: string;
  podPort: string;
  vesselName: string;
  voyageNo: string | null;
  etd: string;
  eta: string;
  transitDays: number;
  isDirect: boolean;
  transshipPort: string | null;
  cutoffDate: string | null;
}
```

---

## 4. Step-by-Step Implementation Flow

1. **Install ExcelJS:** `pnpm add exceljs` (server-side `.xlsx` generation with styled headers, borders, auto-sum `TỔNG` row, and optional embedded container thumbnails).
2. **Build Boss & Buyer Print/PDF Views:**
   - Use `@media print` CSS (`break-after: page`) so Page 1 renders Logo + Metadata + Multi-Cont Net Weight Table, and each subsequent page renders the repeating header + **6-photo 2×3 grid** for each container cleanly to A4 PDF via browser Print-to-PDF or headless export.
3. **Build Public `/tracking` Portal:**
   - Clean search input accepting Booking #, B/L #, or Container #.
   - Visual vertical milestone stepper (`Đã đóng hàng` → `Tàu khởi hành (ETD)` → `Chuyển tải` → `Đến cảng đích (ETA)` → `Đã giao hàng`) with VietArgo green `#217d3d` progress indicators.
   - Rate-limit `/api/tracking` (`30 req/min/IP`) to prevent enumeration scraping.
4. **Configure WordPress Subdomain & SEO:**
   - DNS: Add `CNAME` record `app.vietargo.com` pointing to Next.js host (Vercel / VPS).
   - Add JSON-LD (`SoftwareApplication` & `Organization`) metadata linking back to `https://vietargo.com/`, plus navigation links from WordPress menu (`Export & Logistics` → `3D Container Calculator` & `Track Your Shipment`).

---

## 5. Security Rules & Common Pitfalls

- **Zero Cost Leakage in Buyer Report & Tracking API:** Explicitly construct `BuyerReportDTO` and `PublicTrackingDTO` with allowlisted fields only — never spread Prisma `Shipment` objects directly into `NextResponse.json()`.
- **Image CORS for Print/PDF:** Ensure `MEDIA_CDN_BASE_URL` serves proper `Access-Control-Allow-Origin` headers so all 6 R2 container photos render cleanly in both print preview and ExcelJS image buffers.
- **Role Guard on Boss Report:** `/api/admin/shipments/[id]/report/boss` and `/admin/shipments/[id]/print-boss` MUST enforce `requireRole(["SUPER_ADMIN", "ADMIN"])`.

---

## 6. Local & Production Verification Checklist

- [ ] `GET /api/admin/shipments/[id]/report/boss?format=xlsx` downloads a valid `.xlsx` file with matching `Loại 1..N`, `Net Weight 1..N`, and `TỔNG` formulas.
- [ ] Opening `/admin/shipments/[id]/print-boss` and triggering Print Preview shows Page 1 (table) and Page 2+ (6-photo grid per container) with zero clipped images.
- [ ] `GET /api/tracking?q=<BILL_NO>` returns `200 OK` with timeline and **zero** cost/supplier fields in the JSON payload.
- [ ] `pnpm typecheck`, `pnpm test`, and `pnpm build` all exit `0`.
