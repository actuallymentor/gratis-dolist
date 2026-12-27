#!/usr/bin/env bash
# CI: runs smoke.yaml on the connected phone, emulator or simulator; screenshots and logs land in shots/
set -euo pipefail

TOOLS=$(mktemp -d)
curl -fsSL -o "$TOOLS/maestro.zip" https://github.com/mobile-dev-inc/maestro/releases/download/cli-2.14.0/maestro.zip
echo "8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500  $TOOLS/maestro.zip" | shasum -a 256 -c
unzip -q "$TOOLS/maestro.zip" -d "$TOOLS"

mkdir -p shots
export MAESTRO_CLI_NO_ANALYTICS=1
"$TOOLS/maestro/bin/maestro" "$@" test --debug-output shots --test-output-dir shots apps/mobile/e2e/smoke.yaml
