# Phase 1 — Core Foundation: Unified Next.js App, PostgreSQL/Prisma 6 Schema, 3-Tier RBAC & R2 Media Storage

> **Module Scope:** All-in-One Next.js 15 (App Router) + PostgreSQL 16 + Prisma `6.19.3` + 3-Tier RBAC (`SUPER_ADMIN`, `ADMIN`, `STAFF`) + S3/Cloudflare R2 Presigned Storage + VietArgo Brand Theme  
> **Audience:** Junior / Fresher Full-Stack Developers & AI Agents  
> **Target Stack:** Node.js 22+, `pnpm`, Next.js 15 (App Router), TypeScript 5 (strict), Tailwind CSS v4, PostgreSQL 16, Prisma `6.19.3`, Zod, `bcryptjs`, `jose` (JWT HttpOnly sessions), `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`.

---

## 1. Module Goal & Architectural Decisions

VietArgo System replaces fragmented Excel sheets, manual 3D estimates, and scattered container photos with **one unified All-in-One Next.js Full-Stack application** deployed on a subdomain of `vietargo.com` (e.g., `app.vietargo.com`).

Key architectural decisions:
1. **Single All-in-One Repository:** Frontend pages, public 3D tools (`/xep-container`, `/xep-pallet`), white-label tracking (`/tracking`), Admin CMS (`/admin/*`), and REST/Server Action endpoints all live inside one Next.js project — eliminating cross-service boilerplate and simplifying deployment.
2. **Commodity-Agnostic Schema:** Products use `ProductCategory` → `Product` → `ProductVariant` (e.g., `"Than đòn"` → `"đóng"`, `"sì ke"`; `"Than cục"` → `"cục"`, `"pha trộn"`), with optional cold-chain fields (`minTempC`, `maxTempC`) so **Fresh Fruit Export** can be added later with zero schema rewrites.
3. **3-Tier RBAC (`SUPER_ADMIN`, `ADMIN`, `STAFF`):** Staff can enter container packing counts, upload the 6 loading photos, and update loading progress, while only `ADMIN` / `SUPER_ADMIN` can view/edit supplier factory costs, approve FOB/CFR pricing, and manage users.
4. **Relative `storageKey` Media Storage:** Container loading photos (6 photos per container) and buyer logos are uploaded directly from the browser to Cloudflare R2 / S3 via presigned `PUT` URLs. PostgreSQL stores only relative `storageKey` strings.

```mermaid
flowchart TB
    Browser["Browser (Public Tools / Tracking / Admin CMS)"]
    Browser -->|"Static + SSR + API"| NextApp["Next.js 15 All-in-One App"]
    Browser -->|"3D Packing (Client-side)"| Worker["Web Worker (src/engine/)"]
    Browser -->|"Direct Presigned PUT (6 Photos)"| R2["Cloudflare R2 / S3 Storage"]

    NextApp --> Auth["Auth & 3-Tier RBAC (jose JWT + HttpOnly Cookie)"]
    NextApp --> Prisma["Prisma 6.19.3 Client"]
    NextApp --> FX["Exchange Rate Service (USD/VND)"]
    NextApp --> TrackAPI["Hybrid Tracking Adapter (API + Manual)"]

    Prisma --> PG["PostgreSQL 16"]
```

---

## 2. Exact Directory & File Map

```text
vietargo-system/
├── .env.example                           # DATABASE_URL, AUTH_SECRET, R2_*, MEDIA_CDN_BASE_URL, FX_API_*
├── prisma/
│   ├── schema.prisma                      # Full PostgreSQL schema for all 4 phases (Prisma 6.19.3)
│   └── seed.ts                            # Idempotent seed: SUPER_ADMIN, Charcoal categories/variants, default 17 local charge templates
└── src/
    ├── lib/
    │   ├── prisma.ts                      # Singleton PrismaClient for Next.js hot-reload safety
    │   ├── auth.ts                        # Password hashing (bcryptjs), JWT sign/verify (jose), HttpOnly cookie helpers
    │   ├── rbac.ts                        # Role enum + permission matrix + requireRole() guard
    │   ├── storage.ts                     # S3/R2 client, presigned PUT generator, resolveMediaUrl(storageKey)
    │   └── env.ts                         # Zod-validated environment variables (fails fast in production)
    ├── contracts/
    │   └── schemas.ts                     # Shared Zod validation schemas for Auth, Users, Products, Shipments, Costs
    ├── middleware.ts                      # Protects /admin/* routes, redirects unauthenticated users to /login
    └── app/
        ├── login/page.tsx                 # Staff/Admin login page (VietArgo branded)
        ├── api/
        │   ├── auth/login/route.ts        # POST login -> sets HttpOnly cookie
        │   ├── auth/logout/route.ts       # POST logout -> clears cookie
        │   ├── auth/me/route.ts           # GET current user + role
        │   └── media/presign/route.ts     # POST presigned R2 PUT URL for container photos
        └── admin/
            ├── layout.tsx                 # Admin sidebar shell (VietArgo #217d3d + #1a1a1a)
            └── users/page.tsx             # SUPER_ADMIN user & role management
```

---

## 3. Data Models, RBAC Matrix & Validation Contracts

### 3.1 3-Tier RBAC Permission Matrix (`src/lib/rbac.ts`)

| Permission | `SUPER_ADMIN` | `ADMIN` | `STAFF` |
| --- | :---: | :---: | :---: |
| Use 3D Container/Pallet Tool & Save Drafts | Yes | Yes | Yes |
| Create/Edit Shipment CONT (Stage 1 & Stage 2 quantities) | Yes | Yes | Yes (assigned) |
| Upload 6 Loading Photos & Seal/Cont Numbers | Yes | Yes | Yes (assigned) |
| View/Edit Factory Cost (`"Giá xưởng"`), Suppliers, Margin | Yes | Yes | **No** |
| View/Edit Local Charges (`"Chi phí nội địa"`), OF & FX Rate | Yes | Yes | **No** |
| Export Buyer Report (Packing List) | Yes | Yes | Yes |
| Export Boss Report (Financial Excel/PDF + 6 Photos) | Yes | Yes | **No** |
| Manage Users, Roles & System Settings | Yes | **No** | **No** |

### 3.2 Complete Prisma 6 Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum UserRole {
  SUPER_ADMIN
  ADMIN
  STAFF
}

enum CommodityType {
  CHARCOAL
  FRUIT
  GENERAL
}

enum ShipmentStage {
  PLANNING      // Stage 1: Initial CONT setup & estimate (1-2 months before export)
  LOADING       // Warehouse loading in progress
  EXPORTED      // Stage 2: Actual export finalized (actual cont/seal, 6 photos, actual FX)
  IN_TRANSIT    // On vessel
  DELIVERED     // Arrived & cleared
}

enum ChargeBasis {
  PER_SHIPMENT  // Green cells in Excel (BILL, TELEX, C/O, Phyto, DHL waybill): fixed qty=1
  PER_CONTAINER // White cells in Excel (THC, SEAL, Trucking, BẠT, Vanning, TEM D-G, Nâng/Hạ, Thông Quan)
  PER_DAY       // e.g., "Đi lại cho giám định"
  MANUAL        // Custom quantity
}

enum CurrencyCode {
  USD
  VND
}

model User {
  id           String     @id @default(cuid())
  email        String     @unique
  fullName     String
  passwordHash String
  role         UserRole   @default(STAFF)
  isActive     Boolean    @default(true)
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt
  shipments    Shipment[] @relation("AssignedStaff")
}

model ProductCategory {
  id            String        @id @default(cuid())
  name          String        // e.g., "Than đòn", "Than cục", "Trái cây xuất khẩu"
  commodityType CommodityType @default(CHARCOAL)
  products      Product[]
}

model Product {
  id          String           @id @default(cuid())
  categoryId  String
  category    ProductCategory  @relation(fields: [categoryId], references: [id])
  name        String           // e.g., "Than đòn nhãn", "Than cục đen"
  minTempC    Float?           // Future-proof for fresh fruit reefer containers
  maxTempC    Float?
  variants    ProductVariant[]
}

model ProductVariant {
  id            String   @id @default(cuid())
  productId     String
  product       Product  @relation(fields: [productId], references: [id])
  name          String   // e.g., "Đóng", "Sì ke", "Cục", "Pha trộn"
  packagingType String   // "CARTON_10KG", "CARTON_15KG", "PP_BAG_5KG", "PP_BAG_10KG", "PP_BAG_20KG"
  lengthMm      Int
  widthMm       Int
  heightMm      Int
  netWeightKg   Decimal  @db.Decimal(10, 3)
  grossWeightKg Decimal  @db.Decimal(10, 3)
  isDeformable  Boolean  @default(false) // true for PP/Kraft bags
  bulgePct      Decimal  @default(0) @db.Decimal(5, 2) // e.g., 3.00%
  createdAt     DateTime @default(now())
}

model Supplier {
  id        String         @id @default(cuid())
  name      String
  phone     String?
  address   String?
  costs     ShipmentCostItem[]
}

model ShippingLine {
  id          String           @id @default(cuid())
  name        String           @unique // All 19 major Vietnam shipping lines (Maersk, CMA CGM, MSC, Hapag-Lloyd, ONE, Evergreen, COSCO, Yang Ming, HMM, ZIM, PIL, APL, Wan Hai, SITC, OOCL, KMTC, RCL, Sinotrans, Sinokor)
  scacCode    String?
  trackingUrl String?          // e.g., "https://www.maersk.com/tracking/{ref}"
  shipments   Shipment[]
  schedules   VesselSchedule[]
}

model VesselSchedule {
  id              String       @id @default(cuid())
  shippingLineId  String
  shippingLine    ShippingLine @relation(fields: [shippingLineId], references: [id], onDelete: Cascade)
  polPort         String       // e.g., "Ho Chi Minh (Cat Lai)", "Hai Phong", "Cai Mep"
  podPort         String       // e.g., "Kattupalli", "Dammam", "Jebel Ali", "Jeddah", "Busan"
  vesselName      String
  voyageNo        String?
  etd             DateTime
  eta             DateTime
  transitDays     Int
  isDirect        Boolean      @default(true)
  transshipPort   String?
  cutoffDate      DateTime?
  source          String       @default("MANUAL") // "MANUAL" | "API_MAERSK" | "API_DCSA" | "API_SEARATES"
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt

  @@index([polPort, podPort, etd])
}

model LoadingLocation {
  id        String     @id @default(cuid())
  name      String     // e.g., "Kho Trà Vinh", "Kho Cát Lái"
  address   String?
  province  String?
  shipments Shipment[]
}

model Shipment {
  id                 String           @id @default(cuid())
  code               String           @unique // e.g., "VA-2026-001"
  buyerName          String
  buyerLogoKey       String?          // Relative storageKey for buyer report header
  stage              ShipmentStage    @default(PLANNING)
  commodityType      CommodityType    @default(CHARCOAL)
  charcoalNylonWrap  Boolean          @default(true) // true = deduct 20cm for charcoal nylon wrap
  containerCount     Int              @default(1)
  containerType      String           @default("40HC")
  bookingNumber      String?
  billOfLading       String?          // Used for white-label tracking
  shippingLineId     String?
  shippingLine       ShippingLine?    @relation(fields: [shippingLineId], references: [id])
  forwarderAgent     String?          // "Tên đại lý"
  polPort            String?          // e.g., "HCM (Cát Lái)"
  podPort            String?          // e.g., "Kattupalli"
  loadingLocationId  String?
  loadingLocation    LoadingLocation? @relation(fields: [loadingLocationId], references: [id])
  plannedExportDate  DateTime?
  actualExportDate   DateTime?
  etd                DateTime?
  eta                DateTime?

  // Dual FX Snapshots (USD -> VND)
  estimatedFxRate    Decimal          @db.Decimal(12, 2) // Stage 1 rate (e.g. 26110.00)
  estimatedFxAt      DateTime         @default(now())
  actualFxRate       Decimal?         @db.Decimal(12, 2) // Stage 2 rate (1-2 months later)
  actualFxAt         DateTime?

  // Optional packaging cost toggle (default Free / hidden)
  hasPackagingCost   Boolean          @default(false)

  // Commercial Selling Price & Margin tracking (for Boss Report)
  sellingIncoterm    String           @default("FOB") // "FOB" | "CFR" | "CIF"
  sellingPriceUsd    Decimal?         @db.Decimal(14, 2) // Total contract value in USD (or per-MT derived)

  // Saved 3D Packing Plan JSON snapshot
  packingPlanJson    Json?

  assignedStaffId    String?
  assignedStaff      User?            @relation("AssignedStaff", fields: [assignedStaffId], references: [id])

  containers         ShipmentContainer[]
  factoryCosts       ShipmentCostItem[]
  packagingCosts     ShipmentPackagingItem[]
  localCharges       ShipmentLocalCharge[]
  trackingEvents     TrackingEvent[]

  createdAt          DateTime         @default(now())
  updatedAt          DateTime         @updatedAt
}

model ShipmentContainer {
  id              String              @id @default(cuid())
  shipmentId      String
  shipment        Shipment            @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  seqNo           Int                 // 1..6+
  containerNumber String?             // Entered at Stage 2 (e.g., "MSCU1234567")
  sealNumber      String?             // Entered at Stage 2
  loadingDate     DateTime?
  loadItems       ContainerLoadItem[] // Normalized per-SKU planned vs actual qty & Net Weight (for Boss Report & analytics)
  photos          ContainerPhoto[]    // Up to 6 mandatory loading photos
}

model ContainerLoadItem {
  id               String            @id @default(cuid())
  containerId      String
  container        ShipmentContainer @relation(fields: [containerId], references: [id], onDelete: Cascade)
  skuLabel         String            // e.g., "Loại 1", "Than đòn 10kg"
  productVariantId String?
  plannedQty       Int               @default(0)
  actualQty        Int               @default(0)
  unitNetWeightKg  Decimal           @db.Decimal(10, 3)
  totalNetWeightKg Decimal           @db.Decimal(12, 3) // actualQty * unitNetWeightKg
}

model ContainerPhoto {
  id          String            @id @default(cuid())
  containerId String
  container   ShipmentContainer @relation(fields: [containerId], references: [id], onDelete: Cascade)
  slotIndex   Int               // 1..6 (1: Nylon liner, 2: Layer 1, 3: Mid-load, 4: Full/Door, 5: Seal, 6: Truck/Cont No)
  caption     String?
  storageKey  String            // Relative key in R2/S3
  uploadedAt  DateTime          @default(now())

  @@unique([containerId, slotIndex])
}

model ShipmentCostItem {
  id          String    @id @default(cuid())
  shipmentId  String
  shipment    Shipment  @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  supplierId  String?
  supplier    Supplier? @relation(fields: [supplierId], references: [id])
  productName String    // e.g., "Than đòn - Sì ke"
  category    String?
  quantityKg  Decimal   @db.Decimal(12, 2)
  unitPrice   Decimal   @db.Decimal(14, 2) // VND/kg or USD/ton
  currency    CurrencyCode @default(VND)
  manualTax   Decimal   @default(0) @db.Decimal(14, 2)
}

model ShipmentPackagingItem {
  id            String       @id @default(cuid())
  shipmentId    String
  shipment      Shipment     @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  packagingType String       // "Thùng carton", "Bao PP", "Bao OPP"
  quantity      Int
  unitPrice     Decimal      @db.Decimal(14, 2)
  currency      CurrencyCode @default(VND)
  manualTax     Decimal      @default(0) @db.Decimal(14, 2)
}

model ShipmentLocalCharge {
  id             String       @id @default(cuid())
  shipmentId     String
  shipment       Shipment     @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  sortOrder      Int
  chargeName     String       // e.g., "O.F HCM-KATTUPALI", "THC", "BILL", "TELEX", "C/O", "Phyto", "Fumi", "Insurance", "DHL waybill"
  costGroup      String       @default("LOCAL_FOB") // "LOCAL_FOB" | "OCEAN_FREIGHT" | "INSURANCE_CIF"
  chargeBasis    ChargeBasis  @default(PER_CONTAINER)
  unitLabel      String       @default("Cont") // "Cont", "Set", "Ngày", "Lô"
  quantity       Decimal      @db.Decimal(10, 2) // Auto-synced to 1 (PER_SHIPMENT) or shipment.containerCount (PER_CONTAINER)
  rateAmount     Decimal      @db.Decimal(14, 2)
  currency       CurrencyCode @default(VND)
  vatPct         Decimal      @default(8) @db.Decimal(5, 2) // Configurable per row: 0% (O.F / govt fees), 8%, 10%
  notes          String?
}

model TrackingEvent {
  id          String   @id @default(cuid())
  shipmentId  String
  shipment    Shipment @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  eventTime   DateTime
  location    String   // e.g., "Cát Lái Port, HCM", "Singapore Transshipment", "Kattupalli Port"
  statusCode  String   // "LOADED", "DEPARTED", "TRANSSHIPMENT", "ARRIVED", "CUSTOMS_CLEARED"
  description String
  source      String   @default("MANUAL") // "MANUAL" | "API_SHIPSGO" | "API_JSONCARGO"
  createdAt   DateTime @default(now())
}
```

---

## 4. Step-by-Step Implementation Flow

1. **Install Phase 1 dependencies:**
   `pnpm add @prisma/client@6.19.3 zod bcryptjs jose @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`
   `pnpm add -D prisma@6.19.3 @types/bcryptjs tsx`
2. **Initialize Prisma 6:** Create `prisma/schema.prisma` above, run `npx prisma migrate dev --name init_vietargo_core`, then run `npx tsx prisma/seed.ts` to seed the initial `SUPER_ADMIN`, charcoal product categories/variants, and default shipping lines.
3. **Implement Auth & RBAC (`src/lib/auth.ts`, `src/lib/rbac.ts`, `src/middleware.ts`):**
   - Sign JWTs with `HS256` via `jose` using `process.env.AUTH_SECRET` (throw error on startup if missing in production).
   - Store session in `HttpOnly`, `SameSite=Lax`, `Secure` (in prod) cookie `va_session`.
   - Protect every `/api/admin/*` route with `const session = await requireRole(["SUPER_ADMIN", "ADMIN"])`.
4. **Implement R2 Presigned Upload (`src/lib/storage.ts`, `/api/media/presign`):**
   - Restrict allowed MIME types to `image/jpeg`, `image/png`, `image/webp` and max size `10 MB`.
   - Generate deterministic keys `shipments/${shipmentId}/cont-${seqNo}/slot-${slotIndex}-${timestamp}.jpg`.
5. **Apply VietArgo Brand Theme (`src/app/globals.css`, `src/app/layout.tsx`):**
   - Update header with VietArgo logo, primary `#217d3d` green accents, and clean navigation between Public Tools (`/xep-container`, `/xep-pallet`), Tracking (`/tracking`), and Admin Portal (`/admin`).

---

## 5. Security Rules & Common Pitfalls

- **Never leak supplier/factory costs to `STAFF` or public APIs:** Always project DTOs explicitly on the server (`select` / mapper); never return raw `Shipment` with `factoryCosts` to `STAFF` or `/api/tracking`.
- **Never use `Float` for money or FX rates:** Always use Prisma `Decimal` and round VND to integer (`Math.round`) at display/invoice totals.
- **Presigned URL abuse:** Validate `shipmentId` ownership/role and file extension before issuing any R2 `PUT` presigned URL.

---

## 6. Local & Production Verification Checklist

- [ ] `npx prisma validate && npx prisma migrate deploy` exits `0`.
- [ ] `pnpm typecheck` (`tsc --noEmit`) exits `0`.
- [ ] Logging in as `STAFF` and calling `GET /api/admin/shipments/[id]/costs` returns `403 Forbidden`.
- [ ] Logging in as `ADMIN` returns `200 OK` with cost breakdown.
- [ ] `POST /api/media/presign` returns a valid signed `PUT` URL and `storageKey`, and uploaded photo renders via `MEDIA_CDN_BASE_URL`.
