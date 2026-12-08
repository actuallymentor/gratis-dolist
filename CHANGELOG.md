# Changelog

## 2026-12-08

### Changed
- task detail redesigned: sheet + sidebar (writing left, properties on a tinted panel); phones fold properties under the notes
- dates set by typing (`tom at 5`, `fri at 4`) with a live reading, quick picks (Today/Tomorrow/Next week) and a calendar
- priority and project open menus (project menu filters when long); labels are chips with × and autocomplete
- unset fields read "Add date", "Add deadline", …; title and notes look like text until focused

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
