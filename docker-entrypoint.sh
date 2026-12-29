#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[VietArgo] Running Prisma migrations..."
  prisma migrate deploy || echo "[VietArgo] Warning: migrate deploy skipped (no migrations yet)."
fi

echo "[VietArgo] Starting Next.js standalone server on port ${PORT:-3000}..."
exec node server.js
