# Phase 12 — Mobile-First UI/UX Optimization & Field Ergonomics

> **Module Scope:** End-to-end Mobile-First UI/UX refactoring across all Public 3D Tools (`/container-packing`, `/pallet-packing`, `/tracking`) and Admin CMS workflows (`/admin/*`), engineered for **360px–430px smartphones** (warehouse `STAFF` loading containers one-handed on phones, `ACCOUNTANT` / `ADMIN` reviewing commercial docs and shipments on the go, and buyers opening public 3D tools on mobile).  
> **Prerequisites:** Phase 11.1 (`commit 61a5f46`) deployed and verified.  
> **Engineering Guardrails:** Preserve 100% of `@media print` A4 PDF layouts (`print:hidden` on all mobile chrome), enforce 4-Tier RBAC in mobile navigation & drawers, keep `src/engine/` pure TypeScript, and maintain `0px` horizontal overflow (`scrollWidth <= innerWidth`) across every route at `375×812` and `390×844`.

---

## 1. Module Goal & Architecture Diagram

### 1.1 Business & Field Pain Points Solved
An audit of the live VietArgo codebase revealed eight concrete mobile UX bottlenecks:
1. **Triple-Stacked Top Chrome (~210 px lost on `375×812`):** `SiteHeader` renders two sticky bars (WordPress green bar + App Tools pill bar) plus `AdminSidebar` renders a third card with user info and horizontal pills at the top of every `/admin/*` page—consuming ~26% of the phone viewport before any content appears. Hiding both `AdminSidebar` AND `SiteHeader` Row 2 on `/admin/*` at `< lg` (moving tool links into `MobileBottomNav` + `"Thêm"` sheet) reclaims **~160 px** of vertical space.
2. **Desktop-Only `<table>` Overflows:** Seven core screens still render raw horizontal-scroll tables without mobile card layouts:
   - `CommercialWorkspace.tsx` (Export `QT/SC/PI/CI` and Domestic `TN` lists)
   - `CustomersTab.tsx` (Customer directory)
   - `DocumentsVaultClient.tsx` (Digital Document Vault)
   - `ShipmentWorkspace.tsx` Tab 4 (`"Sản lượng thực đóng"`—the #1 mobile warehouse screen) plus Tab 2 (`Giá xưởng` / `Giá bao bì`) & Tab 3 (`Chi phí nội địa & O.F`) responsive wrappers
   - `CatalogManager.tsx` (Shipping Lines, Suppliers with Dual Maps/Zalo, Products/Variants, Loading Locations) & `UsersManager.tsx`
   - `ContainerCalculator.tsx` (Summary, Sales, and Container Breakdown tables with `min-w-[680px]`)
3. **iOS Safari Auto-Zoom & Tiny Touch Targets:** Inputs using `text-xs` (`12px`) or `text-sm` (`14px`) trigger forced viewport zooming on iOS Safari on focus (`font-size < 16px`). Icon buttons (`p-1`, `24×24px`) fail the `44×44px` minimum touch target guideline, and numeric inputs outside `CleanNumberInput`/`CurrencyInput` lack `inputMode="decimal"` / `inputMode="numeric"`.
4. **iOS Native Date Picker & Photo Lightbox Gaps:** `DateInputVN.tsx` invokes `showPicker()` on a `0×0` `pointer-events-none` `<input type="date">`, which silently fails on iOS Safari. `ImageLightbox.tsx` lacks touch left/right swipe gestures and notch safe-area padding (`env(safe-area-inset-top)`).
5. **Modal Clipping, Print Preview Overflow & Virtual Keyboard Overlap:** Mobile modals using `vh` instead of `dvh` get clipped by iOS Safari's dynamic address bar and keyboard. `CommercialPrintModal.tsx` renders an `A4` (`210mm`) sheet that needs a clean pinch/scroll wrapper on `< sm`. On Android Chrome, fixed bottom bars can float over focused inputs unless hidden at `@media (max-height: 480px)` when the virtual keyboard is open.
6. **Missing Sticky Save Bars on Tab 4:** Warehouse staff must scroll past 10–20 loading rows and up to 20 photos to tap `"Lưu Nhật ký"` / `"Lưu đóng hàng thực tế"`.
7. **3D Canvas Touch-Scroll Hijacking:** Three.js `OrbitControls` canvases (`/container-packing`, `/pallet-packing`, `ActualRowLoading3D.tsx`) capture vertical finger swipes on touchscreens, trapping users inside the 3D viewport when scrolling down.
8. **Safe-Area & Sticky-Safe Overflow Guards:** Missing `viewportFit: "cover"` and `env(safe-area-inset-bottom)` padding cause fixed controls to collide with the iPhone home indicator bar.

### 1.2 Mobile-First Architecture Diagram

```mermaid
flowchart TB
    subgraph Shell["App Shell (viewportFit: cover · overflow-x: clip)"]
        Header["Compact Mobile SiteHeader<br/>Single compact green bar + slim pill strip on < lg"]
        Main["Main Content Area<br/>pb-24 lg:pb-6 · 0px horizontal overflow"]
        BottomNav["MobileBottomNav (< lg, fixed bottom-0, print:hidden)<br/>4 Primary Tabs + 'Thêm' Sheet Trigger<br/>Safe-area: pb-[env(safe-area-inset-bottom)]"]
        MoreDrawer["MobileDrawer (Bottom Sheet)<br/>User Profile · RBAC Secondary Links · Logout"]
    end

    subgraph Patterns["Reusable Mobile Ergonomics Primitives"]
        CardPattern["Responsive Dual View<br/>md:hidden Mobile Action Cards<br/>hidden md:block Desktop Table"]
        StickySave["StickyActionBar (< lg)<br/>Floats above MobileBottomNav<br/>for Tab 2/3/4 Save CTAs"]
        ModalSheet["Bottom-Sheet Modal<br/>max-h-[92dvh] · drag handle<br/>sticky footer + safe-area"]
        Touch3D["TouchSafe3DWrapper<br/>Locked by default on touch devices<br/>(touch-action: pan-y) · Tap to Unlock 3D"]
    end

    Header --> Main
    Main --> CardPattern
    Main --> StickySave
    Main --> ModalSheet
    Main --> Touch3D
    BottomNav --> MoreDrawer
```

### 1.3 Mobile Navigation & RBAC Mapping (`< lg`)

| Bottom Tab Slot | Route / Action | Visible To (RBAC) | Rationale |
| :---: | --- | --- | --- |
| **1. Tổng quan** | `/admin` | All roles | Quick KPI & alert overview |
| **2. Hồ sơ CONT** | `/admin/shipments` | All roles | Highest-frequency operational hub |
| **3. Chứng từ** | `/admin/commercial` *(or `/admin/documents` for `STAFF`)* | `costing:read` -> Commercial; `STAFF` -> Vault | Respects RBAC without dead tabs |
| **4. Kho / Tra cứu** | `/admin/documents` *(or `/container-packing` for `STAFF`)* | `costing:read` -> Vault; `STAFF` -> 3D Tool | 1-thumb access to daily tools |
| **5. Thêm (Sheet)** | Opens `MobileDrawer` | All roles | User identity, remaining RBAC links (`Kho Bao bì`, `Duyệt xóa`, `Danh mục`, `Tài khoản`), and `"Đăng xuất"` |

---

## 2. Exact Directory & File Map

### 2.1 New Reusable Mobile UI Primitives

| File Path | Single Responsibility |
| --- | --- |
| `src/lib/admin-nav.ts` | Single source of truth for RBAC-filtered admin navigation items (shared by desktop `AdminSidebar` and mobile `MobileBottomNav` / `MobileDrawer` so permissions can never drift). |
| `src/components/admin/MobileBottomNav.tsx` | Fixed bottom navigation bar (`lg:hidden print:hidden`) with 4 RBAC-aware primary tabs + `"Thêm"` button opening the bottom-sheet `MobileDrawer` (profile badge, secondary links, `"Đăng xuất"`). |
| `src/components/ui/StickyActionBar.tsx` | Reusable mobile sticky action bar (`lg:hidden print:hidden`) positioned above `MobileBottomNav` (`bottom-[calc(4rem+env(safe-area-inset-bottom))]`) for 1-thumb Save / Submit actions on long forms (Tab 2, Tab 3, Tab 4). |
| `src/components/ui/TouchSafe3DWrapper.tsx` | Wraps Three.js canvases on touch devices: defaults to scroll-safe locked overlay (`"Chạm để xoay 3D"`, `touch-action: pan-y`) with a floating `"Khóa xoay"` pill once unlocked, preventing vertical scroll hijacking. |

### 2.2 Existing Files to Refactor

| File Path | Mobile Optimization Changes |
| --- | --- |
| `src/app/layout.tsx` | Export Next.js `viewport: Viewport` with `width: "device-width"`, `initialScale: 1`, `viewportFit: "cover"`; add bottom clearance hooks; keep `@media print` untouched. |
| `src/app/globals.css` | Add `overflow-x: clip` on `html, body` (sticky-safe), `.no-scrollbar` utility, `touch-manipulation` on interactive elements, `@media (max-width: 767px)` `16px` input font-size floor (stops iOS Safari auto-zoom), and safe-area helper classes. |
| `src/components/SiteHeader.tsx` | Tighten vertical padding on `< lg`, hide Row 2 tool strip on `/admin/*` at `< lg` (`isAdminRoute ? "hidden lg:block" : ""`) since `MobileBottomNav` + `"Thêm"` sheet cover all tools (reclaims an extra 44 px), hide scrollbars cleanly (`no-scrollbar`), and keep `min-h-[44px]` tap targets on menu toggle and language switch. |
| `src/components/ui/DateInputVN.tsx` | Fix iOS Safari native calendar picker: overlay a transparent `<input type="date">` (`opacity-0 cursor-pointer`) directly over a `40×40px` calendar icon button so tapping opens the native iOS/Android date wheel reliably without relying solely on `showPicker()`. |
| `src/components/ui/ImageLightbox.tsx` | Add horizontal touch-swipe navigation (`onTouchStart` / `onTouchEnd`, threshold `45px`), `h-[100dvh]`, `44×44px` close/prev/next buttons, and `pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]` safe-area clearance. |
| `src/components/admin/CatalogManager.tsx` | Add `md:hidden` mobile cards for Shipping Lines, Suppliers (with 1-tap `tel:`, Google Maps, and Zalo copy buttons), Products/Variants, and Loading Locations. |
| `src/components/admin/UsersManager.tsx` | Add `md:hidden` mobile cards for User accounts with role badge, active status, Reset Password, and Edit actions (`SUPER_ADMIN` remains hidden/protected). |
| `src/components/admin/CommercialPrintModal.tsx` | Wrap the A4 preview container in a clean mobile horizontal-scroll/zoom viewport (`overflow-x-auto`) with a sticky mobile top toolbar (`In / Lưu PDF` + `Đóng` `44px` buttons). |
| `src/app/admin/layout.tsx` | Render `<AdminSidebar />` (`hidden lg:block`) + `<MobileBottomNav session={session} />` (`lg:hidden`), and add `pb-24 lg:pb-0` on the admin content column so the fixed bottom nav never covers page footers or save buttons. |
| `src/components/admin/AdminSidebar.tsx` | Consume shared `getAdminNavItems(session.role)` from `src/lib/admin-nav.ts`; hide entire top card on mobile (`hidden lg:block`) to reclaim ~115 px of viewport height. |
| `src/components/ui/Modal.tsx` | Upgrade to true mobile bottom sheet: drag-handle pill on `< sm`, `max-h-[92dvh]`, `overscroll-contain`, `pb-[calc(1rem+env(safe-area-inset-bottom))]`, `44×44px` close button, and optional `footer` slot that stays pinned above the iOS keyboard. |
| `src/components/admin/ShipmentWorkspace.tsx` | Add `md:hidden` mobile cards for Tab 4 `"Sản lượng thực đóng"` (with `44×44px` inline Camera button, thumbnail preview strip, numeric keypad inputs), compact 2-column Trip Header, scrollable sticky tab bar with active auto-center, and `<StickyActionBar />` for Tab 2/3/4 save CTAs. |
| `src/components/admin/Tab4LoadingLog.tsx` | Upgrade row cards for 1-thumb warehouse tallying: `44×44px` `-` / `+` / `+10` / `+50` stepper buttons, `inputMode="numeric"` on qty, sticky `"Lưu Nhật ký"` bar, and wrap `ActualRowLoading3D` inside `TouchSafe3DWrapper`. |
| `src/components/admin/CommercialWorkspace.tsx` | Add `md:hidden` mobile cards for Export (`QT/SC/PI/CI`) and Domestic (`TN`) document lists with status badge, amount, customer name, and 2×2 action grid (`In/PDF`, `.docx`, `→ PI/CI`, `Sửa`); add `inputMode="decimal"` on price/qty/deposit inputs. |
| `src/components/admin/CustomersTab.tsx` | Add `md:hidden` mobile cards with company/contact name, country/tax badge, `tel:` tap-to-call button, `mailto:` button, and 1-tap Edit/Delete. |
| `src/components/admin/DocumentsVaultClient.tsx` | Add `md:hidden` mobile cards with category pill, file size/date, customer/contract tags, and full-width `Xem trước` + `Tải về` buttons. |
| `src/components/admin/PackagingInventoryManager.tsx` | Ensure mobile stock cards have `44×44px` `"Nhập kho"` / `"Điều chỉnh"` CTAs and `inputMode="numeric"` / `inputMode="decimal"` on stock & price modals. |
| `src/components/ContainerCalculator.tsx` | Wrap 3D viewport in `TouchSafe3DWrapper`, add responsive `h-[260px] sm:h-[380px] lg:h-[460px]` canvas height, convert `min-w-[680px]` Summary / Sales / Breakdown tables to stacked mobile cards on `< md`, and add `inputMode="decimal"` on dimension/weight inputs. |
| `src/components/PalletCalculator.tsx` | Wrap 3D viewport in `TouchSafe3DWrapper`, add responsive canvas height, ensure `inputMode="decimal"` / `inputMode="numeric"` on carton/bag dimensions & quantities, and polish VietArgo Plastic/Wood preset selector cards for `360px` width. |
| `src/components/TrackingPortal.tsx` | Full-width stacked search bar & carrier selector on `< sm`, `44px` height inputs, and vertical timeline cards with zero horizontal clipping for long container/B/L numbers (`break-all`). |

---

## 3. Mobile Design Tokens, Breakpoints & Ergonomics Contracts

### 3.1 Breakpoint Strategy (Tailwind CSS v4)

| Breakpoint | Width | Primary Device Target | Layout Contract |
| --- | --- | --- | --- |
| Default (`< sm`) | `360px – 639px` | iPhone SE (`375px`), iPhone 14/15 (`390px`), Android (`360px`) | Single-column forms, mobile cards (`md:hidden`), bottom-sheet modals, `MobileBottomNav`, `TouchSafe3DWrapper` locked by default. |
| `sm:` | `640px – 767px` | Large phones landscape / small tablets | 2-column compact grids, centered modals (`sm:items-center sm:rounded-2xl`). |
| `md:` | `768px – 1023px` | iPad / Warehouse tablets | Desktop `<table>` enabled (`hidden md:block`), 2-column calculator inputs, `MobileBottomNav` still active until `lg:`. |
| `lg:` | `>= 1024px` | Laptops & Desktop monitors | Left `AdminSidebar` (`216px`), `MobileBottomNav` hidden (`lg:hidden`), 3D canvas directly interactive without lock overlay. |

### 3.2 Mandatory Mobile Ergonomics Invariants

```ts
// Enforced across all Phase 12 components:
export const MOBILE_ERGONOMICS = {
  /** Minimum interactive hit area (Apple HIG & WCAG 2.5.5) */
  minTouchTargetPx: 44, // Tailwind: min-h-[44px] min-w-[44px] on < md
  /** Minimum input font-size on < 768px to prevent iOS Safari auto-zoom */
  minMobileInputFontPx: 16, // Tailwind: text-base sm:text-sm (or CSS @media rule)
  /** Fixed bottom nav height excluding home-indicator safe area */
  bottomNavHeightPx: 64, // h-16 + env(safe-area-inset-bottom)
  /** Horizontal overflow tolerance across all routes */
  maxHorizontalOverflowPx: 0, // document.documentElement.scrollWidth <= window.innerWidth
} as const;
```

### 3.3 `inputMode` & Keyboard Matrix

| Field Type | HTML Attributes | Mobile Keyboard Triggered |
| --- | --- | --- |
| Integer quantities (`Số lượng`, `Số bao`, `Số thùng`, `MOQ`, `Số cont`) | `type="text" inputMode="numeric" pattern="[0-9]*"` | 0–9 numeric keypad |
| Decimals, dimensions, weights, FX rates, prices (`Dài/Rộng/Cao`, `Kg`, `USD`, `VNĐ`, `Thuế %`) | `type="text" inputMode="decimal"` | Numeric keypad with decimal separator |
| Phone numbers (`SĐT tài xế`, `SĐT khách hàng`, `SĐT NCC`) | `type="tel" inputMode="tel"` | Phone dialpad |
| Emails (`Email khách hàng`, `Email đăng nhập`) | `type="email" inputMode="email" autoCapitalize="none"` | Email keyboard (`@` & `.`) |
| Container / Booking / Seal / Truck Plate | `type="text" autoCapitalize="characters" autoCorrect="off"` | Uppercase alphanumeric |

### 3.4 Shared Admin Navigation Contract (`src/lib/admin-nav.ts`)

```ts
import type { Role } from "@prisma/client";
import { hasPermission } from "@/lib/rbac";

export type AdminNavIconKey =
  | "dashboard"
  | "shipments"
  | "documents"
  | "commercial"
  | "packaging"
  | "approvals"
  | "catalog"
  | "users";

export interface AdminNavItem {
  href: string;
  label: string;
  shortLabel: string; // Concise 1–2 word label for MobileBottomNav
  icon: AdminNavIconKey;
  primaryMobile?: boolean;
}

export function getAdminNavItems(role: Role): AdminNavItem[] {
  const canCost = hasPermission(role, "costing:read");
  const all: (AdminNavItem & { show: boolean })[] = [
    { href: "/admin", label: "Tổng quan", shortLabel: "Tổng quan", icon: "dashboard", show: true, primaryMobile: true },
    { href: "/admin/shipments", label: "Hồ sơ CONT", shortLabel: "CONT", icon: "shipments", show: true, primaryMobile: true },
    { href: "/admin/commercial", label: "Hợp đồng & Hóa đơn", shortLabel: "Chứng từ", icon: "commercial", show: canCost, primaryMobile: canCost },
    { href: "/admin/documents", label: "Kho chứng từ", shortLabel: "Kho file", icon: "documents", show: true, primaryMobile: true },
    { href: "/admin/packaging", label: "Kho Bao bì", shortLabel: "Bao bì", icon: "packaging", show: hasPermission(role, "packaging:manage") },
    { href: "/admin/approvals", label: "Duyệt yêu cầu xóa", shortLabel: "Duyệt xóa", icon: "approvals", show: hasPermission(role, "approval:review") || role === "ACCOUNTANT" },
    { href: "/admin/catalog", label: "Danh mục", shortLabel: "Danh mục", icon: "catalog", show: hasPermission(role, "catalog:manage") },
    { href: "/admin/users", label: "Tài khoản", shortLabel: "Tài khoản", icon: "users", show: hasPermission(role, "users:manage") },
  ];
  return all.filter((item) => item.show);
}
```

---

## 4. Step-by-Step Implementation Flow

### Step 1 — Global Viewport, Safe-Area & iOS No-Zoom Foundation
1. **`src/app/layout.tsx`:** Export `viewport: Viewport`:
   ```ts
   import type { Metadata, Viewport } from "next";

   export const viewport: Viewport = {
     width: "device-width",
     initialScale: 1,
     viewportFit: "cover",
     themeColor: "#217d3d",
   };
   ```
2. **`src/app/globals.css`:** Add mobile-safe utilities without breaking `position: sticky` or `@media print`:
   ```css
   html,
   body {
     overflow-x: clip; /* NEVER use overflow-x: hidden — it breaks position: sticky! */
     -webkit-tap-highlight-color: rgba(33, 125, 61, 0.14);
   }

   button,
   a,
   input,
   select,
   textarea {
     touch-action: manipulation; /* Eliminates 300ms double-tap delay on mobile */
   }

   /* Prevent iOS Safari forced zoom when focusing form controls (screen only — never affects @media print) */
   @media screen and (max-width: 767px) {
     input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([data-compact-input="true"]),
     select:not([data-compact-input="true"]),
     textarea:not([data-compact-input="true"]) {
       font-size: 16px !important;
     }
   }

   /* Hide fixed mobile bottom chrome when virtual keyboard shrinks viewport height on Android/iOS */
   @media screen and (max-height: 480px) and (max-width: 1023px) {
     .mobile-keyboard-hide {
       display: none !important;
     }
   }

   .no-scrollbar {
     scrollbar-width: none;
     -ms-overflow-style: none;
   }
   .no-scrollbar::-webkit-scrollbar {
     display: none;
   }
   ```
3. **`src/components/ui/Modal.tsx`:** Enhance with mobile bottom-sheet ergonomics:
   - Add an optional `footer?: React.ReactNode` prop so Submit/Cancel buttons stay pinned at the bottom of the sheet even when the form body scrolls.
   - Use `max-h-[92dvh]` instead of `max-h-[90vh]` so iOS Safari's dynamic toolbar never clips the footer.
   - Add a visual drag-handle pill (`<div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-stone-300 sm:hidden" />`) and `overscroll-contain` on the scrollable body.
   - Enforce `min-h-[44px] min-w-[44px]` on the close `×` button on `< sm` and `pb-[calc(1rem+env(safe-area-inset-bottom))]` on the bottom padding.
4. **`src/components/ui/DateInputVN.tsx` & `src/components/ui/ImageLightbox.tsx`:**
   - In `DateInputVN.tsx`, replace the `h-0 w-0 pointer-events-none` hidden date input with a real `40×40px` hit target positioned directly over the Calendar icon (`absolute inset-0 opacity-0 cursor-pointer`) inside a relative `h-10 w-10` wrapper so iOS Safari opens the native date wheel on tap while desktop keeps `showPicker()`.
   - In `ImageLightbox.tsx`, track `touchStartX` / `touchEndX` (delta `> 45px` swaps prev/next photo), switch `max-h-[82vh]` to `max-h-[82dvh]`, and add `pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]`.

### Step 2 — Compact Mobile Header & Admin Bottom Navigation Bar
1. **Create `src/lib/admin-nav.ts`** with `getAdminNavItems(role)` (exact RBAC parity with `src/lib/rbac.ts`).
2. **Refactor `src/components/admin/AdminSidebar.tsx`:**
   - Replace hardcoded `navItems` with `getAdminNavItems(session.role)`.
   - Change `<aside>` class to `hidden lg:block rounded-xl border border-[#e9e2d5] bg-white p-4 print:hidden` so the desktop sidebar stays identical while freeing ~115 px on mobile.
3. **Create `src/components/admin/MobileBottomNav.tsx`:**
   - Renders `fixed inset-x-0 bottom-0 z-40 border-t border-[#e9e2d5] bg-white/95 backdrop-blur-md lg:hidden print:hidden mobile-keyboard-hide` with `pb-[env(safe-area-inset-bottom)]`.
   - Displays up to **4 primary tabs** (`primaryMobile: true`, capped at 4) + 1 **"Thêm"** button that toggles a bottom-sheet drawer (`role="dialog"`, `aria-modal="true"`).
   - Inside the **"Thêm"** bottom-sheet drawer:
     - Displays current user `fullName`, `email`, and `ROLE_LABELS_VI[session.role]` pill.
     - Lists all remaining RBAC-permitted admin links (e.g., `Kho Bao bì`, `Duyệt yêu cầu xóa`, `Danh mục`, `Tài khoản`) as `min-h-[48px]` touch rows.
     - Includes quick links to `/container-packing`, `/pallet-packing`, `/tracking`, and a red `"Đăng xuất"` button.
4. **Update `src/app/admin/layout.tsx`:**
   - Add `<MobileBottomNav session={session} />` alongside `<AdminSidebar session={session} />`.
   - Add `pb-24 lg:pb-0 print:pb-0` to the admin content wrapper so content is never hidden behind the fixed bottom bar.
5. **Tighten `src/components/SiteHeader.tsx`:**
   - Reduce mobile padding on Row 1 (`py-2 sm:py-3`) and Row 2 (`py-1.5 sm:py-2`), apply `no-scrollbar` to the tool pill strip, and ensure the hamburger button has `min-h-[44px] min-w-[44px]`.

### Step 3 — Reusable `StickyActionBar` & Warehouse One-Thumb Tab 4 UX
1. **Create `src/components/ui/StickyActionBar.tsx`:**
   ```tsx
   "use client";

   import React from "react";

   interface StickyActionBarProps {
     children: React.ReactNode;
     /** Set true inside /admin/* so bar sits above MobileBottomNav (64px) */
     aboveBottomNav?: boolean;
   }

   export function StickyActionBar({
     children,
     aboveBottomNav = true,
   }: StickyActionBarProps) {
     return (
       <div
         className={`mobile-keyboard-hide fixed inset-x-0 z-30 border-t border-[#e9e2d5] bg-white/95 px-3 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden print:hidden ${
           aboveBottomNav
             ? "bottom-[calc(4rem+env(safe-area-inset-bottom))]"
             : "bottom-0 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
         }`}
       >
         <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
           {children}
         </div>
       </div>
     );
   }
   ```
2. **Refactor `src/components/admin/ShipmentWorkspace.tsx`:**
   - **Tab Bar:** Keep horizontal scrollable tab pills with `no-scrollbar` and `min-h-[44px]` touch height; auto-scroll the active tab into center view (`scrollIntoView({ inline: "center", block: "nearest" })`) on mount/change.
   - **Tab 4 `"Sản lượng thực đóng"` Mobile Card View (`md:hidden`):**
     - Render each actual-loading SKU line as a clean card with:
       - Top row: Product/Variant name + inline `44×44px` Camera button (`capture="environment"`) + photo count badge.
       - Middle row: 2-column grid of `"Số lượng"` (`inputMode="numeric"`) and `"Kg / đơn vị"` (`inputMode="decimal"`) with live calculated `Net Weight (kg)` pill.
       - Bottom strip: Horizontal thumbnail preview of attached cargo photos (tap to lightbox, `×` to remove) + delete row button (`min-h-[44px]`).
     - Keep existing `<table>` wrapped in `hidden md:block` for desktop precision.
   - **Sticky Mobile Save Bar:** Mount `<StickyActionBar>` on Tab 2 (`"Lưu giá vốn"`), Tab 3 (`"Lưu chi phí & OF"`), and Tab 4 (`"Lưu đóng hàng thực tế"`) with a compact live total summary on the left (e.g., `Tổng: 21.800 kg` or `FOB: 502.088.848 đ`) and the primary green Save button (`min-h-[44px]`) on the right. Add `pb-20 lg:pb-0` to tab panels so the sticky bar never obscures the last card.
3. **Refactor `src/components/admin/Tab4LoadingLog.tsx`:**
   - Upgrade each `Hàng #N` card on `< sm` with `min-h-[44px]` stepper buttons (`-`, `+`, `+10`, `+50`), `inputMode="numeric"` on qty, and full-width `"Nhân bản Hàng trước"` button.
   - Wrap `<ActualRowLoading3D />` inside `<TouchSafe3DWrapper title="Mô hình 3D đóng hàng thực tế" />`.

### Step 4 — Mobile Card Views for Admin Data Tables
Convert all remaining desktop-only admin tables to the **Dual-View Pattern** (`md:hidden` mobile cards + `hidden md:block` desktop table) without changing any API calls or state logic:

1. **`src/components/admin/CommercialWorkspace.tsx` (Export `QT/SC/PI/CI` & Domestic `TN`):**
   - Mobile card header: Document Number (`font-mono font-bold`), Doc Type badge (`QT` / `SC` / `PI` / `CI` / `TN`), Status pill.
   - Card body: Customer name, Incoterm (`FOB`/`CIF`/etc.) + Total USD/VNĐ highlighted in `#217d3d`, Created/Issue date (`dd/mm/yyyy`).
   - Card footer: 2-row action grid of `min-h-[40px]` buttons (`In / PDF`, `Xuất .docx`, `Chuyển → PI/CI`, `Sửa` / `Xóa`).
   - Add `inputMode="decimal"` to unit price, quantity, deposit %, and actual received inputs inside the create/edit modal.
2. **`src/components/admin/CustomersTab.tsx`:**
   - Mobile card: Company Name + Type badge (`Xuất khẩu` / `Nội địa`), Country / Tax ID, Contact person, and action row with `<a href="tel:...">` 1-tap call, `<a href="mailto:...">`, `Sửa`, and `Xóa`.
3. **`src/components/admin/DocumentsVaultClient.tsx`:**
   - Mobile card: File icon + Title (`line-clamp-2`), Category badge, Customer / Supplier / Contract No. chips, file size & upload date, plus full-width 2-button bar (`Xem trước` & `Tải xuống`).
4. **`src/components/admin/PackagingInventoryManager.tsx`:**
   - Audit stock cards & ledger rows on `375px`: ensure `"Nhập kho (+)"` / `"Điều chỉnh"` buttons are `min-h-[44px]`, and ledger table switches to compact mobile rows on `< md`.
5. **`src/components/admin/CatalogManager.tsx` & `src/components/admin/UsersManager.tsx`:**
   - Add `md:hidden` mobile cards for Shipping Lines, Suppliers (1-tap `tel:`, Google Maps, Zalo copy), Products/Variants, Loading Locations, and Users (role pill + Reset Password / Edit).
6. **`src/components/admin/CommercialPrintModal.tsx`:**
   - Wrap the `210mm` A4 sheet preview in a horizontal-scroll container on `< md` (`overflow-x-auto`) while keeping the modal header & `In / Lưu PDF` button full-width and pinned (`min-h-[44px]`).

### Step 5 — Touch-Safe 3D Viewers & Public Tool Mobile Polish
1. **Create `src/components/ui/TouchSafe3DWrapper.tsx`:**
   ```tsx
   "use client";

   import React, { useState } from "react";
   import { Lock, Move3d } from "lucide-react";

   interface TouchSafe3DWrapperProps {
     children: React.ReactNode;
     heightClassName?: string;
     unlockLabel?: string;
     lockLabel?: string;
   }

   export function TouchSafe3DWrapper({
     children,
     heightClassName = "h-[260px] sm:h-[360px] lg:h-[440px]",
     unlockLabel = "Chạm để xoay 3D",
     lockLabel = "Khóa xoay (để cuộn trang)",
   }: TouchSafe3DWrapperProps) {
     const [unlocked, setUnlocked] = useState(false);

     return (
       <div className={`relative w-full overflow-hidden rounded-xl ${heightClassName}`}>
         {children}

         {/* Mobile/tablet touch guard: locked by default so vertical page scroll works smoothly */}
         {!unlocked && (
           <div
             className="absolute inset-0 z-10 flex items-end justify-center bg-gradient-to-t from-black/25 via-transparent to-transparent pb-3 lg:hidden"
             style={{ touchAction: "pan-y" }}
           >
             <button
               type="button"
               onClick={() => setUnlocked(true)}
               className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0d1b2a]/85 px-4 py-2 text-xs font-bold text-white shadow-md backdrop-blur-xs active:scale-95"
             >
               <Move3d className="h-4 w-4 text-emerald-300" />
               {unlockLabel}
             </button>
           </div>
         )}

         {unlocked && (
           <button
             type="button"
             onClick={() => setUnlocked(false)}
             className="absolute right-2.5 top-2.5 z-20 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#0d1b2a]/85 px-3 py-1.5 text-xs font-bold text-white shadow-md backdrop-blur-xs lg:hidden"
           >
             <Lock className="h-3.5 w-3.5 text-amber-300" />
             {lockLabel}
           </button>
         )}
       </div>
     );
   }
   ```
2. **`src/components/ContainerCalculator.tsx`:**
   - Wrap the 3D container viewer in `<TouchSafe3DWrapper />`.
   - Replace `min-w-[680px]` tables (Summary, Sales Quote, and Per-Container Breakdown) with `md:hidden` compact stacked cards showing: SKU color dot + name, Placed vs. Unplaced count, Total Weight (kg), Volume (CBM), and Fill %.
   - Add `inputMode="decimal"` on `L / W / H / Weight` and `inputMode="numeric"` on `Qty`.
3. **`src/components/PalletCalculator.tsx`:**
   - Wrap the 3D pallet/container viewer in `<TouchSafe3DWrapper />`.
   - Ensure the Plastic (`D4-1137R`) & Wooden (`90×110×15`) preset buttons stack cleanly on `360px` (`grid-cols-1 xs:grid-cols-2 sm:grid-cols-2`) with zero text truncation.
   - Add `inputMode="decimal"` / `inputMode="numeric"` on all numeric inputs.
4. **`src/components/TrackingPortal.tsx`:**
   - Stack carrier dropdown, tracking number input (`autoCapitalize="characters"`), and submit button cleanly on `< sm` (`min-h-[44px]`).
   - Add `break-words` / `break-all` on long B/L or container identifiers and vertical spacing on timeline milestones.

---

## 5. Mobile UX Pitfalls, Accessibility & Security Rules

1. **Zero `@media print` Regression (CRITICAL):**
   - Every fixed mobile element (`MobileBottomNav`, `MobileDrawer`, `StickyActionBar`, `TouchSafe3DWrapper` overlay buttons) **MUST** include `print:hidden`.
   - Never apply `pb-24` in print mode (`pb-24 lg:pb-0 print:pb-0`).
   - Before completing Phase 12, verify `/admin/shipments/[id]/print-boss`, `/print-loading`, `/print-loading-en`, and `CommercialPrintModal` still paginate cleanly onto A4 with zero floating bars.
2. **RBAC Parity on Mobile Navigation:**
   - `MobileBottomNav` and `MobileDrawer` MUST read strictly from `getAdminNavItems(session.role)` (backed by `hasPermission`).
   - `STAFF` must NEVER see `"Hợp đồng & Hóa đơn"`, `"Kho Bao bì"`, `"Danh mục"`, or `"Tài khoản"` links—neither in the bottom bar nor in the `"Thêm"` drawer.
   - Server-side API RBAC remains the authoritative enforcement layer.
3. **Never Use `overflow-x: hidden` on `html`/`body`:**
   - `overflow-x: hidden` converts `body` into a scroll container and silently breaks `position: sticky` headers and tab bars in Chrome/Safari. Always use `overflow-x: clip`.
4. **iOS Safari `100dvh` & Keyboard Overlap:**
   - Always use `dvh` (`max-h-[92dvh]`) instead of `vh` for modals and drawers so Safari's collapsible address bar and virtual keyboard do not clip the primary Submit CTA.
5. **Preserve Desktop Productivity:**
   - All mobile cards use `md:hidden`; all high-density desktop tables remain `hidden md:block` untouched so office accountants and dispatchers keep full tabular scanning speed on laptops/monitors.
6. **3D Engine & Auto-Snapshot Purity:**
   - `TouchSafe3DWrapper` is a pure UI wrapper around the canvas container and NEVER modifies `src/engine/` or the WebGL `preserveDrawingBuffer` auto-snapshot pipeline used by Boss PDF reports.

---

## 6. Local & Production Mobile Verification Checklist

### 6.1 Automated Build & Type Gates
Run in `w:\vietargo-system`:
```powershell
pnpm typecheck
pnpm test
pnpm build
```
- Expected: `0` TypeScript errors, `60/60` (or more) Vitest tests passing, clean production build.

### 6.2 Multi-Viewport Device Emulation Matrix (Chrome DevTools)
Test every route at **`360×800` (Android)**, **`375×812` (iPhone SE/Mini)**, and **`390×844` (iPhone 14)**, running in DevTools Console on each route:
```js
document.documentElement.scrollWidth <= window.innerWidth
```
Must return `true` (`0px` horizontal overflow) on every route below:

| Route | Key Mobile Checks | Pass Criteria |
| --- | --- | --- |
| `/container-packing` | Compact header, `TouchSafe3DWrapper` allows vertical scroll past 3D canvas, `"Chạm để xoay 3D"` unlocks orbit, Summary/Breakdown cards legible at `375px`, numeric keypad `inputMode`. | `scrollWidth <= innerWidth`, 0 clipped buttons |
| `/pallet-packing` | VietArgo Plastic/Wood preset cards clean at `360px`, 3D touch lock works, upsell banner wraps cleanly. | `scrollWidth <= innerWidth` |
| `/tracking` | Stacked search form, `44px` tap targets, inline carrier timeline readable without horizontal scroll. | `scrollWidth <= innerWidth` |
| `/admin` (as `ADMIN` & `STAFF`) | `AdminSidebar` hidden on `< lg`, `MobileBottomNav` pinned with safe-area padding, `"Thêm"` drawer shows exact RBAC links & Logout. | `STAFF` sees zero cost/admin links; `0px` overflow |
| `/admin/shipments/[id]` (Tab 4) | `"Sản lượng thực đóng"` renders mobile cards with `44×44px` Camera button, `Tab4LoadingLog` steppers work 1-handed, `StickyActionBar` stays above `MobileBottomNav` and submits cleanly. | Smooth 1-thumb workflow; photos upload & preview |
| `/admin/commercial` | Export & Domestic lists render mobile cards with `In/PDF`, `.docx`, `→ PI/CI`, `Sửa`; modal opens as bottom sheet (`92dvh`) with visible sticky footer. | Zero table overflow; modal submit never clipped |
| `/admin/catalog` (`CustomersTab`) | Customer cards show `tel:` tap-to-call and quick edit; QuickCreate modal fits inside `92dvh`. | `scrollWidth <= innerWidth` |
| `/admin/documents` | Vault cards show category, metadata, and full-width `Xem trước` + `Tải về` buttons. | `scrollWidth <= innerWidth` |
| `/admin/shipments/[id]/print-boss` & `/print-loading` | Open Print Preview (`Ctrl+P`, A4 Portrait): confirm `MobileBottomNav` and `StickyActionBar` do NOT appear on any printed page. | Clean A4 pagination, zero mobile UI artifacts |
