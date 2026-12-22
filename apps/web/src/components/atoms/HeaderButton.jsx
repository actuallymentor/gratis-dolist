import styled from 'styled-components'

/**
 * Quiet pill for a Page header's actions (Filter, Sort): tinted while open (`aria-expanded`) or in use (`data-active`).
 */
export default styled.button`
    display: inline-flex; align-items: center; gap: .4rem; min-height: 36px; padding: 0 .8rem;
    border: 1px solid transparent; border-radius: 999px; background: none; color: var(--muted); font-size: .9rem; cursor: pointer;
    transition: background 160ms var(--ease), color 160ms var(--ease);

    &:hover, &[aria-expanded="true"], &[data-active] { background: var(--accent-tint); color: var(--accent-strong) }
    .count { min-width: 1.2rem; height: 1.2rem; padding: 0 .3rem; border-radius: 999px; display: grid; place-items: center; background: var(--accent-strong); color: var(--page); font-size: .72rem; font-weight: 700 }
`
