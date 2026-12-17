#!/bin/bash
# Update MYPRINTINGO on the server from GitHub (run by the GitHub Action, or by hand).
# Data (DATA_DIR) and settings.env are outside git, so they are never changed here.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f settings.env ] || { echo "settings.env missing (copy settings.env.example)"; exit 1; }
BEFORE=$(git rev-parse HEAD)
git fetch --quiet origin main
git reset --hard origin/main          # the server copy always equals GitHub main
if [ ! -d node_modules ] || ! git diff --quiet "$BEFORE" HEAD -- package.json package-lock.json; then
  npm ci --omit=dev
fi
pm2 describe myprintingo >/dev/null 2>&1 && pm2 reload myprintingo --update-env || pm2 start server.js --name myprintingo
pm2 save >/dev/null
PORT=$(grep -E "^PORT=" settings.env | cut -d= -f2 | tr -d "\r\"' " || true)
sleep 3
curl -fsS "http://localhost:${PORT:-3000}/api/ping" >/dev/null && echo "MYPRINTINGO is running $(git rev-parse --short HEAD)" || { echo "Server did not answer"; pm2 logs myprintingo --lines 30 --nostream; exit 1; }
