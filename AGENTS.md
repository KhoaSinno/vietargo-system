<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## VietArgo System — Architecture & Engineering Standards

### 1. System Overview & Brand Identity
- **Product:** **VietArgo Export & 3D Packing System** (`app.vietargo.com` subdomain of `https://vietargo.com/`).
- **Architecture:** Single unified **All-in-One Next.js (App Router) Full-Stack** repository (`FE + API Route Handlers + Web Worker 3D Packing Engine + Prisma 6 + PostgreSQL + S3/R2 Object Storage`). Do not split into separate backend microservices unless explicitly approved.
- **Brand Tokens (synced with `vietargo.com`):**
  - Primary Green: `#217d3d`
  - Charcoal Dark Ink: `#1a1a1a` / `#0d1b2a`
  - Warm Editorial Surface: `#fffbf6`
  - Action Orange (CTA): `#f26b1d`
  - Official Logo: VietArgo lotus emblem (`VIET ARGO — IMPORT · EXPORT · LOGISTICS`).
- **Multi-Commodity Design:** Schema and UI must be commodity-agnostic (`ProductCategory` + `ProductVariant` + packaging/temperature metadata) to serve **Charcoal Export** today and expand to **Fresh Fruit Export** (reefer containers) without database rewrites.

### 2. Phase Documentation Structure (`docs/phase_imp/*.md`)
- **1 Phase = 1 Major Module:** Consolidate tightly coupled packages, runtimes, or operational concerns into one cohesive major-module phase document (`phase_1_*.md`, `phase_2_*.md`, `phase_3_*.md`, `phase_4_*.md`).
- **Fresher-Ready Implementation Depth:** Every phase document MUST include:
  1. **Module Goal & Architecture Diagram** (Mermaid flowchart/sequence diagram + rationale).
  2. **Exact Directory & File Map** (every file to create/edit and its single responsibility).
  3. **Data Models, TypeScript Interfaces & Validation Contracts** (exact Prisma 6 models, Zod schemas, function signatures, invariants).
  4. **Step-by-Step Implementation Flow** (numbered build sequence with concrete code patterns).
  5. **Security Rules & Common Pitfalls** (RBAC enforcement, FX snapshot immutability, no secrets in code, presigned upload validation).
  6. **Local & Production Verification Checklist** (exact commands, expected HTTP/JSON responses, acceptance criteria).
- **Language Rule:** Write all phase documentation (`docs/phase_imp/*.md`) and rule files (`AGENTS.md`) in **English** (use Vietnamese only for exact quoted UI labels or domain terms in backticks/quotes).

### 3. Core Engineering Guardrails
- **Git Commit & Push Discipline:** NEVER auto-commit or auto-push work-in-progress code while a module, phase, or bug fix is incomplete or unverified. Only commit and push once the entire module/fix passes `tsc --noEmit`, `vitest run`, and `next build`.
- **Database Pinning:** Keep **Prisma pinned to v6 (`6.19.3`)**; do not upgrade to Prisma 7/8 without an explicit migration plan.
- **Security & Auth:** Never hardcode `JWT_SECRET`, `AUTH_SECRET`, or plaintext passwords in `NODE_ENV=production`. Enforce **3-tier RBAC** (`SUPER_ADMIN`, `ADMIN`, `STAFF`) on every server action and API route handler — never rely on client-side UI hiding alone.
- **Media Storage:** Store only relative `storageKey` paths in PostgreSQL (e.g., `shipments/<shipmentId>/cont-<no>/photo-1.jpg`) and resolve public/signed CDN URLs dynamically via `MEDIA_CDN_BASE_URL`.
- **Financial & FX Integrity:** Never overwrite historical exchange rates (`USD/VND`) on finalized shipments. Always persist dual FX snapshots: `estimatedFxRate` (Stage 1: Planning) and `actualFxRate` (Stage 2: Export 1–2 months later). Store monetary values as `Decimal` (or integer VND / USD cents) — never floating-point `Float` in Prisma.
- **3D Packing Engine Purity:** Keep `src/engine/` 100% pure TypeScript (zero DOM/React/Prisma imports) so it runs inside Web Workers in the browser AND in Vitest unit tests.
