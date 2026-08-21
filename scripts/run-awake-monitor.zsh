#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_NODE=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_NODE="$(grep -E '^PBR_NODE_PATH=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
fi
NODE="${PBR_NODE_PATH:-${ENV_NODE:-$(command -v node || true)}}"

if [[ -z "$NODE" ]]; then
  echo "Node.js was not found. Install Node.js or set PBR_NODE_PATH=/path/to/node."
  exit 1
fi

cd "$ROOT_DIR"
exec /usr/bin/caffeinate -dimsu "$NODE" "$ROOT_DIR/scripts/monitor-puffing-billy.mjs"
