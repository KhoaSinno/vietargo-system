# Phase 11.1 — Commercial Layout, Grouped Incoterms, Mobile-First Photos, Realistic 3D & Staff Activity Audit

> **Status:** Planned  
> **Depends On:** Phase 9, Phase 10, Phase 11  
> **Source Specifications:** Client post-testing review & handwritten Incoterms spec (`FOB`, `CIF`, `CNF/C&F/CF`, `DDP`, `DP`)

---

## 1. Module Goal & Architecture Diagram

Refine six high-impact usability, visual-parity, and accountability areas identified during live client testing of Phases 9–11:

1. **Horizontal Inline Wrapping for `DOCUMENTS REQUIRED`:** Render checked documents flowing left-to-right on the same line whenever whole items fit (`1. Bill of Lading   2. Commercial Invoice` → wraps cleanly to `3. Certificate of Origin   4. Phytosanitary certificate`), keeping Export Quotation/PI/CI compact on 1 A4 page without splitting an item mid-phrase.
2. **Grouped `Terms of Delivery` (Incoterms 2020 — Exact 5-Group Spec):** Consolidate the selector into the client's exact 5 groups from their handwritten spec:
   - `FOB` → anchors to `Port of Loading`
   - `CIF` → anchors to `Port of Discharge`
   - `CNF / C&F / CF` *(1 grouped choice with optional print-label sub-pill `CNF | C&F | CF`)* → anchors to `Port of Discharge`
   - `DDP` → anchors to `Place of Delivery` (free input, e.g. `Dookki`)
   - `DP` *(with `DAP` alias)* → anchors to `Place of Delivery` (free input)
3. **Mobile-First Flexible Photo Galleries (Up to 10 Photos Each — Before & After Loading):**
   - Remove rigid 6-slot boxes. Allow **0..10 free photos** for **Ảnh Trước khi đóng CONT** (`slotIndex 11..20`) and **0..10 free photos** for **Ảnh Sau khi đóng CONT** (`slotIndex 1..10`).
   - Provide **2 explicit mobile buttons**: **"Chụp trực tiếp"** (`capture="environment"` rear camera) and **"Chọn từ thư viện"** (`multiple` gallery picker).
   - Support **Add, Delete, Drag-and-Drop Reorder (Desktop) + `← / →` 1-Tap Reorder (Mobile)**, persisting exact order cleanly.
4. **Optional Inline Cargo Photos on `"Sản lượng thực đóng"`:**
   - Remove the separate bottom Cargo Photos block.
   - Attach an optional **Camera Icon (`📷`)** + inline **thumbnail strip** directly on each SKU row inside `"Sản lượng thực đóng"` (`ContainerLoadItem`) — staff can optionally snap/pick cargo photos per SKU without cluttering the form.
5. **Realistic 3D Container Shell for Tab 4 & Boss Loading Report:**
   - Reuse the industrial 3D container geometry, corrugated side panels, wooden floor, open rear doors, and lighting from `Container3DViewer.tsx` inside `ActualRowLoading3D.tsx`.
   - Remove redundant `"Đầu cont"` / `"Cửa cont"` floating overlay badges since the realistic open container doors make Front vs. Door visually unmistakable.
6. **Zero Manual Supervisor Input → Automatic RBAC Attribution + CONT Activity Audit Log:**
   - Remove the manual `"Nhân viên giám sát phụ trách"` text input from Tab 4.
   - Automatically attribute every Tab 4 update (`LOADING_LOG_SAVED`, `ACTUALS_UPDATED`, `PHOTO_UPLOADED`, `PHOTO_DELETED`, `PHOTO_REORDERED`) to the authenticated user (`session.userId`, `session.fullName`, `session.role`) in `SecurityAuditLog`, and display a read-only **"Lịch sử thao tác đóng CONT"** timeline inside Tab 4 (and auto-populate `supervisorName` on the report from the logged-in actor).

```mermaid
flowchart TB
    subgraph Commercial["Commercial Docs (.docx & A4 PDF)"]
        INC5["5-Group Incoterms Selector<br/>FOB | CIF | CNF/C&F/CF | DDP | DP"]
        DOCS["Inline-Wrap Documents Required<br/>1. B/L  2. CI -> wrap -> 3. C/O  4. Phyto"]
    end

    subgraph Tab4Mobile["Tab 4 Mobile-First Loading Workspace (STAFF)"]
        SKU["Sản lượng thực đóng<br/>Inline Camera Icon + Thumbnail per SKU"]
        GAL["Flexible Photo Galleries (0..10 each)<br/>Camera Capture | Multi-Select | Drag & ←/→ Reorder"]
        R3D["Realistic 3D Container Shell<br/>Reused Container3DViewer Assets (Clean, No Extra Notes)"]
        AUD["Auto RBAC Attribution<br/>No Manual Staff Name -> SecurityAuditLog Timeline"]
    end

    Tab4Mobile -->|"Auto-captured 3D"| BOSS["Boss 2-Page A4 Loading Report"]
    AUD -->|"GET /api/admin/shipments/[id]/activity"| Tab4Mobile
```

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `prisma/schema.prisma` | Edit | Add optional `loadItemId String?` on `ContainerPhoto` (linking inline cargo thumbnails directly to each `ContainerLoadItem` row); keep `slotIndex` ranges `1..10` (After), `11..20` (Before), `101..199` (SKU Cargo). |
| `src/lib/audit.ts` | Edit | Add `LOADING_LOG_SAVED`, `ACTUALS_UPDATED`, `PHOTO_DELETED`, `PHOTO_REORDERED` to `SecurityAuditAction`. |
| `src/lib/commercial/incoterms.ts` | Edit | Consolidate `EXPORT_INCOTERM_GROUPS` into the exact 5 groups (`FOB`, `CIF`, `CNF_GROUP`, `DDP`, `DP`) with clean `CNF | C&F | CF` print-variant support while preserving full backwards compatibility. |
| `src/lib/commercial/docx-export.ts` | Edit | Render `DOCUMENTS REQUIRED` as inline horizontal wrapped runs (non-breaking spaces inside each `N. Label`, separated by wide spacing so whole items stay together on 1 line and wrap naturally to the next). |
| `src/components/admin/CommercialPrintModal.tsx` | Edit | Render `DOCUMENTS REQUIRED` with `flex flex-wrap gap-x-3 gap-y-0.5` (`whitespace-nowrap` per numbered item) matching the exact inline horizontal flow. |
| `src/components/admin/CommercialWorkspace.tsx` | Edit | Replace 8-option Incoterms dropdown with the clean 5-group selector (+ compact `CNF / C&F / CF` pill when `CNF_GROUP` is chosen). |
| `src/app/api/admin/shipments/[id]/activity/route.ts` | Create | `GET` endpoint returning chronological `SecurityAuditLog` entries for a specific `Shipment` (who saved loading rows, updated actuals, uploaded/reordered/deleted photos, and when). |
| `src/app/api/admin/shipments/[id]/containers/[containerId]/loading-log/route.ts` | Edit | Remove manual `supervisorName` override from request payload; automatically stamp `supervisorName = auth.session.fullName` and write `LOADING_LOG_SAVED` to `SecurityAuditLog` with row/qty summary. |
| `src/app/api/admin/shipments/[id]/actuals/route.ts` | Edit | Accept up to 10 Before (`11..20`), 10 After (`1..10`), and SKU-linked Cargo (`loadItemId`) photos; log `ACTUALS_UPDATED` to `SecurityAuditLog`. |
| `src/components/admin/MobilePhotoGallery.tsx` | Create | Reusable mobile-first photo gallery (0..10 photos): **"Chụp trực tiếp"** (`capture="environment"`), **"Chọn từ thư viện"** (`multiple`), HTML5 Drag-and-Drop reorder, mobile `← / →` 1-tap reorder buttons, delete button, and Lightbox preview. |
| `src/components/admin/ActualRowLoading3D.tsx` | Edit | Upgrade 3D container shell to match `Container3DViewer.tsx` (corrugated steel walls, wooden floor planks, open rear container doors with locking bars, crisp studio lighting) and remove redundant `"Đầu cont"` / `"Cửa cont"` overlay badges. |
| `src/components/admin/Tab4LoadingLog.tsx` | Edit | Remove manual `"Nhân viên giám sát phụ trách"` input; display read-only logged-in actor badge + collapsible **"Lịch sử thao tác đóng CONT"** activity log. |
| `src/components/admin/ShipmentWorkspace.tsx` | Edit | Replace rigid 6-slot Before/After grids with `MobilePhotoGallery` (max 10 each); embed optional **Camera icon (`📷`) + thumbnail preview** directly inside each `"Sản lượng thực đóng"` row and remove the separate bottom Cargo Photos block. |
| `src/components/admin/LoadingReportView.tsx` | Edit | Support rendering up to 10 Before (`11..20`) and 10 After (`1..10`) `9:16` photos cleanly on Page 2, and show SKU cargo thumbnails inline inside the summary when present. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Grouped Incoterms 2020 Matrix (`src/lib/commercial/incoterms.ts`)

| # | Group Selector | Print Code | Anchors Total Row To | Required Field(s) |
| :-: | --- | --- | --- | --- |
| 1 | `FOB` | `FOB` | `Port of Loading` | `portOfLoading` |
| 2 | `CIF` | `CIF` | `Port of Discharge` | `portOfLoading`, `portOfDischarge` |
| 3 | `CNF / C&F / CF` | `CNF` / `C&F` / `CF` | `Port of Discharge` | `portOfLoading`, `portOfDischarge` |
| 4 | `DDP` | `DDP` | `Place of Delivery` | `portOfLoading`, `portOfDischarge`, `placeOfDelivery` |
| 5 | `DP` | `DP` *(or `DAP`)* | `Place of Delivery` | `portOfLoading`, `portOfDischarge`, `placeOfDelivery` |

### 3.2 Photo Slot Index Ranges (`ContainerPhoto`)

| Range | Purpose | Limit | Reorderable |
| --- | --- | :---: | :---: |
| `11..20` | **Ảnh Trước khi đóng CONT** | 0..10 | Yes (Drag-and-Drop + `← / →`) |
| `1..10` | **Ảnh Sau khi đóng CONT** | 0..10 | Yes (Drag-and-Drop + `← / →`) |
| `101..199` | **Ảnh hàng hóa** (linked via `loadItemId` or `caption`) | Optional per SKU | Inline on SKU row |

### 3.3 Staff Accountability & Audit Trail Contract
- Every mutating Tab 4 request (`loading-log`, `actuals`, `media/upload`) authenticates via `requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"])`.
- `supervisorName` on `ShipmentContainer` is **server-derived** from `auth.session.fullName` (never trusted from client input).
- Every save writes an immutable `SecurityAuditLog` row (`targetType: "Shipment"`, `targetId: shipmentId`) containing `actorId`, `actorEmail`, `actorRole`, `action`, `metadata` (container seqNo, row count, total actual qty, photo count), and `createdAt`.

---

## 4. Step-by-Step Implementation Flow

1. **Schema & Audit Update:** Add `loadItemId String?` on `ContainerPhoto` in `prisma/schema.prisma`, run `prisma generate`, and extend `SecurityAuditAction` in `src/lib/audit.ts`.
2. **Commercial Docs Polish:**
   - Consolidate `incoterms.ts` + `CommercialWorkspace.tsx` into the exact 5 groups (`FOB`, `CIF`, `CNF/C&F/CF`, `DDP`, `DP`).
   - Update `docx-export.ts` and `CommercialPrintModal.tsx` so `DOCUMENTS REQUIRED` flows horizontally left-to-right with atomic non-breaking items (`1. Bill of Lading   2. Commercial Invoice`).
3. **Flexible Mobile-First Photos & Inline SKU Thumbnails:**
   - Build `MobilePhotoGallery.tsx` with **"Chụp trực tiếp"** (`capture="environment"`), **"Chọn từ thư viện"** (`multiple`), Delete, Drag-and-Drop reorder, and mobile `← / →` reorder buttons (enforcing max 10 photos per gallery).
   - Wire `MobilePhotoGallery` into `ShipmentWorkspace.tsx` for Before (`11..20`) and After (`1..10`) loading photos.
   - Add inline Camera icon (`📷`) + thumbnail strip on each `"Sản lượng thực đóng"` row and remove the separate bottom Cargo Photos block.
4. **Realistic 3D Container Shell:**
   - Upgrade `ActualRowLoading3D.tsx` with corrugated side walls, wooden deck floor, open rear container doors, and clean framing (removing redundant `"Đầu cont"` / `"Cửa cont"` badges).
5. **RBAC Auto-Attribution & Activity Audit Log:**
   - Remove manual `"Nhân viên giám sát phụ trách"` input from `Tab4LoadingLog.tsx`.
   - Auto-stamp `auth.session.fullName` and log every Tab 4 mutation in `SecurityAuditLog`.
   - Create `GET /api/admin/shipments/[id]/activity` and render the collapsible **"Lịch sử thao tác đóng CONT"** feed inside Tab 4.

---

## 5. Security Rules & Common Pitfalls

- **No Spoofable Staff Attribution:** Never accept `supervisorName` or `actorName` from the client JSON body — always derive from the verified HttpOnly JWT `auth.session` on the server.
- **Mobile Camera vs. Gallery Input:** Using `capture="environment"` on a single `<input>` forces some iOS/Android browsers to ONLY open the camera and hide the photo library! Always render **two separate `<input type="file">` triggers**: one with `capture="environment"` (*Chụp trực tiếp*) and one without `capture` with `multiple` (*Chọn từ thư viện*).
- **Reordering Unique `(containerId, slotIndex)` Safely:** When saving reordered photos in `/api/admin/shipments/[id]/actuals`, delete & re-insert photos inside `prisma.$transaction` so swapping `slotIndex` 1 ↔ 2 never triggers a PostgreSQL unique constraint collision!

---

## 6. Local & Production Verification Checklist

```powershell
.\node_modules\.bin\prisma generate
.\node_modules\.bin\next typegen
pnpm typecheck
pnpm test
pnpm build
```

- [ ] `DOCUMENTS REQUIRED` in both `.docx` and A4 PDF flows horizontally (`1. Bill of Lading   2. Commercial Invoice` on line 1, wrapping cleanly without breaking mid-item).
- [ ] Incoterms selector shows the exact 5 groups (`FOB`, `CIF`, `CNF / C&F / CF`, `DDP`, `DP`) with accurate total-row anchoring.
- [ ] Tab 4 Before & After galleries allow uploading 0..10 photos via both Camera and Multi-Select Gallery, deleting, and reordering via Drag-and-Drop or `← / →` buttons.
- [ ] Each SKU row in `"Sản lượng thực đóng"` displays an optional Camera icon (`📷`) + inline thumbnail preview (no separate bottom cargo photo block).
- [ ] Tab 4 & Boss Loading Report 3D view renders the realistic container shell with open rear doors and zero redundant `"Đầu cont"` / `"Cửa cont"` overlay badges.
- [ ] Manual `"Nhân viên giám sát phụ trách"` input is removed; saving Tab 4 automatically records the logged-in user and appears immediately in the **"Lịch sử thao tác đóng CONT"** audit timeline.
