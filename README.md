# Dolist

Calm, fast task capture and planning. Offline first, syncs when you sign in. Live at [dolist.gratis.sh](https://dolist.gratis.sh).

## Install

| On | How |
| --- | --- |
| Android | `Dolist-android.apk` from [Releases](https://github.com/actuallymentor/gratis-dolist/releases) |
| Mac, Windows, Linux | The installer from [Releases](https://github.com/actuallymentor/gratis-dolist/releases). Not signed by Apple or Microsoft yet; if Windows blocks it, install from Edge: ⋯ → Apps → Install |
| iPhone, iPad | Safari → Share → Add to Home Screen |

Installed apps update themselves. When Android needs a new APK, the app says so.

## Code

| Folder | What |
| --- | --- |
| `apps/web` | Web app (Vite, React, PWA) |
| `apps/mobile` | iOS + Android (Expo) |
| `apps/desktop` | Mac, Windows, Linux (Electron around the live web app) |
| `apps/worker` | API, sync, app updates (Cloudflare Worker) |
| `packages/core` | Shorthand grammar, filters, dates. Pure functions |
| `packages/store` | Synced store (TinyBase) on IndexedDB or SQLite |
| `packages/app` | App logic every client shares, no UI |

```sh
npm install
npm run dev                         # web
npm run android -w apps/mobile      # on a phone or emulator (Android SDK, JDK 21)
npm start -w apps/desktop
npm test && npm run lint && npm run build && npm run e2e
```

## Release

- **Push to `main`**: deploys web + API, and sends the same code to installed phone and desktop apps.
- **Native code changed** (Expo config, native dependency)? The deploy stops until you run `npm run runtime -w apps/mobile -- --bump` (installed apps need a new build) or `--keep` (they can run the new code). The `Apps` workflow then builds the installers.
- **Play Store build** (not live yet): set `DOLIST_STORE=play` for both `expo prebuild` and Gradle, or it links to the APK on GitHub.
