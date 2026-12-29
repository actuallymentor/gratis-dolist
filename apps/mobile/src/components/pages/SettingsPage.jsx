import { useRef, useState } from 'react'
import { View } from 'react-native'
import { useIsFocused, useRouter } from 'expo-router'
import { Info, ChevronRight, Download, PanelBottom, RefreshCw, SunMoon, Upload } from 'lucide-react-native'
import { from_todoist } from '@dolist/core'
import { fetch_todoist } from '@dolist/app'
import { export_json, import_json, import_todoist } from '@dolist/store'
import { use_store } from '@dolist/store/react'
import FormScroll from '../atoms/FormScroll'
import GrammarHelp from '../molecules/GrammarHelp'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import Row, { Rows } from '../atoms/Row'
import Sheet, { SheetItem } from '../atoms/Sheet'
import T from '../atoms/T'
import Page, { BODY, Header } from '../molecules/Page'
import SaveFile from '../molecules/SaveFile'
import SyncRows from '../molecules/SyncRows'
import ConnectionRows from '../molecules/ConnectionRows'
import TabSettings from '../molecules/TabSettings'
import { flush } from '../../modules/dolist'
import { pick_json } from '../../modules/files'
import { apply_theme, read_theme } from '../../modules/theme'
import { toast } from '../../modules/toast'
import { apply_update, build_name, check_new_app, fetch_update, get_new_app, use_update_ready } from '../../modules/updates'
import { use_app_store } from '../../stores/app'

const THEMES = { system: `Match system`, light: `Light`, dark: `Dark` }

export default function SettingsPage() {

    const router = useRouter()
    const store = use_store()
    const [ sheet, set_sheet ] = useState( null ) // `theme` | `tabs`
    const [ theme, set_theme ] = useState( read_theme )
    const [ token, set_token ] = useState( `` )
    const [ importing, set_importing ] = useState( false )

    const change_theme = value => {
        set_theme( value )
        apply_theme( value )
        set_sheet( null )
    }

    // Everything unsent is on disk before the app restarts into the new version
    const [ updating, set_updating ] = useState( false )
    const [ update_note, set_update_note ] = useState( `Updates install by themselves. Use this if something looks stale.` )
    const here = useRef( true )
    here.current = useIsFocused()
    const session_id = use_app_store( state => state.account?.session_id )
    const update_ready = use_update_ready()
    const new_app = use_app_store( state => state.new_app )
    const update = async () => {
        set_updating( true )
        let ready = update_ready
        try {
            ready ||= await fetch_update()
            if( ready ) {

                // Moved on while it downloaded, maybe typing: the next start applies it
                if( here.current ) await apply_update()
                return
            }
            set_update_note( await check_new_app() ? `See above.` : `You have the latest version.` )
        } catch {
            toast.error( ready ? `Couldn't restart into the new version. It opens the next time you start Dolist.` : `Couldn't update. Try again once you're connected.` )
        } finally {
            set_updating( false )
        }
    }

    const [ file, set_file ] = useState( null ) // an export waiting for its destination
    const export_data = () => set_file( { name: `dolist-${ new Date().toISOString().slice( 0, 10 ) }.json`, json: export_json( store ) } )

    const import_file = async () => {
        try {
            const json = await pick_json()
            if( !json ) return

            // Accept both our own export and a raw Todoist export (scripts/todoist-export.mjs)
            if( json.app !== `dolist` && json.tasks && json.projects ) await import_todoist( store, from_todoist( json ) )
            else await import_json( store, json )
            await flush()
            toast( `Imported` )
        } catch ( error ) {
            toast.error( `Import failed: ${ error.message }` )
        }
    }

    // Token is used once and dropped; nothing about it is persisted or logged
    const import_from_todoist = async () => {
        if( !token.trim() || importing ) return
        set_importing( true )
        try {
            const raw = await fetch_todoist( token.trim() )
            const result = await import_todoist( store, from_todoist( raw ) )
            await flush()
            toast( `Imported ${ result?.tasks ?? raw.tasks.length } tasks from Todoist` )
        } catch ( error ) {
            toast.error( error.message )
        } finally {
            set_token( `` )
            set_importing( false )
        }
    }

    const open = to => <Button icon={ ChevronRight } onPress={ () => router.push( to ) }>Open</Button>

    return <Page>
        <FormScroll contentContainerStyle={ BODY }>
            <Header title="Settings" />

            <Rows>
                <Row title="Theme" note={ THEMES[ theme ] } action={ <Button icon={ SunMoon } label="Change theme" onPress={ () => set_sheet( `theme` ) }>Change</Button> } />
                <Row title="Tab bar" note="Show, hide and reorder its items." action={ <Button icon={ PanelBottom } onPress={ () => set_sheet( `tabs` ) }>Customize</Button> } />
                { new_app && <Row
                    title={ new_app.version ? `Dolist ${ new_app.version } is out` : `New version needed` }
                    note={ `${ new_app.too_old ? `This one is too old to update itself. ` : `` }${ new_app.url ? `Install it over this one, your tasks stay.` : `Couldn't find a download right now, check again later.` }` }
                    action={ new_app.url && <Button icon={ Download } kind="primary" onPress={ () => get_new_app( new_app ) }>{ new_app.label }</Button> }
                /> }
                <Row title="Update app" note={ update_ready ? `A new version is ready. It opens the next time you start Dolist, or now.` : update_note } action={ <Button icon={ RefreshCw } kind={ update_ready ? `primary` : undefined } busy={ updating } onPress={ update }>Update</Button> } />
            </Rows>

            { /* Another sign-in starts clean: no backup of the last account still waiting to be saved */ }
            <SyncRows key={ session_id } />
            <ConnectionRows key={ `connections-${ session_id }` } />

            <Rows title="Your data">
                <Row title="Completed tasks" note="History, with reopen." action={ open( `/completed` ) } />
                <Row title="Labels" note="Every label and its tasks." action={ open( `/labels` ) } />
                <Row title="Export" note="Everything, as one JSON file." action={ <Button icon={ Download } onPress={ export_data }>Export</Button> } />
                <Row title="Import file" note="A Dolist export or a Todoist export. Merges, never deletes." action={ <Button icon={ Upload } onPress={ import_file }>Choose</Button> } />
                <Row title="Import from Todoist" note="Paste your API token (Todoist → Settings → Integrations → Developer). Used once, never stored.">
                    <View style={ { flexDirection: `row`, gap: 8, alignItems: `center` } }>
                        <Input value={ token } label="Todoist API token" placeholder="API token" secureTextEntry autoCapitalize="none" autoCorrect={ false } onChangeText={ set_token } style={ { flex: 1 } } />
                        <Button busy={ importing } disabled={ !token.trim() } onPress={ import_from_todoist }>Import</Button>
                    </View>
                </Row>
            </Rows>

            <Rows title="Help">
                <Row title="Shorthand" note="Dates, repeats, priorities, projects and labels in one line." action={ <Button icon={ Info } label="Shorthand help" onPress={ () => set_sheet( `help` ) }>Show</Button> } />
            </Rows>

            <T tone="faint" size={ 13 }>Build { build_name() }</T>
        </FormScroll>

        { sheet === `theme` && <Sheet label="Theme" title="Theme" on_close={ () => set_sheet( null ) }>
            { Object.entries( THEMES ).map( ( [ value, label ] ) => <SheetItem key={ value } selected={ value === theme } on_press={ () => change_theme( value ) }>{ label }</SheetItem> ) }
        </Sheet> }
        { sheet === `help` && <GrammarHelp on_close={ () => set_sheet( null ) } /> }
        { file && <SaveFile file={ file } on_close={ () => set_file( null ) } /> }
        { sheet === `tabs` && <TabSettings on_close={ () => set_sheet( null ) } /> }
    </Page>
}
