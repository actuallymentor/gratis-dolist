import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Short commit hash shown in Settings, so "which build am I on?" never needs devtools
const build_hash = ( () => {
    try {
        return execSync( `git rev-parse --short HEAD` ).toString().trim()
    } catch {
        return `dev`
    }
} )()

export default defineConfig( {
    define: { __BUILD_HASH__: JSON.stringify( build_hash ) },
    plugins: [
        react(),
        VitePWA( {

            // We decide when to activate: instantly when nothing is unsaved, else via the badge
            registerType: `prompt`,
            includeAssets: [ `favicon.svg`, `robots.txt` ],
            manifest: {
                name: `Dolist`,
                short_name: `Dolist`,
                description: `Calm, fast task capture and planning`,
                // Stable identity: start_url moved to /capture, installs must stay the same app
                id: `/`,
                start_url: `/capture`,
                scope: `/`,
                display: `standalone`,
                background_color: `#fafbfc`,
                theme_color: `#376675`,
                // Long-press the icon (Android shows the first 3, desktop up to 10). PNG ≥ 96px; must stay in scope.
                // Add task: opens the app with the quick-add modal up (`?add`, see QuickAddModal)
                shortcuts: [
                    { name: `Add task`, short_name: `Add task`, description: `Quick add a task`, url: `/horizons?add`, icons: [ { src: `logo192.png`, sizes: `192x192`, type: `image/png` } ] },
                    { name: `Triage`, short_name: `Triage`, description: `Tasks waiting for a date or project`, url: `/triage`, icons: [ { src: `logo192.png`, sizes: `192x192`, type: `image/png` } ] },
                ],

                // "Share to Dolist" from other apps lands in capture, prefilled (Android, desktop Chrome)
                share_target: { action: `/capture`, method: `GET`, params: { title: `title`, text: `text`, url: `url` } },
                icons: [
                    { src: `logo192.png`, sizes: `192x192`, type: `image/png` },
                    { src: `logo512.png`, sizes: `512x512`, type: `image/png` },
                    { src: `logo512.png`, sizes: `512x512`, type: `image/png`, purpose: `maskable` },
                ],
            },
            workbox: {
                navigateFallback: `/index.html`,

                // The sync + API endpoints must always hit the network (plan §4)
                navigateFallbackDenylist: [ /^\/api/, /^\/sync/, /^\/ota/, /^\/mcp/, /^\/oauth/, /^\/\.well-known/ ],
                globPatterns: [ `**/*.{js,css,html,svg,png,woff2}` ],
            },
        } ),
    ],
} )
