# Phase 8 — Business Integrity Fixes, Full CRUD Completeness & Boss Report CIF Parity

> **Module Goal:** Resolve all Priority-1 (P1) business-logic gaps identified during the end-to-end production audit: safe `containerCount` reconciliation (grow & shrink), collision-free shipment code generation, full **FOB / CFR / CIF** parity on the Boss A4 PDF & Excel reports, Shipment Search / Stage Filter / Delete, full Catalog Edit/Delete CRUD, and consistent `SUPER_ADMIN` hiding across Dashboard & Catalog APIs.  
> **Status:** Done (Verified with `tsc --noEmit`, Vitest, and `next build`).

---

## 1. Module Goal & Architecture Flow

### Problems Solved in Phase 8
1. **Orphan `ShipmentContainer` Rows on Count Decrease:**
   - Currently, `PATCH /api/admin/shipments/[id]` creates missing `ShipmentContainer` rows when `containerCount` increases (`1 -> 2`), but leaves orphan rows in PostgreSQL when `containerCount` decreases (`2 -> 1`). As a result, Tab 4 and the Boss Report still render 2 containers while the header states `1 × 40HC`.
   - **Fix:** Reconcile containers transactionally. Before shrinking `containerCount`, inspect containers with `seqNo > newCount`: if any has uploaded `photos` or `actualQty > 0`, return `409 Conflict` asking the user to clear/confirm; otherwise delete the empty trailing containers cleanly.
2. **Shipment Code Collision (`VA-YYYY-XXX`):**
   - Currently, `POST /api/admin/shipments` computes `count + 1`. Once any shipment is deleted, `count + 1` collides with an existing code and throws `500 Internal Server Error` (`P2002`).
   - **Fix:** Query the highest existing numeric suffix for the current year (`VA-2026-XXX`), increment by 1, and explicitly catch Prisma `P2002` to return `409 Conflict` (`"Mã lô đã tồn tại"`).
3. **Missing `GIÁ CIF` Card on Boss A4 PDF Report:**
   - When a shipment is sold on `CIF` terms with `Insurance` charges (e.g., `VA-2026-DEMO-03`), `calculateShipmentCosting()` computes profit against `cifTotalVnd`, but `print-boss/page.tsx` only displays 4 boxes (`Giá xưởng + Bao bì`, `Nội địa`, `GIÁ FOB`, `GIÁ CFR`) — hiding `GIÁ CIF` from the printed executive summary.
   - **Fix:** Display all 3 commercial tiers (`GIÁ FOB`, `GIÁ CFR`, `GIÁ CIF`) cleanly with `USD/MT`, highlight the active contract tier (`sellingIncoterm`), and label `"Lãi gộp ước tính (${sellingIncoterm})"` explicitly.
4. **Shipments List Search, Stage Filter & Admin-Only Delete:**
   - Users need instant search (`code`, `buyerName`, `bookingNumber`, `billOfLading`), stage filter tabs (`Tất cả`, `GĐ 1 · Dự toán`, `Đang đóng`, `Đã xuất`, `Đang vận chuyển`, `Đã giao`), and an Admin/Super Admin **Delete Shipment** action (with confirmation modal + `SecurityAuditLog`) to remove test/demo or cancelled shipments.
5. **Catalog Full CRUD (`PATCH` / `DELETE`) + `SUPER_ADMIN` Consistency:**
   - `CatalogManager.tsx` currently only supports creating (`POST`) Suppliers, Shipping Lines, Loading Locations, and Product Variants. Add inline Edit modals (`PATCH`) and safe Delete (`DELETE`) with foreign-key protection (block deleting a supplier/shipping line/location referenced by existing shipments with a clear Vietnamese `409` message).
   - Filter out `role: "SUPER_ADMIN"` in `GET /api/admin/catalog` (`staffUsers`) and `AdminDashboardPage` (`prisma.user.count({ where: { role: { not: "SUPER_ADMIN" } } })`), and clean up stale copy (`"Hồ sơ CONT (Phase 3)"` -> `"Hồ sơ CONT"`, `"Cấp tài khoản Super Admin..."` -> `"Cấp tài khoản Admin và Nhân viên vận hành"`).

```mermaid
flowchart TD
    A["PATCH /api/admin/shipments/:id"] --> B{"containerCount changed?"}
    B -->|"Increased"| C["Create missing seqNo rows"]
    B -->|"Decreased"| D{"Trailing conts have<br/>photos or actualQty > 0?"}
    D -->|"Yes"| E["409 Conflict<br/>Refuse silent data loss"]
    D -->|"No"| F["Delete empty trailing conts<br/>in $transaction"]

    G["DELETE /api/admin/shipments/:id"] --> H["requireRole(SUPER_ADMIN, ADMIN)"]
    H --> I["Prisma delete (cascade) +<br/>SecurityAuditLog"]

    J["PATCH / DELETE /api/admin/catalog"] --> K["requireRole(SUPER_ADMIN, ADMIN)"]
    K --> L{"Referenced by<br/>existing Shipment?"}
    L -->|"Yes (DELETE)"| M["409 Conflict<br/>Explain active references"]
    L -->|"No"| N["Commit + revalidatePath"]
```

---

## 2. Exact Directory & File Map

| File | Action | Single Responsibility |
| --- | :---: | --- |
| `src/lib/shipment-code.ts` | Create | Pure helper `generateNextShipmentCode(existingCodes: string[], year: number): string` (finds max numeric suffix for `VA-${year}-NNN`, returns `+1` zero-padded). |
| `src/lib/shipment-code.test.ts` | Create | Unit tests verifying gap-safe sequence generation after deletions and year rollover. |
| `src/app/api/admin/shipments/route.ts` | Edit | Use `generateNextShipmentCode()` instead of `count() + 1`, and map Prisma `P2002` to `409 Conflict`. |
| `src/app/api/admin/shipments/[id]/route.ts` | Edit | Add transactional `containerCount` shrink reconciliation with data-loss guard, AND add `DELETE` handler (`SUPER_ADMIN` / `ADMIN` only + `SecurityAuditLog` + `revalidatePath`). |
| `src/components/admin/ShipmentsTableClient.tsx` | Create | Client wrapper for `/admin/shipments` providing instant search (`code`, `buyerName`, `bookingNumber`), stage filter pills, responsive mobile cards + desktop table, and Admin-only Delete confirmation modal. |
| `src/app/admin/shipments/page.tsx` | Edit | Fetch shipments + session role on server and pass to `ShipmentsTableClient`. |
| `src/app/admin/shipments/[id]/print-boss/page.tsx` | Edit | Add `GIÁ CIF` card (with `USD/MT`), highlight the active `sellingIncoterm` tier, and display `Lãi gộp ước tính (${sellingIncoterm})`. |
| `src/lib/report-builder.ts` | Edit | Include `cifUsdPerMt` in `BossReportDTO.financialSummary`. |
| `src/app/api/admin/catalog/route.ts` | Edit | Add `PATCH` (update) and `DELETE` (FK-safe delete) handlers for `supplier`, `shippingLine`, `location`, `productVariant`; exclude `SUPER_ADMIN` from `staffUsers` in `GET`. |
| `src/components/admin/CatalogManager.tsx` | Edit | Add Edit (Pencil modal) and Delete (Trash confirm) buttons on Suppliers, Shipping Lines, Loading Locations, and Product Variants with realtime validation. |
| `src/app/admin/page.tsx` | Edit | Exclude `SUPER_ADMIN` from `user.count()` and clean up stale `"Phase 3"` / `"Super Admin"` copy. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 Shipment Code Generator Contract (`src/lib/shipment-code.ts`)
```ts
export function generateNextShipmentCode(
  existingCodes: string[],
  year = new Date().getFullYear(),
): string {
  const prefix = `VA-${year}-`;
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (!code.startsWith(prefix)) continue;
    const suffix = code.slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      const n = parseInt(suffix, 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}
```

### 3.2 Catalog `PATCH` & `DELETE` Zod Schemas (`src/app/api/admin/catalog/route.ts`)
```ts
const updateCatalogSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("supplier"),
    id: z.string().min(1),
    name: z.string().trim().min(2).max(160),
    phone: z.string().trim().max(40).nullable().optional(),
    address: z.string().trim().max(240).nullable().optional(),
  }),
  z.object({
    entity: z.literal("shippingLine"),
    id: z.string().min(1),
    name: z.string().trim().min(2).max(120),
    scacCode: z.string().trim().max(16).nullable().optional(),
    trackingUrl: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({
    entity: z.literal("location"),
    id: z.string().min(1),
    name: z.string().trim().min(2).max(160),
    province: z.string().trim().max(80).nullable().optional(),
    address: z.string().trim().max(240).nullable().optional(),
  }),
  z.object({
    entity: z.literal("productVariant"),
    id: z.string().min(1),
    variantName: z.string().trim().min(1).max(120),
    packagingType: z.string().trim().min(2).max(40),
    lengthMm: z.number().int().min(50).max(5000),
    widthMm: z.number().int().min(50).max(5000),
    heightMm: z.number().int().min(50).max(5000),
    netWeightKg: z.number().positive(),
    grossWeightKg: z.number().positive(),
    isDeformable: z.boolean().default(false),
    bulgePct: z.number().min(0).max(30).default(0),
  }),
]);

const deleteCatalogSchema = z.object({
  entity: z.enum(["supplier", "shippingLine", "location", "productVariant"]),
  id: z.string().min(1),
});
```

### 3.3 Invariants
1. **No Silent Container Data Loss:** Shrinking `containerCount` MUST fail with `409` if any container with `seqNo > containerCount` already has `photos.length > 0` or `loadItems.some(li => li.actualQty > 0)`.
2. **RBAC on Destructive Operations:** Only `SUPER_ADMIN` and `ADMIN` may `DELETE` a shipment or `PATCH`/`DELETE` catalog entries (`STAFF` receives `403 Forbidden`).
3. **Referential Integrity:** Deleting a `Supplier`, `ShippingLine`, or `LoadingLocation` currently referenced by a `Shipment` or `ShipmentCostItem` MUST return `409 Conflict` with a clear Vietnamese explanation instead of crashing with a raw Prisma foreign-key error.
4. **No `SUPER_ADMIN` Exposure:** `SUPER_ADMIN` accounts MUST be excluded from Dashboard user counts, `GET /api/admin/users`, and `GET /api/admin/catalog` (`staffUsers`).

---

## 4. Step-by-Step Implementation Flow

1. **Step 1 — Collision-Free Shipment Codes & Safe Container Count Reconciliation:**
   - Create `src/lib/shipment-code.ts` and `src/lib/shipment-code.test.ts`.
   - Update `POST /api/admin/shipments` to query `prisma.shipment.findMany({ where: { code: { startsWith: \`VA-${year}-\` } }, select: { code: true } })`, call `generateNextShipmentCode()`, and handle `P2002` with `409`.
   - Update `PATCH /api/admin/shipments/[id]` to wrap header update + container add/remove inside `prisma.$transaction(...)`, enforcing the non-empty container shrink guard.
2. **Step 2 — Shipment Delete API + Searchable/Filterable Shipments List:**
   - Add `DELETE` handler to `src/app/api/admin/shipments/[id]/route.ts` with `requireRole(["SUPER_ADMIN", "ADMIN"])`, `logSecurityEvent({ action: "SHIPMENT_DELETED", ... })`, and `revalidatePath`.
   - Create `src/components/admin/ShipmentsTableClient.tsx` with search input, stage filter pills, mobile cards, desktop table, and a `<Modal>` delete confirmation dialog.
   - Wire `src/app/admin/shipments/page.tsx` to pass serialized shipments and `canDelete` (`hasPermission(session.role, "costing:write")`).
3. **Step 3 — Boss Report CIF Parity:**
   - Add `cifUsdPerMt` to `BossReportDTO.financialSummary` in `src/lib/report-builder.ts`.
   - Update `src/app/admin/shipments/[id]/print-boss/page.tsx` to render a clean 5-item or 2-row summary (`Giá xưởng + Bao bì`, `Chi phí nội địa`, `GIÁ FOB`, `GIÁ CFR`, `GIÁ CIF`) with the active `sellingIncoterm` highlighted in brand green `#217d3d`, and display `Lãi gộp ước tính (${f.sellingIncoterm})`.
4. **Step 4 — Catalog `PATCH` / `DELETE` & Dashboard Cleanup:**
   - Implement `PATCH` and `DELETE` in `src/app/api/admin/catalog/route.ts` with reference checks before delete (`shipmentCostItem.count`, `shipment.count`), and add `where: { isActive: true, role: { not: "SUPER_ADMIN" } }` to `staffUsers`.
   - Add Edit modal & Delete confirmation button to all 4 tabs in `src/components/admin/CatalogManager.tsx`.
   - Update `src/app/admin/page.tsx` to filter `SUPER_ADMIN` out of `user.count()` and clean up stale labels.

---

## 5. Security Rules & Common Pitfalls

- **Audit Every Deletion:** Always record `SHIPMENT_DELETED` (with `shipment.code` and `buyerName` in `metadata`) in `SecurityAuditLog` before/after deleting a shipment.
- **No R2 Orphan Surprises:** Deleting a shipment cascades `ContainerPhoto` rows in PostgreSQL; optionally log the deleted `storageKey` list in `metadata` or schedule R2 cleanup so no broken URLs remain in the UI.
- **Preserve Existing Tests:** Do not break `src/lib/report-builder.test.ts` or `src/lib/security.test.ts`; add new tests for `generateNextShipmentCode` and `cifUsdPerMt`.

---

## 6. Local & Production Verification Checklist

1. **Automated Gate:**
   - `.\node_modules\.bin\tsc --noEmit` → exit `0`.
   - `.\node_modules\.bin\vitest run` → all existing + new `shipment-code.test.ts` pass.
   - `.\node_modules\.bin\next build` → exit `0`.
2. **Manual Verification:**
   - Create `VA-2026-005`, delete `VA-2026-004`, create next shipment → verify code is `VA-2026-006` (no `500` collision).
   - Change `containerCount` from `2` → `1` on an empty Cont #2 → verify Cont #2 disappears from Tab 4 & Boss Report; try shrinking when Cont #2 has photos → verify `409` warning blocks silent data loss.
   - Open `VA-2026-DEMO-03` → **Báo cáo Sếp** → verify `GIÁ CIF` card + `Lãi gộp ước tính (CIF)` appear cleanly on Page 1 A4.
   - Filter `/admin/shipments` by stage & search by customer/booking; delete a test shipment as Admin (and verify `STAFF` does not see the Delete button and receives `403` on API).
   - Edit & Delete a test Supplier / Location / Variant in `/admin/catalog`, and verify deleting a Supplier used in a shipment returns a friendly `409` message.
