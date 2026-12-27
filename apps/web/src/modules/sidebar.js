import { normalize_layout } from '@dolist/app'

// The sidebar layout's home on the web: localStorage, per device (rules: @dolist/app sidebar)
const KEY = `dolist:sidebar`

export const read_layout = () => {
    try {
        return normalize_layout( JSON.parse( localStorage.getItem( KEY ) || `{}` ) )
    } catch {
        return normalize_layout()
    }
}

export const write_layout = layout => {
    try {
        localStorage.setItem( KEY, JSON.stringify( layout ) )
    } catch { /* private mode: lasts for this session */ }
}
