# VietArgo System — Implementation Roadmap & Phase Index

> **Product:** VietArgo Export Management & 3D Container/Pallet Packing System (`app.vietargo.com`)  
> **Architecture:** Unified All-in-One Next.js 15 (App Router) + PostgreSQL 16 + Prisma `6.19.3` + Cloudflare R2 *(Public Media + Private Document Vault + Dokploy Daily DB Backups)* + Client-Side Web Worker 3D Engine  
> **Reference Standards:** See [AGENTS.md](../../AGENTS.md) for engineering guardrails, brand tokens, and security rules.

---

## 1. Phase Index (Table of Contents)

| Phase | Module Document | Scope & Deliverables | Status |
| :---: | --- | --- | :---: |
| **Phase 0** | *(Baseline Completed)* | Next.js 15 + Tailwind v4 + Three.js + Web Worker baseline for `/xep-container` & `/xep-pallet` (100% parity with XNK Academy, verified with Vitest & Chrome DevTools). | Done |
| **Phase 1** | [phase_1_core_foundation_db_storage_rbac.md](./phase_1_core_foundation_db_storage_rbac.md) | PostgreSQL 16 + Prisma `6.19.3` full schema, 3-Tier RBAC (`SUPER_ADMIN`, `ADMIN`, `STAFF`), HttpOnly JWT Auth, Cloudflare R2 presigned upload, VietArgo brand theme (`#217d3d`). | Done |
| **Phase 2** | [phase_2_3d_packing_charcoal_engine.md](./phase_2_3d_packing_charcoal_engine.md) | Charcoal export 3D rules: `-20 cm` nylon wrap mode vs Standard, two-phase zoning (`Cartons inside` / `PP Bags outside`), bag bulge/compression tolerance, top corner castings, Packed vs. Unplaced table, Save-to-CONT. | Done |
| **Phase 2.1** | [phase_2_1_ems_multistart_packing_solver.md](./phase_2_1_ems_multistart_packing_solver.md) | Upgrade 3D packing engine to **True Empty Maximal Spaces (EMS)** + **Time-Budgeted Multi-Start Block Search** (`<= 250 ms` Web Worker budget), 85%+ bottom-support gravity guard, zero-overlap verification, and multi-SKU fill optimization. | Done |
| **Phase 2.2** | [phase_2_2_fcl_lcl_pallets_ux_polish.md](./phase_2_2_fcl_lcl_pallets_ux_polish.md) | **FCL / LCL Mode** (`Hàng Than` locked FCL, `Hàng thường` FCL/LCL + W/M & FCL 20' breakeven advisor), **VietArgo Plastic (`D4-1137R`) & Wooden Pallet** presets with dynamic-load (`600 kg`) & container capacity (`10/20` & `12/26`) guardrails, sticky bottom footer, and photo lightbox preview. | Done |
| **Phase 3** | [phase_3_admin_cont_lifecycle_costing_fx.md](./phase_3_admin_cont_lifecycle_costing_fx.md) | Admin CONT 2-Stage Lifecycle (Stage 1 Planning -> Stage 2 Actual Export 1–2 months later), Cost of Goods (`"Giá xưởng"` variants/multi-supplier + optional `"Giá bao bì"`), 17-row Local Charges & `O.F` Excel engine (Green fixed vs Per-Cont, 0%/8% VAT), Dual-Snapshot USD/VND FX API, FOB / CFR / CIF calculator. | Done |
| **Phase 4** | [phase_4_reporting_tracking_seo.md](./phase_4_reporting_tracking_seo.md) | Boss Report (Excel/PDF multi-cont Net Weight table + 6-photo pages), Buyer Packing List Report (zero cost leakage), White-label `/tracking` portal (Booking/B/L/Cont lookup + Point-to-Point Vessel Schedule Finder across 19 Vietnam shipping lines), WordPress `vietargo.com` subdomain & SEO JSON-LD bridge. | Done |
| **Phase 5** | [phase_5_devops_dokploy_cicd_domain.md](./phase_5_devops_dokploy_cicd_domain.md) | Production `Dockerfile` (Next.js standalone), `/api/health`, GitHub Actions CI/CD -> Dokploy Webhook auto-deploy, PostgreSQL 16 + backups, subdomain DNS (`app.vietargo.com`) & Traefik Let's Encrypt SSL. | Done |
| **Phase 6** | [phase_6_performance_and_reactivity.md](./phase_6_performance_and_reactivity.md) | Performance & Zero-F5 Reactivity: On-Demand WebGL rendering (0% idle GPU) + disposal, Three.js dynamic code-splitting, memoized inputs + `startTransition`, `force-dynamic` + `revalidatePath` + `apiFetch(no-store)` + Optimistic UI, route skeletons, and Prisma 6 composite indexes. | Done |
| **Phase 7** | [phase_7_security_hardening.md](./phase_7_security_hardening.md) | Security Hardening & Defense-in-Depth: CSP & HTTP security headers, cross-subdomain CSRF guard (`Sec-Fetch-Site` + `Origin`), sliding-window rate limiting, instant JWT revocation (`tokenVersion`), magic-byte + `sharp` EXIF-stripping upload validation, timing-safe login, `SecurityAuditLog`, and CI `pnpm audit` gate. | Done |
| **Phase 8** | [phase_8_business_integrity_crud_and_boss_cif.md](./phase_8_business_integrity_crud_and_boss_cif.md) | Business Integrity & Full CRUD: safe `containerCount` shrink/expand reconciliation, collision-free `VA-YYYY-XXX` code generator, Boss A4 PDF `GIÁ CIF` parity, Shipment Search / Filter / Delete, full Catalog Edit/Delete CRUD with FK guards, and `SUPER_ADMIN` count/query cleanup. | Done |
| **Phase 8.1** | [phase_8_1_3d_to_cont_bridge_ux_polish.md](./phase_8_1_3d_to_cont_bridge_ux_polish.md) | Workflow & UX Polish: direct `/xep-container` -> `"Lưu vào Hồ sơ CONT"` bridge (`packingPlanJson` + `plannedQty` sync), Tab 4 `CleanNumberInput` & Factory-to-Actuals sync, Admin Reset Password modal, and Live Carrier Tracking (`JSONCARGO_API_KEY` / `MAERSK_CONSUMER_KEY`) Dokploy runbook. | Done |
| **Phase 9 (Demo)** | [phase_9_documents_contracts_commercial_demo.md](./phase_9_documents_contracts_commercial_demo.md) | *Superseded Client Prototype (Zero-DB):* Initial interactive prototype for Document Vault, Contracts, and QT/PI/CI in `localStorage`. | Superseded |
| **Phase 9** | [phase_9_commercial_docs_banks_customers.md](./phase_9_commercial_docs_banks_customers.md) | **Production Commercial Docs, Customers & Banks:** Export (`Quotation -> Sales Contract -> PI -> CI` with Incoterms 2020, Deposit & Actual Received bank-shortfall override, EN Say-in-Words, 3×2 Required Docs), Domestic 6-page `TN` bundle (Dịch vụ / Mua / Bán + auto Bên A/B swap), editable `.docx` + A4 `.pdf` parity, RBAC Customer Directory, Company Bank Accounts, and inline Quick-Create modals. | Done |
| **Phase 10** | [phase_10_packaging_inventory_vault_accountant_storage.md](./phase_10_packaging_inventory_vault_accountant_storage.md) | **Packaging Inventory, Digital Vault, Accountant Role & Private R2:** Packaging Stock-In/Out (MOQ 5,000 linked to CONT Tab 2), Production Digital Vault with fast search & Private Cloudflare R2 (`vietargo-vault`), 4-Tier RBAC (`ACCOUNTANT` + Admin Deletion Approval Queue), Dual Tax Mode (`%` OR direct `VNĐ`), Local Charges color re-grouping (`O.F + Insurance` / `FOB`), Supplier/Location Dual Google Maps + Zalo copy, and Dokploy Daily DB Backup to R2. | Done |
| **Phase 11** | [phase_11_electronic_loading_log_pallet_i18n_tracking.md](./phase_11_electronic_loading_log_pallet_i18n_tracking.md) | **Electronic Loading Log, 2-Page A4 Report, Pallet Upsell & Tracking:** Tab 4 row-by-row tally (`Hàng 1 -> Hàng cuối`, Truck Plate/Driver/Staff for `STAFF`) + live interactive Row-by-Row 3D Container Visualizer (auto-snapshotted on Boss/Internal PDF, excluded on Buyer report), 2-Stage `9:16` photos (Before 4–6 + After 6 + Cargo), Separate 2-Page A4 Loading Report (VN + EN buyer-safe), `cm` default unit, Full-Pallet Upsell Advisor, Public VI/EN toggle, Top-3 shipping lines (Maersk/MSC/Hapag-Lloyd), Phaata schedules, and JSONCargo Live Tracking API with DB cache. | Done |
| **Phase 11.1** | [phase_11_1_ux_polish_photos_incoterms_audit.md](./phase_11_1_ux_polish_photos_incoterms_audit.md) | **UX Polish, Grouped Incoterms, Mobile Photos, Realistic 3D & Audit Log:** Inline-wrap `DOCUMENTS REQUIRED`, exact 5-group Incoterms (`FOB`, `CIF`, `CNF/C&F/CF`, `DDP`, `DP`), flexible 0–10 Before/After mobile photo galleries (direct camera + gallery multi-select + drag/tap reorder), optional inline Camera icon & thumbnails on `"Sản lượng thực đóng"`, realistic 3D container shell (no redundant badges), and RBAC auto-attribution + CONT activity audit log (no manual staff name input). | Done |
| **Phase 12** | [phase_12_mobile_first_ui_ux_optimization.md](./phase_12_mobile_first_ui_ux_optimization.md) | **Mobile-First UI/UX Optimization & Field Ergonomics:** Compact mobile header + fixed `MobileBottomNav` & `"Thêm"` RBAC sheet (reclaiming ~160 px on `< lg`), `md:hidden` mobile action cards for Commercial / Customers / Vault / Tab 4 / 3D Breakdown tables, iOS no-zoom (`16px` floor) & `44×44px` tap targets + `inputMode` numeric keypads, `92dvh` bottom-sheet modals with safe-area padding, iOS `DateInputVN` picker fix, touch-swipe `ImageLightbox`, `StickyActionBar` for 1-thumb Tab 4 saves, and `TouchSafe3DWrapper` preventing 3D canvas scroll hijacking. | Done |
| **Phase 13** | [phase_13_visual_hierarchy_contrast_and_clean_ux.md](./phase_13_visual_hierarchy_contrast_and_clean_ux.md) | **Visual Hierarchy, Surface Contrast & Clean Operational UX:** Full-project 4-layer surface system (Deep Forest `#14261D` Sidebar + Grounded Stone Canvas + Elevated `#FFFFFF` Cards w/ `#D5CFC4` borders + `#F5F2EC` table headers across Public 3D, Tracking, Login & all Admin modules), remove redundant `"Mở →"` buttons on clickable rows, strict Icon-Only vs Icon+Short-Label CTA system (`clean-ui-copy`), dense 3-column Packaging cards with `24px` hero stock metric & progress bar, and clickable Dashboard KPI redesign. | Done |
| **Phase 13** | [phase_13_codebase_hygiene_modularization_lint.md](./phase_13_codebase_hygiene_modularization_lint.md) | **Codebase Hygiene, ESLint Flat Config, Shared Utilities & Workspace Modularization:** Dead code pruning (`phase9-demo-data.ts`, retired `/api/admin/schedules` & `/api/media/presign`, legacy 6-slot handlers), non-interactive ESLint 9 Flat Config, `apiFetch` & branded `ConfirmModal` standardization, shared `src/lib/format.ts`, and modularizing `ShipmentWorkspace` (4 tabs) & `CommercialWorkspace`. | Done |

---

## 2. Module Dependency Graph

```mermaid
flowchart LR
    P0["Phase 0 (Done)<br/>3D Container & Pallet Baseline"] --> P2["Phase 2<br/>Charcoal 3D Rules & Mixed Load"]
    P1["Phase 1<br/>DB (Prisma 6) · RBAC · R2 Storage"] --> P2
    P1 --> P3["Phase 3<br/>Admin CONT Lifecycle · Costing · FX"]
    P2 --> P3
    P3 --> P4["Phase 4<br/>Boss/Buyer Reports · Tracking · SEO"]
    P4 --> P5["Phase 5<br/>Dokploy Docker · CI/CD · SSL"]
    P5 --> P6["Phase 6<br/>Performance · On-Demand 3D · Zero-F5"]
    P6 --> P7["Phase 7<br/>Security Hardening · CSRF · Audit"]
    P7 --> P8["Phase 8<br/>Business Integrity · Full CRUD · CIF"]
    P8 --> P81["Phase 8.1<br/>3D-to-CONT Bridge · UX · Live Tracking"]
    P81 --> P9["Phase 9<br/>Commercial Docs (.docx/.pdf) · Customers · Banks"]
    P9 --> P10["Phase 10<br/>Packaging Stock · Vault · Accountant · Private R2"]
    P10 --> P11["Phase 11<br/>Loading Log · 2-Page Report · Pallet Upsell · Tracking"]
    P11 --> P111["Phase 11.1<br/>Inline Docs · 5-Group Incoterms · Mobile Photos · Audit Log"]
    P111 --> P12["Phase 12<br/>Mobile-First UI/UX · Bottom Nav · Touch-Safe 3D · Mobile Cards"]
    P12 --> P13["Phase 13<br/>Visual Hierarchy · Contrast · Clean Copy · Dense Cards"]
    P12 --> P13["Phase 13<br/>Codebase Hygiene · ESLint Flat Config · ConfirmModal · Modular Workspaces"]
```

---

## 3. Recommended Execution Order

1. **Path A (Business-first — Recommended):** `Phase 1` -> `Phase 3` -> `Phase 4` -> `Phase 2` *(or `Phase 1` -> `Phase 2` -> `Phase 3` -> `Phase 4` if you want the public charcoal 3D tool live on `app.vietargo.com` first for SEO & sales demos)*.
2. **Quality Gate per Phase:** Every phase must pass `pnpm typecheck` (`tsc --noEmit`), `pnpm test` (`vitest run`), and `pnpm build` (`next build`) before moving to the next phase or committing to Git.

---

## 4. Complete UI Sitemap (Public + Shared 3D Tools + Admin CMS)

Yes — all 4 phases deliver a **complete, responsive UI** split cleanly into **Public / Shared** routes and **Authenticated Admin CMS** routes within the same Next.js app:

### A. Public & Shared UI (No Login Required — SEO Traffic for `vietargo.com`)
- `/container-packing` — **3D Container Packing Tool** (default `cm`, VI/EN toggle, shared by public visitors AND logged-in Staff/Admin; authenticated users automatically unlock the `"Chọn SKU VietArgo"` preset picker and `"+ Khởi tạo CONT mới / Lưu vào hồ sơ CONT"` action bar).
- `/pallet-packing` — **3D Pallet & Container Packing Tool** (default `cm`, VI/EN toggle, Carton & Bag modes, VietArgo Plastic `D4-1137R` & Wooden pallets, Full-Pallet Upsell Advisor).
- `/tracking` — **White-Label Shipment Tracking Portal** (live multi-carrier tracking inline via JSONCargo API + Phaata vessel schedule bridge; zero internal cost or buyer-name leakage).
- `/login` — **Staff / Admin Login Page** (VietArgo branded).

### B. Admin CMS UI (`/admin/*` — Protected by 4-Tier RBAC: `SUPER_ADMIN`, `ADMIN`, `ACCOUNTANT`, `STAFF`)
- `/admin` — **Operations Dashboard** (active Stage 1/2 containers, upcoming ETDs, missing photos alerts, monthly tonnage & margin summary).
- `/admin/shipments` — **CONT Lifecycle List** (search, stage filter, click-row-to-open).
- `/admin/shipments/new` — **Stage 1 CONT Initialization Wizard** (link 3D packing plan, assign staff, lock `estimatedFxRate`, auto-seed 17 Excel local charge rows).
- `/admin/shipments/[id]` — **4-Tab CONT Workspace:**
  1. `Thông tin tổng quan` (metadata, stage readiness checklist, 3D plan link)
  2. `Giá vốn tiền hàng` *(SUPER_ADMIN / ADMIN / ACCOUNTANT)* — `"Giá xưởng"` + `"Giá bao bì"` (linked to Packaging Inventory) with Dual Tax Mode (`%` or direct `VNĐ`)
  3. `Chi phí nội địa & OF` *(SUPER_ADMIN / ADMIN / ACCOUNTANT)* — Color-grouped `O.F + Insurance` & `FOB` charges, Dual Tax Mode, Dual FX snapshots, **FOB / CFR / CIF** + Margin
  4. `Đóng hàng thực tế & Ảnh` *(All roles incl. `STAFF`)* — Electronic Loading Log (`Hàng 1 → Hàng cuối`), Truck Plate / Driver / Staff, 2-Stage `9:16` photos (Before 4–6 + After 6 + Cargo 1..N)
- `/admin/shipments/[id]/print-boss`, `/print-loading` & `/print-loading-en` — **Separated Print-Ready A4 Reports** (Boss Costing Report vs. 2-Page VN/EN Container Loading Report with zero pricing).
- `/admin/commercial` — **Commercial Documents Suite** (Export `QT / SC / PI / CI`, Domestic 6-page `TN` bundles, `.docx` + A4 `.pdf` exporters, Company Bank Accounts, Company Profile).
- `/admin/documents` — **Digital Document Vault** (Private Cloudflare R2 bucket `vietargo-vault` streamed via authenticated API, instant search by Customer/Supplier/Date/Contract No).
- `/admin/packaging` — **Packaging Inventory (`Kho Bao bì`)** (MOQ 5,000 stock-in, CONT auto stock-out ledger, low-stock alerts).
- `/admin/approvals` — **Deletion Approval Queue** (`ADMIN` / `SUPER_ADMIN` review `ACCOUNTANT` delete requests).
- `/admin/catalog` — **Master Data Management** (Customers [RBAC-protected], Suppliers & Loading Locations with Dual Google Maps + Zalo copy, Shipping Lines with Maersk/MSC/Hapag-Lloyd pinned, Products & Variants).
- `/admin/users` — **User & Role Management** *(SUPER_ADMIN only; `SUPER_ADMIN` accounts hidden from non-super views & editing)*.

---

## 5. Architecture Fit Summary

| Component | Why It Fits VietArgo | Key Guardrail |
| --- | --- | --- |
| **All-in-One Next.js 15** | One codebase & deployment for public SEO tools, white-label tracking, and Admin CMS; halves maintenance overhead for an SME team. | Never block server routes with heavy 3D math or large photo uploads. |
| **PostgreSQL + Prisma `6.19.3`** | ACID relational integrity for multi-supplier costing, `Decimal` precision for VND/USD/FX, and commodity-agnostic schema ready for fresh fruit expansion. | Keep Prisma pinned to `6.19.3`; never use `Float` for money. |
| **Cloudflare R2 (Public + Private Vault)** | 10 GB free tier + `$0` egress, zero VPS RAM/SSD overhead, 99.999999999% durability; supports public `media.vietargo.com` for CONT photos, private `vietargo-vault` for scanned contracts, and Dokploy daily PostgreSQL backups. | Stream private vault files only via authenticated `GET /api/admin/vault/[id]/file` (never attach a public domain to `vietargo-vault`); store only relative `storageKey` in PostgreSQL. |
| **Web Worker 3D Engine** | `$0` server CPU cost for public 3D packing traffic; keeps Three.js smooth at 60 FPS on desktop & warehouse tablets. | Keep `src/engine/` 100% pure TypeScript (zero DOM/React/Prisma imports). |
| **No Redis / No BullMQ** | Intentionally omitted (YAGNI) — VietArgo's traffic & workload do not require distributed queues or Redis ops overhead. | Use PostgreSQL + 1-hour in-memory TTL cache for FX API calls. |
