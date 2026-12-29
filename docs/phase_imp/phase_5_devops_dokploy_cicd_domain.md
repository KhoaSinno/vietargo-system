# Phase 5 — Production Deployment, Dokploy Auto-Deploy, CI/CD & Domain/SSL Runbook

> **Module Scope:** Docker Standalone Build (`Dockerfile` + `docker-entrypoint.sh`), Healthcheck (`/api/health`), GitHub Actions CI/CD (`.github/workflows/ci-deploy.yml`), Dokploy PostgreSQL + Application Setup, Subdomain DNS (`app.vietargo.com`) & Traefik Let's Encrypt SSL.  
> **Audience:** DevOps, Full-Stack Engineers & Onboarding Developers.  
> **Target Platform:** Self-hosted **Dokploy** (Docker + Traefik) + GitHub + Cloudflare R2 + `vietargo.com` DNS.

---

## 1. Deployment Architecture

```mermaid
flowchart LR
    Dev["Developer<br/>git push main"] --> GH["GitHub Actions CI<br/>typecheck · vitest · next build"]
    GH -->|"Pass -> POST Webhook"| Dokploy["Dokploy Server<br/>(vietargo-system / production)"]
    Dokploy -->|"Builds Dockerfile"| App["Next.js Standalone Container<br/>Port 3000 + /api/health"]
    App -->|"Internal Docker Network"| PG["Dokploy PostgreSQL 16<br/>(vietargo-db)"]
    App -->|"Presigned PUT / CDN"| R2["Cloudflare R2<br/>(6 Container Photos)"]
    Traefik["Dokploy Traefik<br/>Auto Let's Encrypt HTTPS"] --> App
    DNS["DNS: app.vietargo.com<br/>A Record -> VPS IP"] --> Traefik
```

---

## 2. Exact Files Created for Production Ops

| File | Responsibility |
| --- | --- |
| `next.config.ts` | Enables `output: "standalone"` for minimal production Docker images (~150 MB). |
| `Dockerfile` | Multi-stage Node 22 Alpine build: installs deps, runs `prisma generate`, builds Next.js, runs as non-root `nextjs` user with `/api/health` healthcheck. |
| `docker-entrypoint.sh` | Runs `prisma migrate deploy` automatically on container boot before launching `node server.js`. |
| `.dockerignore` | Excludes `node_modules`, `.next`, `.env`, `docs`, and `.git` from Docker build context. |
| `src/app/api/health/route.ts` | Healthcheck endpoint returning HTTP `200` (`{ status: "ok", db: "connected" }`) or `503` if DB is unreachable. |
| `.github/workflows/ci-deploy.yml` | Runs `prisma generate`, `tsc --noEmit`, `vitest run`, `next build` on every push/PR; triggers `DOKPLOY_WEBHOOK_URL` on `main` only after all checks pass. |

---

## 3. Step-by-Step Dokploy Setup Guide

### Step 1: Create PostgreSQL 16 Database Service in Dokploy
1. Open Dokploy -> Project **`vietargo-system`** -> Environment **`production`**.
2. Click **`+ Create Service`** -> **`Database`** -> **`PostgreSQL`**.
3. Configure:
   - **Name:** `vietargo-db`
   - **Database Name:** `vietargo`
   - **Database User:** `vietargo_admin`
   - **Database Password:** *(strong random password)*
   - **Docker Image:** `postgres:16-alpine`
4. Click **Deploy** and wait until status is **Running**.
5. Copy the **Internal Connection URL** from the database panel (e.g., `postgresql://vietargo_admin:<PASSWORD>@vietargo-db:5432/vietargo?schema=public`).

### Step 2: Create Next.js Application Service in Dokploy
1. In the same **`vietargo-system / production`** environment, click **`+ Create Service`** -> **`Application`**.
2. **Name:** `vietargo-web`.
3. Under **Provider (Git)**:
   - Connect your GitHub repository (`vietargo-system`) and select branch **`main`**.
   - **Build Type:** **`Dockerfile`** (Build Path: `/`, Dockerfile Path: `./Dockerfile`).
   - **Container Port:** `3000`.
4. **Important (CI-Gated Auto Deploy):**
   - If you want GitHub Actions to run tests *before* deploying, turn **OFF** Dokploy's direct GitHub auto-deploy toggle, copy the **Webhook URL** from Dokploy's **Deployments** tab, and paste it into GitHub Repo -> **Settings -> Secrets and variables -> Actions -> New repository secret** named **`DOKPLOY_WEBHOOK_URL`**.
   - *(Alternatively, for instant push-to-deploy without waiting for GitHub Actions, simply enable Dokploy's built-in **Auto Deploy** toggle).*

### Step 3: Configure Production Environment Variables
In Dokploy -> `vietargo-web` -> **Environment**, paste and fill in:

```env
NODE_ENV=production
DATABASE_URL=postgresql://vietargo_admin:<PASSWORD>@<INTERNAL_DB_HOST>:5432/vietargo?schema=public
AUTH_SECRET=<GENERATE_WITH_OPENSSL_RAND_BASE64_32>

# Cloudflare R2 / S3 (optional until Phase 3 photo uploads)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=vietargo-media
R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
MEDIA_CDN_BASE_URL=https://media.vietargo.com

# First-time seed credentials (remove or rotate after first login)
SEED_SUPER_ADMIN_EMAIL=admin@vietargo.com
SEED_SUPER_ADMIN_PASSWORD=<STRONG_INITIAL_PASSWORD>
```

### Step 4: Configure Subdomain DNS & Automatic HTTPS (SSL)
1. In your DNS provider managing **`vietargo.com`** (Cloudflare / Mat Bao / Tenten / Namecheap):
   - Add an **`A` record**:
     - **Host / Name:** `app` *(creates `app.vietargo.com`)*
     - **Value / Points to:** `<YOUR_DOKPLOY_VPS_PUBLIC_IP>`
     - **Proxy (if Cloudflare):** Start with **DNS Only (Gray Cloud)** until Let's Encrypt certificate issues cleanly, then optionally switch to Proxied (Full Strict).
2. In Dokploy -> `vietargo-web` -> **Domains** -> **Add Domain**:
   - **Host:** `app.vietargo.com`
   - **Path:** `/`
   - **Container Port:** `3000`
   - **HTTPS:** **Enabled**
   - **Certificate:** **Let's Encrypt**
3. Click **Save** and **Deploy** `vietargo-web`.

### Step 5: First-Time Database Migration & Seed
1. Migrations run automatically on boot via `docker-entrypoint.sh` (`prisma migrate deploy`) once migration files exist in `prisma/migrations/`.
2. For the very first boot (before `prisma/migrations` is committed), open **Terminal** inside the running `vietargo-web` container in Dokploy and run:
   ```sh
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
3. Verify health & login:
   - `https://app.vietargo.com/api/health` -> returns `{"status":"ok","db":"connected"}`
   - `https://app.vietargo.com/xep-container` -> 3D Container Tool live
   - `https://app.vietargo.com/xep-pallet` -> 3D Pallet Tool live
   - `https://app.vietargo.com/login` -> sign in with `SEED_SUPER_ADMIN_EMAIL` and immediately change password / create `ADMIN` and `STAFF` accounts.

---

## 4. Production Operations & Backup Checklist

- [ ] **Automated DB Backups:** In Dokploy -> `vietargo-db` -> **Backups**, configure a daily scheduled `pg_dump` backup to Cloudflare R2 / S3 (`S3 Destinations` in Dokploy sidebar) with 30-day retention.
- [ ] **Zero-Downtime Healthcheck:** Verify Dokploy container status shows **Healthy** via `/api/health`.
- [ ] **Secrets Hygiene:** Never commit `.env` to Git; rotate `AUTH_SECRET` and `SEED_SUPER_ADMIN_PASSWORD` after initial onboarding.
