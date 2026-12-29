# Deployments

- Prototype artifact: https://claude.ai/artifact/Qk9ZtcTPESBnJp8v6hJBho (source: design/prototype.html, republish same path). Marks in its db: round 1 → collection `feedback`, round 2 → `feedback2` (doc id = pin key; fields v, note, label, at). Read with ArtifactData list.

## Production (live since 2026-11-24)
- Host: Cloudflare, Worker `dolist` (static assets) at https://dolist.gratis.sh (zone gratis.sh)
- Deploys only via GitHub Actions on actuallymentor/gratis-dolist; secrets CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (set by remote Cloudflare agent)
- Verify: `gh run list -R actuallymentor/gratis-dolist`; first deploy run 45460911388 ok. Unknown paths → index.html (SPA fallback).
- Task modal options artifact: https://claude.ai/artifact/SfoBisEScFYYyzGKSWM94G (slug cfdf3133-6490-4fce-ab92-507dee08376d). Source design/task-modal-options.src.html (`__NOW__` = screenshot data URI → built task-modal-options.html). Picks in db collection `taskmodal1`, doc id = question key (direction, dir-<k>, priority, dates, labels, empty, delete, complete, title, phone, overall); fields choice, note, at. Read with db_list.

## Apps (2026-12-27)
- Installers: GitHub releases `apps-v1.0.<run>` (workflow "Apps", `.github/workflows/native.yml`; runs only when native files change, or by dispatch). Release only from main.
- **Play Store build: `DOLIST_STORE=play` at prebuild AND gradle** (gradle writes the config into the app). Without it the app offers GitHub's APK, which Play forbids. Check: `unzip -p x.apk assets/app.config | grep '"store":"play"'` (AAB: `base/assets/app.config`).
- Over-the-air: every web deploy also publishes `/ota/<runtime>/<platform>.json`. Check: `curl -H 'expo-platform: android' -H 'expo-runtime-version: 1' https://dolist.gratis.sh/api/updates`.
