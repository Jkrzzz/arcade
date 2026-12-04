#!/usr/bin/env bash
# =====================================================================
# deploy.sh - run on your PC (Git Bash / macOS / Linux), NOT on the VPS.
#
#   1. Builds the frontend and the built-in games locally
#   2. Commits public/build + sample-games/dist and pushes to Git
#   3. SSHes to the VPS: git pull, composer install, migrate, caches
#
# Usage:
#   ./deploy.sh
#   VPS_SSH=deploy@1.2.3.4 VPS_PATH=/var/www/game-arcade ./deploy.sh
#
# Commit your source changes first; this script refuses to run if there
# are uncommitted changes outside the build folders (so the build always
# matches the committed code).
# =====================================================================
set -euo pipefail

VPS_SSH="${VPS_SSH:-deploy@example.com}"     # user@host of the VPS
VPS_PATH="${VPS_PATH:-/var/www/game-arcade}"  # app folder on the VPS
BRANCH="${BRANCH:-main}"                      # branch to deploy

cd "$(dirname "$0")"

echo "==> Checking for uncommitted changes"
if [ -n "$(git status --porcelain -- . ':(exclude)public/build' ':(exclude)sample-games/dist')" ]; then
    echo "ERROR: You have uncommitted changes. Commit them first:"
    git status --short -- . ':(exclude)public/build' ':(exclude)sample-games/dist'
    exit 1
fi

echo "==> Building and testing the built-in games (on this PC)"
npm run games:build
npm run games:test

echo "==> Building frontend (on this PC)"
npm run build

echo "==> Committing public/build and sample-games/dist"
git add public/build sample-games/dist
if git diff --cached --quiet; then
    echo "    (build unchanged, nothing to commit)"
else
    git commit -m "Build frontend assets"
fi

echo "==> Pushing $BRANCH"
git push origin "$BRANCH"

echo "==> Updating the VPS ($VPS_SSH:$VPS_PATH)"
ssh "$VPS_SSH" "bash -s" <<EOF
set -euo pipefail
cd "$VPS_PATH"

git pull --ff-only origin "$BRANCH"

# PHP dependencies (vendor/ is not in Git). No dev packages in production.
composer install --no-dev --optimize-autoloader --no-interaction

# Make sure the private folders exist
mkdir -p storage/app/private/games storage/app/private/thumbnails

php artisan migrate --force
php artisan config:cache
# Install / update the built-in games (keeps thumbnails and categories)
php artisan db:seed --class=DefaultGamesSeeder --force
php artisan route:cache
php artisan view:cache

echo "Deploy finished."
EOF
