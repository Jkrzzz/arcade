#!/usr/bin/env bash
# =====================================================================
# backup.sh - run ON THE VPS (by cron). Makes a safe copy of:
#   - database/database.sqlite   (via sqlite3 ".backup", safe while in use)
#   - storage/app/private/games/ (the uploaded game files)
#   - storage/app/private/thumbnails/ (optional screenshots)
#   - .env                       (contains APP_KEY!)
#
# Needs: apt install sqlite3
#
# Cron example (every night at 03:30):
#   30 3 * * * /var/www/game-arcade/deploy/backup.sh >> /var/log/game-arcade-backup.log 2>&1
# =====================================================================
set -euo pipefail

APP_PATH="${APP_PATH:-/var/www/game-arcade}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/game-arcade}"
KEEP_DAYS="${KEEP_DAYS:-14}"

STAMP="$(date +%Y-%m-%d_%H%M)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$BACKUP_DIR"

# 1) Consistent copy of the SQLite DB (do NOT just "cp" a live database)
sqlite3 "$APP_PATH/database/database.sqlite" ".backup '$WORK/database.sqlite'"

# 2) Game files, screenshots (folder may not exist yet) + .env
cp -a "$APP_PATH/storage/app/private/games" "$WORK/games"
if [ -d "$APP_PATH/storage/app/private/thumbnails" ]; then
    cp -a "$APP_PATH/storage/app/private/thumbnails" "$WORK/thumbnails"
fi
cp -a "$APP_PATH/.env" "$WORK/.env"

# 3) One compressed, private archive
umask 077
tar -czf "$BACKUP_DIR/game-arcade_$STAMP.tar.gz" -C "$WORK" .

# 4) Delete old backups
find "$BACKUP_DIR" -name 'game-arcade_*.tar.gz' -mtime +"$KEEP_DAYS" -delete

echo "$(date -Is) backup OK: $BACKUP_DIR/game-arcade_$STAMP.tar.gz"
