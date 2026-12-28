#!/usr/bin/env bash
# CI: runs smoke.yaml on the connected phone, emulator or simulator, then widget, link and share on Android; screenshots and logs land in shots/
set -euo pipefail

TOOLS=$(mktemp -d)
curl -fsSL -o "$TOOLS/maestro.zip" https://github.com/mobile-dev-inc/maestro/releases/download/cli-2.14.0/maestro.zip
echo "8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500  $TOOLS/maestro.zip" | shasum -a 256 -c
unzip -q "$TOOLS/maestro.zip" -d "$TOOLS"

mkdir -p shots
export MAESTRO_CLI_NO_ANALYTICS=1
flow() { "$TOOLS/maestro/bin/maestro" "${@:2}" test --debug-output shots --test-output-dir shots "apps/mobile/e2e/$1.yaml"; }
flow smoke "$@"

# Android closes an app in the background when it needs the memory; its card stays in Recents
closed() {
  adb shell input keyevent HOME
  for _ in {1..10}; do
    sleep 1; adb shell am kill sh.gratis.dolist
    adb shell pidof sh.gratis.dolist > /dev/null || return 0
  done
  echo "Dolist is still running"; return 1
}

# Android only (a simulator comes with --device, an emulator without)
if [ $# = 0 ]; then

  # The widget's add sheet, as after a tap on the widget. Only the app itself may open it, hence root
  adb root && adb wait-for-device
  closed
  adb shell am start -W -n sh.gratis.dolist/.AddActivity
  flow widget

  # A link opens its page
  closed
  adb shell am start -W -a android.intent.action.VIEW -d https://dolist.gratis.sh/triage sh.gratis.dolist
  flow link

  # A share isn't lost
  closed
  adb shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT Leaflet sh.gratis.dolist
  flow share
fi
