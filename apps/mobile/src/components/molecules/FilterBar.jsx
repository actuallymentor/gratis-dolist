import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Info, ListFilter, SlidersHorizontal, X } from 'lucide-react-native'
import { MAX_QUERY } from '@dolist/core'
import { cycle_mode, FILTER_KEYS, FILTER_ROWS, mode_of, project_tree, replace_term, segments_of, set_mode, suggestions, term_at } from '@dolist/app'
import { use_labels, use_projects } from '@dolist/store/react'
import HeaderButton from '../atoms/HeaderButton'
import IconButton from '../atoms/IconButton'
import ShorthandField from '../atoms/ShorthandField'
import T from '../atoms/T'
import FilterHelp from './FilterHelp'
import { themed } from '../../modules/theme'

const use_styles = themed( c => ( {
    wrap: { gap: 8, marginBottom: 14 },
    bar: { flexDirection: `row`, alignItems: `center`, minHeight: 46, paddingLeft: 12, paddingRight: 4, borderWidth: 1, borderColor: c.line, borderRadius: c.radius, backgroundColor: c.surface },
    focused: { borderColor: c.accent },
    list: { padding: 5, borderWidth: 1, borderColor: c.line, borderRadius: c.radius, backgroundColor: c.surface },
    option: { flexDirection: `row`, alignItems: `center`, gap: 12, minHeight: 44, paddingHorizontal: 10, borderRadius: c.radius_sm },
    pressed: { backgroundColor: c.accent_tint },
    key: { minWidth: 46, height: 40, paddingHorizontal: 12, alignItems: `center`, justifyContent: `center`, borderWidth: 1, borderColor: c.line, borderRadius: c.radius_sm, backgroundColor: c.surface },
    panel: { gap: 10, padding: 12, borderWidth: 1, borderColor: c.line, borderRadius: c.radius, backgroundColor: c.surface },
    row: { flexDirection: `row`, flexWrap: `wrap`, alignItems: `center`, gap: 8 },
    seg: { flexDirection: `row`, borderWidth: 1, borderColor: c.line, borderRadius: c.radius_sm, overflow: `hidden` },
    mode: { minHeight: 38, minWidth: 52, paddingHorizontal: 12, alignItems: `center`, justifyContent: `center` },
    mode_any: { backgroundColor: c.sunk },
    mode_has: { backgroundColor: c.accent_strong },
    mode_lacks: { backgroundColor: c.bad },
    chip: { minHeight: 38, minWidth: 48, paddingHorizontal: 12, alignItems: `center`, justifyContent: `center`, borderWidth: 1, borderColor: c.line, borderRadius: 999 },
    chip_has: { backgroundColor: c.accent_strong, borderColor: `transparent` },
    chip_lacks: { borderColor: c.bad },
} ) )

/**
 * The view's Filter button (in the Page header).
 * @param {{ filter: ReturnType<import('../../hooks/use_filter').use_filter> }} props
 */
export const FilterButton = ( { filter } ) => {
    const { open, set_open, search, differs, commit } = filter

    // The badge means "you narrowed this view": a view's own default (Triage) doesn't count
    const count = differs ? search.terms : 0
    return <HeaderButton icon={ ListFilter } label="Filter" active={ open || count > 0 } count={ count } onPress={ () => {
        commit()
        set_open( !open )
    } }
    >Filter</HeaderButton>
}

// The controls add and remove plain terms: next to operators or groups that could change the meaning, so they step aside
const Controls = ( { q, set_q, combined } ) => {

    const styles = use_styles()
    if( combined ) return <View style={ styles.panel }><T tone="muted" size={ 14 }>This query uses and / or / ( ). Edit it as text; the controls only build plain term lists.</T></View>

    return <View style={ styles.panel }>
        { FILTER_ROWS.map( ( [ base, label, [ has, lacks ] ] ) => <View key={ base } style={ styles.row }>
            <T size={ 15 } style={ { width: 84 } }>{ label }</T>
            <View style={ styles.seg }>
                { [ [ `any`, `Any` ], [ `has`, has ], [ `lacks`, lacks ] ].map( ( [ mode, text ] ) => {
                    const on = mode_of( q, base ) === mode
                    return <Pressable key={ mode } style={ [ styles.mode, on && styles[ `mode_${ mode }` ] ] } onPress={ () => set_q( set_mode( q, base, mode ) ) }
                        accessibilityRole="button" accessibilityLabel={ `${ label }: ${ text }` } accessibilityState={ { selected: on } }
                    ><T size={ 14 } weight={ on ? 700 : 400 } tone={ on && mode !== `any` ? `page` : `fg` }>{ text }</T></Pressable>
                } ) }
            </View>
        </View> ) }
        <View style={ styles.row }>
            <T size={ 15 } style={ { width: 84 } }>Priority</T>
            { [ 1, 2, 3, 4 ].map( n => {
                const mode = mode_of( q, `p${ n }` )
                return <Pressable key={ n } style={ [ styles.chip, styles[ `chip_${ mode }` ] ] } onPress={ () => set_q( cycle_mode( q, `p${ n }` ) ) }
                    accessibilityRole="button" accessibilityLabel={ `Priority ${ n }: ${ { any: `any`, has: `only`, lacks: `not` }[ mode ] }` }
                ><T size={ 14 } tone={ { has: `page`, lacks: `bad` }[ mode ] ?? `fg` } style={ mode === `lacks` && { textDecorationLine: `line-through` } }>p{ n }</T></Pressable>
            } ) }
            <T tone="muted" size={ 13 }>Tap: only → not → any</T>
        </View>
    </View>
}

// Read-only highlighted query for the collapsed summary
const Highlighted = ( { value, spans } ) => segments_of( value, spans ).map( ( { text, span }, index ) =>
    <T key={ index } tone={ !span ? `fg` : span.type === `not` || span.type === `error` ? `bad` : span.unknown || span.type === `paren` ? `muted` : `accent_strong` } size={ 15 } weight={ 600 }>{ text }</T> )

/**
 * A view's shorthand filter: a summary line until opened, then a highlighted field with suggestions, the keys a phone
 * keyboard hides, an ⓘ syntax sheet and optional controls that only write text.
 * @param {object} props
 * @param {ReturnType<import('../../hooks/use_filter').use_filter>} props.filter
 * @param {number} [props.shown] - tasks the filter lets through (with total: "12 of 40")
 * @param {number} [props.total]
 * @param {boolean} [props.always_open] - Search: the field is the page
 * @param {string} [props.label] - accessible name of the field
 * @param {boolean} [props.compact] - a Horizons lane: no icon, tally or ⓘ
 */
export default function FilterBar( { filter, shown, total, always_open = false, label = `Filter`, placeholder = `Filter… try #work, p1, !has:deadline`, compact = false, ...field_props } ) {

    const styles = use_styles()
    const { q, set_q, commit, fallback, differs, search } = filter
    const open = always_open || filter.open

    const projects = use_projects()
    const labels = use_labels()
    const tree = useMemo( () => project_tree( projects ), [ projects ] )
    const label_names = useMemo( () => labels.map( ( { name } ) => name ), [ labels ] )

    const input = useRef( null )
    const [ caret, set_caret ] = useState( null ) // null = no suggestions
    const [ help, set_help ] = useState( false )
    const [ controls, set_controls ] = useState( false )
    const [ focused, set_focused ] = useState( false )

    // Search opens with the last search selected. Only if there is one: Android selects at the next redraw,
    // which in an empty field is your first letter, and the second one would replace it. Coming back to fix a typo keeps it all
    const [ select_all, set_select_all ] = useState( () => always_open && !!q )

    const term = caret === null ? null : term_at( q, caret )
    const options = term ? suggestions( term.text, { projects: tree, labels: label_names } ) : []

    // Buttons write at once; typing waits for a pause (use_filter)
    const apply = value => {
        set_q( value )
        commit()
    }

    // A picked suggestion or key moves the caret once the new text is in
    const pending_caret = useRef( null )
    useEffect( () => {
        if( pending_caret.current === null ) return
        const position = pending_caret.current
        pending_caret.current = null
        input.current?.setSelection?.( position, position )
    } )
    const write_at = ( text, position ) => {
        pending_caret.current = position
        set_caret( position )
        set_q( text )
    }

    // Opened on an existing query: start a fresh term, so typing never glues onto the last one
    useEffect( () => {
        if( always_open || !open || !q || /\s$/.test( q ) ) return
        write_at( `${ q } `, q.length + 1 )
    }, [ open ] ) // once per opening, not per keystroke

    const pick = option => {
        const next = replace_term( q, term, option.insert )
        write_at( next.text, next.caret )
    }

    // Keys insert at the caret, spaced off a previous word; a pending ! joins: ! then has: = !has:
    const insert = key => {
        const at = caret ?? q.length
        const spaced = at > 0 && !/(?:^|\s)!*$/.test( q.slice( 0, at ) ) ? ` ${ key }` : key
        write_at( q.slice( 0, at ) + spaced + q.slice( at ), at + spaced.length )
    }

    // Done on a half-typed #project, @label, ! or has: takes the first suggestion, as Enter does on the web
    const done = () => {
        if( options.length && /^(?:!|#|@|has:)/i.test( term.text ) ) return pick( options[ 0 ] )
        input.current?.blur()
        commit()
        if( !always_open ) filter.set_open( false )
    }

    const reset = <T tone="accent_strong" size={ 15 } accessibilityRole="button" onPress={ () => apply( fallback ) } style={ { textDecorationLine: `underline` } }>{ fallback ? `Reset` : `Clear` }</T>

    if( !open && !q && !differs ) return null

    if( !open ) return <View style={ [ styles.wrap, styles.row ] }>
        { q
            ? <T tone="muted" size={ 15 } onPress={ () => filter.set_open( true ) } accessibilityRole="button" accessibilityLabel={ `Edit filter ${ q }` }>
                { total !== undefined && `Showing ${ shown } of ${ total }: ` }<Highlighted value={ q } spans={ search.spans } />
            </T>
            : <T tone="muted" size={ 15 }>Showing all { total }, default filter off</T> }
        { differs && reset }
    </View>

    return <View style={ styles.wrap }>
        <View style={ [ styles.bar, focused && styles.focused ] }>
            <ShorthandField ref={ input } value={ q } spans={ search.spans } placeholder={ placeholder } label={ label } maxLength={ MAX_QUERY }
                autoFocus autoCapitalize="none" autoCorrect={ false } spellCheck={ false } returnKeyType="done" submitBehavior="submit" selectTextOnFocus={ select_all }
                onChangeText={ set_q }
                onSelectionChange={ ( { nativeEvent: { selection } } ) => set_caret( selection.end ) }
                onFocus={ () => set_focused( true ) }
                onBlur={ () => {
                    set_focused( false )
                    set_select_all( false )
                    set_caret( null )
                    commit()
                } }
                onSubmitEditing={ done }
                { ...field_props }
            />
            { !compact && total !== undefined && <T tone="faint" size={ 13 } style={ { paddingHorizontal: 4 } }>{ shown } of { total }</T> }
            { differs && <IconButton icon={ X } size={ 17 } label={ fallback ? `Reset filter` : `Clear filter` } onPress={ () => apply( fallback ) } /> }
            { !compact && <IconButton icon={ Info } label="Filter syntax" onPress={ () => set_help( true ) } /> }
            <IconButton icon={ SlidersHorizontal } label="Filter controls" active={ controls } onPress={ () => set_controls( !controls ) } />
        </View>

        { focused && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={ false } contentContainerStyle={ { gap: 7 } }>
            { FILTER_KEYS.map( key => <Pressable key={ key } style={ styles.key } onPress={ () => insert( key ) } accessibilityRole="button" accessibilityLabel={ `Insert ${ key }` }><T tone="accent_strong" weight={ 700 }>{ key }</T></Pressable> ) }
        </ScrollView> }

        { focused && options.length > 0 && <View style={ styles.list } accessibilityLabel="Suggestions">
            { options.map( option => <Pressable key={ option.insert } onPress={ () => pick( option ) } style={ ( { pressed } ) => [ styles.option, pressed && styles.pressed ] } accessibilityRole="button">
                <T tone={ option.insert.startsWith( `!` ) ? `bad` : `accent_strong` } weight={ 700 } style={ { minWidth: 110 } }>{ option.insert }</T>
                <T tone="muted" size={ 14 } style={ { flexShrink: 1 } }>{ option.hint }</T>
            </Pressable> ) }
        </View> }

        { search.errors?.[ 0 ] && <T tone="bad" size={ 14 }>{ search.errors[ 0 ].message }</T> }
        { controls && <Controls q={ q } set_q={ apply } combined={ search.spans.some( ( { type } ) => [ `op`, `paren`, `error` ].includes( type ) ) } /> }
        { help && <FilterHelp on_close={ () => set_help( false ) } /> }
    </View>
}
