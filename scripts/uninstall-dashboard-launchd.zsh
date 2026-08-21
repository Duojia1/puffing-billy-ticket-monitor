#!/bin/zsh
set -euo pipefail

LABEL="com.codex.puffing-billy-dashboard"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
launchctl unload "$PLIST" >/dev/null 2>&1 || true
rm -f "$PLIST"
echo "Puffing Billy dashboard stopped and removed."
