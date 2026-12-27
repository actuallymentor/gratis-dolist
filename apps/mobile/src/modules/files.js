import { Platform } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'

// Android's picker opens where apps may not save (the top of the storage), so point it at Documents
const DOCUMENTS = Platform.OS === `android` ? `content://com.android.externalstorage.documents/document/primary%3ADocuments` : undefined

const text_of = json => typeof json === `string` ? json : JSON.stringify( json, null, 2 )

/**
 * Writes JSON into a folder the user picks.
 * @param {string} name - file name
 * @param {object|string} json
 * @returns {Promise<boolean>} false when they picked none
 */
export const save_json = async ( name, json ) => {
    const folder = await Directory.pickDirectoryAsync( DOCUMENTS ).catch( error => {
        if( /cancel/i.test( `${ error.code } ${ error.message }` ) ) return null
        throw error
    } )
    if( !folder ) return false

    // Half a backup looks like a whole one: a failed write leaves nothing behind
    const file = folder.createFile( name, `application/json` )
    try {
        await file.write( text_of( json ) )
    } catch ( error ) {
        try {
            file.delete()
        } catch { /* the write's error is the one to show */ }
        throw error
    }
    return true
}

/**
 * Hands JSON to the system's share sheet as a file: save it, mail it, AirDrop it.
 * @param {string} name - file name
 * @param {object|string} json
 */
export const share_json = async ( name, json ) => {
    const file = new File( Paths.cache, name )
    if( file.exists ) file.delete()
    file.create()
    await file.write( text_of( json ) )
    await shareAsync( file.uri, { mimeType: `application/json`, UTI: `public.json`, dialogTitle: name } )
}

/**
 * Lets the user pick a JSON file.
 * @returns {Promise<object|null>} its content, null when cancelled
 */
export const pick_json = async () => {
    // Some file apps don't know JSON's type, so any file can be picked and the content decides
    const { canceled, assets } = await DocumentPicker.getDocumentAsync( { type: [ `application/json`, `*/*` ], copyToCacheDirectory: true } )
    if( canceled ) return null
    return JSON.parse( await new File( assets[ 0 ].uri ).text() )
}
