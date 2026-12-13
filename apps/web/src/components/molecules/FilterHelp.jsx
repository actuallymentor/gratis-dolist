import styled from 'styled-components'
import Modal from '../atoms/Modal'

const ROWS = [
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

const Body = styled.div`
    padding: 1.4rem 1.6rem;

    h2 { font-size: 1.2rem }
    > p { margin-top: .5rem; color: var(--muted) }
    h3 { font: 600 .78rem var(--font-body); text-transform: uppercase; letter-spacing: .05em; color: var(--muted); margin: 1.1rem 0 .45rem }
    dl { display: grid; grid-template-columns: 13rem 1fr; gap: .4rem 1rem; margin: 0 }
    dt { font-weight: 700; color: var(--accent-strong); font-size: .92rem }
    dd { margin: 0; font-size: .92rem }
    .bad { color: var(--bad) }
    footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; margin-top: 1.4rem }
    footer p { color: var(--muted); font-size: .85rem; flex: 1 1 14rem }
    button { min-height: 40px; padding: 0 1.2rem; border: 0; border-radius: 999px; cursor: pointer; background: var(--accent-strong); color: var(--page); font-weight: 600 }

    @media ( max-width: 480px ) { dl { grid-template-columns: 1fr; gap: 0 } dd { margin-bottom: .45rem } }
`

// A negating ! (before anything but a digit) in red, so it reads at a glance
const term_of = text => text.split( /(!(?=[^\d\s]))/ ).map( ( part, index ) => part === `!` ? <span key={ index } className="bad">!</span> : part )

/**
 * The filter bar's ⓘ: the syntax on one screen
 */
export default function FilterHelp( { on_close } ) {
    return <Modal on_close={ on_close } label="Filter syntax">
        <Body onKeyDown={ event => event.key === `Escape` && on_close() }>
            <h2>Filtering with shorthand</h2>
            <p>Type what you would type when adding a task. Terms combine with and; several priorities mean any of them. Put <b className="bad">!</b> in front of any term to flip it. Mixing and with or needs ( ).</p>
            { ROWS.map( ( [ title, rows ] ) => <section key={ title }>
                <h3>{ title }</h3>
                <dl>{ rows.map( ( [ term, text ] ) => [ <dt key={ term }>{ term_of( term ) }</dt>, <dd key={ `${ term }-d` }>{ text }</dd> ] ) }</dl>
            </section> ) }
            <footer>
                <p>Prefer buttons? The sliders button opens controls that write these terms for you.</p>
                <button type="button" autoFocus onClick={ on_close }>Got it</button>
            </footer>
        </Body>
    </Modal>
}
