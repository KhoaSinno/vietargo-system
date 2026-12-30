# Phase 6: Performance Optimization, On-Demand 3D Rendering & Zero-F5 Reactivity

> **Module Scope:** Eliminate UI lag, click/typing delay (INP), WebGL idle GPU drain, and stale-data bugs requiring manual `F5` refreshes across both the Public 3D Tools (`/xep-container`, `/xep-pallet`) and the Admin CMS (`/admin/*`).  
> **Depends On:** Phase 0–5 (All core features deployed on `app.vietargo.com`).  
> **Target Metrics:** Interaction to Next Paint (INP) `< 100 ms`, Idle GPU/CPU `< 2%` on 3D pages, First Load JS on `/xep-container` `< 160 kB` (down from `259 kB`), and **0 manual `F5` refreshes** needed after any CRUD mutation.

---

## 1. Module Goal & Root Cause Architecture

### 1.1 Diagnosed Bottlenecks (Audited in Codebase)
1. **Continuous 60 FPS WebGL Loop & Keystroke Re-Mount (`Container3DViewer.tsx` & `Pallet3DViewer.tsx`):**
   - `requestAnimationFrame(animate)` runs infinitely even when the camera is stationary and playback is paused, saturating mobile/laptop GPU & main-thread paint queues and causing noticeable click/typing lag.
   - `Pallet3DViewer.tsx` includes `input` in its `useEffect([viewMode, input, result])` dependency array, causing **every single keystroke** in `/xep-pallet` to destroy and recreate the entire Three.js WebGL context!
   - `BufferGeometry` and `Material` instances (including per-pallet geometries inside loops) are not explicitly disposed on container switches or unmounts.
2. **Eager Three.js Bundle, Synchronous Initial Solve & Missing Worker Error Fallback:**
   - `Container3DViewer` and `Pallet3DViewer` are statically imported (pushing `/xep-container` First Load JS to `259 kB`), and the initial `solveContainerPlan` / `solvePalletPlan` runs synchronously on the main thread during mount.
   - Neither `ContainerCalculator.tsx` nor `PalletCalculator.tsx` attaches a `worker.onerror` handler: if the Web Worker fails to load or throws in a browser, `isCalculating` stays permanently stuck (`"Đang tính..."`) and results never update until `F5`.
3. **Monolithic Re-Renders (`ContainerCalculator.tsx` ~1,700 LOC & `ShipmentWorkspace.tsx` ~1,709 LOC):** Every keystroke inside a single SKU or costing input triggers a full re-render of all tables, breakdown cards, and child viewers because sub-components are not memoized and heavy transitions are not wrapped in `startTransition`.
4. **Stale Cache Requiring Manual `F5`:**
   - Dynamic Admin Server Components (`/admin/page.tsx`, `/admin/shipments/page.tsx`) lack `export const dynamic = "force-dynamic"`.
   - Client mutations (`NewShipmentPage`, `ShipmentWorkspace`, `CatalogManager`, `UsersManager`) neither pass `{ cache: "no-store" }` on `fetch` nor call `router.refresh()`, and mutation API routes do not call `revalidatePath(...)`.
   - `CatalogManager` and `UsersManager` trigger full `setLoading(true)` table flashes after every single click instead of updating local state optimistically from the mutation response.
5. **Missing Route Skeletons & DB Indexes:** Navigating between `/admin`, `/admin/shipments`, and `/admin/shipments/[id]` freezes visually until server queries finish because `loading.tsx` skeletons are absent, and high-frequency Prisma queries lack composite `@@index` definitions.

### 1.2 Architecture Flowchart (Before vs. After Phase 6)

```mermaid
flowchart TD
    subgraph ClientUI["Client UI Layer (Zero-Lag Interaction)"]
        A["User Input / Click"] --> B{"Type of Action?"}
        B -- "Typing / Filter" --> C["Memoized Row + startTransition<br/>(< 16ms main-thread frame)"]
        B -- "3D Camera / Playback" --> D["On-Demand WebGL Scheduler<br/>requestRender() only on change<br/>(0% CPU/GPU when idle)"]
        B -- "Admin CRUD Mutation" --> E["Optimistic State Patch<br/>+ apiFetch(cache: no-store)"]
    end

    subgraph ServerLayer["Next.js 15 App Router + PostgreSQL 16"]
        E --> F["API Route Handler<br/>(RBAC + Prisma Indexed Query)"]
        F --> G["revalidatePath('/admin/...')<br/>+ Cache-Control: no-store"]
        G --> H["Return Updated Entity JSON"]
    end

    H --> I["Patch Local State In-Place<br/>+ router.refresh() in background<br/>(Zero F5 Required)"]
```

### 1.3 Zero-F5 Mutation Sequence

```mermaid
sequenceDiagram
    participant U as User (Mobile/Desktop)
    participant C as Client Component
    participant API as Next.js API Route
    participant DB as PostgreSQL (Indexed)
    participant RC as Next.js Router Cache

    U->>C: Click Save / Toggle / Create
    C->>C: Optimistic UI update (instant feedback)
    C->>API: apiFetch(POST/PATCH, cache: "no-store")
    API->>DB: Prisma write + return updated record
    DB-->>API: Updated row (< 10ms)
    API->>API: revalidatePath("/admin") + revalidatePath("/admin/shipments")
    API-->>C: 200 OK (JSON + Cache-Control: no-store)
    C->>C: Reconcile exact server state (no table flash)
    C->>RC: router.refresh() (syncs Server Components silently)
    Note over U,RC: Navigating back to /admin/shipments shows fresh data immediately — zero F5!
```

---

## 2. Exact Directory & File Map

| Action | File Path | Single Responsibility |
| :---: | --- | --- |
| **Create** | `src/lib/api-client.ts` | Centralized `apiFetch<T>()` wrapper enforcing `cache: "no-store"`, JSON parsing, timeout/abort support, and typed error handling. |
| **Create** | `src/lib/http-cache.ts` | Server helper `noStoreJson(data, status)` attaching `Cache-Control: no-store, no-cache, must-revalidate` to all authenticated `/api/admin/*` responses. |
| **Create** | `src/app/admin/loading.tsx` | Instant skeleton UI while `/admin` Server Component queries PostgreSQL. |
| **Create** | `src/app/admin/shipments/loading.tsx` | Instant table skeleton UI while `/admin/shipments` loads. |
| **Create** | `src/components/viewer3d/ViewerSkeleton.tsx` | Lightweight placeholder shown while Three.js chunk lazy-loads via `next/dynamic`. |
| **Edit** | `src/components/viewer3d/Container3DViewer.tsx` | Replace infinite 60fps `requestAnimationFrame` with **On-Demand Rendering**, wrap in `React.memo`, and explicitly dispose all Three.js geometries, materials, and textures on unmount/update. |
| **Edit** | `src/components/viewer3d/Pallet3DViewer.tsx` | Same On-Demand WebGL Rendering, `React.memo`, and full GPU resource disposal. |
| **Edit** | `src/components/ContainerCalculator.tsx` | Lazy-load `Container3DViewer` via `next/dynamic({ ssr: false })`, move initial solve into Web Worker, add dirty-state `"Cần tính lại"` indicator + optional debounced auto-recalc, and extract memoized sub-components. |
| **Edit** | `src/components/PalletCalculator.tsx` | Lazy-load `Pallet3DViewer` via `next/dynamic({ ssr: false })` and move initial solve off main thread. |
| **Edit** | `src/app/admin/page.tsx` | Add `export const dynamic = "force-dynamic"` so Dashboard KPI counts are never stale after creating shipments/users/catalog items. |
| **Edit** | `src/app/admin/shipments/page.tsx` | Add `export const dynamic = "force-dynamic"` so the CONT list always reflects newly created/updated shipments without `F5`. |
| **Edit** | `src/app/admin/shipments/new/page.tsx` | Use `apiFetch`, call `router.refresh()` alongside `router.push(...)` after creating a CONT. |
| **Edit** | `src/components/admin/ShipmentWorkspace.tsx` | Use `apiFetch`, update state in-place from `PATCH` response (eliminate full-page reload flash), call `router.refresh()`, and isolate tab renders. |
| **Edit** | `src/components/admin/CatalogManager.tsx` | Use `apiFetch`, append/update rows in-place from `POST` response (no `setLoading(true)` flash), and call `router.refresh()`. |
| **Edit** | `src/components/admin/UsersManager.tsx` | Use `apiFetch`, implement **optimistic toggle** for `isActive` & `role` with automatic rollback on error, and call `router.refresh()`. |
| **Edit** | `src/app/api/admin/**` (`shipments`, `catalog`, `users`, `schedules`) | Return `noStoreJson(...)` on `GET` and call `revalidatePath(...)` on every `POST`/`PATCH`/`DELETE`. |
| **Edit** | `prisma/schema.prisma` | Add composite `@@index` definitions on hot query columns (Prisma `6.19.3` — zero breaking schema changes). |

---

## 3. Data Models, TypeScript Interfaces & Performance Contracts

### 3.1 Prisma 6 Composite Indexes (`prisma/schema.prisma`)
Keep Prisma pinned to `6.19.3`. Note that `ShipmentContainer` already has `@@unique([shipmentId, seqNo])` and `ContainerPhoto` already has `@@unique([containerId, slotIndex])` (which PostgreSQL indexes automatically). Add only the missing indexes to accelerate Admin list, detail, and public tracking queries:

```prisma
model Shipment {
  // ... existing fields ...
  @@index([stage, createdAt(sort: Desc)])
  @@index([bookingNumber])
  @@index([billOfLading])
}

model ShipmentContainer {
  // ... existing fields ...
  @@unique([shipmentId, seqNo])
  @@index([containerNumber])
}

model VesselSchedule {
  // ... existing fields ...
  @@index([polPort, podPort, etd])
}
```

### 3.2 Client Fetch & Server No-Store Contracts

```ts
// src/lib/api-client.ts
export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export async function apiFetch<T>(
  url: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init?.timeoutMs ?? 15_000);
  try {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: (json as { error?: string } | null)?.error ?? `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: json as T, error: null };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort ? "Yêu cầu quá thời gian chờ" : "Lỗi kết nối máy chủ",
    };
  } finally {
    clearTimeout(timeout);
  }
}
```

```ts
// src/lib/http-cache.ts
import { NextResponse } from "next/server";

export function noStoreJson<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}
```

### 3.3 On-Demand WebGL Scheduler Contract (`Container3DViewer` & `Pallet3DViewer`)

```ts
export interface WebGLRenderScheduler {
  /** Schedule exactly one render frame (coalesces multiple calls in the same tick). */
  requestRender: () => void;
  /** Cancel any pending frame during unmount. */
  dispose: () => void;
}
```

### 3.4 Performance Budgets (SLAs)

| Metric | Current Baseline | Phase 6 Target |
| --- | --- | --- |
| Idle CPU / GPU on `/xep-container` | ~15–35% continuous (60fps loop) | **< 2%** (0 frames rendered when idle) |
| Interaction to Next Paint (INP) on click/type | ~180–400 ms on mobile | **< 100 ms** |
| `/xep-container` First Load JS | `259 kB` | **< 160 kB** (Three.js lazy-loaded) |
| Admin mutation -> UI reflects change | Requires `F5` on list/dashboard | **Instant (< 50 ms optimistic / 0 `F5`)** |
| WebGL GPU memory after 10 cont switches | Grows monotonically | **Flat (all geometries/materials disposed)** |

---

## 4. Step-by-Step Implementation Flow

### Step 1: On-Demand WebGL Rendering & GPU Disposal (`Container3DViewer.tsx` & `Pallet3DViewer.tsx`)
1. Replace the infinite `animate()` loop with a coalesced `requestRender()` function:
   ```ts
   let renderRequested = false;
   let animId = 0;

   const renderFrame = () => {
     renderRequested = false;
     controls.update();
     renderer.render(scene, camera);
     updateBadgePos(backLabelRef.current, backAnchor);
     updateBadgePos(doorLabelRef.current, doorAnchor);
     updateBadgePos(gapLabelRef.current, gapAnchor);
   };

   const requestRender = () => {
     if (!renderRequested) {
       renderRequested = true;
       animId = requestAnimationFrame(renderFrame);
     }
   };

   // Trigger renders ONLY when something actually changes:
   controls.addEventListener("change", requestRender);
   requestRender(); // Initial frame
   ```
2. Expose `requestRenderRef.current = requestRender` so `visibleCount` playback ticks, `applyCameraPreset`, and `ResizeObserver` call `requestRenderRef.current?.()`.
3. In the `useEffect` cleanup, traverse `scene` and dispose **every** `Mesh`/`LineSegments` geometry and material (`scene.traverse(...)`) + `wallTex`, `floorTex`, `cartonTex`, `bagTex`, `controls.dispose()`, `renderer.dispose()`.
4. Wrap `Container3DViewer` and `Pallet3DViewer` with `React.memo(...)` so parent input keystrokes never re-render the 3D canvas unless the computed result actually changes. In `Pallet3DViewer.tsx`, pass a snapshot of the solved `input` (or derive pallet material/thickness from `result` / `solvedInput`) instead of raw live-editing `input` so typing never destroys and recreates the WebGL renderer!

### Step 2: Code-Split Three.js, Non-Blocking Worker Init & `worker.onerror` Fallback
1. Create `src/components/viewer3d/ViewerSkeleton.tsx` (matching exact `h-[270px] sm:h-[380px] md:h-[420px]` dimensions to prevent Cumulative Layout Shift / CLS).
2. In `ContainerCalculator.tsx` and `PalletCalculator.tsx`, replace static imports with:
   ```ts
   const Container3DViewer = dynamic(
     () => import("@/components/viewer3d/Container3DViewer").then((m) => m.Container3DViewer),
     { ssr: false, loading: () => <ViewerSkeleton /> }
   );
   ```
3. Attach `worker.onerror` in both calculators: if the Worker errors or fails to load, immediately terminate/null `workerRef.current`, clear `isCalculating`, and run the pure solver synchronously as a safe fallback so the UI can NEVER hang.
4. Run the initial calculation inside the Web Worker (falling back to `setTimeout(0)` only if Workers are unavailable), so the page paints immediately without blocking hydration.
5. Track an `isDirty` boolean whenever inputs change after the last calculation, and show a subtle highlight badge on `"Tính xếp hàng"` (e.g., `"Tính lại"` with pulse dot) so users immediately know when inputs changed without being confused why the 3D view hasn't updated yet.

### Step 3: Memoize High-Frequency Input Rows & Isolate Re-Renders
1. Extract `SkuMobileCard` and `SkuDesktopRow` in `ContainerCalculator.tsx` wrapped in `React.memo` with stable `useCallback` handlers (`updateSku`, `handleRemoveSku`).
2. Wrap tab switches (`setResultTab`) and container switches (`setActiveContainerIdx`) in `React.startTransition(...)` so button press visual feedback happens on the very next frame (`< 16ms`) even when switching to a heavy 2D SVG or 3D view.

### Step 4: Eliminate Stale Data ("Zero-F5") Across Admin CMS
1. Add `export const dynamic = "force-dynamic";` at the top of:
   - `src/app/admin/page.tsx`
   - `src/app/admin/shipments/page.tsx`
   - `src/app/admin/shipments/[id]/page.tsx`
2. Add `src/lib/http-cache.ts` (`noStoreJson`) and apply it to all `GET` handlers under `src/app/api/admin/**`.
3. In every `POST`, `PATCH`, and `DELETE` handler under `src/app/api/admin/**`, call `revalidatePath(...)`:
   - Shipments routes -> `revalidatePath("/admin")` and `revalidatePath("/admin/shipments")`
   - Catalog routes -> `revalidatePath("/admin")` and `revalidatePath("/admin/catalog")`
   - Users routes -> `revalidatePath("/admin")` and `revalidatePath("/admin/users")`
4. Add `src/lib/api-client.ts` (`apiFetch`) and update:
   - `UsersManager.tsx`: Optimistically update `users` state on `isActive` / `role` toggle (roll back + show error toast if server returns non-2xx); append newly created user directly from `POST` response without triggering `setLoading(true)`; call `router.refresh()`.
   - `CatalogManager.tsx`: Update `suppliers` / `shippingLines` / `locations` / `categories` in-place from mutation response without flashing the whole page; call `router.refresh()`.
   - `ShipmentWorkspace.tsx`: Use `apiFetch` (`cache: "no-store"`), update local state from `PATCH` response (avoiding redundant full `loadShipment()` round-trips where possible), and call `router.refresh()`.
   - `NewShipmentPage`: Call `router.refresh()` right before/after `router.push(...)`.

### Step 5: Route Loading Skeletons & Prisma Indexes
1. Add `src/app/admin/loading.tsx` and `src/app/admin/shipments/loading.tsx` with clean Tailwind `animate-pulse` skeletons matching the VietArgo `#fffbf6` surface.
2. Add the composite `@@index` declarations to `prisma/schema.prisma` and apply via `prisma db push --skip-generate` (in Docker entrypoint on deploy, and locally during verification).

---

## 5. Security Rules & Common Pitfalls

- **Never Cache Authenticated Responses:** All `/api/admin/*` endpoints carry internal factory costs, margins, and user data. Always send `Cache-Control: no-store, no-cache, must-revalidate` so Cloudflare/Traefik/browser caches can NEVER serve one admin's response to another session or serve stale RBAC data.
- **RBAC Must Still Run on Every Dynamic Request:** Adding `force-dynamic` and `revalidatePath` must never bypass `getServerSession()` or `hasPermission()` checks.
- **Optimistic UI Rollback Is Mandatory:** When `UsersManager` or `ShipmentWorkspace` updates UI optimistically, ALWAYS snapshot the previous state and revert it if the API returns `401`, `403`, or `500` (e.g., if a user tries to modify a protected `SUPER_ADMIN` account).
- **OrbitControls Damping + On-Demand Rendering Pitfall:** If `controls.enableDamping = true`, a single `controls.update()` only steps partway toward the target. With On-Demand Rendering, either:
  - Set `controls.enableDamping = false` (snappier, zero trailing frames — recommended for mobile & low-power laptops), OR
  - Keep `enableDamping = true` and only schedule one additional frame inside `renderFrame()` while `camera.position.distanceToSquared(prevPos) > 1e-7`.
- **Three.js Disposal Pitfall:** Do NOT dispose shared textures before removing meshes; dispose in strict order: `cancelAnimationFrame` -> `controls.dispose()` -> `scene.traverse` geometries/materials -> `textures.dispose()` -> `renderer.dispose()`.

---

## 6. Local & Production Verification Checklist

### 6.1 Automated Quality Gates
```powershell
.\node_modules\.bin\tsc --noEmit
.\node_modules\.bin\vitest run
.\node_modules\.bin\next build
```
- **Expected:** `0` TypeScript errors, `18/18`+ Vitest tests passing, `next build` exits `0` with `/xep-container` First Load JS noticeably reduced (`< 160 kB` vs previous `259 kB`).

### 6.2 Performance & Memory Audit (Chrome DevTools)
1. Open `/xep-container` -> DevTools **Performance** tab -> record 5 seconds while idle:
   - **Pass Criteria:** `0` WebGL `requestAnimationFrame` callbacks while idle; CPU usage `< 2%`.
2. Rapidly type into `Số lượng` and click `Cont 1` / `Cont 2` on Mobile emulation (4× CPU slowdown):
   - **Pass Criteria:** No long tasks `> 100 ms`; smooth typing and instant tab switch.
3. Switch between `Cont 1` and `Cont 2` 15 times -> check DevTools **Memory** (Heap Snapshot) & `renderer.info.memory.geometries`:
   - **Pass Criteria:** Geometry/texture counts return to baseline on unmount (no leak).

### 6.3 Zero-F5 Reactivity Verification Matrix
1. Create a new CONT at `/admin/shipments/new` -> navigate back to `/admin/shipments` and `/admin`:
   - **Pass Criteria:** New CONT appears immediately and Dashboard count increments by `+1` **without pressing `F5`**.
2. Edit CONT stage/costs in `/admin/shipments/[id]` -> click `"Lưu"` -> navigate back to `/admin/shipments`:
   - **Pass Criteria:** Updated stage badge appears immediately **without pressing `F5`**.
3. Toggle a user's active status or role in `/admin/users`:
   - **Pass Criteria:** UI updates instantaneously without full-table loading flash; reloading the page confirms DB persistence.
4. Add a supplier or shipping line in `/admin/catalog`:
   - **Pass Criteria:** New row appears immediately in-place without flashing the table; opening `/admin/shipments/new` immediately lists the new item.
