# Phase 13 — Visual Hierarchy, Surface Contrast & Clean Operational UX

> **Module Scope:** Project-wide visual redesign, contrast elevation, and operational UX cleanup across the **entire VietArgo application** — Public 3D Tools (`/container-packing`, `/pallet-packing`), White-Label Tracking (`/tracking`), Login (`/login`), Global Header/Footer, AND every Admin CMS module (`/admin/*`) — grounded in the **VietArgo Export Operations** aesthetic (`frontend-design` + `clean-ui-copy` standards). Solves flat low-contrast surfaces, indistinguishable sidebar/content boundaries, redundant row action buttons, overlong labels, and sparse/undersized cards across every single route.  
> **Prerequisites:** Phase 12 (`commit 2a9ecbf`) deployed and verified.  
> **Engineering Guardrails:** Preserve 100% of `@media print` A4 PDF templates (print stays pure `#FFFFFF` with dark ink), preserve all 4-Tier RBAC rules, keep `src/engine/` pure TypeScript, and maintain `0px` horizontal overflow on mobile (`360px–430px`) and desktop (`1280px–1440px`).

---

## 1. Module Goal, Visual Diagnosis & Design Architecture

### 1.1 Concrete UI/UX Defects Identified from Live Audit
Inspecting live production screenshots (`Danh mục dữ liệu`, `Hồ sơ Container`, `Kho Bao bì`) and auditing all 20 Admin components revealed five systemic visual & UX flaws:

1. **Zero Figure-Ground Separation (Everything Sinks Into Cream):**
   - The page background (`#fffbf6`), `AdminSidebar` (`#ffffff`), and content table cards (`#ffffff`) all share nearly identical light cream/white luminance with faint `1px` `#e9e2d5` borders. At a glance, users cannot immediately separate **Navigation (Sidebar)** from **Workspace Canvas** from **Data Surfaces (Cards / Tables)**.
2. **Low-Contrast Table Headers & Flat Row Dividers:**
   - Table headers use pale `bg-[#fffbf6]` with faint `text-slate-500` text, making columns blur into body rows. Clickable rows lack a clear hover cue or crisp borders.
3. **Redundant Row Actions & Cluttered Button Copy (`clean-ui-copy` violations):**
   - `ShipmentsTableClient.tsx` already navigates on row click (`onClick={() => router.push(...)}`), yet still renders a redundant **`Mở →`** / **`Chi tiết →`** button in every row.
   - Action buttons carry verbose/parenthetical labels: `+ Khởi tạo CONT mới (GĐ 1)`, `Tạo 3 hồ sơ mẫu`, `Hợp đồng & Hóa đơn`, `Duyệt yêu cầu xóa`, `Sản phẩm & Biến thể`, `Kho đóng hàng`.
   - No consistent rule distinguishes **Icon-Only** actions (self-evident: Edit, Delete, Print, Download, Preview) from **Icon + Short Label** actions (domain-specific: `Điều chỉnh SL`, `Thẻ kho`, `Đồng bộ`, `+ Tạo CONT`).
4. **Sparse, Undersized Cards with Weak Data Hierarchy:**
   - On `Kho Bao bì` (`PackagingInventoryManager.tsx`), a single card stretches to ~650 px wide with mostly blank space, tiny `10px–12px` metric labels, and a flat cream strip where the hero KPI (`Tồn hiện tại: 5.000`) barely stands out from `Tổng nhập` and `Đã xuất CONT`.
   - On `/admin` (`Dashboard`), KPI cards lack color accents, icons, and direct click-through navigation, while quick-action tiles contain redundant multi-line `<p>` filler copy.
5. **Typography Scale Too Small for Operational Scanning:**
   - Overuse of `text-[10px]` and `text-[11px]` across metadata, badges, prices, and table cells forces eye strain on both desktop monitors and warehouse phones.

### 1.2 VietArgo 4-Layer Surface & Color Architecture

To create unmistakable 1-second spatial clarity while staying 100% faithful to the `vietargo.com` brand (`#217d3d` green + `#f26b1d` action orange), Phase 13 establishes a strict **4-Layer Elevation & Contrast System**:

| Layer | Token | Hex Value | Visual Role |
| :---: | --- | --- | --- |
| **L0 — Top Brand Bar** | `--va-brand` | `#217d3d` | WordPress bridge header (`vietargo.com` identity) |
| **L1 — Navigation Rail** | `--va-sidebar-bg` | `#14261D` *(Deep Forest Slate)* | High-contrast dark-forest Admin sidebar with white ink (`#F4F7F5`), crisp active emerald pill (`#217d3d` + `border-emerald-400/30`), and muted section dividers (`#243B2F`) — **instantly unmistakable as Navigation** |
| **L2 — Workspace Canvas** | `--bg-page` | `#ECE9E2` *(Grounded Warm Stone)* | Distinct neutral backdrop (`~8%` darker than `#FFFFFF`) so white content cards and tables **pop crisply** without heavy drop shadows |
| **L3 — Elevated Content Card** | `--va-surface` | `#FFFFFF` + `border-[#D5CFC4]` + `shadow-[0_1px_3px_rgba(13,27,42,0.06)]` | Primary data containers (Tables, Filter Bars, Packaging/Customer/Vault Cards, KPI tiles) |
| **L4 — Table Header / Metric Well** | `--va-surface-muted` | `#F5F2EC` + `border-b border-[#D5CFC4]` | Structured table headers (`text-[#1E2E26] font-bold text-xs`) and inset KPI strips |
| **Accent — Primary CTA** | `--va-cta-green` / `--va-cta-orange` | `#217d3d` / `#f26b1d` | Primary create/save buttons (`#217d3d`) & high-priority alerts/switches (`#f26b1d`) |

### 1.3 Spatial Layout & Component Wireframes

```mermaid
flowchart LR
    subgraph Shell["App Shell · Canvas #ECE9E2"]
        direction LR
        Nav["L1: AdminSidebar (#14261D)<br/>Dark Forest Rail · White Text<br/>Active Pill #217d3d<br/>User Badge + Logout"]
        subgraph Main["L2: Workspace Column"]
            Top["Page Header: Bare H1 (24px Bold)<br/>+ 1 Primary CTA (1–3 words)"]
            Filter["L3: Filter/Tab Strip (#FFFFFF)<br/>Crisp border #D5CFC4 · Active #217d3d"]
            Data["L3: Data Surface (#FFFFFF)<br/>• Table: L4 Header #F5F2EC + Clickable Rows<br/>• OR 3-Col Dense Cards w/ Hero Metric"]
        end
    end
    Nav --- Main
```

#### Redesigned Packaging Card (`Kho Bao bì` — 3-Column Dense Grid on `xl:`)
```text
┌─────────────────────────────────────────────┐
│ [Icon] PK-0001  [Thùng Carton]       [Trash]│  <- Crisp header, icon-only delete
│ Thùng 10kg bb                               │  <- 16px bold title (#0d1b2a)
│ 📍 Cần Thơ                                  │  <- 13px muted location
├─────────────────────────────────────────────┤
│ Tồn hiện tại                    5.000 cái   │  <- 24px bold hero metric (#217d3d)
│ ████████████████████████░░░░░░  100% còn    │  <- Visual stock bar (amber if low)
│ Nhập: +5.000    ·    Xuất CONT: -0          │  <- 13px tabular breakdown
├─────────────────────────────────────────────┤
│ 12.000 ₫/cái      [↓ Điều chỉnh] [🕒 Thẻ kho]│  <- 14px bold price + concise CTAs
└─────────────────────────────────────────────┘
```

#### Redesigned `Hồ sơ CONT` Row (Clickable Row, Zero Redundant `"Mở"`)
```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Mã lô / Khách hàng     │ Trạng thái │ Container │ Hãng tàu / Tuyến │ Ảnh│ 🗑 │
├────────────────────────┼────────────┼───────────┼──────────────────┼────┼────┤
│ VA-2026-DEMO-03        │ [Đã giao]  │ 1 × 40HC  │ Hapag-Lloyd      │10/6│[🗑]│
│ Riyadh Shisha & Grill  │            │           │ HCM → DAMMAM     │    │    │
└────────────────────────┴────────────┴───────────┴──────────────────┴────┴────┘
  ↳ Entire row is clickable (hover:bg-[#edf6f0] + left green border accent)
  ↳ Redundant "Mở →" text removed; Trash is icon-only with e.stopPropagation()
```

---

## 2. Exact Directory & File Map

| File Path | Single Responsibility & Phase 13 Changes |
| --- | --- |
| **A. Global Shell & Public Routes** | |
| `src/app/globals.css` | Upgrade `--bg-page` to `#ece9e2` (grounded warm stone), add semantic CSS variables (`--va-sidebar-bg`, `--va-surface`, `--va-border`, `--va-surface-muted`), and add `.va-card` / `.va-table-head` utility classes (screen only; print stays `#ffffff`). |
| `src/app/layout.tsx` & `src/components/SiteHeader.tsx` | Upgrade Row 2 sub-bar and footer borders from faint `#e9e2d5` to crisp `#d5cfc4`, give inactive tool pills distinct contrast (`bg-[#f5f2ec] border-[#d5cfc4]`), and add subtle shadow separation under the header. |
| `src/app/login/page.tsx` | Elevate login card (`border-[#d5cfc4] shadow-sm`), remove filler `<p>` subtitle, crisp input borders (`border-[#cbc4b8]`), and clean focus ring (`focus:ring-2 focus:ring-[#217d3d]/20`). |
| `src/components/ContainerCalculator.tsx` | Upgrade all 35 faint `border-[#e9e2d5]` / `bg-[#fffbf6]` panels, SKU cards, KPI summary tiles, and breakdown tables to L3 (`bg-white border-[#d5cfc4] shadow-xs`) + L4 (`bg-[#f5f2ec] text-[#24362d]`); raise small metadata text floor from `10px–11px` to `12px–13px`; keep SKU color badges high-contrast. |
| `src/components/PalletCalculator.tsx` | Upgrade all 24 faint `border-[#e9e2d5]` / `bg-[#fffbf6]` panels, VietArgo Plastic/Wood preset cards, KPI summary cards, and upsell banners to L3/L4 contrast with crisp active rings (`ring-2 ring-[#217d3d]/25`). |
| `src/components/TrackingPortal.tsx` | Upgrade all 14 faint `border-[#e9e2d5]` / `bg-[#fffbf6]` search, timeline, and schedule cards to L3/L4 contrast; keep tabs, inputs, and carrier badges high-contrast and scannable. |
| **B. Admin Navigation & Dashboard** | |
| `src/lib/admin-nav.ts` | Clean sidebar labels per `clean-ui-copy`: `"Hợp đồng"` (was `"Hợp đồng & Hóa đơn"`), `"Duyệt yêu cầu"` (was `"Duyệt yêu cầu xóa"`), `"Kho bao bì"`, `"Kho chứng từ"`, `"Danh mục"`, `"Tài khoản"`. |
| `src/components/admin/AdminSidebar.tsx` | Redesign into **Deep Forest Slate (`#14261D`)** navigation rail with high-contrast white/emerald typography, clear user identity card at top, left-accent active state, and subtle red-tinted logout footer. |
| `src/components/admin/MobileBottomNav.tsx` | Match upgraded `#d5cfc4` borders, higher-contrast active emerald indicator (`bg-[#eef7f1] text-[#1c6a34]`), and crisp drawer contrast. |
| `src/app/admin/page.tsx` | Redesign Dashboard: high-contrast KPI cards with tinted icon badges, `text-3xl font-extrabold tabular-nums`, direct `<Link>` wrap on KPI cards, and clean quick-action tiles without filler `<p>` paragraphs. |
| **C. Admin Shipments & Warehouse Operations** | |
| `src/components/admin/ShipmentsTableClient.tsx` & `SeedDemoShipmentsButton.tsx` | Remove redundant `"Mở →"` / `"Chi tiết →"` from rows & mobile cards; add crisp left-accent hover feedback on clickable rows; shorten buttons (`+ Tạo CONT`, `+ Dữ liệu mẫu`); shorten filter & status badges (`Dự toán`, `Đang đóng`, `Đã xuất`, `Vận chuyển`, `Đã giao`); raise table header contrast (`bg-[#f5f2ec] border-b border-[#d5cfc4] text-[#1e2e26]`). |
| `src/app/admin/shipments/new/page.tsx` | Upgrade initialization card borders to `#d5cfc4`, remove filler subtitles, crisp section headers. |
| `src/components/admin/ShipmentWorkspace.tsx` & `Tab4LoadingLog.tsx` & `MobilePhotoGallery.tsx` | Apply crisp L3/L4 card & table contrast (`border-[#d5cfc4]`, `bg-[#f5f2ec]` thead), shorten step tab labels (`1. Tổng quan`, `2. Giá vốn`, `3. Chi phí nội địa`, `4. Đóng hàng`) per `clean-ui-copy`, and remove redundant section subtitles. |
| **D. Admin Commercial, Inventory, Vault & Master Data** | |
| `src/components/admin/PackagingInventoryManager.tsx` | Redesign card grid (`md:grid-cols-2 xl:grid-cols-3`), elevate `"Tồn hiện tại"` to `text-2xl font-extrabold tabular-nums`, add visual stock-ratio progress bar, raise text floor to `13px–14px`, shorten CTAs (`Điều chỉnh`, `Thẻ kho (N)`), and use crisp `border-[#d5cfc4] shadow-xs`. |
| `src/components/admin/CatalogManager.tsx` | Shorten tab labels (`Khách hàng`, `Hãng tàu`, `Nhà cung cấp`, `Sản phẩm`, `Kho đóng`), raise card/table contrast (`border-[#d5cfc4]`, `bg-[#f5f2ec]` thead), keep Edit/Delete icon-only, shorten `+ Thêm hãng tàu` -> `+ Thêm`. |
| `src/components/admin/CommercialWorkspace.tsx` & `BankAccountsManager.tsx` | Apply crisp L3/L4 borders (`border-[#d5cfc4]`, `bg-[#f5f2ec]` thead), shorten create CTAs (`+ Báo giá`, `+ HĐXK`, `+ PI`, `+ CI`, `+ HĐ Nội địa`), keep Print/Download/Edit/Delete icon-only in desktop rows, and upgrade Bank Account cards to structured high-contrast grid. |
| `src/components/admin/CustomersTab.tsx` | Apply L3/L4 card & table contrast (`border-[#d5cfc4]`, `bg-[#f5f2ec]` thead), bump text floor from `11px` to `13px`, keep Edit/Delete icon-only. |
| `src/components/admin/DocumentsVaultClient.tsx` | Apply L3/L4 card & table contrast, shorten title/buttons (`+ Tải lên`), keep Preview/Download/Delete icon-only in desktop rows. |
| `src/components/admin/DeletionApprovalsClient.tsx` & `UsersManager.tsx` | Apply L3/L4 contrast, clear status badges, concise `"Duyệt"` / `"Từ chối"` & `"Đổi MK"` / `"Khóa"` actions, legible `14px` body copy. |

---

## 3. Icon-Only vs. Icon+Label & Typography Contracts

### 3.1 Strict Button Labeling Matrix (`clean-ui-copy`)

| Action Category | Rendering Rule | Examples |
| --- | --- | --- |
| **Row Navigation (Open Detail)** | **NO button** — entire `<tr>` / card is clickable with `cursor-pointer hover:bg-[#edf6f0]` | `Hồ sơ CONT` rows & mobile cards |
| **Universal Row CRUD / File Ops** | **Icon-Only** (`h-8 w-8` desktop, `min-h-[42px]` mobile) + `title` + `aria-label` | Edit (`Pencil`), Delete (`Trash2`), Print (`Printer`), Download (`Download`), Preview (`Eye`), Copy (`Copy`) |
| **Domain-Specific / State Actions** | **Icon + 1–3 Word Label** (zero parentheticals, zero `& ...` tails) | `+ Tạo CONT`, `+ Báo giá`, `+ HĐXK`, `+ Tải lên`, `Đồng bộ`, `Điều chỉnh`, `Thẻ kho`, `Tạo PI`, `Tạo CI`, `Duyệt`, `Từ chối` |
| **Navigation & Tabs** | **1–3 Words max** | `Tổng quan`, `Hồ sơ CONT`, `Hợp đồng`, `Kho chứng từ`, `Kho bao bì`, `Duyệt yêu cầu`, `Danh mục`, `Tài khoản` |

### 3.2 Typography & Contrast Floor (WCAG AA `>= 4.5:1`)

| Role | Tailwind Class | Minimum Size | Contrast Target |
| --- | --- | :---: | --- |
| Page `<h1>` | `text-2xl font-extrabold tracking-tight text-[#0d1b2a]` | `24px` | `> 14:1` on `#ece9e2` |
| Card / Section Title | `text-base font-bold text-[#0d1b2a]` | `16px` | `> 15:1` on `#ffffff` |
| Hero Card Metric (KPI / Stock) | `text-2xl sm:text-3xl font-extrabold tabular-nums` | `24–30px` | High focal anchor |
| Table Header `<th>` | `bg-[#f5f2ec] text-xs font-bold text-[#24362d]` | `12px` | `> 10:1` on `#f5f2ec` |
| Table Body / Card Body | `text-sm text-[#0d1b2a]` / secondary `text-xs text-slate-600` | `13–14px` / `12px` | Avoid `text-[10px]` for readable data |
| Sidebar Nav Item | `text-sm font-semibold text-emerald-50/90` (active `bg-[#217d3d] text-white`) | `14px` | `> 10:1` on `#14261D` |

---

## 4. Step-by-Step Implementation Flow

### Step 1 — Surface Tokens & Grounded Canvas (`src/app/globals.css`)
Update `:root` and `body` in `src/app/globals.css`:
```css
:root {
  --bg-page: #ece9e2;
  --va-sidebar-bg: #14261d;
  --va-surface: #ffffff;
  --va-surface-muted: #f5f2ec;
  --va-border: #d5cfc4;
  --ink-primary: #0d1b2a;
  --vietargo-green: #217d3d;
  --vietargo-charcoal: #1a1a1a;
  --vietargo-cta: #f26b1d;
}
```
*(Verify `@media print` still forces `background: #ffffff !important` so print sheets remain pure white).*

### Step 2 — High-Contrast Deep Forest Admin Sidebar (`src/lib/admin-nav.ts`, `src/components/admin/AdminSidebar.tsx`)
1. Clean `admin-nav.ts` labels (`"Hợp đồng"`, `"Duyệt yêu cầu"`, `"Kho bao bì"`).
2. Style `AdminSidebar.tsx` with `bg-[#14261d] text-white border border-[#1f392c] shadow-sm`:
   - User identity block at top with subtle `bg-white/5 border-b border-white/10`, bright white `fullName`, muted `text-emerald-200/75` email, and emerald role badge (`bg-[#217d3d]/40 text-emerald-200 border border-emerald-400/30`).
   - Nav items: `text-emerald-50/85 hover:bg-white/10 hover:text-white`; active item: `bg-[#217d3d] text-white shadow-xs ring-1 ring-emerald-400/30`.
   - Logout button at bottom: `text-red-300 hover:bg-red-500/15 hover:text-red-200`.

### Step 3 — Clickable Rows & Crisp Contrast on `Hồ sơ CONT` (`src/components/admin/ShipmentsTableClient.tsx`)
1. Remove the redundant `Mở →` span from desktop table rows and `Chi tiết →` from mobile cards — the entire row/card already routes to `/admin/shipments/${s.id}`.
2. Add clear clickable row feedback: `cursor-pointer transition-colors hover:bg-[#edf6f0]` with `border-l-2 border-l-transparent hover:border-l-[#217d3d]`.
3. Keep Trash delete button icon-only (`h-8 w-8`) with `e.stopPropagation()`.
4. Shorten header buttons: `+ Khởi tạo CONT mới (GĐ 1)` -> **`+ Tạo CONT`**, `Tạo 3 hồ sơ mẫu` -> **`+ Dữ liệu mẫu`**.
5. Shorten filter & stage pills (`Dự toán`, `Đang đóng`, `Đã xuất`, `Vận chuyển`, `Đã giao`) and upgrade container border to `border-[#d5cfc4] shadow-xs` with `bg-[#f5f2ec]` table header.

### Step 4 — Dense, High-Impact Card Redesign (`PackagingInventoryManager.tsx` & `/admin/page.tsx`)
1. **`PackagingInventoryManager.tsx`:**
   - Switch grid to `grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3`.
   - Top row: SKU code pill (`bg-[#eef7f1] text-[#217d3d] font-mono text-xs font-bold`), packaging type chip, and icon-only Delete button.
   - Title (`text-base font-extrabold text-[#0d1b2a]`) + location (`text-xs text-slate-600`).
   - Hero stock block (`rounded-lg bg-[#f5f2ec] border border-[#e3ddd2] p-3`):
     - Primary row: `Tồn hiện tại` label + **`text-2xl font-extrabold tabular-nums text-[#217d3d]`** (or `text-amber-700` when low stock).
     - Stock progress bar (`h-2 rounded-full bg-stone-200` with `#217d3d` / `#f26b1d` fill proportional to `balanceQty / Math.max(stockIn, 1)`).
     - Compact sub-row (`text-xs font-semibold`): `Nhập: +5.000` · `Xuất CONT: -0`.
   - Footer row: `text-sm font-bold text-[#0d1b2a]` unit price + concise buttons (`Điều chỉnh`, `Thẻ kho (N)`).
2. **`src/app/admin/page.tsx` (Dashboard):**
   - Wrap all 4 KPI cards in `<Link>` to their respective modules (`/admin/shipments`, `/admin/catalog`, `/admin/users`) with colored left/icon accents and `text-3xl font-extrabold tabular-nums`.
   - Remove verbose `<p>` filler paragraphs under quick-action tiles, keeping concise icon + title + chevron.

### Step 5 — Unified Surface Contrast & Clean Copy Across Remaining Admin Modules
Apply the exact L3 (`bg-white border-[#d5cfc4] shadow-xs`) + L4 (`bg-[#f5f2ec] text-[#24362d]`) + concise button/tab rules consistently across:
- `CatalogManager.tsx` (shorten tabs to `Khách hàng`, `Hãng tàu`, `Nhà cung cấp`, `Sản phẩm`, `Kho đóng`; tighten `+ Thêm` CTAs; upgrade table contrast).
- `CommercialWorkspace.tsx` (shorten create CTAs to `+ Báo giá`, `+ HĐXK`, `+ PI`, `+ CI`, `+ HĐ Nội địa`; upgrade table headers & mobile cards).
- `CustomersTab.tsx`, `DocumentsVaultClient.tsx`, `UsersManager.tsx`, `DeletionApprovalsClient.tsx` (unified L3/L4 contrast, legible `13px–14px` body copy, icon-only row actions).
- `ShipmentWorkspace.tsx` (clean 4-step tab labels: `1. Tổng quan`, `2. Giá vốn`, `3. Chi phí nội địa`, `4. Đóng hàng`; crisp card borders).

### Step 6 — Public Tools, Tracking & Login Full-Project Alignment
1. **`ContainerCalculator.tsx` & `PalletCalculator.tsx`:** Replace all faint `border-[#e9e2d5]` with `border-[#d5cfc4] shadow-2xs`, upgrade inset strips/table headers from `bg-[#fffbf6]` to `bg-[#f5f2ec]`, and raise small data labels (`10px–11px`) to legible `12px–13px`.
2. **`TrackingPortal.tsx` & `src/app/login/page.tsx` & `SiteHeader.tsx`:** Upgrade all search boxes, timeline cards, login card, and header/footer borders to `#d5cfc4`; strip filler subtitle from Login; ensure inactive tool pills in `SiteHeader` Row 2 have clear contrast against white.

---

## 5. Design Guardrails, Accessibility & Regression Rules

1. **Zero `@media print` Contamination:**
   - The `#ece9e2` page canvas and `#14261d` sidebar apply strictly to screen media. `@media print` MUST retain `background: #ffffff !important` and `AdminSidebar` / `MobileBottomNav` remain `print:hidden`.
2. **Accessible Icon-Only Buttons:**
   - Every icon-only button (`Pencil`, `Trash2`, `Printer`, `Download`, `Eye`) MUST include both `title="..."` (desktop tooltip) and `aria-label="..."` (screen readers) plus visible `focus-visible:ring-2 focus-visible:ring-[#217d3d]`.
3. **Clickable Row Keyboard Support:**
   - Every clickable `<tr>` or card MUST keep `e.stopPropagation()` on nested interactive buttons (Delete, Edit, Download) so clicking an icon never accidentally triggers row navigation.
4. **No Generic AI Decoration:**
   - No gratuitous gradients, no ALL-CAPS eyebrow badges above `<h1>`, no fake `01 / 02` decorative numbering on non-sequential cards, and no filler `<p>` subtitles repeating the heading.
5. **Preserve Mobile-First Ergonomics (Phase 12):**
   - Keep all `44×44px` mobile touch targets, `MobileBottomNav`, `StickyActionBar`, `TouchSafe3DWrapper`, and `0px` horizontal overflow intact.

---

## 6. Local & Production Verification Checklist

### 6.1 Automated Build & Test Gate
```powershell
pnpm typecheck
pnpm test
pnpm build
```
- Expected: `0` TypeScript errors, `60/60` Vitest tests passing, clean production build.

### 6.2 Visual Hierarchy & Copy Audit Checklist (Desktop `1440×900` & Mobile `375×812`)

| Screen | Visual & UX Acceptance Criteria |
| --- | --- |
| **Admin Shell (All `/admin/*`)** | Dark forest sidebar (`#14261d`) is instantly distinguishable from `#ece9e2` canvas and `#ffffff` cards (`border-[#d5cfc4]`); active nav pill pops clearly in `#217d3d`. |
| **`/admin` (Dashboard)** | 4 clickable KPI cards with `text-3xl` tabular numbers and icon badges; zero filler `<p>` copy. |
| **`/admin/shipments`** | Zero `"Mở →"` / `"Chi tiết →"` buttons on rows or mobile cards; hovering any row highlights with soft green + left accent; Trash button deletes cleanly without navigating; buttons say `+ Tạo CONT` & `+ Dữ liệu mẫu`. |
| **`/admin/packaging`** | 3-column grid on wide screens (`xl:grid-cols-3`); `"Tồn hiện tại"` is the unmistakable `24px` focal hero with visual stock progress bar; price & actions are crisp and legible (`13px–14px`). |
| **`/admin/catalog`** | Clean short tabs (`Khách hàng`, `Hãng tàu`, `Nhà cung cấp`, `Sản phẩm`, `Kho đóng`); high-contrast `#f5f2ec` table header; icon-only Edit/Delete buttons. |
| **`/admin/commercial` & `/admin/documents`** | Concise 1–3 word CTAs (`+ Báo giá`, `+ HĐXK`, `+ PI`, `+ CI`, `+ Tải lên`); crisp card & table contrast; zero horizontal overflow on `375px`. |
| **Print Views (`/print-boss`, `/print-loading`, `CommercialPrintModal`)** | Pure white `#ffffff` print background; zero dark sidebar or stone background bleed in `Ctrl+P` preview. |
