#!/bin/sh
set -eu

: "${E2E_DATABASE_URL:?Set E2E_DATABASE_URL to the local ecommerce_e2e_test MySQL database}"

node - "$E2E_DATABASE_URL" <<'NODE'
const database = new URL(process.argv[2]);
if (database.protocol !== 'mysql:' || !['localhost', '127.0.0.1', '::1'].includes(database.hostname) || database.pathname !== '/ecommerce_e2e_test') {
  console.error('E2E_DATABASE_URL must point to the dedicated local ecommerce_e2e_test database.');
  process.exit(1);
}
NODE

export DATABASE_URL="$E2E_DATABASE_URL"
export NODE_ENV=test
export START_API_SERVER=true
export PORT="${PORT:-3001}"
export API_URL="${API_URL:-http://127.0.0.1:${PORT}}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://127.0.0.1:5174}"
export MOCK_PAYMENT_ENABLED=true

# Workspace packages are imported through their built dist entry points at runtime.
pnpm --filter=@ecommerce/api... build

docker compose -f ../../infrastructure/docker/docker-compose.yml exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "CREATE DATABASE IF NOT EXISTS ecommerce_e2e_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON ecommerce_e2e_test.* TO ecommerce@\"%\"; FLUSH PRIVILEGES;"'
pnpm exec prisma db push --schema prisma/schema.prisma --force-reset --accept-data-loss
pnpm exec tsx prisma/seed-catalog.ts
pnpm exec tsx prisma/seed-e2e-admin.ts
exec pnpm exec tsx src/index.ts
