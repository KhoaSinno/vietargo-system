#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  if [ -d "./prisma/migrations" ]; then
    echo "[VietArgo] Running Prisma migrations..."
    prisma migrate deploy
  else
    echo "[VietArgo] Syncing Prisma schema to database..."
    prisma db push --skip-generate || echo "[VietArgo] Warning: db push skipped."
  fi
fi

echo "[VietArgo] Starting Next.js standalone server on port ${PORT:-3000}..."
exec node server.js
