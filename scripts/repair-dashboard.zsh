#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.codex.puffing-billy-dashboard"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PORT="${PBR_DASHBOARD_PORT:-4177}"

if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_PORT="$(grep -E '^PBR_DASHBOARD_PORT=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
  [[ -n "$ENV_PORT" ]] && PORT="$ENV_PORT"
fi

echo "Repairing dashboard on port $PORT..."

launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
launchctl unload "$PLIST" >/dev/null 2>&1 || true

PIDS="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$PIDS" ]]; then
  echo "$PIDS" | while read -r PID; do
    [[ -z "$PID" ]] && continue
    kill "$PID" >/dev/null 2>&1 || true
    sleep 0.2
    kill -9 "$PID" >/dev/null 2>&1 || true
  done
fi

rm -f "$ROOT_DIR/work/dashboard.pid"
rm -f "$PLIST"

zsh "$ROOT_DIR/scripts/install-dashboard-launchd.zsh"
sleep 2

if curl -fsS --max-time 5 "http://127.0.0.1:$PORT/api/status" >/dev/null; then
  echo "Dashboard is healthy: http://127.0.0.1:$PORT"
else
  echo "Dashboard did not pass health check."
  echo "Run these for details:"
  echo "  launchctl print gui/$(id -u)/$LABEL"
  echo "  tail -80 $ROOT_DIR/work/logs/dashboard.err.log"
  exit 1
fi
