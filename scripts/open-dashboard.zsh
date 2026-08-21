#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_NODE=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_NODE="$(grep -E '^PBR_NODE_PATH=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
fi
NODE="${PBR_NODE_PATH:-${ENV_NODE:-$(command -v node || true)}}"
PORT="${PBR_DASHBOARD_PORT:-4177}"

if [[ -z "$NODE" ]]; then
  echo "Node.js was not found. Install Node.js or set PBR_NODE_PATH=/path/to/node."
  exit 1
fi

if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_PORT="$(grep -E '^PBR_DASHBOARD_PORT=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
  [[ -n "$ENV_PORT" ]] && PORT="$ENV_PORT"
fi
URL="http://127.0.0.1:${PORT}"
PID_FILE="$ROOT_DIR/work/dashboard.pid"
LOG_DIR="$ROOT_DIR/work/logs"

mkdir -p "$LOG_DIR"

if curl -fsS --max-time 2 "$URL/api/status" >/dev/null 2>&1; then
  open "$URL"
  echo "Dashboard already running: $URL"
  exit 0
fi

PIDS="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$PIDS" ]]; then
  echo "$PIDS" | while read -r PID; do
    [[ -n "$PID" ]] && kill "$PID" >/dev/null 2>&1 || true
  done
fi
rm -f "$PID_FILE"

cd "$ROOT_DIR"
nohup "$NODE" "$ROOT_DIR/scripts/dashboard-server.mjs" \
  > "$LOG_DIR/dashboard.out.log" \
  2> "$LOG_DIR/dashboard.err.log" &

echo $! > "$PID_FILE"
sleep 1
if ! curl -fsS --max-time 2 "$URL/api/status" >/dev/null 2>&1; then
  echo "Dashboard failed to start. Check $LOG_DIR/dashboard.err.log"
  exit 1
fi
open "$URL"
echo "Dashboard started: $URL"
