# Phase 13 — Codebase Hygiene, ESLint Flat Config, Shared Utilities & Workspace Modularization

> **Module Status:** In Progress — Groups A, B & C Completed; Group D Pending Review  
> **Prerequisites:** Phase 1–12 Completed (plus post-Phase 12 bundle optimization commit `27dca60`)  
> **Database Schema Changes:** None (Zero Prisma migrations required)

---

## 1. Module Goal & Architecture Diagram

After 12 feature phases, VietArgo's core runtime is fast, type-safe (`0` `as any`, `0` `console.log`, `100%` RBAC coverage on `/api/admin/**`), and lightweight after dynamic-importing Three.js. However, rapid feature delivery left four technical-debt areas that slow down future maintenance:

1. **Dead Code (~650 lines):** Unused Phase 9 demo fixtures, two retired API endpoints (`/api/admin/schedules`, `/api/media/presign`), and two unreferenced 6-slot photo upload handlers inside `ShipmentWorkspace.tsx`.
2. **Tooling & UX Inconsistency:** `npm run lint` still invokes deprecated `next lint` without a config file (blocking CI/local automation with an interactive prompt); 9 component call sites still use raw `fetch()` instead of `apiFetch()`; 8 destructive actions still rely on native `window.confirm()` dialogs instead of a branded mobile-friendly `ConfirmModal`.
3. **Duplicated Formatters:** `fmt()`, `fmtInt()`, `formatVnd()`, and `formatDateVN()` are re-implemented across calculators, report builders, and `.docx` exporters.
4. **Monolithic Admin Workspaces:** `ShipmentWorkspace.tsx` (~3,340 lines) and `CommercialWorkspace.tsx` (~2,170 lines) combine 4+ tabs and modals in single files, increasing cognitive load and causing unnecessary re-renders during form typing.

```mermaid
flowchart TD
    A["Group A: Dead Code Pruning<br/>Delete phase9-demo-data.ts, /api/admin/schedules,<br/>/api/media/presign, legacy 6-slot handlers"] --> B["Group B: Tooling & UX Standardization<br/>eslint.config.mjs (Flat Config)<br/>raw fetch() -> apiFetch()<br/>window.confirm() -> ConfirmModal"]
    B --> C["Group C: Shared Formatting Module<br/>Consolidate fmt, fmtInt, formatVnd, formatDateVN<br/>into src/lib/format.ts"]
    C --> D["Group D: Workspace Modularization<br/>Split ShipmentWorkspace (4 tabs)<br/>Split CommercialWorkspace (form modal + company tab)"]
    D --> E["Verification Gate<br/>npm run lint · tsc --noEmit · vitest run · next build"]
```

---

## 2. Exact Directory & File Map

### A. Files to Delete (Verified Zero Callers)

| File | Lines | Reason for Removal |
| --- | ---: | --- |
| `src/lib/phase9-demo-data.ts` | 487 | Temporary Phase 9 demo seed data; `0` imports across `src/`. |
| `src/app/api/admin/schedules/route.ts` | ~70 | Retired internal schedule CRUD; replaced by `/api/schedules` + Phaata live bridge. |
| `src/app/api/media/presign/route.ts` | ~50 | Retired direct-to-R2 presign route; replaced by `/api/media/upload` (server-side `sharp` WebP conversion + magic-byte validation). |

### B. Files to Create

| File | Single Responsibility |
| --- | --- |
| `eslint.config.mjs` | ESLint 9 Flat Config with Next.js Core Web Vitals + TypeScript rules; replaces deprecated `next lint` interactive wizard. |
| `src/components/ui/ConfirmModal.tsx` | Reusable VietArgo-branded confirmation dialog (`danger` / `primary` variants, Escape/backdrop close, mobile-friendly tap targets) replacing `window.confirm()`. |
| `src/lib/format.ts` | Single source of truth for Vietnamese/English number, currency (`VNĐ` / `USD`), and `dd/mm/yyyy` date formatting helpers (pure TypeScript, zero React/DOM imports). |
| `src/components/admin/shipment/ShipmentTab1Overview.tsx` | Tab 1 (`"1. Thông tin tổng quan"`) metadata, stage checklist, and 3D plan link. |
| `src/components/admin/shipment/ShipmentTab2FactoryCosts.tsx` | Tab 2 (`"2. Giá vốn tiền hàng"`) factory & packaging cost table with Dual Tax Mode. |
| `src/components/admin/shipment/ShipmentTab3LocalCharges.tsx` | Tab 3 (`"3. Chi phí nội địa"`) color-grouped `O.F + Insurance` / `FOB` charges, Dual FX snapshots, and FOB/CFR/CIF summary. |
| `src/components/admin/shipment/ShipmentTab4Actuals.tsx` | Tab 4 (`"4. Đóng hàng"`) container cards, `Tab4LoadingLog` bridge, `MobilePhotoGallery`, and inline cargo thumbnails. |
| `src/components/admin/shipment/types.ts` | Shared DTOs and prop contracts for `ShipmentWorkspace` and its 4 tab sub-components. |
| `src/components/admin/commercial/CommercialDocFormModal.tsx` | Create/Edit overlay modal for Export (`QT / SC / PI / CI`) and Domestic (`TN`) commercial documents. |
| `src/components/admin/commercial/CompanyProfileTab.tsx` | Company legal profile editor (`"Pháp nhân Công ty"`) extracted from `CommercialWorkspace.tsx`. |

### C. Files to Edit

| File | Change Summary |
| --- | --- |
| `package.json` | Update `"lint"` script from `"next lint"` to `"eslint ."` (non-interactive, Next.js 16-ready). |
| `src/components/admin/ShipmentWorkspace.tsx` | Remove dead `handlePhotoUpload` & `handleCargoPhotosUpload` (~100 lines); replace raw `fetch()` with `apiFetch()`; delegate rendering to the 4 tab components in `src/components/admin/shipment/`. |
| `src/components/admin/CommercialWorkspace.tsx` | Delegate Create/Edit modal to `CommercialDocFormModal` and legal profile tab to `CompanyProfileTab`; replace `window.confirm()` with `ConfirmModal`. |
| `src/components/admin/AdminSidebar.tsx` | Replace raw `fetch("/api/auth/logout")` with `apiFetch()`. |
| `src/components/admin/MobileBottomNav.tsx` | Replace raw `fetch("/api/auth/logout")` with `apiFetch()`. |
| `src/components/ContainerCalculator.tsx` | Replace raw `fetch()` with `apiFetch()` and import `fmt` / `fmtInt` from `src/lib/format.ts`. |
| `src/components/PalletCalculator.tsx` | Import `fmt` / `fmtInt` from `src/lib/format.ts`. |
| `src/components/TrackingPortal.tsx` | Replace raw `fetch()` calls with `apiFetch()`. |
| `src/components/admin/BankAccountsManager.tsx`, `CatalogManager.tsx`, `CustomersTab.tsx`, `DocumentsVaultClient.tsx`, `PackagingInventoryManager.tsx`, `ShipmentsTableClient.tsx`, `UsersManager.tsx` | Replace native `window.confirm()` calls with `ConfirmModal`. |
| `src/lib/report-builder.ts`, `src/lib/commercial/docx-export.ts`, `src/lib/commercial/docx-domestic.ts` | Import shared date/currency formatters from `src/lib/format.ts` instead of local duplicates. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

> **Prisma Schema:** No database changes. All existing Prisma `6.19.3` models remain untouched.

### 3.1 `ConfirmModal` Contract (`src/components/ui/ConfirmModal.tsx`)

```ts
export interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string; // Default: "Xác nhận"
  cancelLabel?: string;  // Default: "Hủy"
  variant?: "danger" | "primary"; // Default: "danger"
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}
```

### 3.2 Shared Formatter Contract (`src/lib/format.ts`)

```ts
/** Pure TypeScript formatting utilities — zero React/DOM/Prisma imports */
export function fmt(n: number, digits = 1): string;
export function fmtInt(n: number): string;
export function formatVnd(amount: number): string;
export function formatUsd(amount: number, decimals?: number): string;
export function formatDateVN(d: Date | string | null | undefined): string;
```

**Invariants:**
- `formatDateVN` MUST always output `dd/mm/yyyy` (or `""` for null/invalid dates) using zero-padded 2-digit day and month.
- `fmt` / `fmtInt` / `formatVnd` MUST use `"vi-VN"` locale consistently so decimal/thousand separators match across calculators, admin tables, and printed reports.
- `src/engine/` remains 100% pure and self-contained; only `src/components/` and `src/lib/` import `src/lib/format.ts`.

### 3.3 Workspace Sub-Component Boundary (`src/components/admin/shipment/types.ts`)

- `ShipmentWorkspace.tsx` remains the **single state owner** (holding `shipment`, `factoryCosts`, `localCharges`, `containers`, `saving`, `toast`, and save handlers) so cross-tab calculations (e.g., Tab 2 factory totals feeding Tab 3 FOB/CFR/CIF and Tab 4 actuals sync) stay 100% synchronized with zero prop-drilling regressions.
- Each extracted tab receives typed props + memoized callbacks (`React.memo` optional where profiling shows benefit).

---

## 4. Step-by-Step Implementation Flow

### Step 1 — Group A: Dead Code Removal
1. Delete `src/lib/phase9-demo-data.ts`, `src/app/api/admin/schedules/route.ts`, and `src/app/api/media/presign/route.ts`.
2. In `src/components/admin/ShipmentWorkspace.tsx`, delete `handlePhotoUpload`, `handleCargoPhotosUpload`, and any now-unused constants/imports (such as unused `PHOTO_SLOT_LABELS` if no longer referenced).
3. Run `npx tsc --noEmit` to confirm zero dangling imports.

### Step 2 — Group B: ESLint Flat Config, `apiFetch` & `ConfirmModal`
1. Create `eslint.config.mjs` using `@eslint/eslintrc` `FlatCompat` (or Next.js flat config exports available in the installed `eslint-config-next`) with ignores for `.next/**`, `node_modules/**`, and `docs/**`.
2. Update `"lint"` in `package.json` to `"eslint ."`. Run `npm run lint` and fix any genuine warnings (unused variables, missing hook deps where safe).
3. Build `src/components/ui/ConfirmModal.tsx` on top of the existing `Modal` component (`src/components/ui/Modal.tsx`) so mobile bottom-sheet / safe-area styling from Phase 12 is inherited automatically.
4. Replace all 8 `window.confirm(...)` call sites across admin managers with `ConfirmModal` state (`confirmTarget`).
5. Replace raw `fetch()` calls in `AdminSidebar.tsx`, `MobileBottomNav.tsx`, `ShipmentWorkspace.tsx`, `ContainerCalculator.tsx`, and `TrackingPortal.tsx` with `apiFetch()` (note: `apiFetch` supports `FormData` bodies automatically without forcing `Content-Type: application/json`).

### Step 3 — Group C: Consolidate Shared Formatters
1. Create `src/lib/format.ts` with `fmt`, `fmtInt`, `formatVnd`, `formatUsd`, and `formatDateVN`.
2. Add unit tests in `src/lib/format.test.ts` covering edge cases (`0`, negative numbers, `NaN`, `null` dates, ISO strings, `Date` objects).
3. Swap local duplicates in `ContainerCalculator.tsx`, `PalletCalculator.tsx`, `report-builder.ts`, `docx-export.ts`, and `docx-domestic.ts` to import from `@/lib/format`.

### Step 4 — Group D: Modularize `ShipmentWorkspace` & `CommercialWorkspace`
1. Create `src/components/admin/shipment/types.ts` and extract the 4 tab JSX blocks one by one (`ShipmentTab1Overview`, `ShipmentTab2FactoryCosts`, `ShipmentTab3LocalCharges`, `ShipmentTab4Actuals`) without altering business logic or state shapes.
2. Create `src/components/admin/commercial/CommercialDocFormModal.tsx` and `src/components/admin/commercial/CompanyProfileTab.tsx`, updating `CommercialWorkspace.tsx` to render them cleanly.
3. Keep `CommercialPrintModal`, `Tab4LoadingLog`, and `ActualRowLoading3D` dynamically imported (`ssr: false`) so Phase 12/post-12 bundle reductions (`126 kB` on `/admin/shipments/[id]`, `111 kB` on `/print-loading-en`) are preserved.

---

## 5. Security Rules & Common Pitfalls

- **Never weaken RBAC during refactor:** All deleted routes (`/api/admin/schedules`, `/api/media/presign`) reduce attack surface; all remaining `/api/admin/**` routes must keep `requireRole(...)` untouched.
- **Do not break `FormData` uploads when migrating to `apiFetch`:** Verify `src/lib/api-client.ts` does NOT set `"Content-Type": "application/json"` when `options.body instanceof FormData` (otherwise multipart boundary headers break and image uploads fail).
- **Keep `src/engine/` pure:** Never import `src/components/` or browser APIs into `src/engine/`.
- **Do not disable ESLint rules globally to silence warnings:** Only keep targeted `eslint-disable-next-line @next/next/no-img-element` on A4 print templates where native `<img>` is required for reliable browser PDF print pagination.
- **Zero visual or functional regressions:** Extracting workspace tabs is a pure structural refactor — every button label, tab completion check, calculation formula, and toast message must behave identically before and after.

---

## 6. Local & Production Verification Checklist

Run all four gates in order before committing:

```powershell
npm run lint
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx vitest run
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build
```

### Acceptance Criteria
- [ ] `npm run lint` executes non-interactively and exits with code `0` (zero errors).
- [ ] `npx tsc --noEmit` passes with `0` TypeScript errors.
- [ ] `npx vitest run` passes all existing tests (`60+` tests) plus new `src/lib/format.test.ts` cases.
- [ ] `npm run build` succeeds cleanly and preserves reduced First Load JS (`<= 130 kB` on `/admin/shipments/[id]`, `<= 115 kB` on `/print-loading-en`).
- [ ] `0` remaining `window.confirm()` calls across `src/components/`.
- [ ] `0` unused files in `src/lib/` or dead routes in `src/app/api/`.
- [ ] `ShipmentWorkspace.tsx` and `CommercialWorkspace.tsx` are each reduced to `< 900` lines by delegating to focused sub-components.
