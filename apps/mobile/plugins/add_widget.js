const { cpSync } = require( 'node:fs' )
const { join } = require( 'node:path' )
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require( 'expo/config-plugins' )

// Android's home-screen widget and the add sheet it opens: Kotlin and layouts from native/, declared in the manifest
const SOURCE = join( __dirname, `..`, `native` )

const with_files = config => withDangerousMod( config, [ `android`, mod => {
    const main = join( mod.modRequest.platformProjectRoot, `app/src/main` )
    cpSync( join( SOURCE, `java` ), join( main, `java`, ...mod.android.package.split( `.` ) ), { recursive: true } )
    cpSync( join( SOURCE, `res` ), join( main, `res` ), { recursive: true } )
    return mod
} ] )

// Its own task, kept out of Recents: closing it lands on the home screen, never in Dolist. Leaving it closes it (the draft stays, once Dolist has loaded)
const ACTIVITY = {
    'android:name': `.AddActivity`,
    'android:exported': `false`,
    'android:theme': `@style/Theme.Dolist.Add`,
    'android:label': `@string/add_widget_name`,
    'android:launchMode': `singleTask`,
    'android:taskAffinity': `sh.gratis.dolist.add`,
    'android:excludeFromRecents': `true`,
    'android:noHistory': `true`,
    'android:configChanges': `keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths`,
    'android:windowSoftInputMode': `adjustResize|stateAlwaysVisible`,
}
const RECEIVER = {
    $: { 'android:name': `.AddWidget`, 'android:exported': `false`, 'android:label': `@string/add_widget_name` },
    'intent-filter': [ { action: [ { $: { 'android:name': `android.appwidget.action.APPWIDGET_UPDATE` } } ] } ],
    'meta-data': [ { $: { 'android:name': `android.appwidget.provider`, 'android:resource': `@xml/add_widget_info` } } ],
}

// Prebuild may run over an earlier result: replace, never add twice
const others = ( list = [], { $: { 'android:name': name } } ) => list.filter( item => item.$[ 'android:name' ] !== name )
const with_manifest = config => withAndroidManifest( config, mod => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow( mod.modResults )
    const activity = { $: ACTIVITY }
    app.activity = [ ...others( app.activity, activity ), activity ]
    app.receiver = [ ...others( app.receiver, RECEIVER ), RECEIVER ]
    return mod
} )

module.exports = config => with_manifest( with_files( config ) )
