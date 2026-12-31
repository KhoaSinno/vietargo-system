# Phase 9 — Document Vault, Contract Drafting & Commercial Forms (QT / PI / CI) — Isolated Demo

> **Module Goal:** Deliver an interactive, client-demo-ready prototype for **Export Document Vault (`Kho chứng từ`)**, **Domestic & Export Contract Drafting (`Soạn thảo Hợp đồng`)**, **Commercial Forms (`Báo giá · Hóa đơn Tạm tính PI · Hóa đơn Chính thức CI`)**, and **Company & Bank Profile (`Cấu hình Công ty`)** with full **A4 PDF print/export** — built in **100% isolated client-state modules** with **zero Prisma schema changes** so client feedback or removals require minimal code churn.  
> **Status:** Demo (Isolated / Zero-DB-Touch — Ready to upgrade to PostgreSQL + Private R2 once client signs off & supplies real Word/Excel templates).

---

## 1. Architecture & Isolation Rationale

```mermaid
flowchart LR
    SB["AdminSidebar.tsx<br/>(+2 Nav Links)"] --> DOC["/admin/documents<br/>DocumentsVaultDemo"]
    SB --> COM["/admin/commercial<br/>CommercialDocsDemo"]
    DOC --> DATA["src/lib/phase9-demo-data.ts<br/>Mock Records + localStorage"]
    COM --> DATA
    COM --> PDF["A4 Print / Save PDF<br/>(VietArgo Logo + Terms + Bank)"]
```

- **Why Isolated Demo Mode First?**
  - Zero edits to `prisma/schema.prisma` or existing Phase 1–8 APIs → zero regression risk on production shipments/costing.
  - All demo records (documents, contracts, QT/PI/CI, company profile) persist in browser `localStorage` with a 1-click **"Khôi phục dữ liệu mẫu"** reset button.
  - Once the client approves the UX and supplies real Word/Excel templates, migrating from `localStorage` to Prisma + Private R2 Signed URLs is a clean drop-in replacement.

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `src/lib/phase9-demo-data.ts` | Create | Demo types, realistic VietArgo seed records (Documents Vault, Domestic/Export Contracts, QT/PI/CI, Company & Bank profile), and amount-in-words helpers. |
| `src/components/admin/DocumentsVaultDemo.tsx` | Create | Interactive **Kho chứng từ**: search, category & scope filters, MSDS expiry alert badge, RBAC sensitive badge, upload demo modal, preview & delete. |
| `src/app/admin/documents/page.tsx` | Create | RBAC-aware Server Page passing `canManageSensitive` (`ADMIN`/`SUPER_ADMIN`) to `DocumentsVaultDemo`. |
| `src/components/admin/CommercialDocsDemo.tsx` | Create | 3-tab commercial suite: **Soạn Hợp đồng (Nội địa & XK)**, **Báo giá · PI · CI (with 1-click QT → PI → CI conversion)**, and **Cấu hình Công ty**, with full A4 PDF print modal. |
| `src/app/admin/commercial/page.tsx` | Create | Admin-only Server Page (`costing:read` guard) mounting `CommercialDocsDemo`. |
| `src/components/admin/AdminSidebar.tsx` | Edit | Add `Kho chứng từ` (all roles) and `Hợp đồng & Hóa đơn` (`ADMIN`/`SUPER_ADMIN` only) links. |

---

## 3. Future Production Upgrade Path (After Client Sign-Off)

1. Add Prisma models (`CompanyProfile`, `VaultDocument`, `CommercialContract`, `CommercialInvoice`) + migration.
2. Upload PDF/DOCX/XLSX files to **Private Cloudflare R2** bucket and serve via short-lived (`5 min`) presigned `GET` URLs behind `requireRole`.
3. Map client's official Word/Excel templates into exact A4 PDF & `.docx` (`docx` package) generators.
