#!/bin/sh
set -eu

: "${E2E_DATABASE_URL:?Set E2E_DATABASE_URL to local ecommerce_e2e_test before using this script}"
: "${BACKUP_FILE:?Set BACKUP_FILE to an existing .sql backup file}"

if [ ! -f "$BACKUP_FILE" ] || [ ! -s "$BACKUP_FILE" ]; then
  echo "Refusing restore: BACKUP_FILE must be a non-empty SQL file." >&2
  exit 1
fi

node - "$E2E_DATABASE_URL" <<'NODE'
const database = new URL(process.argv[2]);
if (database.protocol !== 'mysql:' || !['localhost', '127.0.0.1', '::1'].includes(database.hostname) || database.pathname !== '/ecommerce_e2e_test') {
  console.error('Refusing restore: E2E_DATABASE_URL must point to local ecommerce_e2e_test.');
  process.exit(1);
}
NODE

echo "This will replace all data in local ecommerce_e2e_test."
docker compose -f ../../infrastructure/docker/docker-compose.yml exec -T mysql sh -c \
  'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ecommerce_e2e_test' \
  < "$BACKUP_FILE"
printf 'Restored local ecommerce_e2e_test from %s\n' "$BACKUP_FILE"
