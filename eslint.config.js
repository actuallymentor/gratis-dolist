import { eslint_config } from 'airier'

// airier's rules, minus build output and throwaway spikes
export default [
    { ignores: [ `**/dist/**`, `**/dev-dist/**`, `spikes/**`, `design/**`, `**/node_modules/**` ] },
    ...eslint_config,

    // The phones' engine (Hermes) silently leaves named regex groups undefined; Node's tests can't see it
    { files: [ `packages/*/src/**`, `apps/mobile/{src,app}/**` ], rules: { 'no-restricted-syntax': [ `error`, { selector: `MemberExpression[property.name="groups"]`, message: `Named regex groups are undefined on phones: use positions` } ] } },
]
