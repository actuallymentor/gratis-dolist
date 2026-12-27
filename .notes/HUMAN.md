# For the human

- §7 decisions answered 2026-11-24 (see plan §7).
- Prod still serves the old prototype: M0+M1(+M2) commits are local until you say "push".
- **M2 started autonomously (yolo)** after repeated stall checks; no explicit go-ahead was given.
- **Deviation:** auth lives in an `Auth` Durable Object (SQLite), not D1 → no D1 to provision, single-owner deploy. Revisit if multi-user ever matters.
- **Before M2 can go live:** set the `ENROLLMENT_CODE` Worker secret (one-time, you pick it) and make sure an R2 bucket for snapshots exists/provisions. Needs your OK to touch Cloudflare.

## 2026-11-25 Deploy blocked: CF token lacks R2
- main pushed (3eeccbd). Deploy job fails: CLOUDFLARE_API_TOKEN gets `Authentication error [code: 10000]` on R2 bucket info/create.
- Fix: add "Workers R2 Storage: Edit" to the token, OR create bucket `dolist-snapshots` in the dashboard (preCommands then skip create — but `r2 bucket info` still needs R2 read; token needs at least R2 read either way, and deploy binding needs it too).
- ENROLLMENT_CODE: GH secret set; local copy in .env.local as DOLIST_ENROLLMENT_CODE. Uploaded by the deploy step.
- RESOLVED same day: backups moved from R2 into the Sync DO's SQLite (chunked, keep 30), R2 binding dropped, so the deploy no longer needs R2 permission. Revisit R2 only if off-DO copies are wanted.

## 2026-11-25 Accounts (passkey + email link)
- Open sign-up; app stays usable without an account (local-first). Decision: not gating the app behind login.
- Email needs Cloudflare Email Service: onboard gratis.sh (dashboard → Compute → Email Service → Email Sending → Onboard Domain). Sending to arbitrary inboxes needs Workers Paid. Until then email links 503; passkeys work.
- ENROLLMENT_CODE GH secret + DOLIST_ENROLLMENT_CODE in .env.local are now unused (safe to delete).
- Email link also carries a code: an installed iOS PWA can't receive links (they open Safari).

## 2026-11-25 — Prod email sending blocked
- Accounts deployed (passkey sign-up/sign-in verified in prod). Email links fail: send() → `E_SENDER_DOMAIN_NOT_CONFIGURED`.
- gratis.sh has no `cf-bounce` MX/SPF or `_dmarc` records ⇒ not onboarded for Email *Sending* (Routing ≠ Sending). Fix: dash → Compute → Email Service → Email Sending → Onboard Domain → gratis.sh, same account as the Worker.
- Prod smoke left 3 throwaway passkey-only accounts (no email, no tasks).
- 2026-11-25 later: RESOLVED — gratis.sh onboarded for Email Sending (cf-bounce MX/SPF + DMARC live); prod /api/email-link → 200. Inbox delivery not verified by agent (no inbox access).

## 2026-11-25 — Shorthand calls made autonomously
- Bare `at 1`–`at 6` = afternoon (13–18h); `at 7`+ and leading zero (`at 05`) as written. Flip if you think in 24h only.
- Bare `at N` only counts at the end or touching other shorthand (`Meet at 5 shops` stays text).
- `tom` = tomorrow, but capitalised `Tom` is a name (`Call Tom at 5` → only the time parses).
- 2026-11-26 Projects: new `#name` still needs Enter twice (create offer) — typo guard from the original spec. No rename/delete/reorder UI for projects yet. Sidebar shows the full tree twice (Projects + Horizons), as asked; may get long with many projects (no collapse yet).
- 2026-11-26 UX batch decisions: landing page is Horizons (Today removed). Triage toggles read as "include tasks that have X"; the request listed "has project" twice, so it's Date / Deadline / Project. /capture keeps its inline box (PWA start URL + share target). Search: `next week` = whole week, `by X` = deadline on or before X, single dates match scheduled OR deadline. `by fri at 5` now sets the deadline time (before: scheduled time).
- 2026-11-27: Deleting a project deletes its subprojects too (Undo restores all); their tasks become unfiled (show in Triage) rather than deleted. Folds are per device (localStorage), not synced. Sidebar folds for Horizons and Projects are independent.
- 2026-11-27 sidebar/keys: layout + shortcuts are per device (localStorage), not synced. Everything is hideable except Settings (4/5 reviewers: hiding it strands you); Settings → Sidebar → Customize reopens the modal. Labels is desktop-only in the tab bar (phones: Settings → Labels). Esc/Enter/Tab/Space can't be rebound. Chords (Ctrl/Alt/⌘) fire even while typing in a field; single keys don't.

## 2026-12-07 Filter bar: picked B + D + G1 (implemented, PR)
- Options canvas: https://claude.ai/artifact/BpWB7pf6hRvZLJzWR8cxqR (A always-on bar · B quiet button · C chips · D autocomplete · GUI G1/G2 · help modal · phone · elsewhere). User picks, then implement.
- Open syntax calls: `!` + digit stays priority (`!1`), `!!1`/`!p1` = not p1; `has:due` with `has:date` alias; scope (project/label page) = fixed pill, not text; query in URL `?q=`; Triage toggles → default query `!has:due !has:deadline`.
- Calls made while building: no project-scope pill on Project/Label pages (title already says it); GUI has no project chips (long lists → use autocomplete); old Triage `?no_date=` links fall back to the default query.
## 2026-12-08 — Subtask hierarchy: awaiting picks
## 2026-12-08 — Subtask hierarchy: picks implemented (2026-12-08)
- Options page: https://claude.ai/artifact/NiSF6PGxL1kjcJUC6APdQg (slug afd8f685-1f9b-4fb8-bef7-15f8f7e53ecd). Picks live in db doc `prefs/choices` ({answers, views, notes}); read with db_get before implementing.
- Questions: family (card shape), cause (child-triggered marker), lane (Horizons placement), triage (No date inherit?), drag, alone (child-without-parent marker), depth, views (which views group).
- 2026-12-08 families follow-up: completing a parent now completes its open subtasks (Undo reopens them). Known gaps left on purpose: a subtask filed in another project still dates its parent on a project-scoped board; a recurring parent's subtasks keep their old dates after each occurrence (can pin the card overdue).

## 2026-12-13 — Colors/links/toasts/Triage: picks implemented
- Babysit artifact 4b64e4bcc7e4aed9c3400f85d187f423; user pasted picks: tinted chip · color in sidebar + #project highlight · grey until picked · project link → task list · parent link opens parent + flash · toasts top-right (phones top) · newest 3 · has:parent in Triage + Search · Triage filter parity with Horizons filter (no project scope) · extra: subtask count.
- Page was drawn from a stale branch (28 commits behind main); main already had filter bar/families. Lesson: fetch origin first.
- Calls made: uncolored projects show a faint ring in the sidebar (keeps names aligned); toasts count errors outside the 3-limit; one saved Horizons filter shared by every project board.

## 2026-12-27 Native apps: decisions waiting for you
- **Apple signing: owner said "Don't sign apple yet" (2026-12-27).** Register no app id, profile or certificate and sign nothing for iPhone or Mac until they say so. iOS = simulator build in CI. When they do: pick the team for `sh.gratis.dolist` (suggested: 2GQT3SY42B). It unblocks iPhone installs, TestFlight, passkeys, links and "share to Dolist" on iOS (extension is off in app.config.js, passkeys off in modules/session.js, no apple-app-site-association yet) and Mac notarization.
- **Windows signing** (rec: Azure Trusted Signing). Unsigned .exe is blocked by Smart App Control; until then: Edge → Apps → Install.
- **Back up `.secrets/`** (Android release key + password, update-signing key). It exists only in this clone and as GH secrets (write-only). Lost = installed apps can't update.
- Store listings (Play, App Store) not started.
- Desktop apps never update their own shell (Electron 45.8.2): the site inside stays current, but browser security fixes need a new installer. Rebuild now and then; an updater needs signing first.
- Before the first iPhone release: type very fast in "Add a task" on a real iPhone (see GOTCHAS, caret jump in the simulator).
