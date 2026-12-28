#!/usr/bin/env bash
# Builds the customer app for one buyer as a web page, into build/web.
# It expects the API on the same address, under /v1/.
#
#   tool/build_web.sh nova
set -euo pipefail
cd "$(dirname "$0")/.."
brand="${1:?Pass a brand, for example: tool/build_web.sh nova}"
[ -f "brands/$brand/brand.json" ] || { echo "No such brand: $brand" >&2; exit 1; }

flutter build web --release --no-web-resources-cdn --dart-define="BRAND=$brand"

# Brand assets are tied to flavors, which web builds do not have.
mkdir -p build/web/assets/brands
cp -R "brands/$brand" build/web/assets/brands/
