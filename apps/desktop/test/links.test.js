import { describe, expect, it } from 'vitest'
import { place_of } from '../links.js'

describe( `place_of`, () => {

    const origin = `https://dolist.gratis.sh`
    it.each( [
        [ `https://dolist.gratis.sh/triage`, `here` ],
        [ `https://dolist.gratis.sh.evil.example/`, `browser` ],
        [ `http://dolist.gratis.sh/`, `browser` ],
        [ `https://example.com/`, `browser` ],
        [ `mailto:a@example.com`, `browser` ],
        [ `file:///etc/passwd`, `nowhere` ],
        [ `javascript:alert(1)`, `nowhere` ],
        [ `ms-settings:`, `nowhere` ],
        [ `not a url`, `nowhere` ],
    ] )( `%s → %s`, ( url, place ) => expect( place_of( url, origin ) ).toBe( place ) )
} )
