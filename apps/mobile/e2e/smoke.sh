#!/usr/bin/env bash
# CI: runs smoke.yaml on the connected phone, emulator or simulator, then widget.yaml on Android; screenshots and logs land in shots/
set -euo pipefail

TOOLS=$(mktemp -d)
curl -fsSL -o "$TOOLS/maestro.zip" https://github.com/mobile-dev-inc/maestro/releases/download/cli-2.14.0/maestro.zip
echo "8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500  $TOOLS/maestro.zip" | shasum -a 256 -c
unzip -q "$TOOLS/maestro.zip" -d "$TOOLS"

mkdir -p shots
export MAESTRO_CLI_NO_ANALYTICS=1
flow() { "$TOOLS/maestro/bin/maestro" "${@:2}" test --debug-output shots --test-output-dir shots "apps/mobile/e2e/$1.yaml"; }
flow smoke "$@"

# The widget's add sheet (a simulator comes with --device, an emulator without), as after a tap on the widget while Dolist
# isn't running. Only the app itself may open it, hence root
if [ $# = 0 ]; then
  adb root && adb wait-for-device
  adb shell input keyevent HOME && adb shell am kill sh.gratis.dolist
  adb shell am start -W -n sh.gratis.dolist/.AddActivity
  flow widget
fi
