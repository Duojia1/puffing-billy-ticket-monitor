#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_NODE=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_NODE="$(grep -E '^PBR_NODE_PATH=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
fi
NODE="${PBR_NODE_PATH:-${ENV_NODE:-$(command -v node || true)}}"
LABEL="com.codex.puffing-billy-dashboard"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="$ROOT_DIR/work/logs"
PORT="${PBR_DASHBOARD_PORT:-4177}"

if [[ -z "$NODE" ]]; then
  echo "Node.js was not found. Install Node.js or set PBR_NODE_PATH=/path/to/node."
  exit 1
fi

if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_PORT="$(grep -E '^PBR_DASHBOARD_PORT=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
  [[ -n "$ENV_PORT" ]] && PORT="$ENV_PORT"
fi

mkdir -p "$LOG_DIR" "$HOME/Library/LaunchAgents"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$ROOT_DIR/scripts/dashboard-server.mjs</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$ROOT_DIR</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PBR_DASHBOARD_PORT</key>
    <string>$PORT</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/dashboard.out.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/dashboard.err.log</string>
</dict>
</plist>
PLIST

launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
launchctl unload "$PLIST" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || launchctl load "$PLIST"
launchctl kickstart -k "gui/$(id -u)/$LABEL" 2>/dev/null || launchctl start "$LABEL"
echo "Puffing Billy dashboard installed and started: http://127.0.0.1:$PORT"
