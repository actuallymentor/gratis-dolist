import { describe, expect, it } from 'vitest'
import { path_of } from '../src/modules/links.js'

describe( `path_of`, () => {

    it.each( [
        [ `https://dolist.gratis.sh/triage`, `/triage` ],
        [ `https://dolist.gratis.sh/projects/abc`, `/projects/abc` ],
        [ `https://dolist.gratis.sh/search?q=%23work%20p1`, `/search?q=%23work%20p1` ],
        [ `https://dolist.gratis.sh/horizons/abc?task=t%201`, `/task/t%201` ],
        [ `https://dolist.gratis.sh/`, `/horizons` ],
        [ `https://dolist.gratis.sh/inbox`, `/triage` ],
        [ `https://dolist.gratis.sh/triage?add`, `/triage?add` ],
        [ `dolist://triage`, `/triage` ],
        [ `dolist://projects/abc`, `/projects/abc` ],
        [ `dolist://expo-sharing`, `/` ],
        [ `https://dolist.gratis.sh/capture`, `/` ],
        [ `dolist:///`, `/` ],
        [ `/labels`, `/labels` ],
    ] )( `%s → %s`, ( link, path ) => expect( path_of( link ) ).toBe( path ) )
} )
