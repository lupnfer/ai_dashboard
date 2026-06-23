#!/usr/bin/env bash
# Install script — run on the server after extracting the release tarball.
# Installs dependencies, builds frontend + backend, and starts the server.
#
# Usage: ./scripts/install.sh
#
# Prerequisites: Node.js >= 18, npm >= 8

set -euo pipefail

cd "$(dirname "$0")/.."

echo "=== Board Install ==="
echo "Location: $(pwd)"

# Check Node version
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "${NODE_MAJOR}" -lt 18 ]; then
  echo "ERROR: Node.js >= 18 required (found $(node -v))"
  exit 1
fi
echo "Node: $(node -v)"

# Install dependencies
echo ""
echo "=== Installing backend deps ==="
npm --prefix backend install

echo ""
echo "=== Installing frontend deps ==="
npm --prefix frontend install

# Build
echo ""
echo "=== Building ==="
npm run build

# Configure GitHub token (optional)
if [ ! -f key ]; then
  echo ""
  echo "=== GitHub Token (optional) ==="
  echo "To scan skills/specs markets, create a token file:"
  echo "  echo 'ghp_xxx' > key && chmod 600 key"
  echo "Or set GITHUB_TOKEN env var."
fi

echo ""
echo "=== Install complete ==="
echo "Start the server:"
echo "  node backend/dist/index.js"
echo "  # or with PM2:"
echo "  pm2 start backend/dist/index.js --name board"
echo ""
echo "Verify: curl http://localhost:3000/api/health"
