#!/bin/zsh
set -euo pipefail

PLIST="$HOME/Library/LaunchAgents/com.codex.puffing-billy-awake-monitor.plist"
launchctl unload "$PLIST" >/dev/null 2>&1 || true
rm -f "$PLIST"
echo "Awake Puffing Billy monitor stopped and removed."
