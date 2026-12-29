# Changelog

## 2026-12-29

### Added
- connect ChatGPT (and its dots), Claude and other AI apps with `https://dolist.gratis.sh/mcp`. They can read Triage, Horizons, projects, labels and completed tasks, search with the app's filters, and add, change, complete and delete tasks and projects. Changes show up on open devices at once. Settings → Connections lists them, on web, desktop and phone. Connected earlier today? That one can only add tasks: connect it again
- add tasks from scripts, Shortcuts and automations with an API key (Settings → Connections)
- Android: Dolist tells you once when a newer APK is out, and Settings keeps a Download button for it (from GitHub). Works in the APK you already have. A Play Store build never links to GitHub

## 2026-12-28

### Added
- Android: "Add task" home-screen widget. Tap it and a sheet opens over the home screen with the keyboard up, so you can type at once; the task is saved without opening Dolist. Long-press the home screen, Widgets, Dolist. Needs the new APK (1.0.16 or later)

### Fixed
- Android: the calendar is dark in dark mode (also needs the new APK)
- Android: `#`, `@`, `!`, `by` and the calendar put the cursor right behind what they insert, also in the middle of a task
- Android: when Android had closed Dolist in the background, text shared into it was lost, and links and the icon's Triage shortcut opened "Add a task" instead (needs the new APK, 1.0.19 or later)

## 2026-12-27

### Added
- Android app (installable APK) with everything the web app does: capture with live highlighting, Triage, Horizons with lanes, filters and sort, projects, labels, search, task details, sync, backups, import and export. Works fully offline
- share text or links from any Android app into Dolist; long-press the icon for Add task and Triage
- passkey sign-in in the Android app; Dolist links open in the app
- the Android app updates itself over the air with every web release
- Mac, Windows and Linux desktop apps: Dolist in its own window, always the latest version, also offline
- shorthand help in the phone app's Settings
- Android app, on par with the web: projects fold and show their color, hold a card on Horizons to move it, copy a task's link, save an export or backup to a folder on the phone, pick from your labels without typing, names under the tab icons
- iOS app, for now only built and tested in the simulator (installing it needs an Apple developer team)

### Changed
- "Use this account here" no longer deletes anything: every account keeps its own tasks on the device, and they come back when you switch back

### Fixed
- switching accounts could delete tasks that had never synced, and wipe matching tasks and saved filters in the account you switched to
- with a flaky connection, one account's tasks could sync into another account signed in on the same device
- Android: the first letter typed into an empty Search was lost
- a subtask typed but not sent is kept when you close the task
- unsent text no longer follows you into another account
- big boards sort much faster on phones
- a finished task can no longer be finished a second time

## 2026-12-22

### Added
- Horizons has a Sort button next to Filter: due date, deadline, priority, project, title, newest or oldest first. It orders every lane, and is saved to your synced data; Default brings back each lane's own order

## 2026-12-21

### Added
- Horizons lanes each have their own filter (funnel icon in the lane header), e.g. `!#reference` on Someday; it narrows the lane after the board filter and is saved to your synced data

### Changed
- project, label and Search filters are now saved too (per project / per label / last search): they survive reloads and follow your account to every device, like Triage and Horizons. A `?q=` link becomes the saved filter

## 2026-12-13

### Added
- project colors: pick one of 14 swatches (or none) in the project's Edit form; Todoist imports keep theirs
- colored projects show as a tinted `#Project` chip on task cards, a dot in the sidebar trees, and a tint on a recognised `#project` while typing (quick add, filter, Search, title edits)
- the project chip on a task opens that project's task list
- subtask breadcrumb opens the parent with that subtask briefly highlighted; a subtask's detail shows "Part of …" above its title
- `has:parent` filter term (`!has:parent` = top-level only), in autocomplete, help and a Subtask row in the filter controls
- Triage and Horizons remember their last filter: saved in your synced data, so it survives reloads and follows you to every device (the newest change wins). A `?q=` link becomes the saved filter

### Changed
- toasts sit top right (top center on phones), at most 3 at once (newest win); each has × and can be swiped sideways to dismiss

### Fixed
- failures (couldn't save, sync / sign-in / import errors) are error toasts, so newer toasts never push them out

## 2026-12-10

### Fixed
- task titles render inline markdown on cards, Completed and Capture: `[text](url)` and bare URLs are clickable (new tab, never opens the task), plus **bold**, *italic*, `code`; the detail editor keeps the raw markdown. Toasts, labels, breadcrumbs show plain text

## 2026-12-08

### Changed
- task detail redesigned: sheet + sidebar (writing left, properties on a tinted panel); phones fold properties under the notes
- dates set by typing (`tom at 5`, `fri at 4`) with a live reading, quick picks (Today/Tomorrow/Next week) and a calendar
- priority and project open menus (project menu filters when long); labels are chips with × and autocomplete
- unset fields read "Add date", "Add deadline", …; title and notes look like text until focused
- Triage, Horizons, project lists group subtasks into their parent's card: `1/3` fold toggle unfolds them inline, nested all the way down
- a dated subtask dates its family: parent shows where the subtask is due, with a `↳ Fri · Book venue` chip naming it; filters see family dates (`!has:due` drops it from Triage)
- Horizons: Move/drag on such a card moves the subtask that dated it; refused (with reason) if another member would still hold it
- Search + label pages list subtasks on their own, with a breadcrumb to the parent (tap opens it); label counts include subtasks
- completing a parent completes its open subtasks too; Undo reopens exactly those
- filters check each task first: a matching subtask shows (with breadcrumb) even when its parent doesn't match
- Move/drag moves every subtask tied on the card's soonest date; a pinning deadline names its subtask; M on an unfolded subtask moves its card

### Added
- task detail: complete from the round checkbox before the title
- task detail ⋯ menu: Duplicate, Copy link (`?task=` URL), Delete task (moved from the bottom)
- date box: Remove time (keeps the date), Pick date chip

### Fixed
- detail popovers: Escape / outside click close only the popover; they follow the page on scroll and the phone keyboard, close when tabbed out
- completing a one-off from the detail closes it (no reappearing dialog on Undo)
- labels: comma works on Android keyboards; Escape clears typed text; Backspace no longer deletes chips
- date box: valid reading is a "Set …" button; non-date shorthand (`every mon`, `!1`) and two dates are refused; bare time on an empty field = today
- project filter shows each match's parent; Duplicate copies every field (not the Todoist id) and opens the copy
- each date field reads only its own words (`5pm by fri` refused in Scheduled), one date + one time; a time saved without a date shows
- recurring complete ignores a double click; typed date text holds app updates until set
- project counts match the project page (cards, not top-level tasks); all-done `3/3` is plain text, not an empty fold
- unfolded card hides its cause chip and the children's repeated project tag; larger tap targets on breadcrumb + fold

## 2026-12-07

### Added
- combine filter terms: `and` / `&&`, `or` / `||`, `( groups )`, `!( … )`; a space inside a run still means and
- explicit by design: a missing operator between groups and and/or mixed without ( ) are underlined red with a reason, then read leniently (missing = and, mixed = and first)
- ⓘ sheet and cheatsheet gain a Combine section; controls panel steps aside for queries with operators, groups or errors; autocomplete works inside ( ) and next to || / &&
- shorthand filter bar on Horizons, Triage, project and label pages: Filter button (count badge, `F` key) opens a highlighted query field; collapsed, a summary line says what's hidden
- filter syntax = quick-add shorthand plus `has:project|due|deadline|label|time|notes`, `recurring`, and `!` to negate any term (`!#work`, `!has:deadline`, `!p1` / `!!1`)
- autocomplete for projects, labels, `has:`, priorities, dates (negated wording after `!`); ⓘ opens a syntax sheet; optional controls panel (Any/Has/Lacks, priorities) writes the text for you
- phones: `! # @ has:` key row under the filter field

### Changed
- Triage toggles replaced by the default query `!has:due !has:deadline` (Reset returns to it); old `?no_date=` / `?no_project=` links are translated into the matching query
- Search uses the same bar (autocomplete, ⓘ, `!`, `has:`); query in `?q=` everywhere

### Fixed
- opening the filter on an existing query starts a fresh term (typing no longer glues onto the last one); URL drops trailing spaces
- autocomplete: a fast keystroke after picking a suggestion no longer lands before the caret

### Removed
- 12-02 chip/panel Horizons filter: superseded by the shorthand bar (`#proj @label p1 by fri today`); old `?projects=`/`?from=` links no longer filter

## 2026-12-02

### Added
- Horizons filter: one Filter button → projects (incl. subprojects), labels, priorities (p4 = unprioritised), date range on date or deadline (presets: Today, Next 7 days, This month, Overdue). Values OR within a facet, AND across. Lives in the URL; applied facets show as removable chips
- filter panel: subprojects of a picked project show as included; Done reads "Show N tasks"; empty result explains itself with Clear filter; Projects section hidden on a project's Horizons

### Fixed
- modals: a caller's key handler no longer replaces the Tab focus trap
- Horizons filter: junk/unknown URL values (bad dates, deleted labels/projects) are ignored instead of emptying the board; reversed date ranges are swapped
- Horizons filter: focus moves into the panel on open; dates can be typed digit by digit; editing one bound keeps the other; picking a parent folds in already-picked subprojects; "This month" covers the whole month
## 2026-11-29

### Changed
- home-screen "Add task" shortcut (long-press icon, Android) opens the app with the quick-add modal up (`?add` on any route)
- app shortcuts: dead "Today" replaced by "Triage"; shortcuts get descriptions

### Fixed
- quick-add modal: Back/navigation dismisses it; an open modal holds app updates; `?add` launches skip Welcome

## 2026-11-27

### Added
- project CRUD: New project form on Projects (`Work/Clients` ok); Edit on a project page renames, moves (never into its own subtree), deletes with Undo
- sidebar trees fold: chevron per group (Horizons, Projects, Labels) and per parent project, remembered per device
- rebindable shortcuts (Settings → Keyboard shortcuts): single keys or combos (Shift/Ctrl/Alt/⌘), conflicts refused, Reset
- sidebar: drag rows to reorder; Sidebar settings modal shows/hides/reorders every item (also Settings → Sidebar)
- Labels: sidebar item with label list, /labels (create, counts), label pages (rename, delete with Undo)
- Install pill gets a × (dismissed per device); Settings keeps an Install row

### Changed
- Triage toggles now narrow: No date / No deadline / No project (default: No date + No deadline); URL keys `no_date`, `no_deadline`, `no_project`
- task detail: unfiled option reads "No project" (was "Inbox")

### Fixed
- projects moved into each other on two offline devices no longer vanish (loop cut at merge)
- rename/move refuses a sibling with the same name; editor saves only changed fields; parent list by id
- project Undo restores exactly what was deleted; Delete says how many subprojects/tasks it affects
- project loops are cut the same way for display, scope and delete; editor diffs against what it opened with
- cleared shortcuts no longer fire on a lone modifier; a rebound cheatsheet chord blocks the browser action
- label Undo merges into a same-named label made meanwhile; label counts match label pages; any label name is safe
- Settings can't be hidden from the sidebar (it's the way back to Sidebar settings)

## 2026-11-26

### Added
- Triage (was Inbox): filter view with Has date / Has deadline / Has project toggles (default: undated), kept in the URL
- sidebar / tab-bar Add task opens quick add (the only add surface besides `n` and /capture)
- search reads shorthand: `#work by next week`, `tomorrow p2`, `@sensitive p1 p2 p4`, `next week`
- deadline times: `by tom 16`, `by fri at 5pm`; shown on cards, editable in the detail
- nested projects: `#Work/Clients` creates/finds each level; project pages + Projects index
- sidebar lists every project under Projects (tasks) and Horizons (its own board); phones get a Projects tab
- `n` on a project page files the task into that project
- Horizons: Someday lane (undated or beyond a quarter) replaces “Outside this view”
- welcome screen on load when signed out: sign in or continue without login

### Changed
- removed the Today view (Horizons' Today lane covers it); app opens on Horizons; /today, /inbox redirect
- inline add bars removed from list pages
- Horizons uses the full width; list pages wider (60rem)

### Fixed
- deadline times leave amounts alone (`by fri 3.50`, `at 5 shops`); an invalid hour keeps the deadline
- search: `at 9`, `every …` and deadline cutoff times filter for real; `in 1 week` is one day; weekend correct on Sundays
- deadline date + time fit phone-width task view; /inbox and /today links keep `?task=`
- board scrolls inside itself instead of widening the page; a missing project's board is empty, not everything
- a later #project token no longer keeps the earlier project's id
- primary buttons readable in dark mode
- welcome screen blocks keys to the app behind it; never appears mid-session

## 2026-11-25

### Added
- `n` anywhere opens quick add in a centered modal (own draft)
- keys: `j`/`k` select task, `Enter` opens it, `e` completes it
- shorthand: `tom`, bare hours `at 18` / `at 09` / `at 1500` / `at 5` (= 17:00)
- edited titles parse shorthand (highlighted while typing, stripped on save)

### Changed
- task detail is a centered modal (bottom sheet on phones)
- quick-add time chip shows the resolved time
- modals trap Tab and return focus (keeps the j/k selection)

### Fixed
- title edits keep quoted text protected; `at 5.50` stays an amount
- unknown #name next to a time no longer clears the time; added repeats keep the task's date
