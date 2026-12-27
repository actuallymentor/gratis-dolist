import { path_of } from '../src/modules/links'

// Links from outside: web links, dolist://, shares. A plain launch has no link and starts at index
export const redirectSystemPath = ( { path } ) => path_of( path )
