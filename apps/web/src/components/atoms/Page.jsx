import styled from 'styled-components'

const Wrap = styled.main`
    max-width: ${ ( { $wide } ) => $wide ? `none` : `60rem` };
    min-width: 0; margin: 0 auto;
    padding: 2rem ${ ( { $wide } ) => $wide ? `1.5rem` : `1rem` } 6rem;

    header { display: flex; align-items: baseline; gap: .75rem; margin-bottom: 1.5rem }
    > header { flex-wrap: wrap } /* a long title keeps its line, actions drop below */
    > header > .actions { display: flex; gap: .25rem; margin-left: auto; align-self: center }
    h1 { min-width: 0; overflow-wrap: anywhere; font-size: 1.625rem }
    header p { color: var(--muted); font-size: .9rem }
`

// Page frame: title, optional subtitle, optional header actions (right-aligned), content
export default function Page( { title, subtitle, actions, wide, children } ) {
    return <Wrap $wide={ wide }>
        <header>
            <h1>{ title }</h1>
            { subtitle && <p>{ subtitle }</p> }
            { actions && <div className="actions">{ actions }</div> }
        </header>
        { children }
    </Wrap>
}
