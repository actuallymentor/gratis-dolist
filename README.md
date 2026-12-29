# Dolist

Calm, fast task capture and planning. Offline first, syncs when you sign in. Live at [dolist.gratis.sh](https://dolist.gratis.sh).

## Install

| On | How |
| --- | --- |
| Android | `Dolist-android.apk` from [Releases](https://github.com/actuallymentor/gratis-dolist/releases) |
| Mac, Windows, Linux | The installer from [Releases](https://github.com/actuallymentor/gratis-dolist/releases). Not signed by Apple or Microsoft yet; if Windows blocks it, install from Edge: ⋯ → Apps → Install |
| iPhone, iPad | Safari → Share → Add to Home Screen |

Installed apps update themselves. When Android needs a new APK, the app says so.

## Connect other apps

Needs an account. Manage it all in Settings → Connections. Nothing below opens the account itself (sign-in, devices, backups).

**ChatGPT (and its dots), Claude, other AI apps** can read and change all your tasks: add `https://dolist.gratis.sh/mcp` as a custom MCP server with OAuth, then allow it. In ChatGPT: Plugins → + → Add custom MCP server. Dots use the plugins of your ChatGPT account. Landed on your tasks instead of a question? That browser had an old Dolist: connect again. Connected before 29 December 2026? It can only add tasks: disconnect and connect again.

| Read | |
| --- | --- |
| `get_triage` | The inbox, through your own Triage filter |
| `get_horizons` | The plan by lane: today, week, month, quarter, someday. One lane or project, if asked |
| `get_project` | A project's open tasks and subprojects |
| `search_tasks` | Anything, open or completed, with the app's filter language (`#work by fri`, `@errands !has:due`) |
| `get_task` | One task in full: notes, subtasks, earlier completions |
| `list_projects`, `list_labels` | With their number of open tasks |
| `list_completed` | What got done, latest first |

| Change | |
| --- | --- |
| `add_task`, `update_task` | Title, notes, project, labels, priority, scheduled, deadline, times, repeats, parent |
| `complete_task`, `reopen_task` | Repeating tasks move to their next date, or back |
| `delete_task`, `restore_task` | |
| `add_project`, `update_project`, `delete_project`, `restore_project` | Rename, nest |

"Today" is where you last used Dolist; a tool call can pass another `timezone`.

**Scripts, Shortcuts, automations**: create an API key to add tasks with. Keep it to yourself: on `/mcp` it opens all your tasks.

```sh
curl https://dolist.gratis.sh/api/v1/tasks \
  -H "Authorization: Bearer dl_…" \
  -H "Content-Type: application/json" \
  -d '{ "title": "Reply to Anna", "notes": "https://…" }'
```

| | |
| --- | --- |
| `title` | Required, up to 500 characters. Kept as written: no shorthand, so it lands in Triage (unless you changed Triage's filter) |
| `notes` | Optional, up to 20,000 characters |
| `Idempotency-Key` header | Optional. Use a new one for each task. The same key again adds nothing and returns the first task's `id` and `url` (200, not 201) |
| Reply | `{ "id", "title", "url" }`, or `{ "error" }` with 400, 401, 413, 429 or 503 |
| Limits | 60 tasks added a minute, 1,000 a day, per key or app (`/mcp` too) |

The key also works as a bearer token for `/mcp`, for tools that take a header instead of OAuth (Claude Code: `claude mcp add --transport http dolist https://dolist.gratis.sh/mcp --header "Authorization: Bearer dl_…"`).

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
