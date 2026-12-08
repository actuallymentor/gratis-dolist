import { useState } from 'react'
import styled from 'styled-components'
import FamilyCard, { FamilyIndex } from './FamilyCard'

// Cards rendered before "Show more" (keeps long lists light, plan §5)
const PAGE = 100

const List = styled.div`
    display: grid; gap: .45rem;

    .more { all: unset; cursor: pointer; min-height: 44px; text-align: center; color: var(--muted); font-size: .9rem; border-radius: var(--radius-sm) }
    .more:hover, .more:focus-visible { background: var(--sunk); color: var(--fg) }
`

// Plain vertical list of family entries (Triage, projects, labels, Search); see core families.js
export default function TaskList( { entries, index, today, on_complete, on_open, on_move, empty } ) {

    const [ limit, set_limit ] = useState( PAGE )
    if( !entries.length ) return empty || null

    return <FamilyIndex.Provider value={ index }><List role="list">
        { entries.slice( 0, limit ).map( entry => <div role="listitem" key={ entry.task.id }>
            <FamilyCard entry={ entry } today={ today } on_complete={ on_complete } on_open={ on_open } on_move={ on_move } />
        </div> ) }
        { entries.length > limit && <button className="more" onClick={ () => set_limit( limit + PAGE * 5 ) }>
            Show { Math.min( PAGE * 5, entries.length - limit ) } more of { entries.length - limit }
        </button> }
    </List></FamilyIndex.Provider>
}
