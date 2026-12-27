import { AlarmClock, ArrowDownAZ, CalendarDays, CalendarPlus, Flag, Hash, History } from 'lucide-react-native'
import { SORTS } from '@dolist/app'

// The shared sorts, with this app's icons
const ICONS = { due: CalendarDays, deadline: AlarmClock, priority: Flag, project: Hash, title: ArrowDownAZ, newest: CalendarPlus, oldest: History }
export const SORT_OPTIONS = SORTS.map( sort => ( { ...sort, icon: ICONS[ sort.id ] } ) )
