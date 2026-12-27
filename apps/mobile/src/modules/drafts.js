import { read, write } from './device'

// Unsent text, kept until its task is on disk: survives the app being killed
const key_of = name => `dolist:draft:${ name }`
export const read_draft = name => read( key_of( name ) ) ?? ``
export const write_draft = ( name, text ) => write( key_of( name ), text )
