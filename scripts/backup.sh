#!/bin/sh
# Runs inside the `backup` container (see docker-compose.yml): dumps the
# database every BACKUP_INTERVAL seconds into /backups, a folder of the host,
# and keeps the last BACKUP_KEEP dumps. Connection settings come from the
# PGHOST, PGUSER, PGPASSWORD and PGDATABASE variables, read by pg_dump.
set -eu

interval="${BACKUP_INTERVAL:-86400}"
keep="${BACKUP_KEEP:-7}"

backup() {
  name="$PGDATABASE-$(date -u +%Y%m%d-%H%M%S).dump"
  # Written under a temporary name first: a dump cut short (container
  # stopped, disk full) is never mistaken for a good one
  if pg_dump -Fc -f "/backups/.$name.part"; then
    mv "/backups/.$name.part" "/backups/$name"
    echo "backup: wrote $name"
  else
    rm -f "/backups/.$name.part"
    echo "backup: pg_dump failed, keeping the previous dumps" >&2
    return 0
  fi
  # Retention: newest first, delete everything after the first $keep
  ls -1t /backups/"$PGDATABASE"-*.dump | tail -n +"$((keep + 1))" | while read -r old; do
    rm -f "$old"
    echo "backup: removed $(basename "$old")"
  done
}

# shortcut: a sleep loop rather than cron, so the schedule counts from the
# container start, not wall-clock time; switch to crond if backups must run at
# a fixed hour
while true; do
  backup
  sleep "$interval"
done
