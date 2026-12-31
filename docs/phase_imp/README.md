# VietArgo System — Implementation Roadmap & Phase Index

> **Product:** VietArgo Export Management & 3D Container/Pallet Packing System (`app.vietargo.com`)  
> **Architecture:** Unified All-in-One Next.js 15 (App Router) + PostgreSQL 16 + Prisma `6.19.3` + Cloudflare R2 + Client-Side Web Worker 3D Engine  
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
| **Phase 9** | [phase_9_documents_contracts_commercial_demo.md](./phase_9_documents_contracts_commercial_demo.md) | **Isolated Client Demo (Zero-DB-Touch):** Export Document Vault (`Kho chứng từ`), Domestic & Export Contract Drafting (`Soạn thảo Hợp đồng`), Commercial Forms (`Báo giá · PI · CI` with 1-click conversion), Company & Bank Profile, and A4 PDF print/export. | Demo |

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
```

---

## 3. Recommended Execution Order

1. **Path A (Business-first — Recommended):** `Phase 1` -> `Phase 3` -> `Phase 4` -> `Phase 2` *(or `Phase 1` -> `Phase 2` -> `Phase 3` -> `Phase 4` if you want the public charcoal 3D tool live on `app.vietargo.com` first for SEO & sales demos)*.
2. **Quality Gate per Phase:** Every phase must pass `pnpm typecheck` (`tsc --noEmit`), `pnpm test` (`vitest run`), and `pnpm build` (`next build`) before moving to the next phase or committing to Git.

---

## 4. Complete UI Sitemap (Public + Shared 3D Tools + Admin CMS)

Yes — all 4 phases deliver a **complete, responsive UI** split cleanly into **Public / Shared** routes and **Authenticated Admin CMS** routes within the same Next.js app:

### A. Public & Shared UI (No Login Required — SEO Traffic for `vietargo.com`)
- `/xep-container` — **3D Container Packing Tool** (shared by public visitors AND logged-in Staff/Admin; authenticated users automatically unlock the `"Chọn SKU VietArgo"` preset picker and `"Lưu vào hồ sơ CONT"` action bar).
- `/xep-pallet` — **3D Pallet & Container Packing Tool** (shared by public visitors AND logged-in Staff/Admin).
- `/tracking` — **White-Label Shipment Tracking Portal** (buyers track by B/L or Container #, zero internal cost or buyer-name leakage).
- `/login` — **Staff / Admin Login Page** (VietArgo branded).

### B. Admin CMS UI (`/admin/*` — Protected by 3-Tier RBAC)
- `/admin` — **Operations Dashboard** (active Stage 1/2 containers, upcoming ETDs, missing 6-photo alerts, monthly tonnage & margin summary for Admin/Super Admin).
- `/admin/shipments` — **CONT Lifecycle List** (filter by stage: `PLANNING`, `LOADING`, `EXPORTED`, `IN_TRANSIT`, `DELIVERED`).
- `/admin/shipments/new` — **Stage 1 CONT Initialization Wizard** (link 3D packing plan, assign staff, lock `estimatedFxRate`, auto-seed 17 Excel local charge rows).
- `/admin/shipments/[id]` — **4-Tab CONT Workspace:**
  1. `Tổng quan & 3D` (metadata, 3D plan link, Planned vs. Actual summary)
  2. `Giá vốn tiền hàng` *(ADMIN/SUPER_ADMIN only)* — `"Giá xưởng"` (variants + multi-supplier) & optional `"Giá bao bì"`
  3. `Chi phí nội địa & OF` *(ADMIN/SUPER_ADMIN only)* — 17-row Excel engine, Dual FX snapshots, **FOB / CFR / CIF (Total & USD/MT)** + Margin
  4. `Đóng hàng & 6 Ảnh` — Stage 2 actual Cont#/Seal#, per-container SKU actual qty & Net Weight (`ContainerLoadItem`), 6-slot photo uploader, and Tracking milestones
- `/admin/shipments/[id]/print-boss` & `/print-buyer` — **Print-Ready A4 PDF & Excel Export Views**.
- `/admin/catalog` — **Master Data Management** (Products & Charcoal/Fruit Variants, Suppliers, Shipping Lines, Loading Locations).
- `/admin/users` — **User & Role Management** *(SUPER_ADMIN only)*.

---

## 5. Architecture Fit Summary

| Component | Why It Fits VietArgo | Key Guardrail |
| --- | --- | --- |
| **All-in-One Next.js 15** | One codebase & deployment for public SEO tools, white-label tracking, and Admin CMS; halves maintenance overhead for an SME team. | Never block server routes with heavy 3D math or large photo uploads. |
| **PostgreSQL + Prisma `6.19.3`** | ACID relational integrity for multi-supplier costing, `Decimal` precision for VND/USD/FX, and commodity-agnostic schema ready for fresh fruit expansion. | Keep Prisma pinned to `6.19.3`; never use `Float` for money. |
| **Cloudflare R2 (S3 API)** | 10 GB free tier + `$0` egress for 6-photo container reports; standard AWS SDK v3 avoids vendor lock-in. | Upload directly via presigned `PUT` URLs; store only relative `storageKey` in DB. |
| **Web Worker 3D Engine** | `$0` server CPU cost for public 3D packing traffic; keeps Three.js smooth at 60 FPS on desktop & warehouse tablets. | Keep `src/engine/` 100% pure TypeScript (zero DOM/React/Prisma imports). |
| **No Redis / No BullMQ** | Intentionally omitted (YAGNI) — VietArgo's traffic & workload do not require distributed queues or Redis ops overhead. | Use PostgreSQL + 1-hour in-memory TTL cache for FX API calls. |
