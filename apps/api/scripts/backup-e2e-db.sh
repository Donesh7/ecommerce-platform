#!/bin/sh
set -eu

: "${E2E_DATABASE_URL:?Set E2E_DATABASE_URL to local ecommerce_e2e_test before using this script}"
: "${BACKUP_FILE:?Set BACKUP_FILE to the output .sql file path}"

node - "$E2E_DATABASE_URL" <<'NODE'
const database = new URL(process.argv[2]);
if (database.protocol !== 'mysql:' || !['localhost', '127.0.0.1', '::1'].includes(database.hostname) || database.pathname !== '/ecommerce_e2e_test') {
  console.error('Refusing backup: E2E_DATABASE_URL must point to local ecommerce_e2e_test.');
  process.exit(1);
}
NODE

if [ -e "$BACKUP_FILE" ] || [ -L "$BACKUP_FILE" ]; then
  echo "Refusing backup: output file already exists: $BACKUP_FILE" >&2
  exit 1
fi

umask 077
mkdir -p "$(dirname "$BACKUP_FILE")"
temporary_file=$(mktemp "${BACKUP_FILE}.tmp.XXXXXX")
cleanup() {
  rm -f "$temporary_file"
}
trap cleanup EXIT HUP INT TERM

docker compose -f ../../infrastructure/docker/docker-compose.yml exec -T mysql sh -c \
  'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers ecommerce_e2e_test' \
  > "$temporary_file"

if [ ! -s "$temporary_file" ]; then
  echo 'Refusing backup: mysqldump produced an empty file.' >&2
  exit 1
fi

# A hard link publishes the completed dump atomically and fails if another
# process created the destination after the initial existence check.
if ! ln "$temporary_file" "$BACKUP_FILE"; then
  echo "Refusing backup: output file already exists or cannot be published: $BACKUP_FILE" >&2
  exit 1
fi
rm -f "$temporary_file"
trap - EXIT HUP INT TERM
printf 'Backed up ecommerce_e2e_test to %s\n' "$BACKUP_FILE"
