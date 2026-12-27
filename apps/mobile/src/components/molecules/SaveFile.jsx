import { FolderDown, Share2 } from 'lucide-react-native'
import Sheet, { SheetItem } from '../atoms/Sheet'
import { save_json, share_json } from '../../modules/files'
import { toast } from '../../modules/toast'

/**
 * Where a file goes: a folder on this phone, or another app.
 * @param {{ file: { name: string, json: object|string }, on_close: Function }} props
 */
export default function SaveFile( { file: { name, json }, on_close } ) {

    const run = action => async () => {
        on_close()
        try {
            const saved = await action( name, json )
            if( saved ) toast( `Saved ${ saved }` )
        } catch ( error ) {
            toast.error( `Couldn't save it: ${ error.message }` )
        }
    }

    return <Sheet label="Save file" title={ name } on_close={ on_close }>
        <SheetItem icon={ FolderDown } on_press={ run( save_json ) }>Save to a folder</SheetItem>
        <SheetItem icon={ Share2 } on_press={ run( share_json ) }>Share</SheetItem>
    </Sheet>
}
