// What a board can be sorted by, in menu order. ids are core sorts (see SORTS in @dolist/core recipes)
export const SORTS = [
    { id: `due`, name: `Due date` },
    { id: `deadline`, name: `Deadline` },
    { id: `priority`, name: `Priority` },
    { id: `project`, name: `Project` },
    { id: `title`, name: `Title` },
    { id: `newest`, name: `Newest first` },
    { id: `oldest`, name: `Oldest first` },
]

// undefined for a sort this version doesn't know (synced from a newer one)
export const sort_by_id = id => SORTS.find( sort => sort.id === id )
