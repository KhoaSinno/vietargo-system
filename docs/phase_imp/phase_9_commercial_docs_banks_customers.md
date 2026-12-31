# Phase 9 — Commercial Documents Engine, Customers & Company Bank Accounts (Production)

> **Status:** Planned (Supersedes the zero-DB demo in [phase_9_documents_contracts_commercial_demo.md](./phase_9_documents_contracts_commercial_demo.md))  
> **Depends On:** Phase 1–8.1  
> **Source Specifications:** `docs/session/ss_31_12/ss.md` + 11 client templates in `docs/session/ss_31_12/docs/`

---

## 1. Module Goal & Architecture Diagram

Replace the `localStorage`-only Phase 9 demo with a **production PostgreSQL-backed Commercial Documents Engine**, **Customer Directory**, **Company Bank Accounts Manager**, and **Inline Quick-Create Popups** across the Admin CMS.

Every generated export and domestic document MUST support **both editable `.docx` export and print-ready A4 `.pdf` export** matching VietArgo's exact corporate templates, while automatically fixing typos and reversed legal clauses found in the legacy Word files.

```mermaid
flowchart TB
    subgraph MasterData["Master Data & Quick-Create (PostgreSQL)"]
        CUST["Customer Directory<br/>(RBAC-Protected Export List)"]
        BANK["CompanyBankAccount<br/>(Techcombank / ACB / MB / VCB)"]
        COMP["CompanyProfile<br/>(VietArgo Legal Entity & Rep)"]
        QC["Inline QuickCreateModal<br/>(Customer / Supplier / Location / SKU)"]
    end

    subgraph CommercialEngine["Commercial Documents Engine (/admin/commercial)"]
        direction LR
        EXP["Export Track (English)<br/>Quotation -> Sales Contract -> PI -> CI"]
        DOM["Domestic Track (Vietnamese 'TN')<br/>Dịch vụ (Mua) | Hàng hóa (Mua/Bán)<br/>6-Page Unified Bundle"]
    end

    subgraph Calculators["Pure Domain Helpers (src/lib/commercial/)"]
        INC["Incoterms 2020 Resolver<br/>(FOB / CIF / CNF-C&F-CF / DP-DAP / DDP)"]
        DEP["Deposit & Actual Received Engine<br/>(Bank Shortfall Auto-Compensation)"]
        NUM["Number-to-Words<br/>(EN 'US Dollars ... only' + VN 'đồng chẵn')"]
    end

    subgraph Exporters["Dual Output Exporters"]
        DOCX["Editable .docx Generator<br/>(npm: docx — exact template parity)"]
        PDF["Print-Ready A4 PDF View<br/>(@media print — VietArgo branded / low-ink)"]
    end

    CUST --> CommercialEngine
    BANK --> CommercialEngine
    COMP --> CommercialEngine
    QC --> CUST
    CommercialEngine --> Calculators
    Calculators --> Exporters
```

### Key Architectural Decisions
- **Production Persistence:** Move from `localStorage` (`phase9-demo-data.ts`) to normalized Prisma `6.19.3` models (`CompanyProfile`, `CompanyBankAccount`, `Customer`, `CommercialDocument`).
- **Template Parity + Auto-Correction:** Programmatically build `.docx` files via the `docx` npm library (pure JS/TS, works cleanly in Next.js standalone Docker without LibreOffice) AND matching React A4 Print views for instant browser PDF export.
  - **Auto-fix legacy template typos:** `"IMPROT"` → `"IMPORT"`, `"PROFOMA"` → `"PROFORMA"`, `"BANK ACCOUT"` → `"BANK ACCOUNT"`, `"partnershipp"` → `"partnership"`.
  - **Auto-fix legacy domestic Page 6 legal reversal:** Correct *"Bên Bán xác nhận đã nhận đủ..."* to *"Bên Mua xác nhận đã nhận đủ hàng hóa do Bên Bán giao"* (with dynamic party swap).
- **Zero Electronic Signatures by Default:** Per client policy (`ss.md`), leave signature blocks clean with auto-filled representative names (`LUU THI PHUONG TRANG – Director` / `Bà LƯU THỊ PHƯƠNG TRANG`) so staff print, wet-sign/stamp, and scan back into the Digital Vault (Phase 10). Keep an optional **"Hiển thị dấu/chữ ký mẫu"** toggle (default `OFF` for live contracts, optional `ON` for soft-copy Quotations).
- **Editable Sales Contract Clauses:** Per `docs/session/ss_31_12/docs/out_contract/note_out.md`, store `clausesJson` on export `SALES_CONTRACT` records so future legal wording tweaks require zero code deployments.

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `prisma/schema.prisma` | Edit | Add `Customer`, `CompanyProfile`, `CompanyBankAccount`, `CommercialDocument`, `CommercialDocumentLine`, and enums (`DocumentScope`, `CommercialDocType`, `DomesticCategory`, `IncotermCode`, `PaymentMethodCode`, `CommercialDocStatus`). |
| `prisma/seed.ts` | Edit | Seed VietArgo `CompanyProfile` (exact legal EN/VN data, MST `1801756985`, Director `Lưu Thị Phương Trang`), default Techcombank `CompanyBankAccount` (`391801756985` USD / `1801756985` VND, SWIFT `VTCBVNVX`), and sample `Customer` records. |
| `src/lib/audit.ts` | Edit | Extend `SecurityAuditAction` union with `CUSTOMER_EXPORT`, `CUSTOMER_DELETED`, `COMMERCIAL_DOC_CREATED`, `COMMERCIAL_DOC_DELETED`. |
| `src/lib/commercial/bootstrap.ts` | Create | Idempotent server bootstrap (`ensureVietArgoCompanyDefaults()`) that auto-upserts VietArgo's `CompanyProfile` and default Techcombank `CompanyBankAccount` on first read in production (avoids manual `tsx prisma/seed.ts` CLI issues inside Next.js standalone Docker containers). |
| `src/lib/commercial/incoterms.ts` | Create | Pure Incoterms 2020 rule engine (`FOB`, `CIF`, `CNF`/`C&F`/`CF`, `DP`/`DAP`, `DDP`): required fields, `TBA` fallback formatting, and dynamic total-row label generator (`TOTAL FOB HO CHI MINH PORT`, `TOTAL CIF TOKYO PORT`, `TOTAL DDP DOOKKI STORE`). |
| `src/lib/commercial/number-to-words.ts` | Create | Pure English (`US Dollars ... and ... cents only (USD X.XX)`) and Vietnamese (`... đồng chẵn`) currency-to-words converters with unit tests. |
| `src/lib/commercial/deposit-calculator.ts` | Create | Pure PI/CI balance & deposit shortfall engine (flexible `%` or rounded USD deposit + `"Nhập số thực nhận"` override that adds bank-fee shortfall directly into CI final balance). |
| `src/lib/commercial/doc-numbering.ts` | Create | Collision-free document numbering: Export `VIAG001/2026`, `SC2026.12.31`; Domestic `TN-DV-...`, `TN-MH-...`, `TN-BH-...` (aware of whether VietArgo is `"Bên Bán"` or `"Bên Mua"`). |
| `src/lib/commercial/docx-export.ts` | Create | Server/API `.docx` builder for Export (`PRICE_QUOTATION`, `PROFORMA_INVOICE`, `COMMERCIAL_INVOICE`, `SALES_CONTRACT`) matching green `#217d3d` header banner, footer, centered lotus watermark, 3×2 Required Documents grid, and `FOR AND ON BEHALF OF THE SELLER` block. |
| `src/lib/commercial/docx-domestic.ts` | Create | Server/API `.docx` builder for the unified 6-page Domestic bundle (`Hợp đồng Nguyên tắc` + `Bảng Báo giá & Xác nhận đơn hàng` + `Biên bản giao nhận hàng hóa`) in low-ink monochrome style with automatic Bên A / Bên B role swapping. |
| `src/lib/commercial/schemas.ts` | Create | Zod schemas for Customer, Bank Account, Company Profile, Export Docs, and Domestic Docs with real-time validation helpers. |
| `src/app/api/admin/customers/route.ts` | Create | `GET` (RBAC-guarded: full list/export only for `SUPER_ADMIN`/`ADMIN`; lookup minimal label/ID for operational forms), `POST` (create customer). |
| `src/app/api/admin/customers/[id]/route.ts` | Create | `PATCH`, `DELETE` (with FK check & Phase 10 Accountant approval hook). |
| `src/app/api/admin/banks/route.ts` | Create | `GET` (company accounts only, `isPersonal: false` enforced), `POST` (create bank account). |
| `src/app/api/admin/banks/[id]/route.ts` | Create | `PATCH`, `DELETE` (prevent deleting default or referenced bank account). |
| `src/app/api/admin/company-profile/route.ts` | Create | `GET`, `PATCH` for VietArgo corporate metadata (`ADMIN` / `SUPER_ADMIN`). |
| `src/app/api/admin/commercial/route.ts` | Create | `GET` (list/filter by scope, type, status, customer, date), `POST` (create Quotation / PI / CI / Sales Contract / Domestic Bundle, including 1-click conversion `QT -> PI -> CI` and `PI -> SC`). |
| `src/app/api/admin/commercial/[id]/route.ts` | Create | `GET`, `PATCH`, `DELETE` for individual commercial documents (supports pulling actual loaded tonnage from linked `Shipment` into CI). |
| `src/app/api/admin/commercial/[id]/docx/route.ts` | Create | `GET` endpoint streaming generated `.docx` binary (`Content-Disposition: attachment; filename="..."`) using `docx-export.ts` or `docx-domestic.ts`. |
| `src/components/admin/QuickCreateModal.tsx` | Create | Reusable inline overlay modal (`+ Thêm nhanh`) for `Customer`, `Supplier`, `LoadingLocation`, and `ProductVariant`, returning the newly created record directly to the calling dropdown without page reload. |
| `src/components/admin/CustomersTab.tsx` | Create | Customer Directory tab inside `/admin/catalog` with 4 required red fields (`Tên công ty`, `Địa chỉ`, `Người đại diện`, `Số điện thoại`), collapsible optional tax/reg codes (`MST / ABN / IEC`), and `SUPER_ADMIN`/`ADMIN`-only export protection. |
| `src/components/admin/BankAccountsManager.tsx` | Create | CRUD UI for VietArgo corporate bank accounts (Techcombank, ACB, MB, VCB...) with default USD/VND selectors and strict warning banner banning personal bank accounts on export forms. |
| `src/components/admin/CommercialWorkspace.tsx` | Create | Production replacement for `CommercialDocsDemo.tsx` with 4 sub-tabs: **Xuất khẩu (Báo giá · HĐ · PI · CI)**, **Nội địa (TN · Dịch vụ / Mua / Bán)**, **Tài khoản Ngân hàng**, and **Thông tin Công ty**. |
| `src/components/admin/CommercialPrintModal.tsx` | Create | Print-ready A4 Preview + `"Tải file Word (.docx)"` + `"In / Xuất PDF A4"` modal rendering exact VietArgo layouts for Export and Domestic docs. |
| `src/app/admin/commercial/page.tsx` | Edit | Mount `CommercialWorkspace` hydrated from PostgreSQL instead of demo `localStorage`. |
| `src/app/admin/catalog/page.tsx` | Edit | Add **Khách hàng (`Customers`)** tab alongside Shipping Lines, Suppliers, Products, and Loading Locations. |
| `src/lib/commercial/__tests__/commercial.test.ts` | Create | Unit tests covering Incoterms 2020 matrix, deposit shortfall override, EN & VN number-to-words, and document numbering. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Prisma `6.19.3` Schema Extensions (`prisma/schema.prisma`)

> All monetary fields MUST use `Decimal` (never `Float`).

```prisma
enum DocumentScope {
  EXPORT
  DOMESTIC
}

enum CommercialDocType {
  PRICE_QUOTATION
  PROFORMA_INVOICE
  COMMERCIAL_INVOICE
  SALES_CONTRACT
  DOMESTIC_BUNDLE // Unified 6-page: HD Nguyên tắc + Báo giá + Biên bản giao hàng
}

enum DomesticCategory {
  SERVICE_BUY     // Dịch vụ (Mua)
  GOODS_BUY       // Hàng hóa (Mua)
  GOODS_SELL      // Hàng hóa (Bán)
}

enum CommercialDocStatus {
  DRAFT
  ISSUED
  SIGNED
  CANCELLED
}

enum PaymentMethodCode {
  TT
  LC
  DOMESTIC_TRANSFER
}

model CompanyProfile {
  id                  String   @id @default("vietargo-default")
  nameEn              String
  nameVn              String
  addressEn           String
  addressVn           String
  taxId               String   // 1801756985
  phone               String   // +84 939 364 888
  email               String   // sale@vietargo.com
  website             String   // https://www.vietargo.com
  attnName            String   // MR. PETER PHAN
  representativeNameVn String  // Bà LƯU THỊ PHƯƠNG TRANG
  representativeNameEn String  // LUU THI PHUONG TRANG
  representativeTitleEn String // Director
  representativeTitleVn String // Giám đốc
  repIdCardNo         String?  // 092174012685
  repIdCardDate       String?  // 05/01/2025
  repIdCardPlace      String?  // Cục cảnh sát quản lý hành chính
  updatedAt           DateTime @updatedAt
}

model CompanyBankAccount {
  id              String               @id @default(cuid())
  label           String               // e.g. "Techcombank Cần Thơ (USD)"
  bankNameEn      String
  bankNameVn      String?
  branchName      String?
  beneficiaryEn   String
  beneficiaryVn   String?
  accountNumber   String
  currency        CurrencyCode         @default(USD)
  swiftCode       String?              // e.g. VTCBVNVX
  bankAddressEn   String?
  bankAddressVn   String?
  isDefaultExport Boolean              @default(false)
  isDefaultVnd    Boolean              @default(false)
  isActive        Boolean              @default(true)
  documents       CommercialDocument[]
  createdAt       DateTime             @default(now())
  updatedAt       DateTime             @updatedAt
}

model Customer {
  id                  String               @id @default(cuid())
  // 4 mandatory red fields per ss.md
  companyName         String
  address             String
  representativeName  String
  phone               String
  // Optional fields (hidden on printed forms when empty)
  customerScope       DocumentScope        @default(EXPORT)
  country             String?
  email               String?
  website             String?
  taxOrRegNumber      String?              // MST / ABN / IEC / Business Reg. No (supports multi-line for India/AU)
  repTitle            String?              // Giám đốc / Director
  repIdCardNo         String?              // For domestic HKD suppliers/buyers
  repIdCardDate       String?
  repIdCardPlace      String?
  businessRegFirstDate String?             // Đăng ký lần đầu (HKD)
  notes               String?
  documents           CommercialDocument[]
  createdAt           DateTime             @default(now())
  updatedAt           DateTime             @updatedAt

  @@index([companyName])
  @@index([customerScope])
}

model CommercialDocument {
  id                    String                   @id @default(cuid())
  docNumber             String                   @unique // VIAG001/2026 | SC2026.12.31 | TN-BH-2026-001
  scope                 DocumentScope
  docType               CommercialDocType
  domesticCategory      DomesticCategory?
  vietArgoSide          String                   @default("SELLER") // "SELLER" (Bên Bán) | "BUYER" (Bên Mua)
  status                CommercialDocStatus      @default(DRAFT)
  issueDate             DateTime                 @default(now())
  validUntilDate        DateTime?

  // Relations
  customerId            String?
  customer              Customer?                @relation(fields: [customerId], references: [id], onDelete: SetNull)
  supplierId            String?                  // Used for Domestic Buy contracts
  shipmentId            String?                  // Optional link to CONT Shipment for actual tonnage sync
  parentDocId           String?                  // Traceability: QT -> PI -> CI or PI -> SC
  bankAccountId         String?
  bankAccount           CompanyBankAccount?      @relation(fields: [bankAccountId], references: [id], onDelete: SetNull)

  // Snapshot of counterparty info (preserves historical accuracy if Customer edited later)
  counterpartySnapshot  Json

  // Export Logistics & Incoterms 2020
  incoterm              String                   @default("FOB") // FOB | CIF | CNF | C&F | CF | DP | DAP | DDP
  portOfLoading         String?                  @default("HO CHI MINH PORT, VIETNAM")
  portOfDischarge       String?                  // Defaults to "TBA" when blank
  placeOfDelivery       String?                  // Defaults to "TBA" when blank
  vesselVoyageFlag      String?                  // Defaults to "TBA" when blank
  countryOfOrigin       String                   @default("Vietnam")
  goodsDescription      String?                  // e.g. "wood charcoal in 100% new 10 kg cartons; packaging design provided and approved by the Consignee."
  notifyParty           String?                  // Pre-filled default, editable/deletable
  paymentMethod         PaymentMethodCode        @default(TT)
  paymentTermText       String?
  paymentDays           Int?                     // Domestic: 30 (Sell) or 180 (Buy); Export: days after B/L

  // Required Documents (Export): JSON array of { key, label, checked, isCustom }
  requiredDocsJson      Json?
  // Editable contract clauses (Export SC & Domestic HD Nguyên tắc)
  clausesJson           Json?

  // Financials & Deposit / Actual Received Override
  currency              CurrencyCode             @default(USD)
  subtotalAmount        Decimal                  @db.Decimal(14, 2)
  taxMode               String                   @default("PERCENT") // PERCENT | FIXED_AMOUNT
  taxValue              Decimal                  @default(0) @db.Decimal(14, 2)
  taxAmount             Decimal                  @default(0) @db.Decimal(14, 2)
  totalAmount           Decimal                  @db.Decimal(14, 2)

  // Deposit workflow (PI & CI)
  depositMode           String                   @default("PERCENT") // PERCENT | FIXED_AMOUNT
  depositRateOrFixed    Decimal                  @default(0) @db.Decimal(14, 2) // e.g. 50 (%) or 10000 ($)
  depositExpectedAmount Decimal                  @default(0) @db.Decimal(14, 2)
  overrideDepositActual Boolean                  @default(false) // Toggle "Nhập số thực nhận" on CI
  depositActualReceived Decimal?                 @db.Decimal(14, 2) // e.g. 9990.00 when $10 bank fee deducted
  balanceDueAmount      Decimal                  @default(0) @db.Decimal(14, 2)

  // Print options
  showSampleStamp       Boolean                  @default(false)
  notes                 String?

  lines                 CommercialDocumentLine[]
  createdById           String?
  createdAt             DateTime                 @default(now())
  updatedAt             DateTime                 @updatedAt

  @@index([scope, docType, issueDate(sort: Desc)])
  @@index([customerId])
  @@index([shipmentId])
}

model CommercialDocumentLine {
  id            String             @id @default(cuid())
  documentId    String
  document      CommercialDocument @relation(fields: [documentId], references: [id], onDelete: Cascade)
  sortOrder     Int
  itemName      String
  specification String?            // Packaging / dimensions / grade
  unitLabel     String             @default("MT") // MT | KG | Carton | Bag | Cont | Set
  quantity      Decimal            @db.Decimal(12, 3)
  unitPrice     Decimal            @db.Decimal(14, 2)
  lineTotal     Decimal            @db.Decimal(14, 2)
}
```

### 3.2 Incoterms 2020 Contract (`src/lib/commercial/incoterms.ts`)

| Incoterm Selection | Required Inputs | Total Row Label | Auto-Default `TBA` (lowercase, non-bold) |
| --- | --- | --- | --- |
| `FOB` | `portOfLoading` | `TOTAL FOB <POL>` | `portOfDischarge = "TBA"`, `placeOfDelivery = "TBA"` |
| `CIF` | `portOfLoading`, `portOfDischarge` | `TOTAL CIF <POD>` | `placeOfDelivery = "TBA"` |
| `CNF` / `C&F` / `CF` *(grouped selector, distinct from CIF)* | `portOfLoading`, `portOfDischarge` | `TOTAL <CODE> <POD>` | `placeOfDelivery = "TBA"` |
| `DP` / `DAP` | `portOfLoading`, `portOfDischarge`, `placeOfDelivery` | `TOTAL <CODE> <PLACE>` | None — all 3 required |
| `DDP` | `portOfLoading`, `portOfDischarge`, `placeOfDelivery` | `TOTAL DDP <PLACE>` | None — all 3 required |

### 3.3 Deposit & Bank-Fee Shortfall Invariant (`src/lib/commercial/deposit-calculator.ts`)

```ts
export interface DepositCalcResult {
  depositExpected: number;     // Computed from PI total * % OR fixed rounded USD
  depositEffective: number;    // overrideDepositActual ? depositActualReceived : depositExpected
  bankFeeShortfall: number;    // Math.max(0, depositExpected - depositEffective)
  balanceDue: number;          // totalAmount - depositEffective (auto-compensates shortfall!)
}
```
- **Example from `ss.md`:**
  - `PI`: `21.5 MT` = `$20,000.00`, Deposit fixed `$10,000.00`.
  - `CI`: Actual loaded `21.3 MT` = `$19,000.00`.
  - Default (`overrideDepositActual = false`): `balanceDue = $19,000 - $10,000 = $9,000.00`.
  - Override (`overrideDepositActual = true`, `depositActualReceived = $9,990.00`): `bankFeeShortfall = $10.00`, `balanceDue = $19,000 - $9,990 = $9,010.00`.

### 3.4 Required Documents Default Matrix (Export)
Pre-populated 6 default checkboxes:
1. `Bill of Lading`
2. `Commercial Invoice`
3. `Packing List`
4. `Certificate of Origin`
5. `Phytosanitary certificate`
6. `Fumigation certificate`
- Plus repeatable **"+ Thêm chứng từ khác"** button (e.g., `Packing Declaration` for Australia).
- **Render Rule:** Print **ONLY checked items**, re-numbered sequentially `1..N`, arranged in a compact **3 columns × 2 rows** table (auto-expands cleanly if `N > 6`) so Quotation/PI/CI fits cleanly on **1 single A4 page**.

---

## 4. Step-by-Step Implementation Flow

1. **Install `docx` dependency:** Run `pnpm add docx` (pure JS/TS `.docx` generator; zero native binary dependencies).
2. **Schema & Seed Update:**
   - Add models from Section 3.1 to `prisma/schema.prisma`, run `npx prisma db push && npx prisma generate`.
   - Seed `CompanyProfile` with VietArgo's exact official details (`VIET ARGO IMPORT EXPORT COMPANY LIMITED`, MST `1801756985`, `9-11, Street B15, Residential Zone 91B, Tan An Ward, Can Tho City, Vietnam`, Director `Lưu Thị Phương Trang`) and default Techcombank `CompanyBankAccount`.
3. **Implement Pure Commercial Logic + Unit Tests:**
   - Build `incoterms.ts`, `number-to-words.ts` (EN & VN), `deposit-calculator.ts`, and `doc-numbering.ts`.
   - Write comprehensive Vitest unit tests covering all Incoterms branches, bank shortfall math, English/Vietnamese rounding edge cases (cents, millions, billions), and `TN` numbering for Buy vs. Sell.
4. **Build Master Data APIs & Quick-Create:**
   - Implement `/api/admin/customers`, `/api/admin/banks`, `/api/admin/company-profile`.
   - Build `QuickCreateModal.tsx` and wire `+ Thêm nhanh` buttons next to every `Customer`, `Supplier`, `LoadingLocation`, and `ProductVariant` selector across Commercial Forms, Shipment New, Tab 2 Costing, and Catalog.
5. **Build Commercial CRUD & Conversion APIs:**
   - Implement `/api/admin/commercial` and `/api/admin/commercial/[id]` with 1-click actions:
     - `QT -> PI` (copies customer, lines, Incoterms, required docs; attaches default USD bank account; sets deposit fields).
     - `PI -> CI` (links `parentDocId`, inherits `depositExpectedAmount`, optionally imports actual loaded net weight/tonnage from linked `Shipment` Tab 4, unlocks `"Nhập số thực nhận"` override).
     - `PI -> SALES_CONTRACT` (copies Incoterms, deposit, balance, required docs into editable `clausesJson`).
6. **Build Dual Exporters (`.docx` & A4 `.pdf`):**
   - Implement `docx-export.ts`:
     - Header band (`#217d3d`) with white VietArgo logo (`public/images/logo_long.png`) and company contact block (typos fixed).
     - Centered faded VietArgo lotus watermark.
     - Exact field order (`QUOTATION No` / `PI No` / `INVOICE No`, `DATE`, `CONSIGNEE / IMPORTER`, `NOTIFY PARTY`, `PORT OF LOADING`, `VESSEL/VOYAGE/FLAG`, `PORT OF DISCHARGE`, `PLACE OF DELIVERY`, `TERMS OF DELIVERY`, `COUNTRY OF ORIGIN`, line-item table, dynamic `TOTAL <INCOTERM> <PORT/PLACE>`, `Say in words`, Deposit/Actual Received/Balance block on PI/CI, Bank Account block on PI/CI, 3×2 Required Documents, `FOR AND ON BEHALF OF THE SELLER` signature block, green footer `Thank you for your partnership with Viet Argo – www.vietargo.com`).
   - Implement `docx-domestic.ts`:
     - Unified 6-page low-ink monochrome bundle:
       - Pages 1–4: `HỢP ĐỒNG NGUYÊN TẮC` (auto-swap VietArgo between `Bên A (Bên Bán)` and `Bên B (Bên Mua)`, configurable `paymentDays`, optional HKD CCCD/registration fields, dynamic party references in clauses, auto-populated representative names in signatures).
       - Page 5: `BẢNG BÁO GIÁ & XÁC NHẬN ĐƠN HÀNG` (with Vietnamese amount-in-words).
       - Page 6: `BIÊN BẢN GIAO NHẬN HÀNG HÓA` (with corrected legal wording: *"Bên Mua xác nhận đã nhận đủ hàng hóa do Bên Bán giao"*).
   - Build `CommercialPrintModal.tsx` mirroring both `.docx` layouts in crisp A4 print CSS (`@page { size: A4 portrait; margin: 12mm; }`).
7. **Upgrade `/admin/commercial` & `/admin/catalog`:**
   - Replace `CommercialDocsDemo.tsx` with `CommercialWorkspace.tsx` connected to PostgreSQL APIs; remove `phase9-demo-data.ts` once migrated.
   - Add `CustomersTab.tsx` to `/admin/catalog` and update `AdminSidebar.tsx`.

---

## 5. Security Rules & Common Pitfalls

- **Customer Export Data Protection (`ss.md`):** Export customer lists are VietArgo's highest-value trade secret.
  - `GET /api/admin/customers` (full directory listing & CSV/Excel export) MUST enforce `SUPER_ADMIN` or `ADMIN` only. `STAFF` receives `403 Forbidden`.
  - Audit-log `CUSTOMER_EXPORT` and `CUSTOMER_DELETED` in `SecurityAuditLog`.
- **No Personal Bank Accounts on Export Forms:** `CompanyBankAccount` only stores official corporate accounts; display an explicit tax-compliance warning in `BankAccountsManager.tsx` prohibiting personal accounts on PI/CI.
- **Historical Immutability via Snapshots:** Always persist `counterpartySnapshot` (JSON) on `CommercialDocument` when issuing a document so later edits to a `Customer` or `CompanyProfile` never retroactively alter already-issued PI/CI/Contracts.
- **Decimal Precision:** Use Prisma `Decimal` (`@db.Decimal(14, 2)`) and integer cents math in `deposit-calculator.ts` to avoid `$0.01` floating-point rounding drift between `.docx`, `.pdf`, and `Say in words`.
- **Pitfall — `TBA` Styling & Empty Optionals:** Do NOT print empty rows for `Email`, `Website`, or `Tax/Reg No` on the customer block; omit blank optional lines cleanly. Always render unset logistics fields as non-bold `TBA` unless overwritten.
- **Pitfall — `L/C` Payment Precision:** When `paymentMethod === "LC"`, surface a yellow compliance banner reminding staff to verify exact punctuation, letter-of-credit expiry date, and latest shipment date against the bank's L/C text.

---

## 6. Local & Production Verification Checklist

```powershell
# 1. Schema & Type Safety
npx prisma db push
npx prisma generate
.\node_modules\.bin\next typegen
pnpm typecheck

# 2. Unit Tests (Incoterms, Deposit Shortfall, EN/VN Number-to-Words, Numbering)
pnpm test

# 3. Production Build
pnpm build
```

- [ ] Creating a `Customer` validates the 4 mandatory red fields in real time; optional fields (`Email`, `Website`, `MST/ABN/IEC`) are hidden in printed output when blank.
- [ ] `STAFF` hitting `GET /api/admin/customers` gets `403 Forbidden`; `ADMIN`/`SUPER_ADMIN` can view and manage customers.
- [ ] Inline `+ Thêm nhanh` modal creates a Customer / Supplier / Location and immediately selects it in the active form without losing unsaved form inputs.
- [ ] Switching Incoterms (`FOB` → `CIF` → `CNF` → `DAP` → `DDP`) dynamically toggles required Port/Place inputs, `TBA` defaults, and updates `TOTAL <INCOTERM> <PORT/PLACE>` accurately.
- [ ] `QT -> PI -> CI` conversion preserves line items and expected deposit; toggling **"Nhập số thực nhận"** with `$9,990` against `$10,000` adds `$10` to `balanceDueAmount` and updates English `Say in words`.
- [ ] Export `.docx` downloads and opens cleanly in Microsoft Word / Google Docs with zero legacy typos (`IMPORT`, `PROFORMA`, `BANK ACCOUNT`, `partnership`), 3×2 checked-only Required Documents, and fits on 1 A4 page.
- [ ] Domestic 6-page `.docx` swaps VietArgo cleanly between `Bên Bán` and `Bên Mua`, renders accurate Vietnamese amount-in-words, and displays the corrected Page 6 delivery confirmation wording.
