#!/usr/bin/env bash
# Pack the board project into a distributable tarball.
# Usage: ./scripts/pack.sh [version]
#   ./scripts/pack.sh              # uses git short SHA as version
#   ./scripts/pack.sh v1.0.0       # uses v1.0.0 as version
#
# Output: dist/board-<version>.tar.gz
# The tarball contains source code (no node_modules / dist / data / .git).
# Run scripts/install.sh on the server after extracting.

set -euo pipefail

cd "$(dirname "$0")/.."

VERSION="${1:-$(git rev-parse --short HEAD)}"
PKG_NAME="board-${VERSION}"
OUT_DIR="dist"
TARBALL="${OUT_DIR}/${PKG_NAME}.tar.gz"
STAGE="/tmp/${PKG_NAME}-stage"

mkdir -p "${OUT_DIR}"
rm -rf "${STAGE}"
mkdir -p "${STAGE}/${PKG_NAME}/backend" "${STAGE}/${PKG_NAME}/frontend"

echo "Packing ${PKG_NAME}..."

# Backend (source + config, no node_modules/dist)
cp -r backend/src "${STAGE}/${PKG_NAME}/backend/"
cp backend/package.json backend/tsconfig.json backend/vitest.config.ts "${STAGE}/${PKG_NAME}/backend/" 2>/dev/null || true

# Frontend (source + config, no node_modules/dist)
cp -r frontend/src "${STAGE}/${PKG_NAME}/frontend/"
cp frontend/package.json frontend/tsconfig.json frontend/vite.config.ts frontend/index.html "${STAGE}/${PKG_NAME}/frontend/" 2>/dev/null || true

# Root files
cp -r docs "${STAGE}/${PKG_NAME}/" 2>/dev/null || true
cp -r scripts "${STAGE}/${PKG_NAME}/"
cp package.json require.md README.md "${STAGE}/${PKG_NAME}/" 2>/dev/null || true

# Clean stray artifacts
find "${STAGE}" -name 'node_modules' -type d -prune -exec rm -rf {} + 2>/dev/null || true
find "${STAGE}" -name 'dist' -type d -prune -exec rm -rf {} + 2>/dev/null || true
find "${STAGE}" -name '.DS_Store' -delete 2>/dev/null || true
find "${STAGE}" -name '*.tsbuildinfo' -delete 2>/dev/null || true

# Create tarball
tar -czf "${TARBALL}" -C "${STAGE}" "${PKG_NAME}"
rm -rf "${STAGE}"

echo "Created ${TARBALL}"
echo "Size: $(du -h "${TARBALL}" | cut -f1)"
echo ""
echo "Transfer to server:"
echo "  scp ${TARBALL} user@server:/opt/"
echo ""
echo "On server:"
echo "  cd /opt && tar xzf ${TARBALL##*/} && cd ${PKG_NAME}"
echo "  ./scripts/install.sh"
