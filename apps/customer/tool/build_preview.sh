#!/usr/bin/env bash
# Builds the web demo that shows every brand side by side, into build/web.
set -euo pipefail
cd "$(dirname "$0")/.."

flutter build web --release --no-web-resources-cdn \
  -t lib/main_preview.dart

# Brand assets are tied to flavors, which web builds do not have. The demo is
# the one place that needs all of them, so they are copied in here.
cp -R brands build/web/assets/
