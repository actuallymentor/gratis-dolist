import { defineConfig } from 'vitest/config'

export default defineConfig( {
    test: {
        include: [ `packages/*/test/**/*.test.js`, `apps/*/test/**/*.test.js` ],

        // It imports `cloudflare:workers`, which only its test can stand in for (apps/worker/test/oauth.test.js)
        server: { deps: { inline: [ `@cloudflare/workers-oauth-provider` ] } },
    },
} )
