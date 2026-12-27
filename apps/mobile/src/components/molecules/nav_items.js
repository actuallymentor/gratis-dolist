import { AtSign, CircleCheck, Columns3, FolderTree, ListFilter, Plus, Search, Settings } from 'lucide-react-native'

/**
 * Tab bar items by key (order + visibility per device: stores/app `tabs`), the same keys as the web app's sidebar.
 * Labels and Completed start out of the bar (Settings links to them), as on the web's phone layout.
 */
export const NAV_ITEMS = {
    add: { label: `Add task`, Icon: Plus },
    triage: { to: `/triage`, label: `Triage`, Icon: ListFilter },
    horizons: { to: `/horizons`, label: `Horizons`, Icon: Columns3 },
    projects: { to: `/projects`, label: `Projects`, Icon: FolderTree },
    labels: { to: `/labels`, label: `Labels`, Icon: AtSign },
    search: { to: `/search`, label: `Search`, Icon: Search },
    completed: { to: `/completed`, label: `Completed`, Icon: CircleCheck },
    settings: { to: `/settings`, label: `Settings`, Icon: Settings, pinned: true },
}
