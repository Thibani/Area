#!/bin/sh
# Restores a dump made by the `backup` container into the running stack:
#   scripts/restore.sh backups/area-20261221-120000.dump
# The database is replaced by the content of the dump: data written since that
# dump is lost. A broken dump is refused and changes nothing. Run it from the repository root.
set -eu

if [ $# -ne 1 ] || [ ! -f "$1" ]; then
  echo "usage: $0 <dump file>   (one of: $(ls backups/*.dump 2>/dev/null | tr '\n' ' '))" >&2
  exit 1
fi

# Same credentials as docker-compose.yml: .env when present, else the defaults
if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi
user="${POSTGRES_USER:-area}"
db="${POSTGRES_DB:-area}"

# The server would keep writing while tables are dropped: stop it during the
# restore, and start it again only if it was running
server_was_running="$(docker compose ps -q --status running server)"
[ -z "$server_was_running" ] || docker compose stop server
docker compose up -d --wait db
echo "restore: loading $1 into $db"
# The dump is read in full first: a broken file stops here, before the
# database is touched. Then one transaction empties the schema (tables created
# after the dump would otherwise stay) and loads it. If that fails, nothing changes.
status=0
docker compose exec -T db sh -c '
  pg_restore --clean --if-exists --no-owner -f /tmp/restore.sql || { rm -f /tmp/restore.sql; exit 1; }
  { echo "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"; cat /tmp/restore.sql; } |
    psql -q -v ON_ERROR_STOP=1 --single-transaction -U "$1" -d "$2"
  code=$?; rm -f /tmp/restore.sql; exit $code' sh "$user" "$db" <"$1" || status=$?
[ -z "$server_was_running" ] || docker compose start server
if [ "$status" -ne 0 ]; then
  echo "restore: FAILED, the database was not changed" >&2
  exit "$status"
fi
echo "restore: done"
