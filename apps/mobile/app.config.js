const { version } = require( './runtime.json' )

// Where the app syncs and updates from. A test build can point at another server (DOLIST_ORIGIN=http://192.168.…:8787)
const origin = process.env.DOLIST_ORIGIN || `https://dolist.gratis.sh`
const { protocol, hostname } = new URL( origin )

// Web links the app opens itself. /signin stays out: a link asked for in the phone's browser must finish there
const LINKS = [ `/triage`, `/horizons`, `/projects`, `/labels`, `/search`, `/completed` ]

// `play` for the Play Store's build, at prebuild and when gradle runs: that one never points to GitHub (src/modules/new_app.js)
const store = process.env.DOLIST_STORE
if( store && store !== `play` ) throw new Error( `DOLIST_STORE is "${ store }": only "play" exists` )

module.exports = {
    name: `Dolist`,
    slug: `dolist`,
    scheme: `dolist`,
    version: process.env.APP_VERSION || `1.0.0`,
    orientation: `default`,
    userInterfaceStyle: `automatic`,
    icon: `./assets/icon.png`,
    platforms: [ `ios`, `android` ],

    // Which native code this JS needs. Over-the-air updates only reach installs with the same number:
    // raise it (runtime.json) whenever native code changes; scripts/runtime.mjs checks that in CI
    runtimeVersion: version,

    // Our own Worker serves updates (apps/worker/src/updates.js). Downloads in the background, applies on the next start
    // Signed (scripts/ota.mjs): a phone only runs code made with the key behind this certificate, whatever our server says
    updates: {
        enabled: process.env.DOLIST_UPDATES !== `off`, // CI's smoke test must run the code it built, not what's live
        url: `${ origin }/api/updates`,
        checkAutomatically: `ON_LOAD`,
        fallbackToCacheTimeout: 0,
        codeSigningCertificate: `./certs/updates.pem`,
        codeSigningMetadata: { keyid: `main`, alg: `rsa-v1_5-sha256` },
    },
    extra: { origin, ...store && { store } },

    ios: {
        bundleIdentifier: `sh.gratis.dolist`,
        buildNumber: process.env.BUILD_NUMBER || `1`,
        supportsTablet: true,
        config: { usesNonExemptEncryption: false },
    },

    android: {
        package: `sh.gratis.dolist`,
        versionCode: Number( process.env.BUILD_NUMBER || 1 ),
        adaptiveIcon: { foregroundImage: `./assets/adaptive.png`, monochromeImage: `./assets/adaptive.png`, backgroundColor: `#376675` },
        softwareKeyboardLayoutMode: `resize`,
        allowBackup: false, // tasks come back by syncing; a restored session token would be a stranger's
        intentFilters: [ {
            action: `VIEW`,
            autoVerify: true,
            category: [ `BROWSABLE`, `DEFAULT` ],
            data: LINKS.map( pathPrefix => ( { scheme: `https`, host: hostname, pathPrefix } ) ),
        } ],
    },

    plugins: [
        `./plugins/release_signing.js`,
        `./plugins/intents.js`,
        `./plugins/add_widget.js`,
        `expo-router`,
        `expo-sqlite`,
        [ `expo-secure-store`, { configureAndroidBackup: false } ],
        `expo-quick-actions`,
        [ `@react-native-community/datetimepicker`, { android: { datePicker: { colorAccent: { light: `#376675`, dark: `#7dbfcc` } } } } ],
        [ `expo-font`, { fonts: [ `Nunito-Regular`, `Nunito-Medium`, `Nunito-SemiBold`, `Nunito-Bold`, `Nunito-Italic`, `Montserrat-Medium`, `Montserrat-SemiBold` ].map( name => `./assets/fonts/${ name }.ttf` ) } ],
        [ `expo-splash-screen`, { image: `./assets/splash.png`, imageWidth: 96, backgroundColor: `#376675`, dark: { image: `./assets/splash.png`, backgroundColor: `#002b36` } } ],

        // Share a link or text from any app into Dolist. iOS needs a second signed target with an App Group,
        // so it waits for an Apple team (see .notes/HUMAN.md)
        [ `expo-sharing`, { ios: { enabled: false }, android: { enabled: true, singleShareMimeTypes: [ `text/*` ] } } ],

        [ `expo-build-properties`, {
            android: { usesCleartextTraffic: protocol === `http:`, enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, buildArchs: ( process.env.ANDROID_ARCHS || `arm64-v8a,armeabi-v7a,x86_64` ).split( `,` ) },
            ios: { deploymentTarget: `16.4` },
        } ],
    ],
}
