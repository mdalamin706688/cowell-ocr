#!/usr/bin/env bash
# Sync apps/web/out to the EC2 nginx root.
set -euo pipefail

EC2_HOST="${EC2_HOST:?set EC2_HOST}"
EC2_USER="${EC2_USER:-ubuntu}"
EC2_KEY="${EC2_KEY:?set EC2_KEY path to .pem}"
REMOTE_ROOT="${REMOTE_ROOT:-/var/www/cowell-ocr}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/apps/web/out"

if [[ ! -d "$OUT" ]]; then
  echo "Missing $OUT — run: node scripts/build-aws-static.mjs" >&2
  exit 1
fi

chmod 600 "$EC2_KEY" 2>/dev/null || true
SSH=(ssh -i "$EC2_KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new)

rsync -az --delete -e "ssh -i $EC2_KEY -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new" \
  "$OUT/" "$EC2_USER@$EC2_HOST:$REMOTE_ROOT/"

"${SSH[@]}" "$EC2_USER@$EC2_HOST" "sudo systemctl reload nginx"
echo "Deployed to http://$EC2_HOST/"
