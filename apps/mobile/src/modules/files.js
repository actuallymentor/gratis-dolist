import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'

/**
 * Hands JSON to the system's share sheet as a file: save it, mail it, AirDrop it.
 * @param {string} name - file name
 * @param {object|string} json
 */
export const share_json = async ( name, json ) => {
    const file = new File( Paths.cache, name )
    if( file.exists ) file.delete()
    file.create()
    await file.write( typeof json === `string` ? json : JSON.stringify( json, null, 2 ) )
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
