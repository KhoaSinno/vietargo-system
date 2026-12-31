# Phase 10 — Packaging Inventory, Digital Vault, Accountant Role, Dual Tax & VPS MinIO Storage

> **Status:** Planned  
> **Depends On:** Phase 9 (replaces the demo `/admin/documents` vault and extends Phase 1–8 RBAC, costing, catalog, and storage)  
> **Source Specifications:** `docs/session/ss_31_12/ss.md` + user requirements (VPS storage migration + Dokploy S3 backup)

---

## 1. Module Goal & Architecture Diagram

Deliver the five core back-office operational upgrades required for day-to-day VietArgo accounting, warehouse control, and self-hosted data sovereignty:

1. **Packaging Inventory Module (`Kho Bao bì` — MOQ 5,000):** Track cartons & PP bags ordered in bulk (e.g., 5,000 pcs left at factory), linked directly to Shipment Tab 2 `"Giá bao bì"` so every exported container auto-deducts packaging stock and flags factory counting discrepancies.
2. **Digital Document Vault (`Kho chứng từ số hóa`):** Production PostgreSQL + self-hosted VPS MinIO vault storing scanned signed contracts, Quotations, PIs, CIs, B/Ls, C/Os, Phyto, Fumi, and customs declarations with instant search by Customer/Supplier name, Date, Contract No, and Doc Type.
3. **4-Tier RBAC (`ACCOUNTANT` Role + Deletion Approval Workflow):** Grant `ACCOUNTANT` full View/Create/Edit access to costing, commercial docs, vault, and packaging inventory, while intercepting every critical `DELETE` action into a `DeletionRequest` queue that requires `ADMIN` or `SUPER_ADMIN` approval.
4. **Costing & Master Data Refinements:**
   - **Dual Tax Mode (`%` OR direct `VNĐ` amount)** on **ALL** tax fields (Factory Cost, Packaging Cost, and Local Charges).
   - **Local Charges Re-grouping & Copy Fixes:** Move `Insurance` directly under `O.F` with one shared Ocean/Insurance color group; group `THC → Fumi + DHL waybill` into one `FOB` color group; fix `"Sì ke"` → `"Xì ke"`; rename Tab 1 `"Tổng quan & Vòng đời"` → `"Thông tin tổng quan"`.
   - **Supplier & Loading Location Dual Google Maps + Zalo Copy:** Store **2 Google Maps URLs** (`Vị trí kho đóng hàng` + `Vị trí trạm cân`) with a 1-click **"Copy gửi Zalo tài xế"** button.
5. **VPS Self-Hosted MinIO Storage + Dokploy S3 Off-Site Backup:** Migrate object storage from Cloudflare R2 to a self-hosted S3-compatible **MinIO** container inside Dokploy on VietArgo's VPS (reusing `src/lib/storage.ts` AWS SDK v3), while configuring **Dokploy S3 Destinations → Cloudflare R2** for automated encrypted off-site backups of both PostgreSQL and MinIO data.

```mermaid
flowchart TB
    subgraph Users["4-Tier RBAC"]
        SA["SUPER_ADMIN / ADMIN<br/>Full Control + Approve Deletes"]
        ACC["ACCOUNTANT<br/>View / Create / Edit<br/>Delete -> DeletionRequest"]
        STF["STAFF<br/>Tab 4 Loading Log & Photos"]
    end

    subgraph App["Next.js 15 App (Dokploy VPS)"]
        PKG["Packaging Inventory<br/>Stock-In (MOQ 5,000)<br/>Auto Stock-Out <- CONT Tab 2"]
        VLT["Digital Document Vault<br/>Fast Search + Signed Download"]
        DEL["Deletion Approval Queue<br/>/admin/approvals"]
        CST["Dual-Tax Costing Engine<br/>% OR Direct VNĐ + FOB/CIF Groups"]
    end

    subgraph Storage["VPS Storage + Off-Site Backup"]
        PG["PostgreSQL 16<br/>(Dokploy Internal)"]
        MINIO["MinIO S3 Container<br/>(VPS SSD Volume)<br/>media.vietargo.com"]
        R2BAK["Cloudflare R2 (Backup Only)<br/>via Dokploy S3 Destination<br/>Daily Encrypted Off-Site Backup"]
    end

    ACC -->|"Delete Request"| DEL
    SA -->|"Approve / Reject"| DEL
    App --> PG
    VLT -->|"Upload WebP / PDF"| MINIO
    PG -.->|"Dokploy Scheduled Backup"| R2BAK
    MINIO -.->|"Cron rclone / mc mirror"| R2BAK
```

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `prisma/schema.prisma` | Edit | Add `ACCOUNTANT` to `UserRole`; add `TaxMode` (`PERCENT`, `FIXED_AMOUNT`) to `ShipmentCostItem`, `ShipmentPackagingItem`, `ShipmentLocalCharge`; add `warehouseMapUrl` & `weighbridgeMapUrl` to `Supplier` and `LoadingLocation`; add `PackagingSku`, `PackagingLedgerEntry`, `VaultDocument`, `DeletionRequest` models. |
| `src/lib/rbac.ts` | Edit | Upgrade to 4-tier RBAC (`SUPER_ADMIN`, `ADMIN`, `ACCOUNTANT`, `STAFF`), add granular permissions (`vault:read`, `vault:write`, `packaging:manage`, `approval:review`, `record:delete_direct`), and Vietnamese label `"Kế toán"`. |
| `src/lib/auth.ts` | Edit | Allow `ACCOUNTANT` in `verifySessionToken`. |
| `src/lib/audit.ts` | Edit | Extend `SecurityAuditAction` union with `DELETION_REQUESTED`, `DELETION_APPROVED`, `DELETION_REJECTED`, `VAULT_UPLOADED`, `VAULT_DOWNLOADED`, `PACKAGING_LEDGER_UPDATED`. |
| `src/lib/storage.ts` | Edit | Add `forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true"`, generic `S3_*` env aliases (backwards-compatible with `R2_*`), private vault upload (`uploadVaultFileBuffer` supporting PDF/WebP/DOCX/XLSX up to 25 MB), and authenticated stream reader (`getVaultObjectStream`) so private vault files NEVER need public bucket exposure. |
| `src/lib/costing.ts` | Edit | Support `taxMode: "PERCENT" \| "FIXED_AMOUNT"` across Factory, Packaging, and Local Charges; reorder default 17 rows so `Insurance` sits at `sortOrder: 2` directly under `O.F` (`sortOrder: 1`), and `THC..DHL waybill` form one contiguous `LOCAL_FOB` block (`sortOrder: 3..17`). |
| `src/lib/deletion-guard.ts` | Create | Central server helper `executeOrRequestDeletion()`: if caller is `ADMIN`/`SUPER_ADMIN`, executes delete transaction + audit log; if caller is `ACCOUNTANT`, creates a `PENDING` `DeletionRequest` and returns HTTP `202 Accepted` with `"Đã gửi yêu cầu duyệt xóa cho Admin"`. |
| `src/app/api/admin/approvals/route.ts` | Create | `GET` pending/historical `DeletionRequest` items (`ADMIN`/`SUPER_ADMIN` see all; `ACCOUNTANT` sees own submissions). |
| `src/app/api/admin/approvals/[id]/route.ts` | Create | `POST` (`action: "APPROVE" | "REJECT"`, `reviewNote`) — `ADMIN`/`SUPER_ADMIN` only; approving atomically executes the target deletion inside `prisma.$transaction` and logs `DELETION_APPROVED`. |
| `src/app/api/admin/packaging/route.ts` | Create | `GET` (all packaging SKUs with computed `stockIn`, `stockOut`, `balanceQty` per supplier/warehouse), `POST` (create Packaging SKU). |
| `src/app/api/admin/packaging/[id]/ledger/route.ts` | Create | `GET`, `POST` (manual `STOCK_IN` for MOQ 5,000 print batch, `STOCK_OUT`, or `ADJUSTMENT` audit count). |
| `src/app/api/admin/shipments/[id]/costs/route.ts` | Edit | Persist `taxMode` on factory/packaging items; when saving packaging items linked to a `packagingSkuId`, atomically sync idempotent `SHIPMENT_OUT` ledger entries in `PackagingLedgerEntry` (preventing double-deduction on re-save). |
| `src/app/api/admin/shipments/[id]/charges/route.ts` | Edit | Persist `taxMode` (`PERCENT` / `FIXED_AMOUNT`) and `manualTaxAmount` on `ShipmentLocalCharge`. |
| `src/app/api/admin/vault/route.ts` | Create | `GET` (fast multi-field search by `q` matching customer/supplier/docNumber/title, `docType`, `scope`, `dateFrom`, `dateTo`), `POST` (multipart upload -> image auto-converted to WebP via `sharp`, PDF/DOCX/XLSX validated by magic bytes -> stored in MinIO `vault/<year>/<id>.<ext>`). |
| `src/app/api/admin/vault/[id]/route.ts` | Create | `GET` (metadata), `PATCH` (update metadata), `DELETE` (uses `executeOrRequestDeletion` so `ACCOUNTANT` triggers approval). |
| `src/app/api/admin/vault/[id]/file/route.ts` | Create | `GET` RBAC-authenticated same-origin streaming proxy (`Content-Disposition: inline` or `attachment`) reading from private MinIO bucket `vietargo-vault` over internal Docker network — keeps `vietargo-vault` 100% private and compatible with strict CSP (`default-src 'self'`). |
| `src/components/admin/PackagingInventoryManager.tsx` | Create | Full **Kho Bao bì** UI: SKU cards with remaining balance, low-stock alert badge, Stock-In modal (MOQ 5,000), Ledger history drawer showing which CONT consumed how many cartons/bags. |
| `src/app/admin/packaging/page.tsx` | Create | RBAC page (`packaging:manage`) for Packaging Inventory. |
| `src/components/admin/DocumentsVaultClient.tsx` | Create | Production replacement for `DocumentsVaultDemo.tsx`: fast search bar + 1-click Copy buttons from Customer/Supplier directory, date/type filters, real MinIO file upload (auto-WebP for scans, native PDF), inline preview lightbox, and Accountant delete-request feedback. |
| `src/app/admin/documents/page.tsx` | Edit | Mount `DocumentsVaultClient` hydrated from PostgreSQL. |
| `src/components/admin/DeletionApprovalsClient.tsx` | Create | Admin approval queue showing requester, target entity summary, reason, timestamp, and **Duyệt xóa / Từ chối** actions. |
| `src/app/admin/approvals/page.tsx` | Create | `ADMIN`/`SUPER_ADMIN` approval dashboard (with pending badge count in `AdminSidebar.tsx`). |
| `src/components/admin/ShipmentWorkspace.tsx` | Edit | Rename Tab 1 to **`"Thông tin tổng quan"`**; add Dual Tax Mode (`%` / `VNĐ`) toggle on Tab 2 (Factory + Packaging) & Tab 3 (Local Charges); link Tab 2 Packaging row to `PackagingSku` dropdown showing live remaining stock; group Tab 3 table visually into **Cước biển & Bảo hiểm (`O.F + Insurance`)** (blue/sky group) and **Chi phí nội địa FOB (`THC → Fumi + DHL waybill`)** (emerald/green group) with a final Summary Review card. |
| `src/components/admin/CatalogManager.tsx` | Edit | Add `warehouseMapUrl` (`Vị trí kho đóng hàng`) & `weighbridgeMapUrl` (`Vị trí trạm cân`) to Suppliers & Loading Locations + 1-click **"Copy gửi Zalo"** button; fix `"Sì ke"` → `"Xì ke"` across seed & UI copy. |
| `src/components/admin/AdminSidebar.tsx` | Edit | Add **Kho Bao bì**, **Duyệt yêu cầu xóa** (with live pending count badge for Admin/Super Admin), and show/hide tabs properly for `ACCOUNTANT`. |
| `next.config.ts` | Edit | Ensure CSP `img-src` & `connect-src` allow the VPS MinIO media domain (`https://media.vietargo.com` or `MEDIA_CDN_BASE_URL`). |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Prisma `6.19.3` Schema Extensions

```prisma
enum UserRole {
  SUPER_ADMIN
  ADMIN
  ACCOUNTANT
  STAFF
}

enum TaxMode {
  PERCENT
  FIXED_AMOUNT
}

enum PackagingLedgerType {
  STOCK_IN      // New print order received (e.g. MOQ 5,000)
  SHIPMENT_OUT  // Auto-deducted from CONT Tab 2
  ADJUSTMENT    // Physical inventory audit correction (+/-)
}

enum ApprovalStatus {
  PENDING
  APPROVED
  REJECTED
}

// --- Updates to Existing Models ---
// Supplier: add
//   warehouseMapUrl   String?
//   weighbridgeMapUrl String?
//
// LoadingLocation: add
//   warehouseMapUrl   String?
//   weighbridgeMapUrl String?
//
// ShipmentCostItem: add
//   taxMode           TaxMode @default(PERCENT)
//   // When taxMode = PERCENT: manualTax holds percentage (e.g. 8 = 8%)
//   // When taxMode = FIXED_AMOUNT: manualTax holds exact tax amount in row currency (VND or USD)
//
// ShipmentPackagingItem: add
//   taxMode           TaxMode @default(PERCENT)
//   packagingSkuId    String?
//   packagingSku      PackagingSku? @relation(fields: [packagingSkuId], references: [id], onDelete: SetNull)
//
// ShipmentLocalCharge: add
//   taxMode           TaxMode @default(PERCENT)
//   fixedVatAmount    Decimal @default(0) @db.Decimal(14, 2) // Used when taxMode = FIXED_AMOUNT

model PackagingSku {
  id              String                  @id @default(cuid())
  skuCode         String                  @unique // e.g. PKG-CTN-10KG-SHISHA
  name            String                  // e.g. "Thùng carton 10kg Shisha (In logo khách A)"
  packagingType   String                  // CARTON | PP_BAG | KRAFT_BAG | LINER
  supplierId      String?                 // Factory/warehouse storing the MOQ batch
  warehouseNote   String?                 // e.g. "Gửi tại Lò than Hậu Giang"
  moqQty          Int                     @default(5000)
  lowStockAlert   Int                     @default(1000)
  defaultUnitPrice Decimal                @default(0) @db.Decimal(14, 2)
  currency        CurrencyCode            @default(VND)
  ledgerEntries   PackagingLedgerEntry[]
  shipmentItems   ShipmentPackagingItem[]
  createdAt       DateTime                @default(now())
  updatedAt       DateTime                @updatedAt
}

model PackagingLedgerEntry {
  id              String              @id @default(cuid())
  packagingSkuId  String
  packagingSku    PackagingSku        @relation(fields: [packagingSkuId], references: [id], onDelete: Cascade)
  entryType       PackagingLedgerType
  quantityDelta   Int                 // Positive for STOCK_IN, negative for SHIPMENT_OUT
  shipmentId      String?             // Populated for SHIPMENT_OUT
  shipmentCode    String?
  unitCostVnd     Decimal?            @db.Decimal(14, 2)
  note            String?
  entryDate       DateTime            @default(now())
  createdById     String?
  createdAt       DateTime            @default(now())

  @@index([packagingSkuId, entryDate(sort: Desc)])
  @@index([shipmentId])
}

model VaultDocument {
  id               String        @id @default(cuid())
  title            String
  docNumber        String?       // Contract No / B/L No / Invoice No
  scope            DocumentScope @default(EXPORT)
  docCategory      String        // CONTRACT | QUOTATION | PI | CI | BL | CO | PHYTO | FUMI | CUSTOMS | MSDS | OTHER
  counterpartyName String        // Denormalized Customer or Supplier name for instant search
  customerId       String?
  supplierId       String?
  shipmentId       String?
  docDate          DateTime      @default(now())
  expiryDate       DateTime?     // Optional for MSDS / Phytosanitary / Contract end date
  isSensitive      Boolean       @default(false) // Restrict from STAFF
  storageKey       String        // Relative S3/MinIO key: vault/2026/<id>.pdf or .webp
  originalFileName String
  mimeType         String
  fileSizeBytes    Int
  notes            String?
  uploadedById     String?
  createdAt        DateTime      @default(now())
  updatedAt        DateTime      @updatedAt

  @@index([counterpartyName])
  @@index([docNumber])
  @@index([docCategory, docDate(sort: Desc)])
}

model DeletionRequest {
  id             String         @id @default(cuid())
  targetType     String         // SHIPMENT | VAULT_DOCUMENT | COMMERCIAL_DOCUMENT | PACKAGING_SKU | CUSTOMER | SUPPLIER
  targetId       String
  targetLabel    String         // Human-readable label shown to Admin, e.g. "VA-2026-014 — Riyadh Shisha"
  reason         String
  status         ApprovalStatus @default(PENDING)
  requestedById  String
  requestedByName String
  reviewedById   String?
  reviewedByName String?
  reviewNote     String?
  reviewedAt     DateTime?
  createdAt      DateTime       @default(now())

  @@index([status, createdAt(sort: Desc)])
  @@index([targetType, targetId])
}
```

### 3.2 Dual Tax Formula Contract (`src/lib/costing.ts`)

For every cost item (Factory, Packaging, and Local Charge):
- If `taxMode === "PERCENT"`:
  - `taxVnd = Math.round(baseVnd * (Math.max(0, taxRatePct) / 100))`
- If `taxMode === "FIXED_AMOUNT"`:
  - `taxVnd = currency === "USD" ? Math.round(Math.max(0, fixedTaxAmount) * fxRateUsed) : Math.round(Math.max(0, fixedTaxAmount))`
- **Why this matters (`ss.md`):** Charcoal is often purchased at real market price (e.g. `21,000 đ/kg`), while the VAT invoice is issued at a different declared base price (e.g. `15,000 đ/kg`), making the actual VAT payable a fixed VNĐ number rather than a simple percentage of the real purchase cost.

### 3.3 4-Tier RBAC Permission Matrix

| Capability | `SUPER_ADMIN` | `ADMIN` | `ACCOUNTANT` | `STAFF` |
| --- | :---: | :---: | :---: | :---: |
| 3D Container & Pallet Tools | Yes | Yes | Yes | Yes |
| CONT Tab 1 & Tab 4 (Loading Log & Photos) | Yes | Yes | Yes | Yes |
| CONT Tab 2 & Tab 3 (Factory Cost, Packaging, Local Charges, FX) | Yes | Yes | Yes | No |
| Commercial Docs (`QT / PI / CI / Contracts`) — View/Create/Edit | Yes | Yes | Yes | No |
| Packaging Inventory (`Kho Bao bì`) — View/Stock-In/Out | Yes | Yes | Yes | No |
| Digital Document Vault — View/Upload/Edit | Yes | Yes | Yes | Non-sensitive only |
| Customer Directory — Full List & Export | Yes | Yes | Lookup only (no bulk export) | No |
| **Delete Critical Records** (Shipment, Contract, Vault, Customer, Packaging) | Direct | Direct | **Submits `DeletionRequest`** | No |
| Approve / Reject `DeletionRequest` | Yes | Yes | No | No |
| Manage Users & Roles (`/admin/users`) | Yes | No | No | No |

---

## 4. Step-by-Step Implementation Flow

### Part A — Schema, 4-Tier RBAC & Deletion Approval
1. Update `prisma/schema.prisma`, run `npx prisma db push && npx prisma generate`.
2. Update `src/lib/rbac.ts` and `src/lib/auth.ts` to add `ACCOUNTANT` role (`"Kế toán"`).
3. Implement `src/lib/deletion-guard.ts` and wire it into every critical `DELETE` endpoint:
   - `DELETE /api/admin/shipments/[id]`
   - `DELETE /api/admin/commercial/[id]`
   - `DELETE /api/admin/vault/[id]`
   - `DELETE /api/admin/customers/[id]`
   - `DELETE /api/admin/packaging/[id]`
4. Build `/admin/approvals` (`DeletionApprovalsClient.tsx`) + notification count badge in `AdminSidebar.tsx`.

### Part B — Dual Tax Mode, Local Charges Grouping & Dual Google Maps
5. Upgrade `src/lib/costing.ts` with Dual Tax Mode (`PERCENT` | `FIXED_AMOUNT`) and reorder default 17 local charge rows:
   - **Group 1 — Cước biển & Bảo hiểm (Blue theme):** `1. O.F`, `2. Insurance`
   - **Group 2 — Chi phí nội địa FOB (Green theme):** `3. THC` → `17. DHL waybill`
   - Auto-sort any newly added fee into its matching `costGroup` (`OCEAN_FREIGHT` / `INSURANCE_CIF` vs `LOCAL_FOB`) and add a collapsible **Summary Review** card at the bottom of Tab 3.
6. Fix `"Sì ke"` → `"Xì ke"` across `prisma/seed.ts` and catalog UI; rename Tab 1 label from `"Tổng quan & Vòng đời"` to **`"Thông tin tổng quan"`**.
7. Add `warehouseMapUrl` + `weighbridgeMapUrl` to Suppliers and Loading Locations in `CatalogManager.tsx`, with a 1-click **"Copy gửi Zalo"** button copying formatted text:
   ```text
   📍 ĐỊA ĐIỂM ĐÓNG HÀNG: Lò than Hậu Giang
   - Kho đóng hàng: https://maps.google.com/...
   - Trạm cân: https://maps.google.com/...
   ```

### Part C — Packaging Inventory (`Kho Bao bì`) & Digital Vault (`Kho chứng từ`)
8. Build `/api/admin/packaging` + `/admin/packaging` UI (`PackagingInventoryManager.tsx`).
9. In `POST/PUT /api/admin/shipments/[id]/costs`, whenever a packaging item references `packagingSkuId`, replace previous `SHIPMENT_OUT` ledger rows for that `shipmentId` inside a single Prisma transaction so editing Tab 2 never double-deducts stock.
10. Upgrade `src/lib/storage.ts` to support generic S3 / MinIO (`forcePathStyle: true`) + Vault uploads (images auto-converted to WebP via `sharp`, PDF/DOCX/XLSX checked via magic bytes up to 25 MB, served via 5-minute presigned `GET` URLs).
11. Build `/api/admin/vault` + replace `DocumentsVaultDemo.tsx` with `DocumentsVaultClient.tsx`.

### Part D — VPS Self-Hosted MinIO Deployment & Dokploy S3 Off-Site Backup Runbook

#### 1. VPS Pre-Flight Check (Run via SSH or Dokploy Terminal BEFORE deploying MinIO)
```bash
# Check RAM, Disk Space, CPU cores, and current Docker usage in one command
free -h && echo "---DISK---" && df -h / && echo "---CPU---" && nproc && echo "---DOCKER---" && docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"
```
- **Minimum Safe Thresholds for All-in-One VPS (Next.js + PostgreSQL 16 + MinIO):**
  - **RAM:** `>= 4 GB` total (with `>= 1 GB` available before MinIO; MinIO idles at `~120–250 MB` RAM and spikes to `~400 MB` during heavy uploads). If VPS has only `2 GB` RAM, add `2 GB` swap OR stay on Cloudflare R2 (`10 GB` free).
  - **SSD Free Space:** `>= 25–30 GB` free on `/` (1 CONT with 12 WebP photos ≈ `2–3 MB`, scanned contracts ≈ `1–5 MB` each → 1,000 CONTs ≈ `~8 GB` total).
  - **CPU:** `>= 2 vCPU`.

#### 2. Deploy MinIO Service inside Dokploy (Same Project as `vietargo-web`)
1. In Dokploy → Project `vietargo-system` → **Create Service → Docker Compose** (name: `vietargo-minio`):
   ```yaml
   services:
     minio:
       image: minio/minio:RELEASE.2025-04-22T22-12-26Z
       container_name: vietargo-minio
       command: server /data --console-address ":9001"
       restart: unless-stopped
       environment:
         MINIO_ROOT_USER: ${MINIO_ROOT_USER}
         MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD}
         MINIO_BROWSER_REDIRECT_URL: https://s3-console.vietargo.com
       volumes:
         - minio_data:/data
       networks:
         - dokploy-network
       healthcheck:
         test: ["CMD", "mc", "ready", "local"]
         interval: 30s
         timeout: 10s
         retries: 3
   volumes:
     minio_data:
   networks:
     dokploy-network:
       external: true
   ```
   > **Dokploy Network Note:** Attaching `dokploy-network` (`external: true`) guarantees `vietargo-web` can resolve `http://vietargo-minio:9000` over Docker's private internal network with `0 ms` latency and without exposing port `9000` directly to the host firewall.
2. Attach **2 Domains** in Dokploy Traefik:
   - `media.vietargo.com` → port `9000` (S3 API & public media CDN with HTTPS Let's Encrypt).
   - `s3-console.vietargo.com` → port `9001` (MinIO Admin Console — protect with strong password).
3. Inside MinIO Console (`https://s3-console.vietargo.com`):
   - Create **2 buckets**:
     1. `vietargo-media` → **Public Read (download-only)** for `shipments/*` container photos (zero auth overhead for A4 print views).
     2. `vietargo-vault` → **Private** for sensitive contracts, invoices, B/Ls, and customs scans (only accessible via 5-min presigned URLs from authenticated API).
   - Create a dedicated **Service Account Access Key & Secret Key** scoped only to those two buckets (never put `MINIO_ROOT_PASSWORD` in Next.js env!).

#### 3. Switch Next.js Environment Variables in Dokploy (`vietargo-web`)
```env
# S3 / MinIO Self-Hosted on VPS (Internal Docker network = 0ms latency, $0 egress)
R2_ENDPOINT=http://vietargo-minio:9000
S3_PUBLIC_ENDPOINT=https://media.vietargo.com
S3_FORCE_PATH_STYLE=true
R2_ACCESS_KEY_ID=<minio-service-account-key>
R2_SECRET_ACCESS_KEY=<minio-service-account-secret>
R2_BUCKET_NAME=vietargo-media
VAULT_BUCKET_NAME=vietargo-vault
MEDIA_CDN_BASE_URL=https://media.vietargo.com/vietargo-media
```
> **Existing Photos Migration:** Run `mc mirror r2/vietargo-media local/vietargo-media` once to copy all existing Cloudflare R2 photos onto the VPS MinIO volume with identical `storageKey` paths (zero DB rows need changing!).

#### 4. Configure Automated Off-Site Backups via Dokploy S3 Destinations → Cloudflare R2
> **Critical Rule:** Storing primary media on the same VPS as PostgreSQL is fast and free, **ONLY IF** off-site backups run automatically so a VPS disk failure cannot destroy contracts or photos.
1. In **Dokploy → Settings → S3 Destinations → Add Destination**:
   - Name: `Cloudflare-R2-Offsite-Backup`
   - Provider: `Cloudflare R2` (using your existing free 10 GB R2 bucket `vietargo-backups`)
   - Endpoint: `https://<account-id>.r2.cloudflarestorage.com`
2. In **Dokploy → PostgreSQL Service → Backups**:
   - Enable daily cron `0 2 * * *` (02:00 VN time) → Destination `Cloudflare-R2-Offsite-Backup`, Keep Last `14` backups.
3. In **Dokploy → Schedules (or VPS cron)** for MinIO volume off-site sync:
   - Daily `0 3 * * *`: run `mc mirror --overwrite local/vietargo-vault r2-backup/vietargo-backups/vault && mc mirror --overwrite local/vietargo-media r2-backup/vietargo-backups/media`.

---

## 5. Security Rules & Common Pitfalls

- **Accountant Deletion Bypass Prevention:** Enforce `executeOrRequestDeletion()` strictly on the **server API route** — never rely on hiding a Delete button in React. Even if an `ACCOUNTANT` crafts a direct `DELETE` HTTP request, the server intercepts it and creates a `DeletionRequest` (`202 Accepted`).
- **Vault File Magic-Byte Validation:** Inspect actual file magic bytes (`%PDF-`, ZIP PK header for `.docx`/`.xlsx`, PNG/JPEG/WebP signatures) on upload — reject `.exe`, `.html`, `.svg`, or `.js` files masquerading as PDFs to prevent Stored XSS.
- **MinIO Presigned URL Hostname Pitfall:** When Next.js talks to MinIO over internal Docker network (`http://vietargo-minio:9000`), presigned URLs generated with that internal endpoint will fail in the user's browser! Always instantiate a separate `publicS3Client` using `S3_PUBLIC_ENDPOINT=https://media.vietargo.com` exclusively for `getSignedUrl(...)`, while server-side `PutObjectCommand` uses the fast internal endpoint.
- **Packaging Stock Idempotency:** Never blindly `CREATE` a `-qty` ledger entry every time a user clicks "Save" on Tab 2. Always reconcile (`deleteMany({ where: { shipmentId, entryType: "SHIPMENT_OUT" } })` + re-insert inside `prisma.$transaction`) so repeated edits keep exact balance.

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

- [ ] `ACCOUNTANT` can create/edit shipments, costing, commercial docs, packaging stock, and vault files, but clicking Delete creates a `PENDING` `DeletionRequest` (`202 Accepted`) without removing the database row.
- [ ] `ADMIN`/`SUPER_ADMIN` sees the pending badge in `AdminSidebar`, approves the request on `/admin/approvals`, and the target record is atomically deleted with a `DELETION_APPROVED` entry in `SecurityAuditLog`.
- [ ] Dual Tax Mode (`%` vs direct `VNĐ`) accurately updates FOB / CFR / CIF totals in `calculateShipmentCosting` and passes Vitest unit tests.
- [ ] Tab 3 Local Charges displays `O.F` + `Insurance` together at the top in one color group and `THC → Fumi + DHL waybill` together in the FOB color group; `"Xì ke"` spelling and `"Thông tin tổng quan"` tab name are applied.
- [ ] Packaging Stock-In (`+5,000`) minus CONT Tab 2 usage (`-2,180`) shows exact remaining balance `2,820`, and editing Tab 2 to `2,200` cleanly adjusts balance to `2,800` (no double deduction).
- [ ] Suppliers & Loading Locations save both Google Maps links (Warehouse + Weighbridge) and the 1-click Zalo Copy button copies formatted text + both URLs.
- [ ] Vault upload converts scan images to WebP, stores PDFs in private MinIO bucket `vietargo-vault`, searches instantaneously by Customer/Supplier name or Contract No, and serves previews via 5-min presigned HTTPS URLs.
- [ ] Dokploy daily PostgreSQL backup and MinIO mirror to Cloudflare R2 both succeed with zero errors.
