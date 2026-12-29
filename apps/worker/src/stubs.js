import { getCookie } from 'hono/cookie'

/**
 * The deployment's Auth DO. Only for local e2e (`wrangler dev --var E2E:1`), a `dolist_tenant` cookie picks
 * an isolated owner so parallel browser tests don't share one. No config may set E2E (apps/worker/test guards it);
 * the host can't gate this, since wrangler dev rewrites URLs to the route host.
 * @param {Object} c - Hono context
 */
export const auth_of = c => {
    const tenant = c.env.E2E && getCookie( c, `dolist_tenant` ) || `default`
    return c.env.AUTH.get( c.env.AUTH.idFromName( `auth:${ tenant }` ) )
}

// One synced store per user
export const sync_of = ( env, owner_id ) => env.SYNC.get( env.SYNC.idFromName( owner_id ) )
