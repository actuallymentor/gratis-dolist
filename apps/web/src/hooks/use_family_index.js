import { useMemo } from 'react'
import { family_index } from '@dolist/core'
import { use_tasks } from '@dolist/store/react'

// Parent / child lookups over all tasks, rebuilt only when tasks change
export const use_family_index = () => {
    const tasks = use_tasks( { include_completed: true } ) // completed subtasks count toward a card's 1/3
    return useMemo( () => family_index( tasks ), [ tasks ] )
}
