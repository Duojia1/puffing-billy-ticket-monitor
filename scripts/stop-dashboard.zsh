#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT_DIR/work/dashboard.pid"
PORT="${PBR_DASHBOARD_PORT:-4177}"
if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_PORT="$(grep -E '^PBR_DASHBOARD_PORT=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
  [[ -n "$ENV_PORT" ]] && PORT="$ENV_PORT"
fi

if [[ -f "$PID_FILE" ]]; then
  PID="$(cat "$PID_FILE")"
  if kill -0 "$PID" >/dev/null 2>&1; then
    kill "$PID" || true
    echo "Dashboard stopped from pid file."
  else
    echo "Dashboard process from pid file was not running."
  fi
fi

PIDS="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$PIDS" ]]; then
  echo "$PIDS" | while read -r PID; do
    [[ -n "$PID" ]] && kill "$PID" >/dev/null 2>&1 || true
  done
  echo "Dashboard listener on port $PORT stopped."
fi

rm -f "$PID_FILE"
echo "Dashboard is stopped."
