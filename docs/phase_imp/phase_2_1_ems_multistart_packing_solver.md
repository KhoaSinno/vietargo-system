# Phase 2.1 — True EMS + Multi-Start 3D Container Packing Solver

> **Module Owner:** 3D Packing Engine (`src/engine/`)  
> **Depends On:** Phase 2 ([phase_2_3d_packing_charcoal_engine.md](./phase_2_3d_packing_charcoal_engine.md))  
> **Status:** Planned (Ready for Implementation)  
> **Runtime:** 100% Pure TypeScript inside Browser Web Worker (`src/engine/worker.ts`) — `$0` server CPU overhead.

---

## 1. Module Goal & Architecture Diagram

### Why Phase 2.1 Exists
Phase 2 delivered a fast single-pass greedy Wall-Building solver (`< 40 ms`) with charcoal `-20 cm` ceiling clearance, Mixed Load zoning (`Thùng` inside / `Bao` outside), and wall-to-wall mixed-orientation width combos. However, on complex multi-SKU orders (4–10 heterogeneous box/bag dimensions), a single-pass greedy heuristic can still leave 2–5% unused space because:
1. **Guillotine Space Cuts** split empty volume into non-overlapping cuboids, even when a single larger cuboid could span across an L-shaped cavity.
2. **Fixed Single Loading Order** (weight-desc → volume-desc) does not explore alternative SKU orderings or block-placement priorities.

### Target Architecture (True EMS + Time-Budgeted Multi-Start)
Upgrade `src/engine/container-solver.ts` to combine two proven 3D Container Loading Problem (3D-CLP) techniques from operations research literature:
1. **Empty Maximal Spaces (EMS)** *(Parreño et al., 2008; Gonçalves & Resende, 2012)*: Maintain the exact set of **maximal empty cuboids** after every block placement by applying the 6-plane difference operator (`differenceSpace(ems, placedBox)`) and pruning dominated/subsumed spaces.
2. **Time-Budgeted Multi-Start Block Search** *(Fanslau & Bortfeldt, 2010)*: Run `8–16` deterministic candidate strategies (varying SKU priority heuristics, wall-density vs. volume weights, and layer-vs-wall preferences) within a strict **`250 ms` time budget** per container, and select the highest-scoring legal loading plan.
3. **Full Preservation of VietArgo Domain Rules & CTU Code**:
   - Charcoal `-20 cm` ceiling deduction (`nylonDeductHMm`)
   - Two-phase Mixed Load zoning (`carton` inner zone → clean `cartonMaxX` floor boundary → `bag` outer zone; never carton on bag)
   - Full vertical support constraint (every upper block must be ≥ 85% supported from below — no floating boxes!)
   - Top corner castings (`178 × 162 × 162 mm`), door frame clearance (`doorW × doorH`), max payload weight, and max stack limits
   - Worker-friendly block cohesion (prefer clean homogeneous blocks & wall-to-wall columns over scattered single cartons).

```mermaid
flowchart TD
    IN["ContainerPlanInput<br/>(SKUs, CargoMode, CTU rules)"] --> MODE{"Execution Mode"}
    MODE -->|"Fast Mode<br/>(4-type comparison & extra-fit)"| SINGLE["Single-Pass EMS Solver<br/>(~15–30 ms)"]
    MODE -->|"Optimal Mode<br/>(Primary container plan)"| MULTI["Multi-Start Orchestrator<br/>(8–16 Strategies, <= 250 ms budget)"]

    MULTI --> S1["Strategy 1: Weight ↓ + Wall Density"]
    MULTI --> S2["Strategy 2: Volume ↓ + Wall Density"]
    MULTI --> S3["Strategy 3: Footprint ↓ + Tight Z"]
    MULTI --> S4["Strategy 4: Quantity ↓ + Compact X"]
    MULTI --> SN["Strategies 5..N: Tie-break & Rotation Variants"]

    S1 & S2 & S3 & S4 & SN --> EMS["Two-Phase True EMS Engine<br/>Phase 1: Cartons -> Zone Boundary -> Phase 2: Bags"]
    EMS --> DIFF["6-Plane EMS Difference + Pruning<br/>+ Full Support Verification"]
    DIFF --> SCORE["Plan Evaluator<br/>(1. Placed Qty, 2. Fill %, 3. CoG Balance, 4. Fewer Blocks)"]
    SCORE --> BEST["Best Legal PackedContainer[]<br/>(Zero overlaps, 100% CTU & VietArgo compliant)"]
```

---

## 2. Exact Directory & File Map

Keep all packing logic inside `src/engine/` with **zero DOM, React, or Prisma imports** so it runs identically in Web Workers and Vitest.

| File Path | Action | Single Responsibility |
| --- | --- | --- |
| `src/engine/ems.ts` | **Create** | Pure Empty Maximal Spaces (EMS) geometry primitives: `Cuboid`, `intersects`, `subtractCuboidFromEms`, `pruneDominatedEms`, `hasFullBottomSupport`, and `assertNoOverlap` (used in tests). |
| `src/engine/container-solver.ts` | **Edit** | Replace guillotine space splitting with `ems.ts`; add `MultiStartStrategy` presets, `evaluatePlanScore()`, and `timeBudgetMs` guard (`250 ms` for primary plan, fast single-pass for 4-type comparison table & extra-fit simulation). |
| `src/engine/types.ts` | **Edit** | Add optional `solverMode?: "fast" | "optimal"` and `solverMeta?: { strategiesTried: number; winningStrategy: string }` on `ContainerPlanResult` for observability. |
| `src/engine/ems.test.ts` | **Create** | Unit tests for EMS 6-plane subtraction, dominated space pruning, overlap detection, and bottom-support verification. |
| `src/engine/container-solver.test.ts` | **Edit** | Add multi-SKU benchmark tests (4–6 heterogeneous charcoal SKUs), verify zero box overlaps, verify 100% bottom support (no floating boxes), verify fill % ≥ baseline, and verify compute time `< 500 ms`. |
| `src/components/ContainerCalculator.tsx` | **Edit** *(minor)* | Optionally display the compute time & solver strategy badge (e.g., `Tối ưu EMS · 142 ms`) in the active container header. |

---

## 3. Data Models, TypeScript Interfaces & Validation Contracts

### 3.1 EMS Geometry Types (`src/engine/ems.ts`)

```ts
export interface Cuboid {
  x: number; // along container length (0 = back wall)
  y: number; // along container height (0 = floor)
  z: number; // along container width (0 = left wall)
  l: number; // span along X (mm)
  h: number; // span along Y (mm)
  w: number; // span along Z (mm)
}

export interface MultiStartStrategy {
  id: string;
  label: string;
  skuSort: "weight-desc" | "volume-desc" | "footprint-desc" | "qty-desc" | "height-desc";
  spaceSort: "x-y-z" | "x-z-y" | "y-x-z";
  widthWeight: number;   // e.g. 0.55 - 0.80
  heightWeight: number;  // e.g. 0.20 - 0.45
  preferFlatLayers: boolean;
}
```

### 3.2 Hard Mathematical Invariants (Must Never Be Violated)
1. **Bounds Invariant:** For every placed box `b`, `0 <= b.x`, `b.x + b.dx <= spec.innerL`, `0 <= b.y`, `b.y + b.dy <= usableH`, `0 <= b.z`, `b.z + b.dz <= usableW`.
2. **Non-Overlap Invariant:** For any two distinct boxes `a, b` in the same container, their 3D interiors must NOT intersect (tolerance `0.5 mm`).
3. **Gravity / Bottom-Support Invariant:** For every placed block with `y > 0`, at least **85% of its base area (`spanL × spanW`)** must rest directly on top of already-placed boxes whose `topY` is within `gapV + 2 mm` of `y`.
4. **Mixed Load Invariant (`Thùng ở trong, Bao ở ngoài`):**
   - No `carton` box may ever be placed on top of a `bag` box.
   - No floor-level `bag` box (`y === 0`) may be placed inside the inner carton zone (`x < cartonMaxX - 5`).
5. **Payload & Corner Castings Invariant:** `totalWeightKg <= spec.maxPayloadKg` (when `checkPayload = true`), and no box intersects the 4 top corner castings (when `avoidCornerCastings = true`).
6. **Inventory Conservation Invariant:** Across all containers, `packedQty + unplacedQty === requestedQty` for every SKU.

---

## 4. Step-by-Step Implementation Flow

### Step 1: Implement `src/engine/ems.ts`
1. Implement `intersects3D(a: Cuboid, b: Cuboid, eps = 0.5): boolean`.
2. Implement `subtractCuboidFromEms(emsList: Cuboid[], placed: Cuboid, minDimMm = 20): Cuboid[]`:
   - For each `s` in `emsList`:
     - If `!intersects3D(s, placed)`, keep `s` unchanged.
     - Otherwise, generate up to **6 candidate maximal sub-spaces** around `placed`:
       1. Back (`X-`): `{ x: s.x, y: s.y, z: s.z, l: placed.x - s.x, h: s.h, w: s.w }`
       2. Front (`X+`): `{ x: placed.x + placed.l, y: s.y, z: s.z, l: (s.x + s.l) - (placed.x + placed.l), h: s.h, w: s.w }`
       3. Below (`Y-`): `{ x: s.x, y: s.y, z: s.z, l: s.l, h: placed.y - s.y, w: s.w }`
       4. Above (`Y+`): `{ x: s.x, y: placed.y + placed.h, z: s.z, l: s.l, h: (s.y + s.h) - (placed.y + placed.h), w: s.w }`
       5. Left (`Z-`): `{ x: s.x, y: s.y, z: s.z, l: s.l, h: s.h, w: placed.z - s.z }`
       6. Right (`Z+`): `{ x: s.x, y: s.y, z: placed.z + placed.w, l: s.l, h: s.h, w: (s.z + s.w) - (placed.z + placed.w) }`
     - Filter out any sub-space with `l < minDimMm || h < minDimMm || w < minDimMm`.
3. Implement `pruneDominatedEms(spaces: Cuboid[], maxSpaces = 120): Cuboid[]`:
   - Drop any space `A` completely contained inside another space `B`.
   - Cap list size to `maxSpaces` (keeping largest volume + smallest `x` spaces) to guarantee `O(1)` bounded per-step cost even on complex orders.
4. Implement `computeSupportRatio(block: Cuboid, placedBlocks: PlacedBlock[], gapV: number): number`:
   - If `block.y <= 1`, return `1.0` (on container floor).
   - Compute 2D XZ overlap area between `block` and all `placedBlocks` whose top face `p.y + p.dy * p.ny + (p.ny - 1) * gapV` is within `[block.y - gapV - 2, block.y + 2]`.
   - Reject candidate placements where `supportRatio < 0.85` (or where a `carton` would rest on a `bag`).

### Step 2: Integrate EMS into `packPhaseIntoState` (`src/engine/container-solver.ts`)
1. Replace the 3-way guillotine `state.spaces.push(...)` calls with:
   ```ts
   const placedCuboid: Cuboid = {
     x: space.x,
     y: space.y,
     z: space.z,
     l: spanL + gap,
     h: spanH + gapV,
     w: spanW + gap,
   };
   state.spaces = pruneDominatedEms(
     subtractCuboidFromEms(state.spaces, placedCuboid, minSkuDimMm)
   );
   ```
2. Keep the **Mixed-Orientation Width Combo** (`nzOptions` with `sideCols`) so cartons continue to pack wall-to-wall (`94–96.5%` width).
3. Before placing any block at `space.y > 0`, verify `computeSupportRatio(...) >= 0.85` and `cargoType` stacking rules (`carton` never on `bag`).
4. Preserve the **Phase 1 → Zone Boundary → Phase 2** cleanup for Mixed Load (`cartonMaxX` floor cutoff so floor bags never enter the inner carton zone).

### Step 3: Add Time-Budgeted Multi-Start Orchestrator (`src/engine/container-solver.ts`)
1. Define `MULTI_START_STRATEGIES: MultiStartStrategy[]` (8–12 diverse strategies combining SKU sort order, space sort order, and density weights).
2. Add `packContainerOptimal(spec, remainingMap, skuById, input, budgetMs = 250)`:
   - Always run Strategy 0 (current default) first.
   - Loop through remaining strategies while `performance.now() - startMs < budgetMs`:
     - Clone `remainingMap` and run `packIntoContainerState` with the candidate strategy.
     - Score the resulting container state with `scoreContainerState(state)`:
       1. Primary: `totalPlacedBoxes` / `placedVolumeMm3` (higher is better)
       2. Secondary: `fillPct` (higher is better)
       3. Tertiary: `-cogDeviationFromCenter` (better CTU balance)
       4. Quaternary: `-blocks.length * 0.001` (prefer cleaner, fewer cohesive blocks for real warehouse workers)
   - Commit the winning state and its updated `remainingMap`.
3. **Performance Guardrail:**
   - Use `optimal` (Multi-Start) for the **primary container plan**.
   - Use `fast` (Strategy 0 single-pass EMS) for secondary computations (`singleTypeComparisons` across all 4 container types and `extraFitInLastContainer`) so total end-to-end latency stays **`< 300 ms`** even on mid-range mobile phones.

### Step 4: Unit Tests & Benchmarks
1. Write `src/engine/ems.test.ts` testing 6-plane subtraction, pruning, overlap assertion, and gravity support.
2. Extend `src/engine/container-solver.test.ts` with:
   - A 5-SKU mixed charcoal order (2 carton sizes + 3 bag sizes) verifying:
     - `assertNoOverlap(container.boxes)` passes with 0 intersections.
     - Every upper box (`y > 0`) has `>= 85%` vertical support.
     - Zero cartons on top of bags; zero floor bags inside the carton zone.
     - Total solve time `< 500 ms`.

---

## 5. Security Rules & Common Pitfalls

- **Pure Engine Purity (`AGENTS.md`):** Never import `window`, `document`, `react`, or `@prisma/client` inside `src/engine/ems.ts` or `src/engine/container-solver.ts`. Use `Date.now()` (or guarded `typeof performance !== "undefined" ? performance.now() : Date.now()`) for the time budget so it works in Node, Vitest, and Web Workers.
- **Pitfall #1 — EMS Combinatorial Explosion:** Without `pruneDominatedEms` and a `maxSpaces` cap (`120`), EMS lists can grow to thousands of tiny slivers and freeze mobile browsers. Always prune after every placement and filter out spaces smaller than `minSkuDimMm`.
- **Pitfall #2 — Floating Blocks on Overlapping EMS:** Unlike strict guillotine cuts, an EMS cuboid above a block can extend horizontally past the block's edge into mid-air! **Always** run `computeSupportRatio >= 0.85` before accepting any placement with `y > 0` (and clip `spanL` / `spanW` to supported bounds if needed).
- **Pitfall #3 — Gap Subtraction Overlap:** Subtract `spanL + gap` / `spanW + gap` from EMS (so adjacent blocks keep their required clearance), while checking container bounds against `spanL` / `spanW` (no trailing gap required against steel walls).
- **Pitfall #4 — Multi-Start Running on 4-Type Comparison:** Do NOT run 12 strategies × 4 container types × N containers — that multiplies runtime by 48×. Only run Multi-Start for the primary plan (and only when `remainingSkus >= 2` or `remainingQty` exceeds 1 simple uniform block).

---

## 6. Local & Production Verification Checklist

Run the following verification gates before committing Phase 2.1:

```powershell
# 1. TypeScript strict check
.\node_modules\.bin\tsc --noEmit

# 2. Full unit test suite (including new ems.test.ts + multi-SKU benchmark tests)
.\node_modules\.bin\vitest run

# 3. Production Next.js build
.\node_modules\.bin\next build
```

### Acceptance Criteria
- [ ] `tsc --noEmit` exits `0`.
- [ ] All Vitest suites pass (`ems.test.ts` + `container-solver.test.ts` + all existing suites), with **zero** overlapping boxes and **zero** unsupported floating boxes.
- [ ] Complex 4–6 SKU mixed charcoal order achieves **equal or higher fill %** than Phase 2 baseline with **clean wall-to-wall blocks** and **no awkward gaps**.
- [ ] End-to-end calculation latency in Web Worker stays **under `350 ms`** on desktop and mobile.
- [ ] All VietArgo charcoal rules (`-20 cm` ceiling, `Thùng` inside / `Bao` outside, CTU warnings) remain 100% intact.
