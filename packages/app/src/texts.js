// Copy both apps show, so the shorthand is explained the same way everywhere

// Triage starts here: nothing dated yet (projects welcome)
export const TRIAGE_QUERY = `!has:due !has:deadline`

// Quick add, one line per rule
export const GRAMMAR_HELP = [
    [ `fri`, `Scheduled date: today, tom(orrow), mon…sun, 12 nov, in 3 days, next week` ],
    [ `by fri`, `Deadline (inclusive). before fri = the day before. by tom 16 = with a time` ],
    [ `at 3pm`, `Time: at 18, at 09:30, at 1500, at 5 (= 17:00)` ],
    [ `every week`, `Repeats from the scheduled date. every! = from completion` ],
    [ `!1 … !4`, `Priority (p1 … p4 also work)` ],
    [ `#home`, `Project (Enter twice creates a new one). #Work/Clients nests, #"Two words" for spaces` ],
    [ `@errands`, `Label` ],
    [ `"by the sea"`, `Quoted text stays in the title` ],
]

// Search and every view's filter read the same shorthand as a query
export const SEARCH_HELP = [
    [ `#work by fri`, `In Work (or a subproject), deadline by Friday` ],
    [ `tomorrow p2`, `Scheduled or due tomorrow, priority 2` ],
    [ `@call p1 p2`, `Labelled call, priority 1 or 2` ],
    [ `has:deadline`, `Has a deadline (also has:due, has:project, has:label, has:time)` ],
    [ `!#work !recurring`, `! flips any term: outside Work, one-off only. !p1 or !!1 = not priority 1` ],
    [ `(has:due p2) or (#work p3)`, `Combine with and / && and or / ||; mixing them needs ( ). !( … ) flips a group` ],
]

// The filter bar's full syntax sheet: [ title, [ term, meaning ][] ]
export const FILTER_HELP = [
    [ `Terms`, [
        [ `#work`, `In Work or one of its subprojects` ],
        [ `@errands`, `Labelled errands` ],
        [ `p1 · !1`, `Priority 1 (p1 p2 = either)` ],
        [ `recurring`, `Repeating tasks` ],
        [ `today · fri · next week`, `Scheduled or due then` ],
        [ `by fri`, `Deadline on or before Friday` ],
        [ `words`, `Anything else matches title and notes` ],
    ] ],
    [ `has:`, [
        [ `has:project`, `Filed in any project` ],
        [ `has:due`, `Has a scheduled date (has:date works too)` ],
        [ `has:deadline`, `Has a deadline` ],
        [ `has:label · has:time · has:notes`, `Has labels · a time · notes` ],
        [ `has:parent`, `Is a subtask (!has:parent = top-level tasks only)` ],
    ] ],
    [ `Not`, [
        [ `!#work`, `Everything outside Work` ],
        [ `!has:deadline`, `No deadline` ],
        [ `!recurring`, `One-off tasks only` ],
        [ `!p1 · !!1`, `Anything but priority 1 (a bare !1 is still priority 1)` ],
    ] ],
    [ `Combine`, [
        [ `p2 or p3 · p2 || p3`, `Either` ],
        [ `has:due and p3 · &&`, `Both (a space between terms means and too)` ],
        [ `(has:due p2) or (#work p3)`, `Groups: put and / or between them` ],
        [ `!(#work p1)`, `Everything except that group` ],
        [ `"rock and roll"`, `Quote to search for the words and / or` ],
    ] ],
]

// Settings → Sync, by sync_status
export const SYNC_STATUS = {
    off: `Not syncing`,
    connecting: `Connecting…`,
    synced: `Synced`,
    offline: `Offline. Changes stay on this device and sync when you're back.`,
    signed_out: `This device was signed out. Your tasks are still here.`,
    other_account: `Not syncing: the tasks on this device belong to another account.`,
}

// GUI rows: each writes one has:/recurring term (Any = absent)
export const FILTER_ROWS = [
    [ `has:due`, `Date`, [ `Has`, `Lacks` ] ],
    [ `has:deadline`, `Deadline`, [ `Has`, `Lacks` ] ],
    [ `has:project`, `Project`, [ `Has`, `Lacks` ] ],
    [ `has:label`, `Labels`, [ `Has`, `Lacks` ] ],
    [ `recurring`, `Repeats`, [ `Yes`, `No` ] ],
    [ `has:parent`, `Subtask`, [ `Yes`, `No` ] ],
]

// Keys above the phone keyboard: # and @ are deep in iOS's layers
export const FILTER_KEYS = [ `!`, `#`, `@`, `has:` ]
