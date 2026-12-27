const { withAppBuildGradle } = require( 'expo/config-plugins' )

// Release builds are signed with Dolist's own key when it's around (CI secrets, or .secrets/ locally), else with the
// debug key. One key for good: Android refuses to update an app signed by another, and passkeys and web links name its fingerprint
const CONFIG = `
        release {
            def key_file = System.getenv( "DOLIST_KEYSTORE" )
            storeFile file( key_file ?: "debug.keystore" )
            storePassword key_file ? System.getenv( "DOLIST_KEYSTORE_PASSWORD" ) : "android"
            keyAlias key_file ? "dolist" : "androiddebugkey"
            keyPassword key_file ? System.getenv( "DOLIST_KEYSTORE_PASSWORD" ) : "android"
        }
`

module.exports = config => withAppBuildGradle( config, gradle => {

    const { contents } = gradle.modResults
    const with_key = contents.replace( /signingConfigs\s*\{/, match => `${ match }${ CONFIG }` )
    const signed = with_key.replace( /(buildTypes[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/, `$1signingConfig signingConfigs.release` )
    if( with_key === contents || signed === with_key ) throw new Error( `Expo's build.gradle changed: release signing couldn't be added` )
    gradle.modResults.contents = signed
    return gradle
} )
