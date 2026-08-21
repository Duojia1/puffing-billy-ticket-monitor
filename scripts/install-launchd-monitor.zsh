#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_NODE=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  ENV_NODE="$(grep -E '^PBR_NODE_PATH=' "$ROOT_DIR/.env" | tail -1 | cut -d= -f2- || true)"
fi
NODE="${PBR_NODE_PATH:-${ENV_NODE:-$(command -v node || true)}}"
PLIST="$HOME/Library/LaunchAgents/com.codex.puffing-billy-monitor.plist"
LOG_DIR="$ROOT_DIR/work/logs"

if [[ -z "$NODE" ]]; then
  echo "Node.js was not found. Install Node.js or set PBR_NODE_PATH=/path/to/node."
  exit 1
fi

mkdir -p "$LOG_DIR"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.codex.puffing-billy-monitor</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$ROOT_DIR/scripts/check-puffing-billy.mjs</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$ROOT_DIR</string>
  <key>StartInterval</key>
  <integer>900</integer>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/launchd.out.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/launchd.err.log</string>
</dict>
</plist>
PLIST

launchctl unload "$PLIST" >/dev/null 2>&1 || true
launchctl load "$PLIST"
launchctl start com.codex.puffing-billy-monitor
echo "Puffing Billy monitor installed and started."
