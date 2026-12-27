import { draft_prefix } from '@dolist/app'
import { read, write } from './device'

// Unsent text, kept until its task is on disk: survives the app being killed. Writing answers whether it's saved
const PREFIX = draft_prefix( { get: read } )
const key_of = name => `${ PREFIX }${ name }`
export const read_draft = name => read( key_of( name ) ) ?? ``
export const write_draft = ( name, text ) => write( key_of( name ), text )
