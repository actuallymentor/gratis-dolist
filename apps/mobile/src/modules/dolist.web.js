import { create_dolist_store } from '@dolist/store'

// Browser preview: the web app's own IndexedDB storage
export const set_clock_offset = () => {}
export const dolist = create_dolist_store( { name: `dolist-preview` } )
export const flush = () => dolist.flush()
