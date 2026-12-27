import { useCallback, useEffect, useState } from 'react'
import { AppState, ScrollView, View } from 'react-native'
import { Link, useFocusEffect, useIsFocused } from 'expo-router'
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'
import { Check, Share2 } from 'lucide-react-native'
import { add_task, restore_task, update_task } from '@dolist/store'
import { use_store } from '@dolist/store/react'
import { shared_task } from '@dolist/app'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import RichText from '../atoms/RichText'
import T from '../atoms/T'
import Page, { BODY, Header } from '../molecules/Page'
import QuickAdd from '../molecules/QuickAdd'
import { flush } from '../../modules/dolist'
import { read_draft, write_draft } from '../../modules/drafts'
import { themed, use_theme } from '../../modules/theme'
import { toast } from '../../modules/toast'
import { use_app_store } from '../../stores/app'

// Pending shares are their own draft (survive navigation and a killed app), each until added or discarded
const SHARES = `shares`
const read_shares = () => {
    try {
        return JSON.parse( read_draft( SHARES ) || `[]` )
    } catch {
        return []
    }
}
const write_shares = shares => write_draft( SHARES, shares.length ? JSON.stringify( shares ) : `` )

// What another app just shared, taken once: { title, notes, source }, or null
const take_share = () => {
    try {
        const payloads = getSharedPayloads()
        if( !payloads.length ) return null
        const params = new URLSearchParams()

        // A shared file's address isn't its text
        if( payloads.every( ( { value } ) => value?.startsWith( `content://` ) ) ) {
            clearSharedPayloads()
            toast.error( `Dolist takes text and links, not files` )
            return null
        }
        payloads.forEach( ( { value, shareType } ) => value && params.set( shareType === `url` ? `url` : `text`, value ) )
        const task = shared_task( params )
        const share = task && { ...task, source: params.toString() }

        // On disk before the system forgets it: a kill right here loses nothing
        if( share ) write_shares( [ ...read_shares(), share ] )
        clearSharedPayloads()
        return share
    } catch {
        return null // unreadable: the app must still open
    }
}

// One share, one task: the id comes from the share itself, so a retry lands on the same task
const share_id = async source => `share-${ ( await digestStringAsync( CryptoDigestAlgorithm.SHA256, source ) ).slice( 0, 32 ) }`

const use_styles = themed( c => ( {
    share: { gap: 10, padding: 14, marginBottom: 18, borderWidth: 1, borderColor: c.accent, borderRadius: c.radius, backgroundColor: c.surface },
    label: { flexDirection: `row`, alignItems: `center`, gap: 6 },
    added: { flexDirection: `row`, alignItems: `center`, gap: 8 },
} ) )

/**
 * Capture-first screen: where the app opens, and where shares land.
 * One focused line, a quiet list of what just landed, and a separate card for content shared from another app
 * (never mixed into the draft, never parsed as grammar).
 */
export default function CapturePage() {

    const c = use_theme()
    const styles = use_styles()
    const store = use_store()
    const focused = useIsFocused()
    const welcomed = use_app_store( state => state.welcomed ) // the welcome screen lies over this one until then
    const [ added, set_added ] = useState( [] )
    const remember = title => set_added( list => [ title, ...list ].slice( 0, 5 ) )

    // One card at a time, oldest first
    const [ shares, set_shares ] = useState( read_shares )
    const share = shares[ 0 ] ?? null
    const set_share = next => set_shares( ( [ , ...rest ] ) => next ? [ next, ...rest ] : rest )
    const [ saving, set_saving ] = useState( false )
    useEffect( () => write_shares( shares ), [ shares ] )

    // It can arrive with the app already open here
    const receive = useCallback( () => {
        const incoming = take_share()
        if( incoming ) set_shares( list => [ ...list, incoming ] )
    }, [] )
    useFocusEffect( receive )
    useEffect( () => {
        const app = AppState.addEventListener( `change`, state => state === `active` && receive() )
        return () => app.remove()
    }, [ receive ] )

    const add_share = async () => {
        const title = share.title.trim()
        if( !title || saving ) return
        set_saving( true )
        const id = await share_id( share.source )
        const fields = { title, notes: share.notes || null }

        // This card's own earlier attempt (save failed): write the current edits into it.
        // Added before and kept (maybe edited since): leave it. Deleted since: bring it back
        const ours = share.attempt_id === id && store.hasRow( `tasks`, id )
        const exists = !ours && store.hasRow( `tasks`, id )
        const deleted = exists && !!store.getCell( `tasks`, id, `deleted_at` )
        if( ours ) update_task( store, id, fields )
        else if( deleted ) restore_task( store, id )
        else if( !exists ) add_task( store, { id, ...fields, notes: fields.notes || undefined } )
        set_share( { ...share, attempt_id: id } )
        try {
            await flush()
            remember( title )
            set_share( null )
            if( deleted ) toast( `Brought back from deleted` )
            else if( exists ) toast( `Already in your tasks` )
        } catch {
            toast.error( `Couldn't save it on this device. Try again once storage frees up.` )
        } finally {
            set_saving( false )
        }
    }

    return <Page>
        <ScrollView contentContainerStyle={ BODY } keyboardShouldPersistTaps="handled">
            <Header title="Add a task" />

            { share && <View style={ styles.share }>
                <View style={ styles.label }><Share2 size={ 15 } strokeWidth={ 1.5 } color={ c.muted } /><T tone="muted" size={ 14 }>Shared with Dolist</T></View>
                <Input value={ share.title } label="Shared task title" onChangeText={ title => set_share( { ...share, title } ) } />
                { !!share.notes && <T tone="muted" size={ 14 } numberOfLines={ 6 }>{ share.notes }</T> }
                <View style={ { flexDirection: `row`, flexWrap: `wrap`, gap: 8 } }>
                    <Button kind="primary" busy={ saving } onPress={ add_share }>Add shared task</Button>
                    <Button onPress={ () => set_share( null ) }>Discard</Button>
                </View>
            </View> }

            { /* Remounted per visit, so the keyboard comes up every time this tab opens */ }
            <QuickAdd key={ focused } autofocus={ focused && welcomed && !share } placeholder="What's on your mind?" on_added={ remember } />

            { added.length > 0 && <View style={ { gap: 7, marginTop: 18 } } accessibilityLabel="Just added">
                { added.map( ( title, index ) => <View key={ `${ index }-${ title }` } style={ styles.added }><Check size={ 17 } strokeWidth={ 1.5 } color={ c.accent } /><T tone="muted" style={ { flexShrink: 1 } }><RichText text={ title } /></T></View> ) }
            </View> }
            <T tone="muted" size={ 15 } style={ { marginTop: 22 } }>Everything lands in <Link href="/triage" style={ { color: c.accent_strong, textDecorationLine: `underline` } }>Triage</Link>.</T>
        </ScrollView>
    </Page>
}
