#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[VietArgo] Running Prisma migrations..."
  node ./node_modules/prisma/build/index.js migrate deploy || echo "[VietArgo] Warning: migrate deploy failed or no migrations found yet."
fi

echo "[VietArgo] Starting Next.js standalone server on port ${PORT:-3000}..."
exec node server.js
