// Exports the phone apps' JS as an over-the-air update into a web build: node scripts/ota.mjs <web dist folder>
// The Worker (apps/worker/src/updates.js) answers phones from these files.
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [ dist ] = process.argv.slice( 2 )
if( !dist ) throw new Error( `Usage: node scripts/ota.mjs <web dist folder>` )

const root = fileURLToPath( new URL( `..`, import.meta.url ) )
const expo = ( ...args ) => execFileSync( `npx`, [ `expo`, ...args ], { cwd: root, encoding: `utf8`, stdio: [ `ignore`, `pipe`, `inherit` ], maxBuffer: 64 << 20 } )
const digest = ( algorithm, bytes, encoding ) => createHash( algorithm ).update( bytes ).digest( encoding )

const config = JSON.parse( expo( `config`, `--type`, `public`, `--json` ) )
const { runtimeVersion, extra: { origin } } = config
const out = resolve( dist, `ota` )
const exported = mkdtempSync( join( tmpdir(), `dolist-ota-` ) )

const TYPES = { png: `image/png`, jpg: `image/jpeg`, ttf: `font/ttf`, otf: `font/otf`, json: `application/json` }

try {

    expo( `export`, `--platform`, `android`, `--platform`, `ios`, `--output-dir`, exported )
    const { fileMetadata } = JSON.parse( readFileSync( join( exported, `metadata.json` ), `utf8` ) )

    rmSync( out, { recursive: true, force: true } )
    mkdirSync( join( out, `assets` ), { recursive: true } )
    mkdirSync( join( out, runtimeVersion ), { recursive: true } )

    // Files are named by content, so a phone (and a cache) never sees two versions of one URL
    const publish = ( path, type, extension, key ) => {
        const bytes = readFileSync( join( exported, path ) )
        const name = digest( `sha256`, bytes, `hex` )
        copyFileSync( join( exported, path ), join( out, `assets`, name ) )
        return { hash: digest( `sha256`, bytes, `base64url` ), key: key ?? digest( `md5`, bytes, `hex` ), contentType: type, fileExtension: extension, url: `${ origin }/ota/assets/${ name }` }
    }

    for( const [ platform, { bundle, assets } ] of Object.entries( fileMetadata ) ) {

        const launchAsset = publish( bundle, `application/javascript`, `.bundle` )
        const files = assets.map( ( { path, ext } ) => publish( path, TYPES[ ext ] ?? `application/octet-stream`, `.${ ext }`, basename( path ) ) )

        // Every deploy is a new update, so shipping a revert works like shipping anything else (phones take the newest
        // `createdAt`). `content` lets an open app see that a web-only deploy changed nothing for it
        const content = digest( `sha256`, [ launchAsset, ...files ].map( ( { hash } ) => hash ).join(), `hex` )
        const manifest = {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            runtimeVersion,
            launchAsset,
            assets: files,
            metadata: { content },
            extra: { expoClient: config },
        }
        writeFileSync( join( out, runtimeVersion, `${ platform }.json` ), JSON.stringify( manifest ) )
        console.log( `${ platform }: update for runtime ${ runtimeVersion }, ${ files.length } assets, content ${ content.slice( 0, 12 ) }` )
    }

} finally {
    rmSync( exported, { recursive: true, force: true } )
}
