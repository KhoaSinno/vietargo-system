# Phase 8.1 — 3D-to-CONT Bridge, Tab 4 Polish, Password Reset UI & Live Tracking Runbook

> **Module Goal:** Close the remaining Priority-2 (P2) workflow and UX loops so VietArgo's public 3D tools, Admin CONT workspace, User Management, and Live Carrier Tracking operate as one seamless end-to-end platform.  
> **Status:** Done (Verified with `tsc --noEmit`, Vitest, and `next build`).

---

## 1. Module Goal & Architecture Flow

### Capabilities Delivered in Phase 8.1
1. **Direct Bridge: `/xep-container` (3D Packing) → `"Lưu vào Hồ sơ CONT"`:**
   - Authenticated users (`STAFF`, `ADMIN`, `SUPER_ADMIN`) using `/xep-container` see a compact `"Lưu vào Hồ sơ CONT"` bar in the result header.
   - Clicking it opens a clean `<Modal>` letting the user pick an existing Stage 1/2 shipment (or jump directly to `Khởi tạo CONT mới` pre-populated with the 3D container count & type), then calls `PUT /api/admin/shipments/[id]/packing` to save the 3D plan JSON (`packingPlanJson`) AND optionally sync the packed SKU quantities into each container's `plannedQty` (`ContainerLoadItem`).
   - Public (unauthenticated) visitors on `app.vietargo.com/xep-container` never see internal shipment lists (zero data leak).
2. **Tab 4 (`Đóng hàng thực tế`) Input Polish & Auto-Sync from Factory Costs:**
   - Replace remaining raw `<input type="number">` fields (`Dự kiến (3D)`, `Thực đóng`, `Net kg/kiện`) in `ShipmentWorkspace.tsx` Tab 4 with `CleanNumberInput` so leading zeros (`02180`) never occur.
   - Add a 1-click **`"Lấy sản phẩm từ Giá xưởng"`** helper button in Tab 4 so staff/admin don't have to re-type product names already entered in Tab 2 (`Giá vốn tiền hàng`).
3. **Admin Reset-Password Modal (`UsersManager.tsx`):**
   - Backend `PATCH /api/admin/users/[id]` already supports `password` reset with instant session revocation (`tokenVersion: { increment: 1 }` + `invalidateUserSessionCache`).
   - Add a **`"Đổi mật khẩu"`** button on each user row/card in `UsersManager.tsx` opening a `<Modal>` with the same realtime 3-rule password checklist (`>= 10` chars, letter, digit).
4. **Live Carrier Tracking Production Runbook (`/tracking`):**
   - Document and verify configuring `JSONCARGO_API_KEY` (19+ carriers) or `MAERSK_CONSUMER_KEY` (Maersk DCSA v2) in Dokploy Environment Variables, plus show a subtle admin-visible status badge or clear user guidance when a tracking number is not in VietArgo's internal DB.

```mermaid
sequenceDiagram
    actor User as Staff / Admin
    participant C3D as /xep-container (Client)
    participant Auth as GET /api/auth/me
    participant ShipAPI as GET /api/admin/shipments
    participant PackAPI as PUT /api/admin/shipments/:id/packing
    participant DB as PostgreSQL (Prisma 6)

    C3D->>Auth: Check session (silent, no redirect)
    alt Logged in (STAFF / ADMIN / SUPER_ADMIN)
        C3D-->>User: Show "Lưu vào Hồ sơ CONT" button
        User->>C3D: Click "Lưu vào Hồ sơ CONT"
        C3D->>ShipAPI: Fetch active shipments (PLANNING / LOADING)
        User->>C3D: Pick shipment + confirm sync plannedQty
        C3D->>PackAPI: Save packingPlanJson + planned ContainerLoadItems
        PackAPI->>DB: Update Shipment & ContainerLoadItem in $transaction
        PackAPI-->>C3D: 200 OK + link to /admin/shipments/:id
    else Public visitor (401)
        C3D-->>User: Hide admin save bar (pure public 3D tool)
    end
```

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `src/app/api/admin/shipments/[id]/packing/route.ts` | Edit | Accept optional `syncLoadItems: boolean` alongside `packingPlanJson` to upsert planned `ContainerLoadItem` rows per container (`plannedQty`, `unitNetWeightKg`) without overwriting existing `actualQty`. |
| `src/components/ContainerCalculator.tsx` | Edit | Silently check `/api/auth/me`; when authenticated, render `"Lưu vào Hồ sơ CONT"` button + `<Modal>` to pick a shipment and save the 3D packing plan. |
| `src/components/admin/ShipmentWorkspace.tsx` | Edit | Replace raw `<input type="number">` in Tab 4 (`plannedQty`, `actualQty`, `unitNetWeightKg`) with `CleanNumberInput`; add `"Lấy từ Giá xưởng"` quick-fill button (when `canViewCosts` and `factoryCosts.length > 0`). |
| `src/components/admin/UsersManager.tsx` | Edit | Add `"Đổi mật khẩu"` button + Reset Password `<Modal>` with realtime 3-rule password validation calling `PATCH /api/admin/users/[id]`. |
| `src/lib/carrier-tracking.ts` | Review | Keep `JSONCARGO_API_KEY` & `MAERSK_CONSUMER_KEY` adapters hardened with 8s timeout and normalized timeline events. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Save 3D Packing Plan Payload (`PUT /api/admin/shipments/[id]/packing`)
```ts
const savePackingPlanSchema = z.object({
  packingPlanJson: z.object({
    savedAt: z.string(),
    cargoMode: z.enum(["charcoal", "standard"]),
    shipmentMode: z.enum(["fcl", "lcl"]),
    containerSummary: z.string(),
    totalPlacedBoxes: z.number().int().nonnegative(),
    totalWeightKg: z.number().nonnegative(),
    containers: z.array(
      z.object({
        seqNo: z.number().int().min(1),
        containerType: z.string(),
        fillPct: z.number(),
        totalBoxes: z.number().int().nonnegative(),
        totalWeightKg: z.number().nonnegative(),
        skuSummary: z.array(
          z.object({
            skuName: z.string(),
            count: z.number().int().nonnegative(),
            unitWeightKg: z.number().nonnegative(),
          })
        ),
      })
    ),
  }),
  syncPlannedItems: z.boolean().default(true),
});
```

### 3.2 Reset Password Modal Contract (`UsersManager.tsx`)
- Calls `PATCH /api/admin/users/${targetUser.id}` with `{ password }`.
- Enforces identical rules to `createUserSchema`:
  - `password.length >= 10`
  - `/[A-Za-z]/.test(password)`
  - `/[0-9]/.test(password)`
- On `200 OK`: displays toast `"Đã đặt lại mật khẩu và đăng xuất các phiên cũ của ${targetUser.fullName}"`.

### 3.3 Invariants
1. **Never Clobber Actuals:** When `syncPlannedItems: true` saves 3D planned quantities to a shipment, if a `ContainerLoadItem` already has `actualQty > 0`, preserve `actualQty` and only update `plannedQty`.
2. **Zero Public Data Leakage:** `/xep-container` MUST never call `/api/admin/shipments` unless `/api/auth/me` confirms an active authenticated session.
3. **Pure Engine Unchanged:** `src/engine/` remains 100% pure TypeScript with zero API/React/Prisma imports.

---

## 4. Step-by-Step Implementation Flow

1. **Step 1 — Upgrade `PUT /api/admin/shipments/[id]/packing`:**
   - Validate payload with `savePackingPlanSchema`.
   - Persist `packingPlanJson` on `Shipment` and, when `syncPlannedItems` is enabled, populate/update `plannedQty` on matching `ShipmentContainer` rows inside `prisma.$transaction`.
2. **Step 2 — Add `"Lưu vào Hồ sơ CONT"` Modal to `ContainerCalculator.tsx`:**
   - On mount, silently check `/api/auth/me` (ignore `401`).
   - When authenticated and `result` is ready, show `"Lưu vào Hồ sơ CONT"` button next to the result summary.
   - Modal lists active shipments (`GET /api/admin/shipments`), allows selecting one, and saves via `PUT /api/admin/shipments/[id]/packing` with a direct link to open the updated CONT.
3. **Step 3 — Upgrade Tab 4 in `ShipmentWorkspace.tsx`:**
   - Swap raw `<input type="number">` for `plannedQty`, `actualQty`, and `unitNetWeightKg` to `CleanNumberInput` (supporting decimal on `unitNetWeightKg`).
   - Add `"Lấy từ Giá xưởng"` button that maps `factoryCosts` into missing `loadItems` rows (using `productName` and `10 kg` default unit weight, editable inline).
4. **Step 4 — Add Reset Password Modal to `UsersManager.tsx`:**
   - Add `"Đổi MK"` button on both mobile card and desktop table rows.
   - Reuse `<Modal>` + the 3-rule password checklist (`>= 10` chars, letter, digit) and call `PATCH /api/admin/users/[id]`.
5. **Step 5 — Configure Live Carrier Tracking on Dokploy (Ops Step):**
   - In Dokploy → `vietargo-web` → **Environment**:
     - Add `JSONCARGO_API_KEY=<your_api_key>` (recommended — covers all 19 major Vietnam shipping lines: Maersk, CMA CGM, MSC, Hapag-Lloyd, ONE, Evergreen, COSCO, etc.)
     - And/or `MAERSK_CONSUMER_KEY=<your_maersk_dcsa_key>` (official Maersk Developer Portal).
   - Click **Redeploy** → test `283064008` on `https://app.vietargo.com/tracking` and verify the live voyage timeline renders directly inside VietArgo.

---

## 5. Security Rules & Common Pitfalls

- **SUPER_ADMIN Protection:** The Reset Password modal MUST never be able to target a `SUPER_ADMIN` account (already hidden in `GET /api/admin/users` and hard-blocked with `403` in `PATCH /api/admin/users/[id]`).
- **Session Revocation:** Resetting a user's password increments `tokenVersion` and invalidates the server-side session cache so any stolen cookie/session is terminated immediately.
- **Keep API Keys Server-Only:** `JSONCARGO_API_KEY` and `MAERSK_CONSUMER_KEY` must NEVER use `NEXT_PUBLIC_` prefix and must only be read inside `src/lib/carrier-tracking.ts` on the server.

---

## 6. Local & Production Verification Checklist

1. **Automated Gate:**
   - `.\node_modules\.bin\tsc --noEmit` → exit `0`.
   - `.\node_modules\.bin\vitest run` → all tests pass (`0` failures).
   - `.\node_modules\.bin\next build` → exit `0`.
2. **Manual Verification:**
   - Visit `/xep-container` in Incognito (logged out) → verify `"Lưu vào Hồ sơ CONT"` is hidden and no `/api/admin/*` requests fire.
   - Log in as Admin/Staff → run 3D packing → save into a Stage 1 CONT → open that CONT's Tab 4 and verify `Dự kiến (3D)` quantities are pre-filled.
   - In Tab 4, clear and type `0500` → verify `CleanNumberInput` normalizes cleanly to `500` with no leading zero.
   - In `/admin/users`, reset a Staff user's password → verify old password fails login and new password succeeds.
   - On `/tracking`, test both an internal seeded B/L (`HLCU260319874`) and an external carrier B/L (`283064008` once `JSONCARGO_API_KEY` is configured).
