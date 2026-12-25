#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ""
echo "✨ Opening Emily's Roblox Studio Companion..."
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is needed first (one-time free download)."
  echo "Opening https://nodejs.org/ in your browser..."
  open "https://nodejs.org/"
  echo ""
  read -r -p "Install Node.js, then double-click this file again! Press Enter to close."
  exit 1
fi

exec node studio-panel/server.mjs
