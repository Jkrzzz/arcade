# Backup tips

Everything that matters lives in four places on the VPS:

| What | Path | Why |
| --- | --- | --- |
| Database | `database/database.sqlite` | Game titles, descriptions, admin user |
| Game files | `storage/app/private/games/` | The uploaded HTML (ULID file names) |
| Screenshots | `storage/app/private/thumbnails/` | Optional card thumbnails |
| Config | `.env` | `APP_KEY`, admin email and domains |

The code and `public/build` are in Git, so they don't need a backup.

## 1. Use `deploy/backup.sh` every night

```sh
sudo apt install sqlite3
chmod +x /var/www/game-arcade/deploy/backup.sh
crontab -e
# add:
30 3 * * * /var/www/game-arcade/deploy/backup.sh >> $HOME/game-arcade-backup.log 2>&1
```

It writes `~/backups/game-arcade/game-arcade_YYYY-MM-DD_HHMM.tar.gz` and
keeps 14 days.

## 2. Never `cp` the live SQLite file

A plain copy taken during a write can be corrupt. Use either:

```sh
sqlite3 database/database.sqlite ".backup '/tmp/db.sqlite'"
# or
sqlite3 database/database.sqlite "VACUUM INTO '/tmp/db.sqlite'"
```

## 3. Keep a copy OFF the VPS

A backup on the same server is lost if the server is lost. Pull it to your
PC from time to time, for example:

```sh
# on your PC
scp 'deploy@example.com:backups/game-arcade/*.tar.gz' ./backups/
# or: rsync -av deploy@example.com:backups/game-arcade/ ./backups/
```

You can also sync it to cloud storage with `rclone`.

## 4. Test a restore now and then

```sh
mkdir /tmp/restore && tar -xzf game-arcade_2026-01-01_0330.tar.gz -C /tmp/restore
sqlite3 /tmp/restore/database.sqlite "SELECT id, title, file_path FROM games;"
ls /tmp/restore/games
```

To restore for real on the VPS:

```sh
cd /var/www/game-arcade
cp /tmp/restore/database.sqlite database/database.sqlite
rsync -a /tmp/restore/games/ storage/app/private/games/
rsync -a /tmp/restore/thumbnails/ storage/app/private/thumbnails/
php artisan config:cache
```

Each `file_path` (and `thumbnail_path`) in the `games` table must match a
file in the `games/` (and `thumbnails/`) folder.

## 5. Protect the backups

The archive contains `.env` (with `APP_KEY`) and the admin password hash.
The script creates it with `umask 077` (owner-only). Keep your off-site
copy private too.
