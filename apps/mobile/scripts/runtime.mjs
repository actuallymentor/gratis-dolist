// Guards over-the-air updates: JS must never reach an install whose native code can't run it.
//   node scripts/runtime.mjs          fails when native code changed but runtime.json's version didn't (CI)
//   node scripts/runtime.mjs --bump   next version, for a native change: phones then need a new build
//   node scripts/runtime.mjs --keep   same version, for a change old installs can run (an icon, a build setting)
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const { createFingerprintAsync } = createRequire( import.meta.resolve( `expo/package.json` ) )( `@expo/fingerprint` )
const root = fileURLToPath( new URL( `..`, import.meta.url ) )
const file = `${ root }runtime.json`
const saved = JSON.parse( readFileSync( file, `utf8` ) )

// The Play Store's build has the same native code
delete process.env.DOLIST_STORE

const PLATFORMS = [ `android`, `ios` ]
const hashes = await Promise.all( PLATFORMS.map( async platform => ( await createFingerprintAsync( root, { platforms: [ platform ] } ) ).hash ) )
const fingerprint = Object.fromEntries( PLATFORMS.map( ( platform, index ) => [ platform, hashes[ index ] ] ) )
const changed = PLATFORMS.filter( platform => fingerprint[ platform ] !== saved.fingerprint[ platform ] )

const [ flag ] = process.argv.slice( 2 )
if( flag === `--bump` || flag === `--keep` ) {
    const version = flag === `--bump` ? `${ Number( saved.version ) + 1 }` : saved.version
    writeFileSync( file, `${ JSON.stringify( { version, fingerprint }, null, 2 ) }\n` )
    console.log( `Runtime version ${ version }` )
} else if( changed.length ) {
    console.error( `Native code changed (${ changed.join( `, ` ) }) since runtime version ${ saved.version }.\nIf installed apps can't run the new JS: node apps/mobile/scripts/runtime.mjs --bump\nIf they can: node apps/mobile/scripts/runtime.mjs --keep` )
    process.exit( 1 )
} else console.log( `Runtime version ${ saved.version } matches the native code` )
