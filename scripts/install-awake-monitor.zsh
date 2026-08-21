#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="$HOME/Library/LaunchAgents/com.codex.puffing-billy-awake-monitor.plist"
LOG_DIR="$ROOT_DIR/work/logs"

mkdir -p "$LOG_DIR" "$HOME/Library/LaunchAgents"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.codex.puffing-billy-awake-monitor</string>
  <key>ProgramArguments</key>
  <array>
    <string>$ROOT_DIR/scripts/run-awake-monitor.zsh</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$ROOT_DIR</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/awake-monitor.out.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/awake-monitor.err.log</string>
</dict>
</plist>
PLIST

launchctl unload "$HOME/Library/LaunchAgents/com.codex.puffing-billy-monitor.plist" >/dev/null 2>&1 || true
launchctl unload "$PLIST" >/dev/null 2>&1 || true
launchctl load "$PLIST"
launchctl start com.codex.puffing-billy-awake-monitor
echo "Awake Puffing Billy monitor installed and started."
echo "Keep the Mac connected to power. If the lid forces sleep, local monitoring still stops."
