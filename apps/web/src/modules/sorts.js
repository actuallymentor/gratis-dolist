import { AlarmClock, ArrowDownAZ, CalendarDays, CalendarPlus, Flag, Hash, History } from 'lucide-react'

// What a board can be sorted by, in menu order. ids are core sorts (see SORTS in @dolist/core recipes)
export const SORT_OPTIONS = [
    { id: `due`, name: `Due date`, icon: CalendarDays },
    { id: `deadline`, name: `Deadline`, icon: AlarmClock },
    { id: `priority`, name: `Priority`, icon: Flag },
    { id: `project`, name: `Project`, icon: Hash },
    { id: `title`, name: `Title`, icon: ArrowDownAZ },
    { id: `newest`, name: `Newest first`, icon: CalendarPlus },
    { id: `oldest`, name: `Oldest first`, icon: History },
]
